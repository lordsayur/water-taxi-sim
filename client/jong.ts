import * as THREE from 'three';
import { JONG } from '../shared/islands';
import { WIND } from '../shared/waves';
import { Cloth, type Blown } from './cloth';
import { buildPerson } from './people';
import { Solid, baked, farIndex, place, reindexed, type V } from './solid';
import { aboardShip, lightAtNight } from './weather';

// A jong, the great trading ship of the islands, as she might have carried Sultan Bolkiah, Nakhoda Ragam,
// round Borneo about 1500: a teak hull in several skins of planking, sharp at both ends, held by wooden pegs; four masts
// with slanting tanja sails of woven matting and a small one on the bowsprit; a rudder on each quarter; a square
// cabin hung over the stern, a square platform over the bow, and arched matting houses between.
// ponytail: from written descriptions, no drawing of his ship is known; upgrade path is a wreck survey's lines.

const { length: L, beam: B } = JONG;
const [TEAK, DARK, GOLD, RED, YELLOW, ROPE] = ['#7d5432', '#3b2617', '#d3a02c', '#8f241c', '#e8b91f', '#a8905e'];
/** Her planking goes this far down, so that no roll or pitch lifts its edge out. */
const KEEL = -3;
/** Which way the wind blows, in her axes. */
const [LEE, AHEAD] = [WIND.x * Math.cos(JONG.yaw) - WIND.z * Math.sin(JONG.yaw), WIND.x * Math.sin(JONG.yaw) + WIND.z * Math.cos(JONG.yaw)];
const noise = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const tone = (color: string, n: number, by = 0.28) => new THREE.Color(color).multiplyScalar(1 - by / 2 + by * noise(n));
const flip = ([x, y, z]: V): V => [-x, y, z];

/** Height of the rail at t = 0 (stern) .. 1 (bow): she sweeps up at both ends. */
const rail = (t: number) => 5.6 + (t < 0.5 ? 5.2 : 4.4) * Math.abs(2 * t - 1) ** 2.7;
const zOf = (t: number) => (t - 0.5) * L;
/** Her side at station t and height y. */
function side(t: number, y: number): V {
  const k = THREE.MathUtils.clamp((y - KEEL) / (rail(t) - KEEL), 0, 1);
  const ends = Math.abs(2 * t - 1);
  const plan = Math.max(0.02, 1 - ends ** (2.1 + 1.3 * k)) ** 0.72;
  const rake = Math.sign(2 * t - 1) * ends ** 8 * k * 4.2; // stem and sternpost lean out
  return [Math.max(0.3, (B / 2) * plan * (0.8 + 0.2 * Math.sin((k * Math.PI) / 2))), y, zOf(t) * 0.97 + rake];
}

