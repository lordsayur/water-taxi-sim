// What a player draws with a finger (client/pad.ts), as text short enough to save and to send:
// strokes joined by dots, each its ink, its nib and tool, then three characters a point. Pure.

/** The last one is no colour: it rubs out. */
export const INKS = ['#1d1a17', '#ffffff', '#c8302a', '#f08a1d', '#ffd23f', '#3f9a47', '#22a7c4', '#234f9e', '#7d3fb0', '#ec5aa0', '#8a5a34', '#9aa3ab', ''];
/** Widths of the line, as shares of the sheet's width. */
export const NIBS = [0.012, 0.028, 0.06, 0.12];
/** The sheet is this many times as wide as it is high. */
export const SHEET = 1.5;
/** Characters for what is drawn, some 1500 points, and for a picture put on the sheet. A look with both must fit in one message: 10 kB would
 * not do any more, and PeerJS sends no JSON over 16 kB (client/peer.ts, server/multiplayer.ts). */
export const MAX_STROKES = 4500;
export const MAX_PICTURE = 7500;
export const MAX_DRAWING = MAX_STROKES + MAX_PICTURE + 1;
/** Pouring colour in is slow work for whoever has to draw it, so there is an end to it. */
export const MAX_FILLS = 24;

/** `pen` follows the finger, `fill` pours colour in at a point, the others lie between two corners. Their order is how they are saved. */
export const TOOLS = ['pen', 'line', 'box', 'oval', 'triangle', 'star', 'heart', 'fill', 'picture'] as const;
export type Tool = (typeof TOOLS)[number];
/** Those that can be filled in: saved as another eight along. */
export const SOLID: Tool[] = ['box', 'oval', 'triangle', 'star', 'heart'];

export interface Stroke {
  ink: number;
  nib: number;
  /** Across and down the sheet, 0 to 1. */
  pts: [number, number][];
  /** `pen` when left out. */
  tool?: Tool;
  solid?: boolean;
  /** What packPicture made of it. */
  picture?: string;
}
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const FINE = 511;
const two = (n: number) => ABC[n >> 6] + ABC[n & 63];
const at = (s: string, i: number) => ABC.indexOf(s[i]);

const packStroke = ({ ink, nib, pts, tool = 'pen', solid, picture = '' }: Stroke): string => ABC[ink] + ABC[nib + 4 * (TOOLS.indexOf(tool) + (solid && SOLID.includes(tool) ? 8 : 0))] + pts.map((p) => {
  const [x, y] = p.map((v) => Math.round(Math.min(1, Math.max(0, v)) * FINE));
  const n = x * 512 + y;
  return ABC[n >> 12] + ABC[(n >> 6) & 63] + ABC[n & 63];
}).join('') + picture;
export const packDrawing = (strokes: Stroke[]): string => strokes.filter((s) => s.pts.length).map(packStroke).join('.');

/** The strokes in a text; whatever is not one is left out. */
export function strokesOf(text: string): Stroke[] {
  let [fills, pictures] = [0, 0];
  return text.split('.').flatMap((s) => {
    const [ink, code] = [at(s, 0), at(s, 1)];
    const [nib, kind] = [code & 3, code >> 2];
    const solid = kind > 9;
    const tool = TOOLS[solid ? kind - 8 : kind];
    if (!/^[\w-]{5,}$/.test(s) || ink >= INKS.length || !tool || (solid && !SOLID.includes(tool))) return [];
    const long = tool === 'picture' ? 8 : s.length;
    if (long % 3 !== 2 || s.length < long) return [];
    const pts: Stroke['pts'] = [];
    for (let i = 2; i < long; i += 3) {
      const n = at(s, i) * 4096 + at(s, i + 1) * 64 + at(s, i + 2);
      pts.push([(n >> 9) / FINE, (n & 511) / FINE]);
    }
    if (tool === 'pen') return [{ ink, nib, pts }];
    if (pts.length !== (tool === 'fill' ? 1 : 2)) return [];
    if (tool === 'fill' && ++fills > MAX_FILLS) return [];
    if (tool !== 'picture') return [{ ink, nib, pts, tool, ...(solid ? { solid } : {}) }];
    const picture = s.slice(8);
    return ++pictures > 1 || picture.length > MAX_PICTURE || !readPicture(picture) ? [] : [{ ink, nib, pts, tool, picture }];
  });
}
/** A drawing from storage or another player: only strokes, and no more than fit. */
export const readDrawing = (raw: unknown): string => (typeof raw === 'string' && raw.length <= MAX_DRAWING ? packDrawing(strokesOf(raw)) : '');

