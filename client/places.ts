import * as THREE from 'three';
import { DECK_Y } from '../shared/prefabs';
import { HUTS, PLACES, PLANS, TABLE, type BuildKind, type Place, type Rect } from '../shared/places';
import { TRIM, casement, cooler, hang, hip, newKit, settle, sign, type Kit, type Wall } from './city';
import { bodyOf, guests, type Guest } from './guests';
import type { V } from './solid';

// Places for visitors (shared/places.ts): eating houses and homestays in the villages, and resorts of thatched huts before
// the mangroves. Each is built in its own axes, +z away from the village or out over the river, and then put where it stands.

const F = DECK_Y;
const [DARK, PLANK, PILE] = ['#6b4a31', '#b08d65', '#8d7a63'];
const THATCH = ['#c9a869', '#b9965a'];
/** Walls, roof, shutters and sunshades of each in turn. */
const PAINTS = [
  { wall: ['#e9c983', '#e4c176', '#eed092', '#dfba6d'], roof: '#b8574a', trim: '#2f8f8a', cloth: ['#e2574c', '#f3e6c8'] },
  { wall: ['#9fc7c0', '#94beb7', '#a9cfc8', '#8bb5ae'], roof: '#4a7f96', trim: '#d08a3c', cloth: ['#3f8fb0', '#f5ead2'] },
  { wall: ['#e3a58c', '#dc9b81', '#e9b099', '#d59278'], roof: '#5f8a6b', trim: '#3c6f8f', cloth: ['#e0a02f', '#f5ead2'] },
];
export type Paint = (typeof PAINTS)[number];
const SHIRTS = ['#d8674f', '#3f86a8', '#e2b04a', '#6a9a68', '#9a6aa0', '#efe7d6'];

