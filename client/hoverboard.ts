import * as THREE from 'three';
import { HULLS } from '../shared/rig';
import type { BoatPaint } from './boatModel';
import { Solid, type V } from './solid';

// The water hoverboard, lordsayur's present to the players (client/billboards.ts): a board on four jets of
// water, ridden standing. Drawn at her real size, like the jet ski. Boat space: bow +z.

const [LONG, SLIM] = [8 * HULLS.hoverboard.shape.length, HULLS.hoverboard.shape.beam];
/** Top of the grip, where the feet go. */
const TOP = 0.13;
/** Where her rider's hips are: the root of a person made to sit is 8 cm below them. */
export const STANCE: V = [0, TOP + 0.7, -0.05];
/** Under her, where the jets come out. */
export const NOZZLES: V[] = [[0.2, -0.06, 0.62], [-0.2, -0.06, 0.62], [0.22, -0.06, -0.68], [-0.22, -0.06, -0.68]];

/** Her edge at t, 0 the tail and 1 the nose, `k` of the way out from the middle: half her width, height, station. */
function rim(t: number, k = 1): V {
  const s = 2 * t - 1;
  return [0.36 * (1 - Math.abs(s) ** 3.4) ** 0.5 * (s > 0 ? 1 - 0.12 * s : 1) * k, 0.17 * Math.max(0, Math.abs(s) - 0.55) ** 1.4, s * (LONG / 2 - 0.02)];
}
const N = 36;
/** Round the edge of her, `out` metres further and `up` higher. */
const round = (out: number, up: number): V[] => [1, -1].flatMap((e) => Array.from({ length: N + 1 }, (_, i): V => {
  const [x, y, z] = rim((e > 0 ? i : N - i) / N);
  return [e * (x + out), y + up, z];
}));

/** Her neon, in a line under the edge. */
export function underglow(lit: Solid, color: string): void {
  const line = round(0.012, 0.012);
  for (let i = 0; i < line.length - 1; i++) lit.bar(line[i], line[i + 1], 0.022, 0.026, color);
}

export function hoverboardHull(p: BoatPaint): THREE.Object3D {
  const s = new Solid();
  // Deck, sides and belly, in rings from the middle of the top round to the middle underneath.
  const skin: [k: number, y: number, color: string][] = [[0, 0.125, p.strake], [0.45, 0.125, p.strake], [0.9, 0.115, p.strake], [1, 0.075, p.band], [1, 0.035, p.band], [0.86, -0.02, p.bottom], [0, -0.05, p.bottom]];
  for (let i = 0; i < N; i++) for (let j = 0; j < skin.length - 1; j++) for (const e of [-1, 1]) {
    const at = (t: number, [k, y]: (typeof skin)[number]): V => { const [x, lift, z] = rim(t, k); return [e * x, y + lift, z]; };
    const [a, b, c, d] = [at(i / N, skin[j]), at((i + 1) / N, skin[j]), at((i + 1) / N, skin[j + 1]), at(i / N, skin[j + 1])];
    if (e > 0) s.quad(a, b, c, d, skin[j + 1][2], true);
    else s.quad(d, c, b, a, skin[j + 1][2], true);
  }
  s.tube(round(0.004, 0.075), Array(2 * N + 2).fill(0.013), p.stripe, 6);
  // Grip under each foot with a strap over it, and flashes at nose and tail.
  for (const z of [0.3, -0.38]) {
    s.pad([0, 0.128, z], [0.5, 0.012, 0.34], 0.005, p.seat);
    for (let k = -3; k <= 3; k++) s.box([0, 0.136, z + k * 0.045], [0.46, 0.005, 0.014], p.wood);
  }
  for (const [z, way] of [[0.72, 1], [-0.8, -1]]) for (const e of [-1, 1]) s.bar([0, 0.137 + 0.02 * way, z + 0.1 * way], [e * 0.17, 0.135, z - 0.04 * way], 0.05, 0.008, p.stripe);
  // The turbine's housing and its four nozzles, each with its jet: seen best when she leaps.
  s.pad([0, -0.06, -0.03], [0.34, 0.08, 1], 0.035, p.wood);
  for (const [x, y, z] of NOZZLES) {
    s.rod([x, y + 0.05, z], [x, y - 0.03, z], 0.085, 0.07, '#30343a', 14);
    s.rod([x, y - 0.028, z], [x, y - 0.3, z], 0.05, 0.075, '#dff3fa', 10);
    s.rod([x, y - 0.3, z], [x, y - 0.62, z], 0.075, 0.13, '#c5e6f1', 10);
  }
  const g = new THREE.Group();
  const m = s.mesh();
  m.geometry.scale(1 / SLIM, 1, 8 / LONG);
  g.add(m);
  g.name = 'BoatHull';
  return g;
}