function hull(s: Solid): void {
  const [N, ROWS] = [56, 17];
  for (let i = 0; i < N; i++) {
    const [a, b] = [i / N, (i + 1) / N];
    for (let j = 0; j < ROWS; j++) {
      const lap = 0.07 * (1 - (j % 2)); // skin over skin: every other strake stands proud
      const y = (t: number, k: number) => KEEL + (rail(t) - KEEL) * (k / ROWS);
      const p = (t: number, k: number): V => { const q = side(t, y(t, k)); return [q[0] + lap, q[1], q[2]]; };
      const painted = j === ROWS - 1 ? RED : j === ROWS - 2 ? DARK : '';
      const color = painted ? tone(painted, i, 0.12) : tone(TEAK, Math.floor(i / 3 + j * 0.5) + j * 17);
      for (const f of [(v: V) => v, flip]) {
        s.quad(f(p(a, j)), f(p(b, j)), f(p(b, j + 1)), f(p(a, j + 1)), color, true);
        if (lap) for (const k of [j, j + 1]) s.quad(f(p(a, k)), f(p(b, k)), f(side(b, y(b, k))), f(side(a, y(a, k))), DARK, true); // both edges, or daylight shows
        if (painted === RED && i % 2 && i > 2 && i < N - 3) { // carved lozenges, gilded
          const at = (t: number, k: number): V => { const q = side(t, y(t, j + k)); return [q[0] + 0.12, q[1], q[2]]; };
          const m = (a + b) / 2;
          s.quad(f(at(a, 0.5)), f(at(m, 0.12)), f(at(b, 0.5)), f(at(m, 0.88)), GOLD, true);
        }
      }
    }
    // The rail, two heavy wales, and the deck.
    for (const f of [(v: V) => v, flip]) {
      s.bar(f(side(a, rail(a))), f(side(b, rail(b))), 0.5, 0.28, '#5d3b22');
      for (const k of [0.42, 0.66]) s.bar(f(side(a, rail(a) * k)), f(side(b, rail(b) * k)), 0.34, 0.3, DARK);
    }
    const [c, d] = [side(a, rail(a) - 1.15), side(b, rail(b) - 1.15)];
    s.quad(c, d, flip(d), flip(c), tone('#a47a4c', i, 0.2), true);
    // Beam ends through the planking, and gunports of the day: pegs, not nails.
    if (i % 3 === 0 && i > 3 && i < N - 3) for (const f of [(v: V) => v, flip]) {
      const [x, y, z] = side(a, rail(a) * 0.54);
      s.box(f([x + 0.12, y, z]), [0.5, 0.42, 0.42], '#4a2f1c');
    }
  }
  for (const [t, up] of [[0, 1.4], [1, 2.2]] as const) { // stem and sternpost
    const path = Array.from({ length: 8 }, (_, i): V => { const y = KEEL + ((rail(t) - KEEL + up) * i) / 7; const [, , z] = side(t, Math.min(y, rail(t))); return [0, y, z + (t ? 0.2 : -0.2)]; });
    s.tube(path, path.map(() => [0.5, 0.55] as [number, number]), DARK, 8);
    // The head of it carved into a scroll, curling inboard, and gilded.
    const [e, [, py, pz]] = [t ? -1 : 1, path[7]];
    const curl = Array.from({ length: 16 }, (_, i): V => { const [a, r] = [i * 0.52, 1.25 - i * 0.075]; return [0, py - 0.2 + Math.sin(a) * r, pz + e * (1.25 - Math.cos(a) * r)]; });
    s.tube(curl, curl.map((_, i) => [0.3 - i * 0.013, 0.28 - i * 0.013] as [number, number]), GOLD, 9);
  }
}

/** An arched house of split bamboo and matting. */
function house(s: Solid, thatch: Solid, lamp: Solid, z0: number, z1: number, w: number, y: number, wall: number): void {
  s.box([0, y + wall / 2, (z0 + z1) / 2], [w, wall, z1 - z0], '#8d6a41');
  for (let z = z0 + 0.6; z < z1; z += 1.2) for (const e of [-1, 1]) s.box([e * (w / 2 + 0.03), y + wall / 2, z], [0.08, wall, 0.12], DARK);
  for (let z = z0 + 1.8; z < z1 - 1; z += 3.6) for (const e of [-1, 1]) lamp.box([e * (w / 2 + 0.03), y + wall * 0.6, z], [0.06, 0.7, 0.8], '#3a2a1c');
  const M = 9;
  const at = (i: number, z: number): V => { const a = (i / M) * Math.PI; return [Math.cos(a) * (w / 2 + 0.5), y + wall + Math.sin(a) * w * 0.3 - 0.1, z]; };
  const n = Math.round((z1 - z0 + 1.4) / 1.1);
  for (let j = 0; j < n; j++) {
    const [p, q] = [j, j + 1].map((k) => z0 - 0.7 + ((z1 - z0 + 1.4) * k) / n);
    for (let i = 0; i < M; i++) thatch.quad(at(i, p), at(i, q), at(i + 1, q), at(i + 1, p), tone('#b99a62', i * 13 + j * 7, 0.22), true);
    s.tube(Array.from({ length: M + 1 }, (_, i) => at(i, p)), Array(M + 1).fill(0.07), '#6d4e2c', 5);
  }
  for (const z of [z0 - 0.7, z1 + 0.7]) for (let i = 1; i < M - 1; i++) s.quad(at(0, z), at(i, z), at(i + 1, z), at(0, z), '#8d6a41', true);
}

/** A strip of cloth streaming from `at` to leeward, `long` by `deep`, narrowing to `tail` of its depth. */
function stream(flags: Cloth, [x, y, z]: V, long: number, deep: number, tail: number): void {
  const M = Math.round(long * 2.5);
  flags.sheet(M, 2, (i, j): Blown => {
    const k = i / M;
    const f = k * long;
    return { at: [x + LEE * f, y - 0.16 * f * k - (j / 2) * deep * (1 - k * (1 - tail)) - k * (1 - tail) * deep * 0.3, z + AHEAD * f], sway: [AHEAD * k ** 0.7, 0.12 * k, -LEE * k ** 0.7], phase: f * RIPPLE };
  }, (i) => tone(YELLOW, i, 0.08));
}
/** Radians of ripple along each metre of a streamer. */
const RIPPLE = 1.5;