/** Its floors with their beams and piles. */
export function floors(k: Kit, decks: Rect[]): void {
  decks.forEach(([x0, x1, z0, z1], i) => {
    const [w, d, x, z] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2];
    const y = F - 0.004 * i; // where two overlap, one is on top
    k.wood.box([x, y - 0.08, z], [w, 0.16, d], PLANK);
    for (const e of [-1, 1]) {
      k.solid.box([x, y - 0.14, z + e * (d / 2 - 0.04)], [w, 0.3, 0.1], DARK);
      k.solid.box([x + e * (w / 2 - 0.04), y - 0.14, z], [0.1, 0.3, d], DARK);
    }
    const [nx, nz] = [Math.max(1, Math.round((w - 0.6) / 3.6)), Math.max(1, Math.round((d - 0.6) / 3.6))];
    for (let a = 0; a <= nx; a++) for (let b = 0; b <= nz; b++) {
      const [px, pz] = [x0 + 0.3 + ((w - 0.6) * a) / nx, z0 + 0.3 + ((d - 0.6) * b) / nz];
      k.pile.rod([px, -4, pz], [px, y - 0.12, pz], 0.17, 0.15, PILE, 7);
    }
  });
}
/** A white rail along the floor, posts and two bars. */
export function rail(k: Kit, a: [number, number], b: [number, number], color = TRIM): void {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6));
  for (const y of [0.5, 0.98]) k.solid.bar([a[0], F + y, a[1]], [b[0], F + y, b[1]], 0.07, 0.07, color);
  for (let i = 0; i <= n; i++) k.solid.box([a[0] + ((b[0] - a[0]) * i) / n, F + 0.5, a[1] + ((b[1] - a[1]) * i) / n], [0.09, 1.02, 0.09], color);
}
/** Four walls of lapped boards. */
function boards(k: Kit, [x0, x1, z0, z1]: Rect, y0: number, y1: number, colors: string[]): void {
  const n = Math.round((y1 - y0) / 0.32);
  const h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const y = y0 + (i + 0.5) * h;
    const color = colors[(i * 3 + (i >> 2)) % colors.length];
    k.board.box([(x0 + x1) / 2, y, (z0 + z1) / 2], [x1 - x0, h, z1 - z0], color);
    for (const z of [z0, z1]) k.solid.box([(x0 + x1) / 2, y - h / 2, z], [x1 - x0 + 0.04, 0.03, 0.05], new THREE.Color(color).multiplyScalar(0.8));
    for (const x of [x0, x1]) k.solid.box([x, y - h / 2, (z0 + z1) / 2], [0.05, 0.03, z1 - z0 + 0.04], new THREE.Color(color).multiplyScalar(0.8));
  }
  for (const x of [x0, x1]) for (const z of [z0, z1]) k.solid.box([x, (y0 + y1) / 2, z], [0.2, y1 - y0, 0.2], TRIM);
}
/** A double door in a wall. */
function door(k: Kit, wall: Wall, u: number, color: string): void {
  hang(k.solid, wall, u, 1.12, 0.03, [1.5, 2.28, 0.1], TRIM);
  for (const e of [-1, 1]) {
    hang(k.wood, wall, u + e * 0.33, 1.05, 0.07, [0.62, 2.1, 0.08], color);
    hang(k.glass, wall, u + e * 0.33, 1.5, 0.1, [0.36, 0.7, 0.05], '#4d6a76');
  }
}
const post = (k: Kit, x: number, z: number, y1: number, color = DARK) => k.wood.rod([x, F, z], [x, y1, z], 0.11, 0.1, color, 7);
/** A string of lamps, sagging between two points. */
export function lamps(k: Kit, a: V, b: V): void {
  const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.1));
  const at = (t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * 0.45, a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < n; i++) k.solid.bar(at(i / n), at((i + 1) / n), 0.02, 0.02, '#4a4a46');
  for (let i = 1; i < n; i++) k.lamp.ball([at(i / n)[0], at(i / n)[1] - 0.1, at(i / n)[2]], 0.09, '#ffe2a6', [1, 1, 1], 5);
}
function pot(k: Kit, x: number, z: number, h = 0.9, color = '#c56f4c'): void {
  k.solid.rod([x, F, z], [x, F + 0.42, z], 0.19, 0.26, color, 9);
  for (let q = 0; q < 7; q++) {
    const [c, s] = [Math.cos(q * 0.9), Math.sin(q * 0.9)];
    k.leaf.ball([x + c * 0.2, F + 0.45 + h * (0.35 + (q % 3) * 0.16), z + s * 0.2], 0.26, ['#7fb060', '#6fa054', '#8fbd6c'][q % 3], [0.8, 1.1, 0.8], 6);
  }
}
/** Stools round a table, with guests on `sat` of them, and what they are having. */
function table(k: Kit, [x, z]: readonly [number, number], sat: number, seed: number): void {
  k.wood.rod([x, F + 0.7, z], [x, F + 0.76, z], TABLE / 2, TABLE / 2, '#c39a68', 12);
  k.solid.rod([x, F, z], [x, F + 0.7, z], 0.16, 0.06, DARK, 7);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4 + seed;
    const [px, pz] = [x + Math.sin(a) * 0.95, z + Math.cos(a) * 0.95];
    k.solid.rod([px, F, pz], [px, F + 0.42, pz], 0.2, 0.17, SHIRTS[(seed + i) % 6], 8);
    if (i % 2 ? i > sat : i >= sat) continue;
    guest(px, F + 0.42, pz, a + Math.PI, seed * 4 + i, true);
    k.solid.rod([x + Math.sin(a) * 0.33, F + 0.76, z + Math.cos(a) * 0.33], [x + Math.sin(a) * 0.33, F + 0.79, z + Math.cos(a) * 0.33], 0.1, 0.14, '#f6f1e4', 9);
    k.solid.ball([x + Math.sin(a) * 0.33, F + 0.81, z + Math.cos(a) * 0.33], 0.08, ['#d9883b', '#f0e2b0', '#8fae5a'][i % 3], [1, 0.6, 1], 6);
    k.solid.rod([x + Math.sin(a + 0.6) * 0.38, F + 0.76, z + Math.cos(a + 0.6) * 0.38], [x + Math.sin(a + 0.6) * 0.38, F + 0.9, z + Math.cos(a + 0.6) * 0.38], 0.03, 0.04, ['#e88f4a', '#c65b5b', '#f1d27a'][i % 3], 6);
  }
}
/** Whoever has been put in the place being built, in its own axes. */
let seated: Guest[] = [];
/** `y` is the floor, or the seat. */
function guest(x: number, y: number, z: number, yaw: number, seed: number, sit = false): void {
  seated.push({ m: new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), body: bodyOf(seed, sit) });
}
function sunshade(k: Kit, x: number, z: number, cloth: string[]): void {
  k.solid.rod([x, F, z], [x, F + 2.75, z], 0.04, 0.04, TRIM, 6);
  for (let i = 0; i < 8; i++) {
    const [a, b] = [(i * Math.PI) / 4, ((i + 1) * Math.PI) / 4];
    const rim = (t: number): V => [x + Math.cos(t) * 1.5, F + 2.15, z + Math.sin(t) * 1.5];
    k.solid.quad(rim(a), rim(b), [x, F + 2.75, z], [x, F + 2.75, z], cloth[i % 2], true);
  }
}
function hammock(k: Kit, a: V, b: V, color: string): void {
  k.solid.sheet(10, 4, (i, j) => {
    const [t, u] = [i / 10, j / 4 - 0.5];
    const belly = Math.sin(Math.PI * t);
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const long = Math.hypot(dx, dz);
    const w = u * (0.06 + 0.9 * Math.max(0, belly) ** 0.5); // never drawn to a point: that has no normal, and the water would show it black
    return [a[0] + dx * t - (dz / long) * w, a[1] - belly * (0.75 - Math.abs(u) * 0.5), a[2] + dz * t + (dx / long) * w];
  }, color);
}
/** A steep thatched roof in two tiers. */
function thatch(k: Kit, x: number, z: number, w: number, d: number, y: number, h: number): void {
  hip(k, x, y, z, w, d, h, THATCH[1], 'tile', false);
  hip(k, x, y + h * 0.42, z, w * 0.66, d * 0.66, h * 0.78, THATCH[0], 'tile', false);
  for (const e of [-1, 1]) { // its shaggy edge
    k.solid.box([x, y - 0.05, z + e * (d / 2 - 0.05)], [w, 0.2, 0.16], '#a98650');
    k.solid.box([x + e * (w / 2 - 0.05), y - 0.05, z], [0.16, 0.2, d], '#a98650');
  }
}
const face = (x: number, z: number, nx: number, nz: number, y = F): Wall => ({ at: [x, y, z], n: [nx, nz] });