// --- a picture from a file ------------------------------------------------------------------
// Fourteen colours of its own and holes, then runs along the rows, each of one colour or of the row above again. Not a file format a
// browser would open: whatever another player sends can only ever be coloured squares.

export interface Picture { w: number; h: number; rgba: Uint8ClampedArray }
const COLOURS = 14;
const ABOVE = 15;
const RUNS = [1, 2, 4, 16];
const MOST = 320;
const HEAD = 4 + COLOURS * 3;

/** Few colours that stand for all those in the picture: the widest box of them is halved until there are enough. */
function palette({ rgba }: Picture): number[][] {
  const seen: number[][] = [];
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] > 127) seen.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
  const spread = (box: number[][]) => [0, 1, 2].map((c) => {
    let [lo, hi] = [255, 0];
    for (const p of box) [lo, hi] = [Math.min(lo, p[c]), Math.max(hi, p[c])];
    return hi - lo;
  });
  const boxes = seen.length ? [seen] : [];
  while (boxes.length && boxes.length < COLOURS) {
    const of = boxes.map((b) => { const s = spread(b); return Math.max(...s) * Math.sqrt(b.length); });
    const k = of.indexOf(Math.max(...of));
    if (!of[k]) break;
    const s = spread(boxes[k]);
    const c = s.indexOf(Math.max(...s));
    const box = boxes[k].sort((a, b) => a[c] - b[c]);
    // Not through the middle of one colour, or a flat logo would come out in two shades of it.
    let cut = box.length >> 1;
    while (cut < box.length && box[cut][c] === box[cut - 1][c]) cut++;
    if (cut === box.length) for (cut = box.length >> 1; box[cut][c] === box[cut - 1][c];) cut--;
    boxes.splice(k, 1, box.slice(0, cut), box.slice(cut));
  }
  return boxes.map((b) => [0, 1, 2].map((c) => Math.round(b.reduce((n, p) => n + p[c], 0) / b.length)));
}
/** The picture as text, however long it comes out: the caller makes it smaller until it fits. */
export function packPicture(p: Picture): string {
  const { w, h, rgba } = p;
  const colours = palette(p);
  const px = Uint8Array.from({ length: w * h }, (_, i) => {
    const [r, g, b, a] = rgba.subarray(i * 4, i * 4 + 4);
    if (a < 128) return 0;
    let [best, near] = [0, Infinity];
    colours.forEach((c, k) => {
      const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2;
      if (d < near) [best, near] = [k + 1, d];
    });
    return best;
  });
  let text = two(w) + two(h) + Array.from({ length: COLOURS }, (_, k) => {
    const [r, g, b] = (colours[k] ?? [0, 0, 0]).map((v) => v >> 2);
    return ABC[r] + ABC[g] + ABC[b];
  }).join('');
  for (let i = 0; i < px.length;) {
    let [same, above] = [1, 0];
    while (i + same < px.length && same < 16 && px[i + same] === px[i]) same++;
    while (i >= w && i + above < px.length && above < 16 && px[i + above] === px[i + above - w]) above++;
    const run = RUNS.filter((n) => n <= Math.max(same, above)).length - 1;
    text += ABC[(above >= same ? ABOVE : px[i]) * 4 + run];
    i += RUNS[run];
  }
  return text;
}
/** And back; null if it is not a whole one. */
export function readPicture(text: string): Picture | null {
  if (!/^[\w-]+$/.test(text) || text.length <= HEAD) return null;
  const [w, h] = [at(text, 0) * 64 + at(text, 1), at(text, 2) * 64 + at(text, 3)];
  if (!w || !h || w > MOST || h > MOST) return null;
  const px = new Uint8Array(w * h);
  let i = 0;
  for (let k = HEAD; k < text.length; k++) {
    const code = at(text, k);
    const c = code >> 2;
    for (let n = RUNS[code & 3]; n; n--, i++) {
      if (i >= px.length || (c === ABOVE && i < w)) return null;
      px[i] = c === ABOVE ? px[i - w] : c;
    }
  }
  if (i !== px.length) return null;
  const rgba = new Uint8ClampedArray(px.length * 4);
  px.forEach((c, k) => { if (c) rgba.set([...[0, 1, 2].map((e) => (at(text, 1 + c * 3 + e) * 255) / 63), 255], k * 4); });
  return { w, h, rgba };
}
