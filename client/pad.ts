import { INKS, MAX_DRAWING, NIBS, SHEET, packDrawing, strokesOf, type Stroke } from '../shared/drawing';

// The drawing pad: a sheet the shape of the big flag, filling the screen, to draw on with a finger.

/** Lay the strokes on, over nothing: rubbing out leaves holes for whatever is painted behind. */
export function paintDrawing(x: CanvasRenderingContext2D, drawing: string | Stroke[], w: number, h: number): void {
  x.save();
  x.lineCap = x.lineJoin = 'round';
  // A sheet drawn narrower or wider than it is keeps round nibs round on the boat.
  x.scale(w / SHEET, h);
  for (const { ink, nib, pts } of typeof drawing === 'string' ? strokesOf(drawing) : drawing) {
    x.globalCompositeOperation = INKS[ink] ? 'source-over' : 'destination-out';
    x.strokeStyle = x.fillStyle = INKS[ink] || '#000';
    x.lineWidth = NIBS[nib] * SHEET;
    const p = pts.map(([a, b]): [number, number] => [a * SHEET, b]);
    x.beginPath();
    if (p.length < 2) {
      x.arc(p[0][0], p[0][1], x.lineWidth / 2, 0, 7);
      x.fill();
      continue;
    }
    // Through the midpoints, so that a quick finger leaves a curve and not corners.
    x.moveTo(...p[0]);
    for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    x.lineTo(...p[p.length - 1]);
    x.stroke();
  }
  x.restore();
}

/** At the touch, not the click: browsers swallow a tap that comes straight after a stroke, taking it for
 * a double tap. A click with no pointer is the keyboard's. */
const press = (b: HTMLElement, act: () => void): void => {
  b.onpointerdown = act;
  b.onclick = (e) => { if (!e.detail) act(); };
};

/** Open the pad on a drawing. `done` gets the new one; nothing is told if they change their mind. */
export function openPad(drawing: string, cloth: string, done: (drawing: string) => void): void {
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [box, sheet, left] = [el<HTMLDialogElement>('pad'), el<HTMLCanvasElement>('pad-sheet'), el('pad-left')];
  const x = sheet.getContext('2d')!;
  let strokes = strokesOf(drawing);
  let [ink, nib] = [0, 1];
  let at: number | null = null;
  sheet.style.background = cloth;

  const paint = () => {
    x.clearRect(0, 0, sheet.width, sheet.height);
    paintDrawing(x, strokes, sheet.width, sheet.height);
    const used = packDrawing(strokes).length / MAX_DRAWING;
    left.textContent = used >= 0.99 ? 'The flag is full: undo something to go on' : used > 0.7 ? `${Math.round(used * 100)}% full` : strokes.length ? '' : 'Draw here with your finger';
    for (const id of ['pad-undo', 'pad-clear']) el<HTMLButtonElement>(id).disabled = !strokes.length;
  };
  const choose = () => {
    el('pad-inks').replaceChildren(...INKS.map((color, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = color || cloth;
      b.textContent = color ? '' : '🧽';
      b.setAttribute('aria-label', color ? `Ink ${i + 1}` : 'Rub out');
      b.setAttribute('aria-pressed', String(i === ink));
      press(b, () => { ink = i; choose(); });
      return b;
    }));
    el('pad-nibs').replaceChildren(...NIBS.map((w, i) => {
      const [b, dot] = [document.createElement('button'), document.createElement('i')];
      b.type = 'button';
      dot.style.width = dot.style.height = `${5 + w * 200}px`;
      dot.style.background = INKS[ink] || cloth;
      b.append(dot);
      b.setAttribute('aria-label', `Line ${['thin', 'medium', 'thick', 'very thick'][i]}`);
      b.setAttribute('aria-pressed', String(i === nib));
      press(b, () => { nib = i; choose(); });
      return b;
    }));
  };

  const draw = (e: PointerEvent) => {
    if (e.pointerId !== at) return;
    const { pts } = strokes[strokes.length - 1];
    const r = sheet.getBoundingClientRect();
    // Safari before 18 has no getCoalescedEvents.
    for (const m of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const p: [number, number] = [(m.clientX - r.left) / r.width, (m.clientY - r.top) / r.height].map((v) => Math.min(1, Math.max(0, v))) as [number, number];
      const last = pts[pts.length - 1];
      if (last && Math.hypot((p[0] - last[0]) * SHEET, p[1] - last[1]) < 0.012) continue;
      if (packDrawing(strokes).length + 3 > MAX_DRAWING) break;
      pts.push(p);
    }
    paint();
  };
  sheet.onpointerdown = (e) => {
    if (at !== null || e.button) return;
    if (packDrawing(strokes).length + 6 > MAX_DRAWING) return;
    at = e.pointerId;
    sheet.setPointerCapture(at);
    strokes.push({ ink, nib, pts: [] });
    draw(e);
  };
  sheet.onpointermove = draw;
  sheet.onpointerup = sheet.onpointercancel = (e) => { if (e.pointerId === at) at = null; };
  press(el('pad-undo'), () => { strokes.pop(); paint(); });
  press(el('pad-clear'), () => { strokes = []; paint(); });
  el('pad-cancel').onclick = () => box.close();
  el('pad-done').onclick = () => {
    box.close();
    done(packDrawing(strokes));
  };
  box.onkeydown = (e) => e.stopPropagation(); // drawing is not driving
  choose();
  paint();
  box.showModal();
}