function restaurant(k: Kit, p: Paint, seed: number): void {
  const { tables, solids } = PLANS.restaurant;
  const eave = F + 3;
  // The dining hall, open to the river on three sides.
  for (const z of [4.4, 8.8, 13.2]) for (const x of z === 4.4 ? [-7.6, -2.6, 2.6, 7.6] : [-7.6, 7.6]) {
    post(k, x, z, eave, TRIM);
    for (const e of [-1, 1]) if (Math.abs(x + e) < 7.7) k.solid.bar([x, eave - 0.8, z], [x + e * 0.8, eave - 0.05, z], 0.08, 0.08, TRIM);
  }
  for (const x of [-2.6, 2.6]) post(k, x, 13.2, eave, TRIM);
  for (const z of [4.4, 13.2]) k.wood.box([0, eave, z], [15.4, 0.2, 0.2], DARK);
  for (const x of [-7.6, 7.6]) k.wood.box([x, eave, 8.8], [0.2, 0.2, 9], DARK);
  hip(k, 0, eave + 0.1, 8.8, 17, 10.6, 2.9, p.roof);
  hip(k, 0, eave + 2.35, 8.8, 6.4, 2.6, 1.1, p.roof);
  k.lamp.box([2.6, eave - 0.1, 8.8], [0.4, 0.1, 5], '#fff3d6');
  // The kitchen, with its counter to the hall and the food on it.
  const [x0, x1, z0, z1] = solids[0];
  boards(k, solids[0], F, eave + 0.2, p.wall);
  const hatch = face(-4.6, z1 + 0.02, 0, 1);
  hang(k.glass, hatch, 0, 1.65, 0.03, [3.6, 1.1, 0.06], '#4d6a76');
  hang(k.solid, hatch, 0, 1.02, 0.25, [4, 0.1, 0.6], '#f0e6d0');
  hang(k.wood, hatch, 0, 0.5, 0.2, [3.8, 1, 0.4], p.trim);
  for (let i = 0; i < 6; i++) k.solid.rod([-6 + i * 0.56, F + 1.07, z1 + 0.3], [-6 + i * 0.56, F + 1.2, z1 + 0.3], 0.15, 0.19, ['#d9883b', '#c65b5b', '#8fae5a', '#f0e2b0', '#e2b04a', '#b8574a'][i], 9);
  for (let i = 0; i < 7; i++) k.solid.quad([-6.5 + i * 0.55, F + 2.75, z1 + 0.04], [-5.95 + i * 0.55, F + 2.75, z1 + 0.04], [-5.95 + i * 0.55, F + 2.4, z1 + 0.9], [-6.5 + i * 0.55, F + 2.4, z1 + 0.9], p.cloth[i % 2], true);
  hang(k.solid, face(x1 + 0.02, 7.2, 1, 0), 0.9, 1.6, 0.05, [1.1, 1.3, 0.06], '#3a4b45'); // the menu, chalked
  for (let i = 0; i < 5; i++) hang(k.solid, face(x1 + 0.02, 7.2, 1, 0), 0.9, 2.05 - i * 0.2, 0.09, [i ? 0.8 : 0.5, 0.05, 0.02], '#efe9da');
  casement(k, face(x0 - 0.02, 7.2, -1, 0), 0, 1.6, 1.3, 1, { shutter: p.trim });
  casement(k, face(-5.6, z0 - 0.02, 0, -1), 0, 1.6, 1.2, 1, { shutter: p.trim, hood: p.roof });
  cooler(k, face(-3.2, z0 - 0.02, 0, -1), 0, 1.6);
  // The terrace under sunshades and strings of lamps.
  tables.forEach((at, i) => {
    table(k, at, [2, 1, 3, 2, 0, 2][(i + seed) % 6], i + seed);
    if (at[1] > 14) sunshade(k, at[0], at[1], p.cloth);
  });
  for (const x of [-7.8, 0, 7.8]) k.solid.rod([x, F, 18.8], [x, F + 3.3, 18.8], 0.05, 0.05, TRIM, 6);
  for (const [a, b] of [[-7.8, 0], [0, 7.8]]) lamps(k, [a, F + 3.2, 18.8], [b, F + 3.2, 18.8]);
  for (const x of [-7.7, 7.7]) lamps(k, [x, eave, 13.4], [x, F + 3.2, 18.8]);
  rail(k, [-7.88, 18.88], [7.88, 18.88]);
  for (const e of [-7.88, 7.88]) rail(k, [e, 4.12], [e, 18.88]);
  for (const e of [-1, 1]) rail(k, [e * 1.4, 4.12], [e * 7.88, 4.12]);
  for (const x of [-7.3, 7.3]) for (const z of [13.9, 18.3]) pot(k, x, z);
  guest(-4.6, F, 10.6, Math.PI, seed + 2);
}

