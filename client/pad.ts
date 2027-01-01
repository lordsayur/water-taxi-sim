import { INKS, MAX_FILLS, MAX_PICTURE, MAX_STROKES, NIBS, SHEET, SOLID, TOOLS, packDrawing, packPicture, readPicture, strokesOf, type Stroke, type Tool } from '../shared/drawing';

// The drawing pad: a sheet the shape of the big flag, filling the screen, to draw on with a finger. Whatever shows a drawing gets it
// from `sheetOf`: laid out once, at one size, so that poured colour stops at the same lines everywhere.

const [W, H] = [960, 640];
const canvas = (w: number, h: number): CanvasRenderingContext2D => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  return c.getContext('2d', { willReadFrequently: true })!;
};

/** The outline of a shape between two corners. */
function outline(x: CanvasRenderingContext2D, tool: Tool, [[ax, ay], [bx, by]]: [number, number][]): void {
  const [cx, cy, rx, ry] = [(ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2];
  const through = (pts: [number, number][]) => {
    for (const [a, b] of pts) x.lineTo(cx + a * rx, cy + b * ry);
    x.closePath();
  };
  if (tool === 'line') {
    x.moveTo(ax, ay);
    x.lineTo(bx, by);
  } else if (tool === 'box') through([[-1, -1], [1, -1], [1, 1], [-1, 1]]);
  else if (tool === 'oval') x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  else if (tool === 'triangle') through([[0, -1], [1, 1], [-1, 1]]);
  else if (tool === 'star') through(Array.from({ length: 10 }, (_, i): [number, number] => {
    const [a, r] = [(i * Math.PI) / 5, i % 2 ? 0.4 : 1];
    return [(Math.sin(a) * r) / 0.951, (0.095 - Math.cos(a) * r) / 0.905]; // its five points touch the sides
  }));
  else if (tool === 'heart') {
    const curve = (...c: number[]) => x.bezierCurveTo(cx + c[0] * rx, cy + c[1] * ry, cx + c[2] * rx, cy + c[3] * ry, cx + c[4] * rx, cy + c[5] * ry);
    x.moveTo(cx, cy + ry);
    curve(-0.35, 0.62, -1, 0.25, -1, -0.38);
    curve(-1, -1.2, -0.2, -1.15, 0, -0.52);
    curve(0.2, -1.15, 1, -1.2, 1, -0.38);
    curve(1, 0.25, 0.35, 0.62, 0, 1);
    x.closePath();
  }
}

/** Pour colour in at (px, py): over all that is joined to it and much the same colour. */
function pour(x: CanvasRenderingContext2D, px: number, py: number, color: string): void {
  const img = x.getImageData(0, 0, W, H);
  const d = new Uint32Array(img.data.buffer);
  const px8 = img.data;
  const start = Math.min(H - 1, Math.floor(py)) * W + Math.min(W - 1, Math.floor(px));
  const from = [0, 1, 2, 3].map((e) => px8[start * 4 + e]);
  const alike = (i: number) => {
    const o = i * 4;
    // What is clear has no colour to compare.
    if (from[3] < 8) return px8[o + 3] < 90;
    return Math.abs(px8[o] - from[0]) + Math.abs(px8[o + 1] - from[1]) + Math.abs(px8[o + 2] - from[2]) + Math.abs(px8[o + 3] - from[3]) < 90;
  };
  const wet = new Uint8Array(W * H);
  const todo = [start];
  while (todo.length) {
    let i = todo.pop()!;
    if (wet[i]) continue;
    const row = i - (i % W);
    while (i > row && !wet[i - 1] && alike(i - 1)) i--;
    let [up, down] = [false, false];
    for (; i < row + W && !wet[i] && alike(i); i++) {
      wet[i] = 1;
      const [a, b] = [i >= W && !wet[i - W] && alike(i - W), i < W * (H - 1) && !wet[i + W] && alike(i + W)];
      if (a && !up) todo.push(i - W);
      if (b && !down) todo.push(i + W);
      [up, down] = [a, b];
    }
  }
  const ink = new Uint8ClampedArray([0, 0, 0, 0]);
  if (color) for (let e = 0; e < 3; e++) ink[e] = parseInt(color.slice(1 + e * 2, 3 + e * 2), 16);
  if (color) ink[3] = 255;
  const [word] = new Uint32Array(ink.buffer);
  // A pixel further than it ran, under the soft edge of the line that stopped it.
  for (let i = 0; i < wet.length; i++) if (wet[i] || (i % W && wet[i - 1]) || (i % W < W - 1 && wet[i + 1]) || wet[i - W] || wet[i + W]) d[i] = word;
  x.putImageData(img, 0, 0);
}

/** Lay strokes on, over what is there: rubbing out leaves holes for whatever is painted behind. */
function lay(x: CanvasRenderingContext2D, strokes: Stroke[]): void {
  for (const { ink, nib, pts, tool = 'pen', solid, picture } of strokes) {
    const p = pts.map(([a, b]): [number, number] => [a * W, b * H]);
    if (tool === 'fill') {
      pour(x, ...p[0], INKS[ink]);
      continue;
    }
    if (tool === 'picture') {
      const it = readPicture(picture!);
      if (!it) continue;
      const small = canvas(it.w, it.h);
      const img = small.createImageData(it.w, it.h);
      img.data.set(it.rgba);
      small.putImageData(img, 0, 0);
      x.imageSmoothingQuality = 'high';
      const [[ax, ay], [bx, by]] = p;
      x.drawImage(small.canvas, Math.min(ax, bx), Math.min(ay, by), Math.max(1, Math.abs(bx - ax)), Math.max(1, Math.abs(by - ay)));
      continue;
    }
    x.save();
    x.lineCap = x.lineJoin = 'round';
    x.globalCompositeOperation = INKS[ink] ? 'source-over' : 'destination-out';
    x.strokeStyle = x.fillStyle = INKS[ink] || '#000';
    x.lineWidth = NIBS[nib] * W;
    x.beginPath();
    if (tool !== 'pen') {
      outline(x, tool, p);
      if (solid) x.fill();
      else x.stroke();
    } else if (p.length < 2) {
      x.arc(p[0][0], p[0][1], x.lineWidth / 2, 0, 7);
      x.fill();
    } else {
      // Through the midpoints, so that a quick finger leaves a curve and not corners.
      x.moveTo(...p[0]);
      for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      x.lineTo(...p[p.length - 1]);
      x.stroke();
    }
    x.restore();
  }
}

const kept = new Map<string, HTMLCanvasElement>();
/** A drawing on nothing, laid out. Not to be painted on: others show the same one. */
export function sheetOf(drawing: string): HTMLCanvasElement {
  let c = kept.get(drawing);
  if (!c) {
    const x = canvas(W, H);
    lay(x, strokesOf(drawing));
    c = x.canvas;
  }
  // The last few: her own, a friend or two, and the one in the workshop's pictures.
  kept.delete(drawing);
  kept.set(drawing, c);
  if (kept.size > 6) kept.delete(kept.keys().next().value!);
  return c;
}
export function paintDrawing(x: CanvasRenderingContext2D, drawing: string, w: number, h: number): void {
  if (drawing) x.drawImage(sheetOf(drawing), 0, 0, w, h);
}

/** A file as a picture for the sheet, as big as fits in what may be saved. Null if it is no picture. It never leaves this device but as part of her looks. */
async function takeIn(file: File): Promise<{ picture: string; w: number; h: number } | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [iw, ih] = [img.naturalWidth || 300, img.naturalHeight || 200]; // a drawing in lines may have no size
    for (let most = 300; most > 20; most *= 0.86) {
      const k = Math.min(1, most / Math.max(iw, ih));
      const [w, h] = [iw, ih].map((v) => Math.max(1, Math.round(v * k)));
      const x = canvas(w, h);
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, 0, 0, w, h);
      const picture = packPicture({ w, h, rgba: x.getImageData(0, 0, w, h).data });
      if (picture.length <= MAX_PICTURE) return { picture, w: iw, h: ih };
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** At the touch, not the click: browsers swallow a tap that comes straight after a stroke, taking it for
 * a double tap. A click with no pointer is the keyboard's. */
const press = (b: HTMLElement, act: () => void): void => {
  b.onpointerdown = act;
  b.onclick = (e) => { if (!e.detail) act(); };
};
const LOOKS: Record<Tool, [icon: string, name: string]> = { pen: ['✏️', 'Pen'], line: ['╱', 'Straight line'], box: ['▭', 'Rectangle'], oval: ['◯', 'Oval'], triangle: ['△', 'Triangle'], star: ['☆', 'Star'], heart: ['♡', 'Heart'], fill: ['🪣', 'Fill with colour'], picture: ['🖼️', 'Picture from a file'] };
const FULL: Partial<Record<Tool, string>> = { box: '▬', oval: '⬤', triangle: '▲', star: '★', heart: '♥' };

/** Open the pad on a drawing. `done` gets the new one; nothing is told if they change their mind. */
export function openPad(drawing: string, cloth: string, done: (drawing: string) => void): void {
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [box, sheet, left, file] = [el<HTMLDialogElement>('pad'), el<HTMLCanvasElement>('pad-sheet'), el('pad-left'), el<HTMLInputElement>('pad-file')];
  [sheet.width, sheet.height] = [W, H];
  const x = sheet.getContext('2d')!;
  /** All but the stroke under the finger, laid out: only that one is drawn again as it goes. */
  const base = canvas(W, H);
  let strokes = strokesOf(drawing);
  let [ink, nib] = [0, 1];
  let tool: Tool = 'pen';
  let solid = false;
  let at: number | null = null;
  let news = '';
  sheet.style.background = cloth;

  const drawn = () => packDrawing(strokes.filter((s) => s.tool !== 'picture')).length;
  const photo = () => strokes.find((s) => s.tool === 'picture');
  const poured = () => strokes.filter((s) => s.tool === 'fill').length;
  const paint = () => {
    x.clearRect(0, 0, W, H);
    x.drawImage(base.canvas, 0, 0);
    if (at !== null) lay(x, strokes.slice(-1));
    const used = drawn() / MAX_STROKES;
    left.textContent = news || (used >= 0.99 ? 'The sheet is full: undo something to go on' : used > 0.7 ? `${Math.round(used * 100)}% full` : strokes.length ? '' : 'Draw here with your finger');
    for (const id of ['pad-undo', 'pad-clear']) el<HTMLButtonElement>(id).disabled = !strokes.length;
  };
  /** From the first stroke: something was taken away, or moved. */
  const again = () => {
    base.clearRect(0, 0, W, H);
    lay(base, strokes);
    paint();
  };
  const button = (label: string, on: boolean, act: () => void, ...inside: (Node | string)[]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.append(...inside);
    b.setAttribute('aria-label', label);
    b.title = label;
    b.setAttribute('aria-pressed', String(on));
    press(b, act);
    return b;
  };
  const choose = () => {
    el('pad-inks').replaceChildren(...INKS.map((color, i) => {
      const b = button(color ? `Ink ${i + 1}` : 'Rub out', i === ink, () => { ink = i; choose(); }, color ? '' : '🧽');
      b.style.background = color || cloth;
      return b;
    }));
    el('pad-kinds').replaceChildren(...TOOLS.map((k) => {
      if (k !== 'picture') return button(LOOKS[k][1], k === tool, () => { tool = k; news = k === 'fill' ? 'Tap where the colour should go' : ''; choose(); paint(); }, (solid && FULL[k]) || LOOKS[k][0]);
      // Its click opens the file chooser, which browsers allow only for a real one.
      const b = button(LOOKS[k][1], k === tool, () => {}, LOOKS[k][0]);
      b.onpointerdown = null;
      b.onclick = () => file.click();
      return b;
    }));
    el('pad-nibs').replaceChildren(...NIBS.map((w, i) => {
      const dot = document.createElement('i');
      dot.style.width = dot.style.height = `${5 + w * 200}px`;
      dot.style.background = INKS[ink] || cloth;
      return button(`Line ${['thin', 'medium', 'thick', 'very thick'][i]}`, i === nib, () => { nib = i; choose(); }, dot);
    }), button('Fill shapes in', solid, () => {
      solid = !solid;
      if (solid && !SOLID.includes(tool)) tool = 'box';
      choose();
    }, solid ? '■ Filled' : '□ Outline'));
  };

  const spot = (m: PointerEvent): [number, number] => {
    const r = sheet.getBoundingClientRect();
    return [(m.clientX - r.left) / r.width, (m.clientY - r.top) / r.height].map((v) => Math.min(1, Math.max(0, v))) as [number, number];
  };
  let held: [number, number] = [0, 0];
  const draw = (e: PointerEvent) => {
    if (e.pointerId !== at) return;
    const s = strokes[strokes.length - 1];
    if (s.tool === 'picture') {
      // It goes where the finger takes it, all of it on the sheet.
      const [[ax, ay], [bx, by]] = s.pts;
      const p = spot(e);
      const [dx, dy] = [Math.max(-ax, Math.min(1 - bx, p[0] - held[0])), Math.max(-ay, Math.min(1 - by, p[1] - held[1]))];
      s.pts = [[ax + dx, ay + dy], [bx + dx, by + dy]];
      held = p;
    } else if (s.tool) {
      s.pts = [s.pts[0], spot(e)];
      // Safari before 18 has no getCoalescedEvents.
    } else for (const m of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const p = spot(m);
      const last = s.pts[s.pts.length - 1];
      if (last && Math.hypot((p[0] - last[0]) * SHEET, p[1] - last[1]) < 0.012) continue;
      if (drawn() + 3 > MAX_STROKES) break;
      s.pts.push(p);
    }
    paint();
  };
  sheet.onpointerdown = (e) => {
    if (at !== null || e.button) return;
    const p = spot(e);
    if (tool === 'picture') {
      const s = photo();
      if (!s) return;
      news = '';
      // To the top of the pile, where it can be moved about.
      strokes = [...strokes.filter((o) => o !== s), s];
      held = p;
      at = e.pointerId;
      sheet.setPointerCapture(at);
      base.clearRect(0, 0, W, H);
      lay(base, strokes.slice(0, -1));
      return paint();
    }
    if (drawn() + 12 > MAX_STROKES) return;
    if (tool === 'fill') {
      news = poured() >= MAX_FILLS ? 'No more colour can be poured: undo one first' : '';
      if (news) return paint();
      const s: Stroke = { ink, nib: 0, pts: [p], tool };
      strokes.push(s);
      lay(base, [s]);
      return paint();
    }
    at = e.pointerId;
    sheet.setPointerCapture(at);
    strokes.push({ ink, nib, pts: tool === 'pen' ? [] : [p, p], ...(tool === 'pen' ? {} : { tool, solid: solid && SOLID.includes(tool) }) });
    draw(e);
  };
  sheet.onpointermove = draw;
  sheet.onpointerup = sheet.onpointercancel = (e) => {
    if (e.pointerId !== at) return;
    at = null;
    const s = strokes[strokes.length - 1];
    // A tap is no shape.
    if (s.tool && s.tool !== 'picture' && Math.hypot((s.pts[1][0] - s.pts[0][0]) * SHEET, s.pts[1][1] - s.pts[0][1]) < 0.015) strokes.pop();
    else lay(base, [s]);
    paint();
  };
  /** Bigger or smaller about its middle. */
  const size = (k: number) => {
    const s = photo();
    if (!s) return;
    const [[ax, ay], [bx, by]] = s.pts;
    const [w, h] = [bx - ax, by - ay];
    const by1 = Math.min(k, 1 / w, 1 / h);
    if (Math.max(w, h) * by1 < 0.08) return;
    const mid = (lo: number, hi: number, half: number) => Math.max(half, Math.min(1 - half, (lo + hi) / 2));
    const [cx, cy, hw, hh] = [mid(ax, bx, (w * by1) / 2), mid(ay, by, (h * by1) / 2), (w * by1) / 2, (h * by1) / 2];
    s.pts = [[cx - hw, cy - hh], [cx + hw, cy + hh]];
    again();
  };
  const showSize = () => { el('pad-size').hidden = tool !== 'picture' || !photo(); };
  press(el('pad-less'), () => size(0.8));
  press(el('pad-more'), () => size(1.25));
  file.onchange = async () => {
    const [f] = file.files ?? [];
    file.value = '';
    if (!f) return;
    news = 'Making it fit…';
    paint();
    const it = await takeIn(f);
    if (!box.open) return;
    if (!it) {
      news = 'That file is no picture this browser can open';
      return paint();
    }
    // All of it on the sheet, in the middle.
    const k = Math.min(SHEET / it.w, 1 / it.h);
    const [hw, hh] = [(it.w * k) / SHEET / 2, (it.h * k) / 2];
    strokes = [...strokes.filter((s) => s.tool !== 'picture'), { ink: 0, nib: 0, tool: 'picture', picture: it.picture, pts: [[0.5 - hw, 0.5 - hh], [0.5 + hw, 0.5 + hh]] }];
    tool = 'picture';
    news = 'Drag it into place';
    choose();
    again();
    showSize();
  };
  press(el('pad-undo'), () => { news = ''; strokes.pop(); again(); showSize(); });
  press(el('pad-clear'), () => { news = ''; strokes = []; again(); showSize(); });
  el('pad-kinds').onclick = el('pad-kinds').onpointerup = showSize;
  el('pad-cancel').onclick = () => box.close();
  el('pad-done').onclick = () => {
    box.close();
    done(packDrawing(strokes));
  };
  box.onkeydown = (e) => e.stopPropagation(); // drawing is not driving
  choose();
  again();
  showSize();
  box.showModal();
}
