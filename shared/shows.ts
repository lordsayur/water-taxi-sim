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

/** Across, up, and towards whoever watches; metres. */
export type Point = [x: number, y: number, z?: number];
/** A line in lights: its colour and its corners, from the middle of the foot of the picture. */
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
/** Words `size` metres tall with their foot at `y`, across the middle, bent round as on a drum that stands `z` metres forward. */
function words(text: string, y: number, size: number, color: string, z = 0): Line[] {
  const k = size / 6;
  return [...text].flatMap((c, i) => (LETTERS[c] ?? '').split('|').filter(Boolean).map((l): Line => [color, ...l.split(' ').map((p): Point => {
    const x = (Number(p[0]) + (i - (text.length - 1) / 2) * 5.7 - 2) * k;
    return [x, y + (p[1] === 'a' ? -1 : p[1] === 'b' ? -2 : Number(p[1])) * k, z + 6 - (x * x) / 190];
  })]));
}
/** A line moved to stand `z` metres forward. */
const at = (z: number, [c, ...p]: Line): Line => [c, ...p.map(([x, y, was = 0]): Point => [x, y, was + z])];
/** The same on both sides, `z` metres out. */
const pair = (z: number, l: Line): Line[] => [at(z, l), at(-z, l)];
/** A flat ring on the level: round the edge of a floor. */
const floor = (color: string, half: number, y: number, z: number): Line => [color, [-half, y, z], [half, y, z], [half, y, -z], [-half, y, -z], [-half, y, z]];
/** A block, `deep` metres from its front to its back. */
const box = (color: string, x0: number, y0: number, x1: number, y1: number, deep = 0): Line[] => {
  const face: Line = [color, [x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]];
  if (!deep) return [face];
  return [...pair(deep / 2, face), ...([[x0, y0], [x0, y1], [x1, y1], [x1, y0]] as const).map(([x, y]): Line => [color, [x, y, deep / 2], [x, y, -deep / 2]])];
};
const arc = (color: string, x: number, y: number, rx: number, ry: number, from = 0, to = Math.PI): Line => [color, ...Array.from({ length: 19 }, (_, i): Point => [x + rx * Math.cos(from + ((to - from) * i) / 18), y + ry * Math.sin(from + ((to - from) * i) / 18)])];
const mirror = (lines: Line[]): Line[] => lines.flatMap(([c, ...p]): Line[] => [[c, ...p], [c, ...p.map(([x, y, z]): Point => [-x, y, z])]]);
/** An onion dome with a finial: ribs all round it, and a ring at its foot. */
function dome(x: number, y: number, r: number, h: number, color = GOLD, z = 0): Line[] {
  const side: Point[] = [[1, 0], [1.13, 0.18], [1.1, 0.38], [0.88, 0.6], [0.5, 0.79], [0.17, 0.91], [0, 1.02]];
  const ribs = r > 8 ? 4 : 2;
  const round = (a: number, out: number, up: number): Point => [x + Math.cos(a) * out * r, y + up * h, z + Math.sin(a) * out * r];
  return [
    ...Array.from({ length: ribs }, (_, i): Line => {
      const a = (i * Math.PI) / ribs;
      return [color, ...side.map(([o, u]) => round(a, -o, u)), ...side.slice(0, -1).reverse().map(([o, u]) => round(a, o, u))];
    }),
    [color, ...Array.from({ length: 13 }, (_, i) => round((i * Math.PI) / 6, 1, 0))], [color, [x, y + 1.02 * h, z], [x, y + 1.3 * h, z]],
  ];
}
function minaret(x: number, w: number, h: number, color = WHITE, z = 0): Line[] {
  const ring = (k: number, out: number): Line => [GOLD, [x - out, h * k, z + out], [x + out, h * k, z + out], [x + out, h * k, z - out], [x - out, h * k, z - out], [x - out, h * k, z + out]];
  return [...[-w, w].flatMap((a) => [-w, w].map((b): Line => [color, [x + a, 0, z + b], [x + a, h, z + b]])), ...[0.55, 0.8, 1].map((k) => ring(k, w * 1.6)), ...dome(x, h, w, w * 2.6, GOLD, z)];
}
/** Three rows of them, one behind the other. */
const waves = (y: number, half: number): Line[] => [-16, 0, 16].map((z, k): Line => [AQUA, ...Array.from({ length: 41 }, (_, i): Point => [-half + (i * half) / 20, y + ((i + k) % 2 ? 1.1 : -1.1), z])]);
/** A house on stilts, its left wall at x. */
const house = (x: number, w: number, y: number, color: string): Line[] => {
  const gable: Line = [WARM, [x - 3, y + 12], [x + w * 0.5, y + 22], [x + w + 3, y + 12], [x - 3, y + 12]];
  return [
    ...box(color, x, y, x + w, y + 12, 14), ...pair(8, gable), ...[[x - 3, y + 12], [x + w * 0.5, y + 22], [x + w + 3, y + 12]].map(([a, b]): Line => [WARM, [a, b, 8], [a, b, -8]]),
    ...[...box(GOLD, x + w * 0.16, y + 4, x + w * 0.36, y + 9), ...box(GOLD, x + w * 0.6, y, x + w * 0.82, y + 9)].map((l) => at(7, l)), ...[0.03, 0.35, 0.67, 0.97].flatMap((k) => pair(6, [WHITE, [x + w * k, y], [x + w * k, 2]])),
  ];
};