function homestay(k: Kit, p: Paint, seed: number): void {
  const h = PLANS.homestay.solids[0];
  const [x0, x1, z0, z1] = h;
  const [up, eave] = [F + 2.9, F + 5.6];
  boards(k, h, F, up, p.wall);
  boards(k, h, up + 0.2, eave, p.wall.map((c) => '#' + new THREE.Color(c).lerp(new THREE.Color('#fff6e2'), 0.45).getHexString()));
  // The upper floor runs out into a balcony over the veranda.
  k.wood.box([0, up + 0.1, (z0 + z1) / 2 + 1], [x1 - x0 + 0.5, 0.2, z1 - z0 + 2.4], PLANK);
  k.solid.box([0, up + 0.08, z1 + 2.2], [x1 - x0 + 0.55, 0.3, 0.1], TRIM);
  for (const x of [x0, -1.9, 1.9, x1]) {
    k.solid.box([x, (F + eave) / 2, z1 + 2], [0.17, eave - F, 0.17], TRIM);
    for (const y of [up, eave]) for (const e of [-1, 1]) if (Math.abs(x + e) < x1 + 0.1) k.solid.bar([x, y - 0.7, z1 + 2], [x + e * 0.65, y - 0.05, z1 + 2], 0.07, 0.07, TRIM);
  }
  for (let x = x0 + 0.3; x < x1; x += 0.3) k.solid.box([x, up + 0.65, z1 + 2], [0.05, 0.8, 0.05], TRIM);
  k.solid.box([0, up + 1.08, z1 + 2], [x1 - x0, 0.08, 0.1], p.trim);
  for (const x of [x0, x1]) for (const y of [0.6, 1.08]) k.solid.box([x, up + y, z1 + 1], [0.07, 0.07, 2], y > 1 ? p.trim : TRIM);
  hip(k, 0, eave, (z0 + z1) / 2 + 1, x1 - x0 + 1.8, z1 - z0 + 3.8, 2.7, p.roof);
  hip(k, 0, eave + 2, (z0 + z1) / 2 + 1, 4, 4.4, 1.3, p.roof);
  for (const y of [F, up + 0.2]) {
    const [front, back] = [face(0, z1 + 0.02, 0, 1, y), face(0, z0 - 0.02, 0, -1, y)];
    door(k, front, 0, p.trim);
    if (y === F) door(k, back, 0, p.trim);
    for (const u of [-3.6, 3.6]) {
      casement(k, front, u, 1.5, 1.3, 1.2, { shutter: p.trim });
      casement(k, back, u, 1.5, 1.2, 1.2, { shutter: p.trim, hood: y === F ? p.roof : '' });
    }
    for (const x of [x0, x1]) for (const u of [-2.2, 1.6]) casement(k, face(x + Math.sign(x) * 0.02, (z0 + z1) / 2, Math.sign(x), 0, y), u, 1.5, 1.2, 1.2, { shutter: p.trim });
  }
  k.lamp.box([0, up - 0.08, z1 + 1.1], [1.6, 0.08, 0.3], '#fff3d6');
  k.lamp.box([0, eave - 0.1, z1 + 1.1], [1.6, 0.08, 0.3], '#fff3d6');
  hip(k, 0, F + 2.75, z0 - 0.7, 3, 1.8, 0.7, p.roof);
  for (const x of [-1.3, 1.3]) post(k, x, z0 - 1.4, F + 2.75, TRIM);
  // On the veranda: tea on the table, a hammock, the washing, flowers.
  table(k, PLANS.homestay.tables[0], 2, seed);
  for (const x of [3.2, 6.8]) post(k, x, 17.4, F + 1.9);
  hammock(k, [3.2, F + 1.6, 17.4], [6.8, F + 1.6, 17.4], p.cloth[0]);
  for (const x of [-7.6, 7.6]) k.solid.rod([x, F, 18.6], [x, F + 3, 18.6], 0.05, 0.05, TRIM, 6);
  lamps(k, [-7.6, F + 2.9, 18.6], [7.6, F + 2.9, 18.6]);
  for (const z of [6.4, 13]) k.solid.rod([7.3, F, z], [7.3, F + 2, z], 0.05, 0.05, DARK, 6);
  k.solid.bar([7.3, F + 1.95, 6.4], [7.3, F + 1.95, 13], 0.02, 0.02, '#4a4a46');
  for (let i = 0; i < 6; i++) k.solid.box([7.3, F + 1.5, 7.2 + i], [0.03, 0.85 + (i % 2) * 0.1, 0.75], SHIRTS[(i + seed) % 6]);
  for (const [x, z] of [[-7.3, 5], [7.3, 5], [-2, 15], [2, 15], [-7.3, 13.8]]) pot(k, x, z);
  guest(3, up + 0.2, z1 + 1.5, 0, seed + 1);
  rail(k, [-7.88, 18.88], [7.88, 18.88]);
  for (const e of [-7.88, 7.88]) rail(k, [e, 4.12], [e, 18.88]);
  for (const e of [-1, 1]) rail(k, [e * 1.4, 4.12], [e * 7.88, 4.12]);
}