/** A mast with its tanja sail: a slanting oblong of matting between two yards, braced square to the wind but for `turn`. */
function mast(s: Solid, sails: Cloth, flags: Cloth, z: number, foot: number, h: number, w: number, turn: number): void {
  s.rod([0, foot, z], [0, foot + h, z - 0.8], 0.42, 0.2, '#6b4526', 12);
  for (const y of [0.3, 0.55, 0.8]) s.rod([0, foot + h * y, z - 0.8 * y], [0, foot + h * y + 0.35, z - 0.8 * y], 0.44 - 0.2 * y, 0.44 - 0.2 * y, ROPE, 12);
  const [drop, tilt] = [w * 0.7, 0.42];
  const face = Math.atan2(-AHEAD, LEE) + turn;
  const [st, ct, sy, cy] = [Math.sin(tilt), Math.cos(tilt), Math.sin(face), Math.cos(face)];
  // Nine mats one under another, each pair sewn over a batten: a narrow dark row.
  const M = 18;
  const rows = Array.from({ length: 9 }, (_, j) => [j / 9 + (j ? 0.007 : 0), (j + 0.5) / 9, (j + 1) / 9 - (j < 8 ? 0.007 : 0)]).flat().concat(1);
  const N = rows.length - 1;
  const at = (i: number, v: number, out = 0): Blown => {
    const [a, u] = [i / M, (i / M - 0.62) * w];
    const fore = u * ct + v * drop * st; // its forward end hangs low
    const full = Math.sin(Math.PI * v ** 0.85) * (0.4 + 0.6 * Math.sin(a * Math.PI)); // held by the yards, loose down the sides
    const belly = w * 0.13 * full + 0.5 + out;
    return { at: [fore * sy + belly * cy, foot + h - 1.6 - u * st - v * drop * ct, z - 0.7 + fore * cy - belly * sy], sway: [cy * full, 0, -sy * full], phase: v * drop * 0.8 + a * 2 };
  };
  sails.sheet(M, N, (i, j) => at(i, rows[j]), (i, j) => (j % 3 === 2 ? '#6d4e2c' : tone(Math.floor(j / 3) % 3 === 2 ? '#a8492c' : '#cba768', i * 3 + Math.floor(j / 3) * 31 + Math.round(z), 0.16)));
  for (const v of [0, 1]) s.tube(Array.from({ length: M + 1 }, (_, i) => at(i, v, 0.05).at), Array.from({ length: M + 1 }, (_, i) => 0.22 - 0.1 * Math.abs((2 * i) / M - 1)), '#7a5a32', 7);
  // Shrouds with ratlines, abaft the sail; braces from the yards' ends, and the forestay.
  const top: V = [0, foot + h - 0.4, z - 0.8];
  const reach = Math.min(1, h / 19);
  for (const e of [-1, 1]) {
    const feet = [-1.2, -4.4].map((d): V => [e * (B / 2 - 0.9) * reach, foot + 0.9 * reach, z + d * reach]);
    for (const f of feet) s.rod(top, f, 0.055, 0.055, ROPE, 4);
    const up = (f: V, k: number) => f.map((c, i) => c + (top[i] - c) * k) as V;
    for (let k = 0.04; k < 0.86; k += 0.75 / h) s.rod(up(feet[0], k), up(feet[1], k), 0.028, 0.028, ROPE, 3);
    const end = at(e < 0 ? 0 : M, 1).at;
    s.rod(end, [Math.sign(end[0]) * (B / 2 - 1.4) * reach, foot + 0.6 * reach, z - 6 * reach], 0.04, 0.04, ROPE, 4);
  }
  // Long royal-yellow streamers.
  s.rod([0, foot + h - 0.2, z - 0.8], [0, foot + h + 1, z - 0.8], 0.06, 0.04, GOLD, 6);
  stream(flags, [0, foot + h + 0.95, z - 0.8], 7.5 * reach, 0.85, 0.25);
}