/** What they draw, in order. */
export const figures = (year: number): Figure[] => [
  { name: 'Brunei Darussalam', lines: [...words('BRUNEI', 32, 17, GOLD, 6), ...words('DARUSSALAM', 12, 9.4, WHITE), ...waves(3, 44)] },
  { name: 'Omar Ali Saifuddien Mosque', lines: [
    ...dome(-4, 33, 11, 19), ...box(WHITE, -17, 24, 9, 33, 24), ...box(WHITE, -25, 8, 17, 24, 32), ...[-20, -12, -4, 4, 12].flatMap((x): Line[] => [arc(GREEN, x, 14, 3, 6), [GREEN, [x - 3, 8], [x - 3, 14]], [GREEN, [x + 3, 8], [x + 3, 14]]]).map((l) => at(16, l)),
    ...[13, -13].flatMap((z) => [...dome(-22, 24, 3, 6, GOLD, z), ...dome(14, 24, 3, 6, GOLD, z)]), ...minaret(27, 3.4, 48, WHITE, 8), floor(WHITE, 44, 8, 19), ...waves(3, 46),
    ...pair(4, arc(GOLD, -36, 11, 9, 5, Math.PI, 2 * Math.PI)), ...box(GOLD, -41, 11, -31, 18, 7), ...dome(-36, 18, 4, 6), // the stone boat in its lagoon
  ] },
  { name: 'Kampong Ayer', lines: [...house(-43, 26, 13, GREEN), ...house(-9, 22, 13, PINK).map((l) => at(-9, l)), ...house(21, 22, 13, AQUA), floor(WHITE, 47, 13, 9), ...waves(2, 47),
    ...[1, -1].map((e): Line => [GOLD, [-16, 6.5, 19], [-10, 5.5, 19 + e * 3], [10, 5.5, 19 + e * 3], [17, 7.5, 19]]), [GOLD, [-16, 6.5, 19], [-11, 3, 19], [10, 3, 19], [17, 7.5, 19]],
    ...[16.5, 21.5].map((z): Line => [RED, [-7, 6, z], [-7, 11, z], [6, 11, z], [6, 6, z]]), ...[-7, 6].map((x): Line => [RED, [x, 11, 16.5], [x, 11, 21.5]])] },
  { name: 'Raja Isteri Pengiran Anak Hajah Saleha Bridge', lines: [
    ...pair(3, [WHITE, [-4.5, 0], [-3.4, 42], [0, 58], [3.4, 42], [4.5, 0]]), arc(GOLD, 0, 42, 3.4, 5), ...dome(0, 58, 2, 5), ...pair(8, [GOLD, [-48, 14], [0, 17], [48, 14]]), ...pair(8, [GOLD, [-48, 11.5], [0, 14.5], [48, 11.5]]),
    ...mirror([10, 18, 26, 34, 42].flatMap((x, i): Line[] => [8, -8].map((z): Line => [AQUA, [2.6, 34 + i * 4.4, 0], [x, 17 - x / 16, z]]))), ...waves(2, 47),
  ] },
  { name: "Jame' Asr Hassanil Bolkiah Mosque", lines: [
    ...dome(0, 26, 11, 17), ...box(WHITE, -14, 20, 14, 26, 26), ...box(WHITE, -31, 4, 31, 20, 34), ...mirror([...[10, -10].flatMap((z) => [...dome(20, 20, 5, 9, GOLD, z), ...minaret(38, 2.6, 46, WHITE, z * 1.7)])]),
    ...[-24, -12, 0, 12, 24].flatMap((x): Line[] => [arc(AQUA, x, 11, 4, 5), [AQUA, [x - 4, 4], [x - 4, 11]], [AQUA, [x + 4, 4], [x + 4, 11]]]).map((l) => at(17, l)), floor(GREEN, 46, 3, 22),
  ] },
  { name: 'Istana Nurul Iman', lines: [
    // Its long roofs, swept up at the ends, over rows of columns.
    ...mirror([[WARM, [4, 34], [14, 23], [30, 17.5], [47, 18.5]] as Line, [WARM, [47, 18.5], [30, 14.5], [8, 14.5]] as Line, ...[12, 20, 28, 36].map((x): Line => [WHITE, [x, 6], [x, x > 30 ? 15.5 : 14.5]])]).flatMap((l) => pair(11, l)),
    ...[[-47, 18.5], [-4, 34], [4, 34], [47, 18.5]].map(([x, y]): Line => [WARM, [x, y, 11], [x, y, -11]]), ...pair(11, [WARM, [-4, 34], [4, 34]]), at(14, [WHITE, [-5, 6], [-5, 14.5], [0, 20], [5, 14.5], [5, 6]]),
    ...dome(-24, 24, 6.5, 13), ...dome(24, 24, 6.5, 13), floor(GREEN, 47, 6, 16), ...waves(1.5, 40),
  ] },
  { name: 'Billionth Barrel Monument, Seria', lines: [
    ...[-24, -8, 8, 24].flatMap((x, i) => pair(i % 3 ? 12 : 5, arc([GOLD, WHITE, WHITE, GOLD][i], x, 4, 20, 46))), arc(RED, 0, 50, 7, 7, 0, 2 * Math.PI), [RED, ...Array.from({ length: 19 }, (_, i): Point => [0, 50 + 7 * Math.sin((i * Math.PI) / 9), 7 * Math.cos((i * Math.PI) / 9)])],
    arc(GOLD, 0, 51.5, 4, 4, Math.PI, 2 * Math.PI), [GOLD, [0, 46], [0, 55]], floor(GREEN, 46, 3, 18),
  ] },
  { name: `Selamat Tahun Baru ${year}`, lines: [...words('SELAMAT', 50, 9, GREEN, -8), ...words('TAHUN BARU', 36, 9, WHITE, -3), ...words(String(year), 6, 24, GOLD, 8)] },
  // A joke: nobody's sponsor. "Berangan" is to daydream, and a banana, so it is one asleep. Keep it unlike any real company's logo.
  { name: 'Sponsored by berangan 😴', lines: [
    ...words('SPONSORED BY', 57, 7.5, WHITE), ...words('berangan', 11, 12.6, BANANA, 4),
    [BANANA, [-21, 49], [-19, 50], [-17, 45], ...arc('', 0, 48, 17, 9, 1.12 * Math.PI, 1.88 * Math.PI).slice(1) as Point[], [17, 46], [20, 49], [21, 46], ...(arc('', 0, 45, 20, 17, 1.94 * Math.PI, 1.06 * Math.PI).slice(1) as Point[]), [-21, 49]],
    // The ridges of its peel, before and behind.
    ...[6, -6].map((z): Line => [BANANA, [-19, 49], ...(arc('', 0, 46, 18, 13, 1.08 * Math.PI, 1.92 * Math.PI).slice(1) as Point[]).map(([x, y]): Point => [x, y, z * Math.sqrt(Math.max(0, 1 - (x / 19) ** 2))]), [19, 48]]),
    ...[arc(WHITE, -5, 35.5, 2.2, 1.6, Math.PI, 2 * Math.PI), arc(WHITE, 5, 35.5, 2.2, 1.6, Math.PI, 2 * Math.PI), arc(WHITE, 0, 31.6, 2, 1.2, Math.PI, 2 * Math.PI)].map((l) => at(6, l)),
    ...[[25, 38, 4], [31, 43, 5], [38, 48.5, 6]].map(([x, y, k], i): Line => at(i * 6, [AQUA, [x, y + k], [x + k, y + k], [x, y], [x + k, y]])),
  ] },
];

/** `n` drones spread evenly along a picture's lines, left to right, so that from one picture to the next none has far to go. */
export function dots({ lines }: Figure, n: number): { x: number; y: number; z: number; color: string }[] {
  const runs = lines.flatMap(([color, ...p]) => p.slice(1).map((b, i) => ({ color, a: p[i], b, long: Math.hypot(b[0] - p[i][0], b[1] - p[i][1], (b[2] ?? 0) - (p[i][2] ?? 0)) })));
  const gap = runs.reduce((s, r) => s + r.long, 0) / n;
  const out: { x: number; y: number; z: number; color: string }[] = [];
  let along = gap / 2;
  for (const { color, a, b, long } of runs) {
    const [az, bz] = [a[2] ?? 0, b[2] ?? 0];
    for (; along < long && out.length < n; along += gap) out.push({ x: a[0] + ((b[0] - a[0]) * along) / long, y: a[1] + ((b[1] - a[1]) * along) / long, z: az + ((bz - az) * along) / long, color });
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
