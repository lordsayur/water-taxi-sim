// Shows in the night sky, by the clock on the player's device: drones over Kampong Ayer on New
// Year's Eve, fireworks at midnight. When they are on, and what the drones draw; client/shows.ts draws it.

export type ShowKind = 'fireworks' | 'drones';
/** How long either lasts, seconds. */
export const SHOW_FOR = 600;

/** The show that is on at `now` and the seconds since it began, or null. */
export function showAt(now: Date): { kind: ShowKind; at: number } | null {
  const y = now.getFullYear();
  for (const [kind, start] of [['drones', new Date(y, 11, 31, 21)], ['fireworks', new Date(y, 0, 1)]] as const) {
    const at = (now.getTime() - start.getTime()) / 1000;
    if (at >= 0 && at < SHOW_FOR) return { kind, at };
  }
  return null;
}
/** The year being welcomed: the next one, or in its first half this one. */
export const newYear = (now: Date): number => now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0);

export type Point = [number, number];
/** A line in lights: its colour and its corners, metres, from the middle of the foot of the picture. */
type Line = [color: string, ...points: Point[]];
export interface Figure { name: string; lines: Line[] }

const [BANANA, GOLD, WHITE, GREEN, AQUA, RED, WARM, PINK] = ['#ffe21a', '#ffb92e', '#eaf2ff', '#35e07a', '#2fb8ff', '#ff4238', '#ff8a3c', '#ff5fb0'];

// Corners as column and row; rows a and b are below the line.
const LETTERS: Record<string, string> = {
  O: '10 01 05 16 36 45 41 30 10', P: '00 06 36 45 44 33 03', Y: '06 23 46|23 20',
  a: '14 34 43 40 10 01 12 42', b: '06 00 30 41 43 34 04', e: '02 42 43 34 14 03 01 10 40', g: '40 10 01 03 14 44 4a 3b 0b', n: '00 04|03 14 34 43 40', r: '10 14|13 24 44',
  A: '00 04 26 44 40|02 42', B: '00 06 36 45 44 33 03|33 42 41 30 00', D: '00 06 26 44 42 20 00', E: '40 00 06 46|03 33', H: '00 06|40 46|03 43', I: '10 16',
  L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46', R: '00 06 36 45 44 33 03|23 40', S: '45 36 16 05 04 13 33 42 41 30 10 01', T: '06 46|26 20', U: '06 01 10 30 41 46',
  0: '10 01 05 16 36 45 41 30 10', 1: '15 26 20|10 30', 2: '05 16 36 45 44 00 40', 3: '05 16 36 45 44 33 42 41 30 10 01|33 13', 4: '30 36 02 42',
  5: '46 06 03 33 42 41 30 10 01', 6: '45 36 16 05 01 10 30 41 42 33 03', 7: '06 46 10', 8: '13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33', 9: '01 10 30 41 45 36 16 05 04 13 43',
};
/** Words `size` metres tall with their foot at `y`, across the middle. */
function words(text: string, y: number, size: number, color: string): Line[] {
  const k = size / 6;
  return [...text].flatMap((c, i) => (LETTERS[c] ?? '').split('|').filter(Boolean).map((l): Line => [color, ...l.split(' ').map((p): Point => [(Number(p[0]) + (i - (text.length - 1) / 2) * 5.7 - 2) * k, y + (p[1] === 'a' ? -1 : p[1] === 'b' ? -2 : Number(p[1])) * k])]));
}
const box = (color: string, x0: number, y0: number, x1: number, y1: number): Line => [color, [x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]];
const arc = (color: string, x: number, y: number, rx: number, ry: number, from = 0, to = Math.PI): Line => [color, ...Array.from({ length: 19 }, (_, i): Point => [x + rx * Math.cos(from + ((to - from) * i) / 18), y + ry * Math.sin(from + ((to - from) * i) / 18)])];
const mirror = (lines: Line[]): Line[] => lines.flatMap(([c, ...p]): Line[] => [[c, ...p], [c, ...p.map(([x, y]): Point => [-x, y])]]);
/** An onion dome with a finial. */
function dome(x: number, y: number, r: number, h: number, color = GOLD): Line[] {
  const side: Point[] = [[1, 0], [1.13, 0.18], [1.1, 0.38], [0.88, 0.6], [0.5, 0.79], [0.17, 0.91], [0, 1.02]];
  return [[color, ...side.map(([a, b]): Point => [x - a * r, y + b * h]), ...side.slice(0, -1).reverse().map(([a, b]): Point => [x + a * r, y + b * h]), [x - r, y]], [color, [x, y + 1.02 * h], [x, y + 1.3 * h]]];
}
function minaret(x: number, w: number, h: number, color = WHITE): Line[] {
  return [[color, [x - w, 0], [x - w, h]], [color, [x + w, 0], [x + w, h]], ...[0.55, 0.8, 1].map((k): Line => [GOLD, [x - w * 1.6, h * k], [x + w * 1.6, h * k]]), ...dome(x, h, w, w * 2.6)];
}
const waves = (y: number, half: number): Line => [AQUA, ...Array.from({ length: 41 }, (_, i): Point => [-half + (i * half) / 20, y + (i % 2 ? 1.1 : -1.1)])];
/** A house on stilts, its left wall at x. */
const house = (x: number, w: number, y: number, color: string): Line[] => [
  box(color, x, y, x + w, y + 12), [WARM, [x - 3, y + 12], [x + w * 0.5, y + 22], [x + w + 3, y + 12], [x - 3, y + 12]],
  box(GOLD, x + w * 0.16, y + 4, x + w * 0.36, y + 9), box(GOLD, x + w * 0.6, y, x + w * 0.82, y + 9), ...[0.03, 0.35, 0.67, 0.97].map((k): Line => [WHITE, [x + w * k, y], [x + w * k, 2]]),
];