/** Where a jetty's steps start and end (STAIR in shared/city.ts), going down over the water. */
function steps(k: Kit, hi: number, lo: number, hiY: number): void {
  for (let j = 0; j < 9; j++) {
    const t = (j + 0.5) / 9;
    k.wood.box([0, hiY * (1 - t) - 0.08, hi + (lo - hi) * t], [2.2, 0.14, 0.38], PLANK);
  }
  for (const e of [-1.16, 1.16]) {
    k.wood.bar([e, hiY - 0.25, hi], [e, -0.9, lo + 0.9], 0.12, 0.34, DARK);
    k.solid.bar([e, hiY + 0.95, hi], [e, 0.9, lo + 0.1], 0.08, 0.08, TRIM);
    for (const t of [0, 0.5, 1]) k.solid.rod([e, hiY * (1 - t) - 0.15, hi + (lo + 0.1 - hi) * t], [e, hiY * (1 - t) + 0.95 - 0.05 * t, hi + (lo + 0.1 - hi) * t], 0.05, 0.05, TRIM, 6);
  }
}

function resort(k: Kit, p: Paint, seed: number): void {
  const { tables, solids } = PLANS.resort;
  steps(k, 1.24, 4.03, 2.4);
  // The landing's shelter.
  for (const x of [-2.6, 2.6]) for (const z of [-1, -6]) post(k, x, z, F + 2.8);
  thatch(k, 0, -3.5, 7, 7, F + 2.8, 2.3);
  k.lamp.box([0, F + 2.6, -3.5], [0.4, 0.1, 2], '#fff3d6');
  for (const x of [-2.3, 2.3]) k.wood.box([x, F + 0.45, -3.6], [0.5, 0.1, 3], '#c39a68');
  for (const e of [-2.88, 2.88]) rail(k, [e, 1.2], [e, -8.9], DARK);
  // The pavilion: reception and tables under one great roof.
  for (const z of [-26.4, -20.4, -14.6]) for (const x of [-7.4, 7.4]) post(k, x, z, F + 3.4);
  for (const x of [-2.6, 2.6]) for (const z of [-26.4, -14.6]) post(k, x, z, F + 3.4);
  thatch(k, 0, -20.4, 17.6, 14.4, F + 3.3, 4.6);
  for (const z of [-26.4, -14.6]) k.wood.box([0, F + 3.35, z], [15, 0.2, 0.2], DARK);
  const [a, b, c, d] = solids.at(-1)!;
  k.wood.box([0, F + 0.55, (c + d) / 2], [b - a, 1.1, 0.9], '#a9794e');
  k.solid.box([0, F + 1.12, (c + d) / 2], [b - a + 0.3, 0.08, 1.2], '#efe3c8');
  k.board.box([0, F + 1.5, c], [b - a + 2, 3, 0.12], p.wall[0]);
  guest(0.6, F, c + 0.45, 0, seed + 3);
  tables.forEach((at, i) => table(k, at, [2, 3, 1, 0][(i + seed) % 4], i + seed));
  for (const x of [-4.5, 0, 4.5]) k.lamp.ball([x, F + 2.7, -19.4], 0.24, '#ffe2a6', [1, 0.8, 1], 8);
  for (const [x, z] of [[-7.2, -15.2], [7.2, -15.2], [-3.2, -14.4], [3.2, -14.4], [-7.2, -26], [7.2, -26]]) pot(k, x, z, 1.3);
  for (const e of [-7.88, 7.88]) rail(k, [e, -14.5], [e, -26.88], DARK);
  rail(k, [-7.88, -26.88], [7.88, -26.88], DARK);
  // The walk to the huts, lit along its edge.
  for (const e of [-1, 1]) {
    rail(k, [e * 8, -14.28], [e * 27.9, -14.28], DARK);
    rail(k, [e * 27.9, -14.28], [e * 27.9, -12.5], DARK);
    rail(k, [e * 1.5, -11.95], [e * 8.9, -11.95], DARK);
    for (const x of [10, 15.5, 21, 26.5]) {
      k.solid.rod([e * x, F, -14.1], [e * x, F + 1.5, -14.1], 0.05, 0.05, DARK, 6);
      k.lamp.ball([e * x, F + 1.6, -14.1], 0.15, '#ffe2a6', [1, 1, 1], 6);
    }
  }
  HUTS.forEach((x, i) => {
    const hut = solids[i];
    const own = PAINTS[(i + seed) % 3].trim;
    boards(k, hut, F, F + 2.7, ['#c9a070', '#c0966a', '#d1a97a', '#b98e60']);
    thatch(k, x, -7.2, 8, 7.8, F + 2.6, 3.6);
    door(k, face(x, hut[2] - 0.02, 0, -1), 0, own);
    door(k, face(x, hut[3] + 0.02, 0, 1), 0, own);
    for (const e of [-1, 1]) {
      casement(k, face(x, hut[3] + 0.02, 0, 1), e * 1.9, 1.5, 0.8, 1.2, { shutter: own });
      casement(k, face(x + e * 2.92, -7.7, e, 0), 0, 1.5, 1.4, 1.2, { shutter: own });
      post(k, x + e * 3.7, -3.6, F + 2.6);
      rail(k, [x + e * 3.88, -12.2], [x + e * 3.88, -2.52], DARK);
    }
    rail(k, [x - 3.88, -2.52], [x + 3.88, -2.52], DARK);
    k.lamp.box([x, F + 2.4, -4.4], [0.5, 0.08, 0.3], '#fff3d6');
    if (i % 2) hammock(k, [x - 3.6, F + 1.6, -3.6], [x + 0.2, F + 1.6, -3.6], PAINTS[i % 3].cloth[0]);
    else for (const u of [-2.4, -1]) { // loungers
      k.wood.box([x + u, F + 0.32, -3.5], [0.62, 0.09, 1.2], '#c39a68').box([x + u, F + 0.5, -4.25], [0.62, 0.08, 0.7], '#c39a68', [0.7, 0, 0]);
      k.solid.box([x + u, F + 0.39, -3.5], [0.52, 0.06, 1.1], PAINTS[(i + 1) % 3].cloth[1]);
    }
    pot(k, x + 3.2, -4.4);
    if (i % 3 === 0) guest(x + 1.6, F, -3.1, 0.2, seed + i);
  });
}