/** Puts her in the scene; whoever draws the frame lays her on the water (`lay` in client/river.ts). */
export function addJong(scene: THREE.Scene): THREE.Group {
  const [s, thatch, lamp, sails, flags] = [new Solid(), new Solid(), new Solid(), new Cloth(), new Cloth()];
  hull(s);
  const deck = (t: number) => rail(t) - 1.15;
  // Amidships two matting houses, the hold's hatch between them, jars and bales on deck.
  house(s, thatch, lamp, -14, -4, 8, deck(0.4), 2.1);
  house(s, thatch, lamp, 4.5, 14, 7.4, deck(0.63), 2);
  s.box([0, deck(0.5) + 0.3, 0.2], [4.4, 0.6, 4], '#5d3b22');
  for (let i = 0; i < 26; i++) {
    const [x, z] = [(i % 2 ? 1 : -1) * (5.6 + noise(i) * 1.1), -12 + i * 1.05];
    const y = deck(z / L + 0.5) - 0.1;
    if (i % 3) s.lathe([x, y, z], [[0.22, 0], [0.42, 0.35], [0.46, 0.62], [0.24, 0.95], [0.28, 1.05]], i % 2 ? '#5a3a26' : '#7f8a63', 10); // martavans
    else s.pad([x, y + 0.45, z], [1, 0.9, 1], 0.12, '#c7ad78');
  }
  // The captain's cabin, square and overhanging the stern, under a roof with crossed horns.
  const [cz, cy] = [-L / 2 + 5.5, deck(0.07) + 0.6];
  for (const [y, w, d, h] of [[cy, 8.4, 11, 3.2], [cy + 3.5, 7, 8.4, 2.6]]) {
    s.box([0, y - 0.15, cz], [w + 1.3, 0.3, d + 1.3], '#5d3b22');
    s.box([0, y + h / 2, cz], [w, h, d], '#84542f');
    for (const e of [-1, 1]) {
      for (let z = -d / 2 + 1; z < d / 2 - 0.4; z += 1.7) {
        lamp.box([e * (w / 2 + 0.03), y + h * 0.56, cz + z], [0.08, 1.2, 0.9], '#3a2a1c');
        s.box([e * (w / 2 + 0.05), y + h * 0.56 - 0.72, cz + z], [0.12, 0.14, 1.1], GOLD);
      }
      for (let x = -w / 2 + 1; x < w / 2; x += 1.6) lamp.box([x, y + h * 0.56, cz + e * (d / 2 + 0.03)], [0.8, 1.2, 0.08], '#3a2a1c');
      // A gallery round it.
      s.bar([e * (w / 2 + 0.6), y + 0.85, cz - d / 2 - 0.6], [e * (w / 2 + 0.6), y + 0.85, cz + d / 2 + 0.6], 0.12, 0.12, RED);
      s.bar([-w / 2 - 0.6, y + 0.85, cz + e * (d / 2 + 0.6)], [w / 2 + 0.6, y + 0.85, cz + e * (d / 2 + 0.6)], 0.12, 0.12, RED);
      for (let z = -d / 2 - 0.6; z < d / 2 + 0.7; z += 0.94) s.rod([e * (w / 2 + 0.6), y, cz + z], [e * (w / 2 + 0.6), y + 0.85, cz + z], 0.05, 0.05, GOLD, 5);
    }
  }
  const [ry, rw, rd] = [cy + 6.1, 4.7, 5.6];
  for (const e of [-1, 1]) {
    for (let j = 0; j < 5; j++) { // thatch, course over course, curling up at the eaves
      const [a, b] = [j, j + 1].map((k): [number, number] => [e * rw * (1 - k / 5), ry + 3.4 * (k / 5) ** 1.25]);
      thatch.quad([a[0], a[1], cz - rd], [a[0], a[1], cz + rd], [b[0], b[1] + 0.06, cz + rd], [b[0], b[1] + 0.06, cz - rd], tone('#7c6238', j * 5 + e, 0.25), true);
    }
    s.quad([-rw, ry, cz + e * rd], [rw, ry, cz + e * rd], [0, ry + 3.4, cz + e * rd], [0, ry + 3.4, cz + e * rd], RED, true);
    for (const f of [-1, 1]) s.tube([[0, ry + 3.2, cz + e * rd], [f * 0.5, ry + 4.2, cz + e * (rd + 0.3)], [f * 0.35, ry + 5, cz + e * (rd + 0.7)]], [0.16, 0.12, 0.05], GOLD, 7);
  }
  // Royal umbrellas and the captain's drums and gong before it: he was the singing captain.
  const qy = deck(0.24);
  for (const x of [-4, 4]) {
    s.rod([x, qy, -19], [x, qy + 4.6, -19], 0.07, 0.07, GOLD, 7);
    for (const [y, r] of [[3.4, 1.5], [4.1, 1.05], [4.6, 0.6]]) s.lathe([x, qy + y, -19], [[r, 0], [r * 0.6, 0.35], [0.05, 0.55]], YELLOW, 14, false);
  }
  for (const x of [-1.9, -0.7]) s.rod([x, qy + 0.1, -18.6], [x, qy + 1.1, -18.6], 0.38, 0.46, RED, 14), s.rod([x, qy + 1.1, -18.6], [x, qy + 1.14, -18.6], 0.44, 0.44, '#eadfc0', 14);
  for (const x of [0.7, 2.5]) s.rod([x, qy, -18.6], [x, qy + 2.3, -18.6], 0.08, 0.08, DARK, 6);
  s.bar([0.6, qy + 2.25, -18.6], [2.6, qy + 2.25, -18.6], 0.14, 0.14, DARK);
  s.rod([1.6, qy + 1.35, -18.68], [1.6, qy + 1.35, -18.52], 0.68, 0.68, GOLD, 22);
  s.ball([1.6, qy + 1.35, -18.5], 0.2, GOLD, [1, 1, 0.6], 10);
  // The platform over the bow: small bronze guns, and the bowsprit with a square of matting on it.
  const [by, bz] = [deck(0.93) + 0.9, L / 2 - 3.4];
  s.box([0, by, bz], [7.4, 0.35, 8.4], '#6b4526');
  for (const e of [-1, 1]) {
    for (let z = -4; z <= 4.1; z += 1) s.rod([e * 3.6, by, bz + z], [e * 3.6, by + 1, bz + z], 0.06, 0.06, '#5d3b22', 5);
    s.bar([e * 3.6, by + 1, bz - 4.1], [e * 3.6, by + 1, bz + 4.1], 0.16, 0.14, RED);
    for (const z of [-2.2, 1.2]) {
      s.rod([e * 2.7, by, bz + z], [e * 2.7, by + 0.85, bz + z], 0.12, 0.08, DARK, 7);
      s.rod([e * 2.1, by + 0.95, bz + z], [e * 4.4, by + 1.05, bz + z], 0.19, 0.12, '#9a7b32', 12);
    }
    s.rod([e * 1.6, by - 0.4, bz + 3], [e * 2.4, 0.4, bz + 8.5], 0.1, 0.1, ROPE, 6); // cables down to her anchors
    s.rod([e * 2.4, 0.4, bz + 8.5], [e * 2.6, -4, bz + 12], 0.1, 0.1, ROPE, 6);
  }
  const tip: V = [0, by + 8, bz + 15];
  s.rod([0, by + 0.4, bz - 2], tip, 0.34, 0.14, '#6b4526', 10);
  const jib = (i: number, j: number): V => [(i / 6 - 0.5) * 6.4, by + 6.6 - j * 0.95 + (i / 6 - 0.5) * 1.2, bz + 12.4 + 1.1 * Math.sin((i / 6) * Math.PI) * Math.sin((j / 5) * Math.PI)];
  sails.sheet(6, 5, (i, j) => ({ at: jib(i, j), sway: [0, 0, 0.6 * Math.sin((j / 5) * Math.PI)], phase: j * 0.8 }), (i, j) => tone('#cba768', i + j * 9, 0.2));
  for (const j of [0, 5]) s.rod(jib(0, j), jib(6, j), 0.09, 0.09, '#7a5a32', 6);
  // Four masts, the second from the bow the tallest.
  mast(s, sails, flags, 22, deck(0.8), 20, 15.5, 0.1);
  mast(s, sails, flags, 2.6, deck(0.53), 28, 21.5, 0);
  mast(s, sails, flags, -16, deck(0.28), 23, 17, -0.1);
  mast(s, sails, flags, -26.6, cy + 8.6, 9.5, 7.5, -0.15);
  // The royal yellow standard over the stern.
  s.rod([0, cy, -L / 2 - 1.3], [0, cy + 8.4, -L / 2 - 3], 0.1, 0.06, GOLD, 7);
  stream(flags, [0, cy + 8.2, -L / 2 - 2.95], 4.6, 2.6, 0.9);
  // A rudder on each quarter, slung from beams.
  for (const e of [-1, 1]) {
    const [x, , z] = side(0.17, rail(0.17));
    const [y, out] = [rail(0.17), e * (x + 1)];
    s.bar([0, y - 0.2, z], [e * (x + 1.9), y - 0.2, z], 0.5, 0.45, '#5d3b22');
    s.bar([0, y - 2.6, z - 0.6], [e * (x + 1.6), y - 2.6, z - 0.6], 0.42, 0.4, '#5d3b22');
    s.tube([[out, y + 2.6, z + 0.9], [out, y - 1, z], [out, 0, z - 1.4], [out, -3.4, z - 2.3]], [0.26, 0.3, 0.3, 0.22], '#6b4526', 10);
    s.quad([out, 1.6, z - 1.2], [out, 1.2, z - 3.7], [out, -3.6, z - 4.8], [out, -3.6, z - 1.9], tone('#5d3b22', e), true);
    s.rod([out, y + 2.4, z + 0.8], [e * 3, y + 1.6, z + 2.6], 0.1, 0.08, '#6b4526', 6); // the tiller
    // Rope and rattan fenders over the side.
    for (let t = 0.3; t < 0.75; t += 0.09) { const [fx, fy, fz] = side(t, rail(t) * 0.36); s.ball([e * (fx + 0.4), fy, fz], 0.5, '#b0946a', [0.8, 1.3, 0.8], 8); s.rod([e * (fx + 0.4), fy, fz], [e * (side(t, rail(t))[0] + 0.1), rail(t), fz], 0.05, 0.05, ROPE, 4); }
  }
  // Lanterns along the rail, and her people.
  for (let t = 0.16; t < 0.9; t += 0.09) for (const e of [-1, 1]) {
    const [x, y, z] = side(t, rail(t));
    s.rod([e * x, y, z], [e * x, y + 1.7, z], 0.05, 0.04, DARK, 5);
    lamp.ball([e * x, y + 1.5, z], 0.3, '#f0b85a', [1, 1.15, 1], 8);
  }
  const crew = (at: V, yaw: number, seed: number, shirt: string) => s.take(baked(buildPerson('man', shirt, { seed }).root).applyMatrix4(place(at, [0, yaw, 0], [1.05, 1.05, 1.05])));
  crew([0, qy, -20.4], 0, 1, YELLOW); // the captain
  for (let i = 0; i < 12; i++) {
    const t = 0.3 + i * 0.036;
    crew([(i % 2 ? 1 : -1) * (4.7 + noise(i * 3) * 1.2), deck(t), zOf(t)], (i % 2 ? 1 : -1) * 1.3 + noise(i), i, ['#7a3b2a', '#c9b48c', '#3f5a6a', '#5d6b3a'][i % 4]);
  }
  for (const x of [-1.6, 0.4, 2]) crew([x, by + 0.17, bz + 1.6 - Math.abs(x)], x * 0.3, Math.round(x * 5) + 20, '#c9b48c');

  const root = new THREE.Group();
  root.position.set(JONG.x, 0, JONG.z);
  root.rotation.y = JONG.yaw;
  // From far off her timber goes without rails, ropes and crew.
  const timber = s.mesh(lightAtNight(aboardShip('Teak'), 0xffb060, 0.05));
  const plain = new THREE.Mesh(reindexed(timber.geometry, farIndex(timber.geometry, 0.5)), timber.material);
  plain.receiveShadow = true;
  root.add(
    new THREE.LOD().addLevel(timber, 0).addLevel(plain, 190, 0.05),
    thatch.mesh(lightAtNight(aboardShip('Thatch'), 0xffb060, 0.05)),
    lamp.mesh(lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), 0xffa64a, 1.8)),
    sails.mesh(0.9, 0.13, 2.1, [0, -0.8, 0], lightAtNight(new THREE.MeshStandardMaterial({ roughness: 0.95 }), 0xffb060, 0.05)),
    flags.mesh(0, 0.55, 5, [LEE * RIPPLE, 0, AHEAD * RIPPLE]),
  );
  root.traverse((m) => { m.castShadow = false; });
  scene.add(root);
  return root;
}