/** What they draw, in order. */
export const figures = (year: number): Figure[] => [
  { name: 'Brunei Darussalam', lines: [...words('BRUNEI', 32, 17, GOLD), ...words('DARUSSALAM', 12, 9.4, WHITE), waves(3, 44)] },
  { name: 'Omar Ali Saifuddien Mosque', lines: [
    ...dome(-4, 33, 11, 19), box(WHITE, -17, 24, 9, 33), box(WHITE, -25, 8, 17, 24), ...[-20, -12, -4, 4, 12].map((x) => arc(GREEN, x, 14, 3, 6)), ...[-20, -12, -4, 4, 12].flatMap((x): Line[] => [[GREEN, [x - 3, 8], [x - 3, 14]], [GREEN, [x + 3, 8], [x + 3, 14]]]),
    ...dome(-22, 24, 3, 6), ...dome(14, 24, 3, 6), ...minaret(27, 3.4, 48), [WHITE, [-44, 8], [40, 8]], waves(3, 46), arc(GOLD, -36, 11, 9, 5, Math.PI, 2 * Math.PI), box(GOLD, -41, 11, -31, 18), ...dome(-36, 18, 4, 6),
  ] },
  { name: 'Kampong Ayer', lines: [...house(-43, 26, 13, GREEN), ...house(-9, 22, 13, PINK), ...house(21, 22, 13, AQUA), [WHITE, [-47, 13], [47, 13]], waves(2, 47),
    [GOLD, [-16, 6.5], [-11, 3.4], [10, 3.4], [17, 7.5], [-16, 6.5]], [RED, [-8, 11], [7, 11]], [WHITE, [-7, 6.6], [-7, 11]], [WHITE, [6, 7], [6, 11]]] },
  { name: 'Raja Isteri Pengiran Anak Hajah Saleha Bridge', lines: [
    [WHITE, [-4.5, 0], [-3.4, 42], [0, 58], [3.4, 42], [4.500, 0]], arc(GOLD, 0, 42, 3.4, 5), ...dome(0, 58, 2, 5), [GOLD, [-48, 14], [0, 17], [48, 14]], [GOLD, [-48, 11.5], [0, 14.5], [48, 11.5]],
    ...mirror([10, 18, 26, 34, 42].map((x, i): Line => [AQUA, [2.6, 34 + i * 4.4], [x, 17 - x / 16]])), waves(2, 47),
  ] },
  { name: "Jame' Asr Hassanil Bolkiah Mosque", lines: [
    ...dome(0, 26, 11, 17), box(WHITE, -14, 20, 14, 26), box(WHITE, -31, 4, 31, 20), ...mirror([...dome(19, 20, 5, 9), ...dome(28, 20, 2.6, 6), ...minaret(38, 2.6, 46)]),
    ...[-24, -12, 0, 12, 24].flatMap((x): Line[] => [arc(AQUA, x, 11, 4, 5), [AQUA, [x - 4, 4], [x - 4, 11]], [AQUA, [x + 4, 4], [x + 4, 11]]]), [GREEN, [-46, 3], [46, 3]],
  ] },
  { name: 'Istana Nurul Iman', lines: [
    ...mirror([
      [WARM, [4, 34], [14, 23], [30, 17.5], [47, 18.5]], [WARM, [47, 18.5], [30, 14.500], [8, 14.5]], [WHITE, [12, 6], [12, 14.5]], [WHITE, [20, 6], [20, 14.5]], [WHITE, [28, 6], [28, 14.5]], [WHITE, [36, 6], [36, 15.5]],
    ]), [WARM, [-4, 34], [4, 34]], [WHITE, [-5, 6], [-5, 14.5], [0, 20], [5, 14.5], [5, 6]], ...dome(-24, 24, 6.500, 13), ...dome(24, 24, 6.5, 13), [GREEN, [-47, 6], [47, 6]], waves(1.5, 40),
  ] },
  { name: 'Billionth Barrel Monument, Seria', lines: [
    ...[-24, -8, 8, 24].map((x, i) => arc([GOLD, WHITE, WHITE, GOLD][i], x, 4, 20, 46)), arc(RED, 0, 50, 7, 7, 0, 2 * Math.PI), arc(GOLD, 0, 51.500, 4, 4, Math.PI, 2 * Math.PI), [GOLD, [0, 46], [0, 55]], [GREEN, [-46, 3], [46, 3]],
  ] },
  { name: `Selamat Tahun Baru ${year}`, lines: [...words('SELAMAT', 50, 9, GREEN), ...words('TAHUN BARU', 36, 9, WHITE), ...words(String(year), 6, 24, GOLD)] },
  // A joke: nobody's sponsor. "Berangan" is to daydream, and a banana, so it is one asleep. Keep it unlike any real company's logo.
  { name: 'Sponsored by berangan 😴', lines: [
    ...words('SPONSORED BY', 57, 7.5, WHITE), ...words('berangan', 11, 12.6, BANANA),
    [BANANA, [-21, 49], [-19, 50], [-17, 45], ...arc('', 0, 48, 17, 9, 1.12 * Math.PI, 1.88 * Math.PI).slice(1) as Point[], [17, 46], [20, 49], [21, 46], ...(arc('', 0, 45, 20, 17, 1.94 * Math.PI, 1.06 * Math.PI).slice(1) as Point[]), [-21, 49]],
    arc(WHITE, -5, 35.5, 2.2, 1.6, Math.PI, 2 * Math.PI), arc(WHITE, 5, 35.5, 2.2, 1.6, Math.PI, 2 * Math.PI), arc(WHITE, 0, 32.6, 2, 1.2, Math.PI, 2 * Math.PI),
    ...[[25, 38, 4], [31, 43, 5], [38, 48.500, 6]].map(([x, y, s]): Line => [AQUA, [x, y + s], [x + s, y + s], [x, y], [x + s, y]]),
  ] },
];