/** A family's house: one storey under a high roof, with a porch towards the walkway. */
function house(k: Kit, p: Paint, seed: number): void {
  const h = PLANS.house.solids[0];
  const [x0, x1, z0, z1] = h;
  const eave = F + 2.8;
  boards(k, h, F, eave, p.wall);
  hip(k, 0, eave, (z0 + z1) / 2 - 0.4, x1 - x0 + 1.8, z1 - z0 + 2.6, 2.6, p.roof);
  hip(k, 0, eave + 1.75, (z0 + z1) / 2 - 0.4, 4.6, 2.9, 1.3, p.roof);
  const [front, back] = [face(0, z0 - 0.02, 0, -1), face(0, z1 + 0.02, 0, 1)];
  door(k, front, 0, p.trim);
  door(k, back, 1.6, p.trim);
  for (const u of [-2.9, 2.9]) casement(k, front, u, 1.5, 1.3, 1.2, { shutter: p.trim });
  for (const u of [-2.6, -0.4]) casement(k, back, u, 1.5, 1, 1.2, { shutter: p.trim, hood: p.roof });
  for (const x of [x0, x1]) casement(k, face(x + Math.sign(x) * 0.02, 9, Math.sign(x), 0), 0, 1.5, 1.6, 1.2, { shutter: p.trim, hood: p.roof });
  cooler(k, face(x1 + 0.02, 7, 1, 0), 0, 2.1);
  for (const x of [x0, x1]) post(k, x, 4.5, eave, TRIM);
  k.lamp.box([0, eave - 0.1, 5], [0.9, 0.08, 0.3], '#fff3d6');
  for (const [x, z] of [[-5.4, 4.7], [5.4, 4.7], [-2, 5.4]]) pot(k, x, z);
  // Behind: the washing, a water tank, and someone looking out over the river.
  for (const x of [-5.5, -1.2]) k.solid.rod([x, F, 14.2], [x, F + 2, 14.2], 0.05, 0.05, DARK, 6);
  k.solid.bar([-5.5, F + 1.95, 14.2], [-1.2, F + 1.95, 14.2], 0.02, 0.02, '#4a4a46');
  for (let i = 0; i < 4; i++) k.solid.box([-4.8 + i, F + 1.5, 14.2], [0.75, 0.85 + (i % 2) * 0.1, 0.03], SHIRTS[(i + seed) % 6]);
  k.solid.rod([4.8, F, 13.2], [4.8, F + 1.7, 13.2], 0.62, 0.62, '#4d86a8', 12);
  guest(1.4, F, 14.2, 0.2, seed * 2 + 1);
  rail(k, [-5.88, 14.88], [5.88, 14.88]);
  for (const e of [-1, 1]) {
    rail(k, [e * 5.88, 4.12], [e * 5.88, 14.88]);
    rail(k, [e * 1.4, 4.12], [e * 5.88, 4.12]);
  }
}
/** A kedai runcit: open shelves behind a counter under a striped awning. */
function shop(k: Kit, p: Paint, seed: number): void {
  const h = PLANS.shop.solids[0];
  const [x0, x1, z0, z1] = h;
  const eave = F + 3;
  boards(k, h, F, eave, p.wall);
  hip(k, 0, eave, (z0 + z1) / 2, x1 - x0 + 1.6, z1 - z0 + 1.6, 2.2, p.roof);
  const front = face(0, z0 - 0.02, 0, -1);
  hang(k.glass, front, -1.2, 1.6, 0.03, [6.4, 1.7, 0.08], '#4d6a76');
  for (const y of [1.15, 1.75]) {
    hang(k.wood, front, -1.2, y, 0.16, [6.2, 0.05, 0.3], PLANK);
    for (let i = 0; i < 18; i++) hang(k.solid, front, -4.1 + i * 0.34, y + 0.17 + (i % 3) * 0.02, 0.18, [0.24, 0.28 + (i % 3) * 0.05, 0.2], SHIRTS[(i * 5 + seed) % 6]);
  }
  door(k, front, 3.6, p.trim);
  for (let i = 0; i < 16; i++) k.solid.quad([-5.2 + i * 0.65, F + 2.85, z0 - 0.05], [-4.55 + i * 0.65, F + 2.85, z0 - 0.05], [-4.55 + i * 0.65, F + 2.35, z0 - 1.6], [-5.2 + i * 0.65, F + 2.35, z0 - 1.6], p.cloth[i % 2], true);
  for (const x of [x0, x1]) casement(k, face(x + Math.sign(x) * 0.02, 10, Math.sign(x), 0), 0, 1.6, 1.4, 1.1, { shutter: p.trim });
  casement(k, face(0, z1 + 0.02, 0, 1), 0, 1.6, 2, 1.1, { shutter: p.trim, hood: p.roof });
  cooler(k, face(3.4, z1 + 0.02, 0, 1), 0, 1.9);
  // Crates of fruit out in front, gas bottles at the side.
  for (let i = 0; i < 4; i++) {
    const x = 2.2 + i * 0.95;
    k.wood.box([x, F + 0.3, 5], [0.85, 0.55, 0.65], '#b98b5e');
    for (let q = 0; q < 6; q++) k.solid.ball([x - 0.26 + (q % 3) * 0.26, F + 0.62, 4.85 + Math.floor(q / 3) * 0.28], 0.14, ['#e2b04a', '#d8674f', '#8fae5a', '#e88f4a'][i], [1, 0.9, 1], 6);
  }
  for (let i = 0; i < 3; i++) k.solid.rod([6, F, 8 + i * 0.5], [6, F + 0.8, 8 + i * 0.5], 0.2, 0.16, ['#4f8f6a', '#d08a3c', '#4f8f6a'][i], 9);
  k.lamp.box([0, F + 2.3, z0 - 0.7], [3, 0.08, 0.2], '#fff3d6');
  guest(-2.4, F, 5.4, 0.2, seed * 2 + 1);
  pot(k, -5.9, 4.7);
  rail(k, [-6.38, 13.88], [6.38, 13.88]);
  for (const e of [-1, 1]) {
    rail(k, [e * 6.38, 4.12], [e * 6.38, 13.88]);
    rail(k, [e * 1.4, 4.12], [e * 6.38, 4.12]);
  }
}
/** A mosque of the water village: white walls, pointed arches, a golden dome and one minaret. */
function mosque(k: Kit): void {
  const [h, m] = PLANS.mosque.solids;
  const [x0, x1, z0, z1] = h;
  const [WHITE, GREEN, GOLD] = ['#f6f2e6', '#3f8a6c', '#d9a932'];
  const [top, zm] = [F + 4.2, (z0 + z1) / 2];
  k.wall.box([(x0 + x1) / 2, F + 2.1, zm], [x1 - x0, 4.2, z1 - z0], WHITE);
  for (const [y, w] of [[0.2, 0.2], [4.25, 0.36]]) k.solid.box([0, F + y, zm], [x1 - x0 + w, w === 0.2 ? 0.4 : 0.3, z1 - z0 + w], w === 0.2 ? '#cfd8c8' : GREEN);
  /** A tall window or door with a pointed head. */
  const arch = (wall: Wall, u: number, w: number, y: number, layer: 'glass' | 'wood', color: string) => {
    hang(k.solid, wall, u, y / 2 + 0.3, 0.03, [w + 0.3, y, 0.1], GREEN);
    hang(k[layer], wall, u, y / 2 + 0.3, 0.07, [w, y - 0.16, 0.1], color);
    const at = (du: number, dy: number, out: number): V => [wall.at[0] + wall.n[1] * (u + du) + wall.n[0] * out, wall.at[1] + dy, wall.at[2] - wall.n[0] * (u + du) + wall.n[1] * out];
    for (const [s, e, c, out] of [[k.solid, w / 2 + 0.15, GREEN, 0.08], [k[layer], w / 2, color, 0.12]] as const) s.quad(at(-e, y + 0.26, out), at(e, y + 0.26, out), at(0, y + 0.26 + e * 1.3, out), at(0, y + 0.26 + e * 1.3, out), c, true);
  };
  const front = face(0, z0 - 0.02, 0, -1);
  arch(front, 0, 1.7, 2.3, 'wood', '#8a5f3c');
  for (const u of [-3.6, 3.6]) arch(front, u, 1.1, 2.2, 'glass', '#5d8a8c');
  for (const u of [-3.4, 0, 3.4]) arch(face(0, z1 + 0.02, 0, 1), u, 1.1, 2.2, 'glass', '#5d8a8c');
  for (const e of [-1, 1]) for (const u of [-3.6, -1.2, 1.2, 3.6]) arch(face(e * (x1 + 0.02), zm, e, 0), u, 1.1, 2.2, 'glass', '#5d8a8c');
  // A porch over the door, then the drum with the great dome, and a small one at each corner.
  for (const x of [-2.2, 2.2]) k.solid.rod([x, F, 4.9], [x, F + 3, 4.9], 0.15, 0.13, WHITE, 10);
  k.solid.box([0, F + 3.1, 5.9], [5.2, 0.24, 2.3], WHITE).box([0, F + 3.25, 5.9], [5.4, 0.1, 2.5], GREEN);
  const dome = (x: number, y: number, z: number, r: number) => {
    k.wall.rod([x, y, z], [x, y + r * 0.45, z], r * 0.98, r * 0.98, WHITE, 20);
    k.gold.lathe([x, y + r * 0.45, z], [[r, 0], [r * 1.06, r * 0.25], [r * 0.96, r * 0.6], [r * 0.66, r * 0.98], [r * 0.3, r * 1.24], [0.03, r * 1.5]], GOLD, 24);
    k.gold.rod([x, y + r * 1.9, z], [x, y + r * 1.9 + 0.35 + r * 0.25, z], 0.04, 0.03, GOLD, 6);
    k.gold.add(new THREE.TorusGeometry(0.1 + r * 0.05, 0.025, 5, 12, 4.6), GOLD, new THREE.Matrix4().makeRotationZ(-0.75 - 0).setPosition(x, y + r * 2.15 + 0.5, z));
  };
  dome(0, top + 0.1, zm, 3);
  for (const x of [x0 + 0.8, x1 - 0.8]) for (const z of [z0 + 0.8, z1 - 0.8]) dome(x, top + 0.1, z, 0.62);
  const [mx, mz] = [(m[0] + m[1]) / 2, (m[2] + m[3]) / 2];
  k.wall.rod([mx, F, mz], [mx, F + 9.6, mz], 0.78, 0.6, WHITE, 12);
  for (const y of [3.2, 6.4]) k.solid.rod([mx, F + y, mz], [mx, F + y + 0.22, mz], 0.8, 0.8, GREEN, 12);
  k.solid.rod([mx, F + 9.4, mz], [mx, F + 9.7, mz], 0.8, 1.05, GREEN, 12);
  for (let i = 0; i < 8; i++) k.solid.rod([mx + Math.cos(i * 0.785) * 0.62, F + 9.7, mz + Math.sin(i * 0.785) * 0.62], [mx + Math.cos(i * 0.785) * 0.62, F + 11, mz + Math.sin(i * 0.785) * 0.62], 0.07, 0.07, WHITE, 6);
  k.lamp.ball([mx, F + 10.4, mz], 0.24, '#d8f3c8', [1, 1, 1], 8);
  dome(mx, F + 11, mz, 0.72);
  for (const u of [-3.6, 3.6]) k.lamp.box([u, F + 3.5, z0 - 0.15], [0.5, 0.1, 0.2], '#fff3d6');
  for (const [x, z] of [[-3.4, 5.4], [3.4, 5.4], [-7.2, 18.2], [7.2, 18.2]]) pot(k, x, z, 1.1, '#e9e2cf');
  rail(k, [-7.88, 18.88], [7.88, 18.88]);
  for (const e of [-1, 1]) {
    rail(k, [e * 7.88, 4.12], [e * 7.88, 18.88]);
    rail(k, [e * 1.4, 4.12], [e * 7.88, 4.12]);
  }
}

