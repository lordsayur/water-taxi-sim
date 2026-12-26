// What a player draws with a finger (client/pad.ts), as text short enough to save and to send:
// strokes joined by dots, each its ink, its nib, then three characters a point. Pure.

/** The last one is no colour: it rubs out. */
export const INKS = ['#1d1a17', '#ffffff', '#c8302a', '#f08a1d', '#ffd23f', '#3f9a47', '#22a7c4', '#234f9e', '#7d3fb0', '#ec5aa0', '#8a5a34', '#9aa3ab', ''];
/** Widths of the line, as shares of the sheet's width. */
export const NIBS = [0.012, 0.028, 0.06, 0.12];
/** The sheet is this many times as wide as it is high. */
export const SHEET = 1.5;
/** Characters: some 1500 points. A look with one must fit in one message (server/multiplayer.ts). */
export const MAX_DRAWING = 4500;

export interface Stroke {
  ink: number;
  nib: number;
  /** Across and down the sheet, 0 to 1. */
  pts: [number, number][];
}
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const FINE = 511;

const packStroke = ({ ink, nib, pts }: Stroke): string => ABC[ink] + ABC[nib] + pts.map((p) => {
  const [x, y] = p.map((v) => Math.round(Math.min(1, Math.max(0, v)) * FINE));
  const n = x * 512 + y;
  return ABC[n >> 12] + ABC[(n >> 6) & 63] + ABC[n & 63];
}).join('');
export const packDrawing = (strokes: Stroke[]): string => strokes.filter((s) => s.pts.length).map(packStroke).join('.');

/** The strokes in a text; whatever is not one is left out. */
export function strokesOf(text: string): Stroke[] {
  return text.split('.').flatMap((s) => {
    const [ink, nib] = [ABC.indexOf(s[0]), ABC.indexOf(s[1])];
    if (!/^[\w-]{5,}$/.test(s) || s.length % 3 !== 2 || ink >= INKS.length || nib >= NIBS.length) return [];
    const pts: Stroke['pts'] = [];
    for (let i = 2; i < s.length; i += 3) {
      const n = ABC.indexOf(s[i]) * 4096 + ABC.indexOf(s[i + 1]) * 64 + ABC.indexOf(s[i + 2]);
      pts.push([(n >> 9) / FINE, (n & 511) / FINE]);
    }
    return [{ ink, nib, pts }];
  });
}
/** A drawing from storage or another player: only strokes, and no more than fit. */
export const readDrawing = (raw: unknown): string => (typeof raw === 'string' && raw.length <= MAX_DRAWING ? packDrawing(strokesOf(raw)) : '');