/** `n` drones spread evenly along a picture's lines, left to right, so that from one picture to the next none has far to go. */
export function dots({ lines }: Figure, n: number): { x: number; y: number; color: string }[] {
  const runs = lines.flatMap(([color, ...p]) => p.slice(1).map((b, i) => ({ color, a: p[i], b, long: Math.hypot(b[0] - p[i][0], b[1] - p[i][1]) })));
  const gap = runs.reduce((s, r) => s + r.long, 0) / n;
  const out: { x: number; y: number; color: string }[] = [];
  let along = gap / 2;
  for (const { color, a, b, long } of runs) {
    for (; along < long && out.length < n; along += gap) out.push({ x: a[0] + ((b[0] - a[0]) * along) / long, y: a[1] + ((b[1] - a[1]) * along) / long, color });
    along -= long;
  }
  while (out.length < n) out.push({ ...out[out.length - 1] }); // a rounding error's worth
  return out.sort((p, q) => p.x - q.x);
}

/** Seconds on the ground before each round, for each picture, and of that on the way to it. Three rounds and a landing fill the show. */
export const [GROUND, PICTURE, FLIGHT] = [6, 64 / 3, 5];
/** Which picture at `at` seconds, -1 on the ground, and the seconds since they set off for it. */
export function pictureAt(at: number, count: number): { i: number; since: number } {
  const s = at % (GROUND + PICTURE * count);
  return s < GROUND ? { i: -1, since: s } : { i: Math.floor((s - GROUND) / PICTURE), since: (s - GROUND) % PICTURE };
}