const BUILD: Record<BuildKind, (k: Kit, p: Paint, seed: number) => void> = { restaurant, homestay, resort, house, shop, mosque };
/** Build one of them into `k` where it stands, floors and all, and its people into `folk`; gives back how its own axes lie. */
export function putUp(k: Kit, p: Omit<Place, 'name'>, paint: Paint, seed: number, folk: Guest[]): THREE.Matrix4 {
  seated = [];
  const kit = newKit(k.root);
  const m = new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x, 0, p.z);
  floors(kit, PLANS[p.kind].decks);
  BUILD[p.kind](kit, paint, seed);
  if (p.kind !== 'resort') for (const e of [-1.2, 1.2]) rail(kit, [e, 0], [e, 4.1]);
  settle(k, kit, m);
  folk.push(...seated.map((g) => ({ ...g, m: g.m.premultiply(m) })));
  return m;
}
const LETTERS = '#21405c';
/** A name on a board. */
function named(k: Kit, p: Place, m: THREE.Matrix4, at: V, w: number, back = false): void {
  const e = back ? -1 : 1;
  const board = newKit(k.root);
  board.solid.box(at, [w + 0.3, 0.85, 0.1], '#f7eed8').box([at[0], at[1] - 0.45, at[2]], [w + 0.4, 0.08, 0.16], DARK).box([at[0], at[1] + 0.45, at[2]], [w + 0.4, 0.08, 0.16], DARK);
  settle(k, board, m);
  const v = new THREE.Vector3(at[0], at[1], at[2] + e * 0.07).applyMatrix4(m);
  sign(k.root, p.name, v.toArray(), w, 0.62, p.yaw + (back ? Math.PI : 0), LETTERS);
}

/** Build all of them into `k`. */
export function addPlaces(k: Kit): void {
  PLACES.forEach((p, i) => {
    const m = putUp(k, p, PAINTS[i % 3], i, guests.river);
    if (p.kind === 'restaurant') { named(k, p, m, [0, F + 3.2, 14.25], 5.6); named(k, p, m, [0, F + 2.75, 4.2], 4, true); }
    else if (p.kind === 'homestay') { named(k, p, m, [0, F + 3.05, 16.6], 5); named(k, p, m, [0, F + 3, 4.55], 3, true); }
    else named(k, p, m, [0, F + 3.05, 0.1], 5.6);
  });
}
