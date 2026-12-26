import * as THREE from 'three';
import { DECK_Y } from '../shared/prefabs';
import { CABINET, FIRE, FLOORS, FURNITURE, GARDEN, HOME, HOUSE, HOUSE_WALLS, LOGS, YARD, homeBerth, indoors, isletY, niche, restAt, type HouseWall } from '../shared/home';
import { createBoat } from '../shared/boat';
import type { Hoard, Thing } from '../shared/fishing';
import { HULLS, lookOf, parkedOf, type HullKey, type Rig } from '../shared/rig';
import { buildBoat, lettering, optionsOf, type Boat } from './boatModel';
import { catchGeometry } from './catches';
import { float } from './river';
import { PAINT, Solid, place, type V } from './solid';
import { batched, lightAtNight, weathered } from './weather';

// The player's house on its islet, drawn from the plan in shared/home.ts (where one walks is
// worked out from the same numbers), and the boats that lie at its jetty. Home axes: x across,
// y up, z out over the river.

const Y = DECK_Y;
const [WALL, TRIM, SHUTTER, LINING] = ['#7fb7a6', '#f3eddc', '#c8643a', '#efe4cb'];

/** One solid for each kind of surface, so the whole house is a handful of draw calls. */
class Kit {
  readonly parts = new Map<string, Solid>();
  of(name: string): Solid {
    let s = this.parts.get(name);
    if (!s) this.parts.set(name, (s = new Solid()));
    return s;
  }
}
const material = (name: string): THREE.Material => {
  if (name === 'Lit') return lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), 0xffd28a, 2.4);
  // Indoors: what the lamps show after dark, and enough light to see by at noon.
  if (name === 'Room') {
    const m = lightAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0xfff4e2, emissiveIntensity: 0.3 }), 0xffcf98, 0.62);
    // Light on things, not from them: it takes their colour.
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;'); };
    return m;
  }
  return batched(weathered(name, new THREE.Color('#ffffff')));
};

/** A wall with its doors and windows cut out: painted boards outside, a pale lining within. */
function wall(k: Kit, w: HouseWall): void {
  const long = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  const [du, dv] = [(w.b[0] - w.a[0]) / long, (w.b[1] - w.a[1]) / long];
  const mid = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
  // Outwards: away from the middle of the house.
  let [nu, nv] = [dv, -du];
  if (nu * mid[0] + nv * (mid[1] - (HOUSE.v0 + HOUSE.v1) / 2) < 0) [nu, nv] = [-nu, -nv];
  const turn = Math.atan2(-dv, du);
  const at = (t: number, y: number, out: number): V => [w.a[0] + du * t + nu * out, Y + y, w.a[1] + dv * t + nv * out];
  const face = (from: number, to: number, y0: number, y1: number) => {
    if (to - from < 0.01 || y1 - y0 < 0.01) return;
    const [t, y, size]: [number, number, V] = [(from + to) / 2, (y0 + y1) / 2, [to - from, y1 - y0, 0.07]];
    k.of(w.inside ? 'Room' : 'WallPaint').box(at(t, y, 0.036), size, w.inside ? LINING : WALL, [0, turn, 0]);
    k.of('Room').box(at(t, y, -0.036), size, LINING, [0, turn, 0]);
  };
  const holes = [
    ...(w.doors ?? []).map(([t, wide]) => ({ t, wide, y0: 0, y1: 2.1 })),
    ...(w.windows ?? []).map(([t, wide]) => ({ t, wide, y0: 0.95, y1: 2.05 })),
  ].sort((a, b) => a.t - b.t);
  let from = 0;
  for (const { t, wide, y0, y1 } of holes) {
    face(from, t - wide / 2, 0, HOUSE.eaves);
    face(t - wide / 2, t + wide / 2, 0, y0);
    face(t - wide / 2, t + wide / 2, y1, HOUSE.eaves);
    from = t + wide / 2;
    // Frame round the hole.
    const trim = k.of('Plain');
    for (const e of [-1, 1]) trim.box(at(t + (e * wide) / 2, (y0 + y1) / 2, 0), [0.08, y1 - y0, 0.2], TRIM, [0, turn, 0]);
    trim.box(at(t, y1, 0), [wide + 0.2, 0.09, 0.22], TRIM, [0, turn, 0]);
    if (!y0) {
      // The door stands open against the wall outside.
      if (!w.inside) trim.box(at(t + wide / 2 + wide * 0.46, 1.03, 0.13), [wide * 0.88, 2.02, 0.05], SHUTTER, [0, turn, 0]);
      continue;
    }
    trim.box(at(t, y0, 0.04), [wide + 0.24, 0.07, 0.3], TRIM, [0, turn, 0]);
    trim.box(at(t, (y0 + y1) / 2, 0), [0.04, y1 - y0, 0.05], TRIM, [0, turn, 0]);
    trim.box(at(t, y0 + (y1 - y0) * 0.68, 0), [wide, 0.04, 0.05], TRIM, [0, turn, 0]);
    // Louvred shutters folded back outside, a curtain gathered at each side within.
    for (const e of [-1, 1]) {
      const c = t + e * (wide / 2 + wide * 0.23);
      trim.box(at(c, (y0 + y1) / 2, 0.1), [wide * 0.44, y1 - y0, 0.035], SHUTTER, [0, turn, 0]);
      for (let i = 1; i < 9; i++) trim.box(at(c, y0 + ((y1 - y0) * i) / 9, 0.125), [wide * 0.36, 0.035, 0.03], '#a94f2b', [0, turn, 0]);
      k.of('Room').tube([0, 1, 2].map((j) => at(t + e * (wide / 2 - 0.02), y1 + 0.08 - j * 0.62, -0.13)), [[0.13, 0.04], [0.08, 0.035], [0.13, 0.045]], '#d98a6a', 8, 0.2);
    }
    k.of('Room').rod(at(t - wide / 2 - 0.15, y1 + 0.12, -0.13), at(t + wide / 2 + 0.15, y1 + 0.12, -0.13), 0.015, 0.015, '#7a5a3a', 6);
  }
  face(from, long, 0, HOUSE.eaves);
}

function house(k: Kit): void {
  for (const w of HOUSE_WALLS) wall(k, w);
  const { u: U, v0, v1, eaves, ridge } = HOUSE;
  const vm = (v0 + v1) / 2;
  const [paint, plain, room, roof] = [k.of('WallPaint'), k.of('Plain'), k.of('Room'), k.of('RoofBlue')];
  for (const [u, v] of [[-U, v0], [U, v0], [-U, v1], [U, v1]]) plain.box([u, Y + eaves / 2, v], [0.2, eaves, 0.2], TRIM);
  // Floor and ceiling.
  room.box([0, Y + 0.012, vm], [U * 2 - 0.1, 0.02, v1 - v0 - 0.1], '#a9764a');
  for (let u = -U + 0.4; u < U; u += 0.4) room.box([u, Y + 0.024, vm], [0.012, 0.004, v1 - v0 - 0.1], '#7f5534');
  room.box([0, Y + eaves, vm], [U * 2, 0.06, v1 - v0], '#f4eedf');
  // Gables, with a fretwork vent in each.
  for (const s of [-1, 1]) {
    paint.quad([s * U, Y + eaves, v0], [s * U, Y + eaves, v1], [s * U, Y + ridge, vm], [s * U, Y + ridge, vm], WALL, true);
    for (let i = -2; i <= 2; i++) plain.box([s * (U + 0.03), Y + eaves + 0.95, vm + i * 0.3], [0.05, 0.75 - Math.abs(i) * 0.16, 0.1], TRIM);
  }
  // The roof: two slopes, the front one carrying on over the porch, less steeply.
  const over = 0.75;
  const fall = (ridge - eaves) / (v1 - vm);
  const slope = (a: [v: number, y: number], b: [v: number, y: number]) => {
    const w = U + over;
    for (const [d, c, s] of [[0.09, '#3f78a8', roof], [0, '#caa77a', k.of('Beam')]] as const) s.quad([-w, Y + a[1] + d, a[0]], [w, Y + a[1] + d, a[0]], [w, Y + b[1] + d, b[0]], [-w, Y + b[1] + d, b[0]], c, true);
    for (const e of [-1, 1]) plain.bar([e * w, Y + a[1] + 0.02, a[0]], [e * w, Y + b[1] + 0.02, b[0]], 0.05, 0.24, TRIM);
  };
  slope([vm, ridge], [v0 - over, eaves - fall * over]);
  slope([vm, ridge], [v1, eaves]);
  slope([v1, eaves], [15.5, eaves - 0.35]);
  plain.bar([-U - over, Y + ridge + 0.12, vm], [U + over, Y + ridge + 0.12, vm], 0.34, 0.1, '#33628c');
  for (const e of [-1, 1]) plain.bar([-U - over, Y + ridge + 0.1, vm], [-U - over - 0.0, Y + ridge + 0.75, vm + e * 0.5], 0.06, 0.12, TRIM), plain.bar([U + over, Y + ridge + 0.1, vm], [U + over, Y + ridge + 0.75, vm + e * 0.5], 0.06, 0.12, TRIM); // crossed finials
  // Porch posts with brackets, and a carved fascia.
  for (const u of [-5.4, -2, 2, 5.4]) {
    plain.box([u, Y + 1.18, 15.2], [0.13, 2.36, 0.13], TRIM);
    for (const e of [-1, 1]) plain.bar([u, Y + 1.85, 15.2], [u + e * 0.45, Y + 2.3, 15.2], 0.06, 0.06, TRIM);
  }
  plain.box([0, Y + eaves - 0.42, 15.52], [(U + over) * 2, 0.2, 0.05], TRIM);
  for (let u = -U - over + 0.15; u < U + over; u += 0.3) plain.box([u, Y + eaves - 0.55, 15.52], [0.15, 0.15, 0.04], TRIM, [0, 0, Math.PI / 4]);
  // Porch lamp, house lamps, dish and water tank.
  k.of('Lit').ball([0, Y + 2.1, 14], 0.13, '#fff1cf', [1, 1, 1], 12);
  plain.rod([0, Y + 2.2, 14], [0, Y + 2.5, 14], 0.012, 0.012, '#222', 5);
  plain.lathe([3.4, Y + 4.1, 7.6], [[0.02, 0], [0.3, 0.06], [0.46, 0.18]], '#d5d8da', 18);
  k.of('Pile').box([-8.1, Y - 0.15, 7.4], [2, 0.2, 2], '#9a7a55');
  for (const [u, v] of [[-8.9, 6.6], [-8.9, 8.2]]) k.of('Pile').rod([u, -4, v], [u, Y - 0.2, v], 0.13, 0.12, '#7a6248', 8);
  plain.lathe([-8.1, Y - 0.05, 7.4], [[0.75, 0], [0.8, 0.1], [0.77, 0.5], [0.8, 0.55], [0.77, 1], [0.8, 1.05], [0.76, 1.5], [0.3, 1.75], [0.01, 1.78]], '#2f74a8', 22);
}

function inside(k: Kit): void {
  const [s, lit] = [k.of('Room'), k.of('Lit')];
  const { bed, wardrobe, kitchen, table, sofa, shelf, cabinet } = FURNITURE;
  const legs = ({ u, v, w, d }: { u: number; v: number; w: number; d: number }, h: number, c: string) => {
    for (const e of [-1, 1]) for (const f of [-1, 1]) s.rod([u + e * (w / 2 - 0.08), Y, v + f * (d / 2 - 0.08)], [u + e * (w / 2 - 0.08), Y + h, v + f * (d / 2 - 0.08)], 0.03, 0.035, c, 8);
  };
  // Bed: frame, mattress, a turned-down songket cover, pillows.
  s.pad([bed.u, Y + 0.24, bed.v], [bed.w, 0.2, bed.d], 0.04, '#7a4a2a');
  s.pad([bed.u, Y + 0.44, bed.v], [bed.w - 0.08, 0.24, bed.d - 0.1], 0.08, '#f5f0e4');
  s.pad([bed.u, Y + 0.5, bed.v - 0.35], [bed.w - 0.02, 0.2, bed.d - 0.75], 0.08, '#7a1f33');
  for (let i = -2; i <= 2; i++) s.pad([bed.u + i * 0.32, Y + 0.603, bed.v - 0.35], [0.05, 0.012, bed.d - 0.9], 0.004, '#d9ac48');
  for (const e of [-0.4, 0.4]) s.pad([bed.u + e, Y + 0.63, bed.v + 0.82], [0.62, 0.17, 0.4], 0.08, '#ffffff', [0.18, 0, 0]);
  s.pad([bed.u, Y + 0.7, bed.v + bed.d / 2 + 0.02], [bed.w, 1.1, 0.08], 0.03, '#6a3f22');
  // Wardrobe.
  s.pad([wardrobe.u, Y + 1, wardrobe.v], [wardrobe.w, 2, wardrobe.d], 0.03, '#8a5a34');
  for (const e of [-1, 1]) {
    s.pad([wardrobe.u - wardrobe.w / 2 - 0.01, Y + 1, wardrobe.v + e * 0.265], [0.03, 1.84, 0.49], 0.01, '#a06c40');
    s.ball([wardrobe.u - wardrobe.w / 2 - 0.045, Y + 1, wardrobe.v + e * 0.05], 0.022, '#d9b24a', [1, 1, 1], 8);
  }
  // Kitchen: cupboards, worktop, sink, hob with pot and wok, a shelf of jars.
  s.pad([kitchen.u, Y + 0.43, kitchen.v], [kitchen.w, 0.86, kitchen.d], 0.02, '#5f9a9a');
  s.pad([kitchen.u, Y + 0.89, kitchen.v], [kitchen.w + 0.06, 0.06, kitchen.d + 0.04], 0.02, '#e8e2d2');
  for (let i = 0; i < 4; i++) {
    s.pad([kitchen.u + kitchen.w / 2 + 0.005, Y + 0.44, kitchen.v - 0.96 + i * 0.64], [0.025, 0.72, 0.58], 0.01, '#72adac');
    s.box([kitchen.u + kitchen.w / 2 + 0.03, Y + 0.7, kitchen.v - 0.96 + i * 0.64], [0.02, 0.02, 0.16], '#dcdcd4');
  }
  s.pad([kitchen.u, Y + 0.925, kitchen.v + 0.75], [0.44, 0.02, 0.6], 0.008, '#8f979b');
  s.tube([[kitchen.u - 0.26, Y + 0.92, kitchen.v + 0.75], [kitchen.u - 0.26, Y + 1.16, kitchen.v + 0.75], [kitchen.u - 0.08, Y + 1.14, kitchen.v + 0.75]], [0.017, 0.017, 0.014], '#c9ced1', 8);
  s.pad([kitchen.u, Y + 0.94, kitchen.v - 0.65], [0.46, 0.05, 0.86], 0.015, '#24272b');
  s.lathe([kitchen.u, Y + 0.97, kitchen.v - 0.86], [[0.02, 0], [0.13, 0], [0.14, 0.17], [0.145, 0.18], [0.02, 0.2]], '#b9bec2', 18);
  s.lathe([kitchen.u, Y + 0.97, kitchen.v - 0.42], [[0.05, 0], [0.13, 0.04], [0.19, 0.1], [0.18, 0.1], [0.04, 0.02]], '#34383d', 18);
  s.box([kitchen.u - 0.2, Y + 2.2, kitchen.v], [0.26, 0.04, 2.3], '#8a5a34');
  for (let i = 0; i < 7; i++) s.lathe([kitchen.u - 0.2, Y + 2.22, kitchen.v - 0.95 + i * 0.31], [[0.07, 0], [0.075, 0.12], [0.05, 0.16], [0.055, 0.2], [0.01, 0.21]], ['#c0563a', '#e2b84c', '#7a9a55', '#d8d2c2'][i % 4], 12);
  // Table laid for tea, and stools.
  s.pad([table.u, Y + 0.73, table.v], [table.w, 0.05, table.d], 0.02, '#9a6536');
  legs(table, 0.72, '#7a4a2a');
  s.lathe([table.u, Y + 0.76, table.v], [[0.05, 0], [0.09, 0.04], [0.09, 0.1], [0.03, 0.15], [0.01, 0.18]], '#e9e6dc', 16);
  for (const [a, b] of [[-0.45, 0.2], [0.42, -0.18]]) s.lathe([table.u + a, Y + 0.76, table.v + b], [[0.03, 0], [0.042, 0.07], [0.036, 0.07], [0.028, 0.01]], '#dfe9e8', 12);
  for (const [a, c] of [[-0.18, '#d9402f'], [-0.08, '#e8b13a'], [-0.13, '#7a9a35']] as const) s.ball([table.u + a + 0.45, Y + 0.8, table.v + 0.2 + (a + 0.13)], 0.045, c, [1, 1, 1], 10);
  // Settee and cushions.
  s.pad([sofa.u, Y + 0.3, sofa.v], [sofa.w, 0.26, sofa.d], 0.07, '#3f6f8e');
  s.pad([sofa.u - sofa.w / 2 + 0.1, Y + 0.62, sofa.v], [0.2, 0.62, sofa.d], 0.08, '#386480');
  for (const e of [-1, 1]) {
    s.pad([sofa.u, Y + 0.47, sofa.v + e * (sofa.d / 2 - 0.09)], [sofa.w, 0.4, 0.18], 0.07, '#386480');
    s.pad([sofa.u + 0.06, Y + 0.47, sofa.v + e * 0.41], [sofa.w - 0.24, 0.14, 0.79], 0.06, '#4b7f9f');
    s.pad([sofa.u - 0.12, Y + 0.68, sofa.v + e * 0.62], [0.14, 0.36, 0.36], 0.06, e > 0 ? '#e2b22c' : '#c8643a', [0, 0, 0.3]);
  }
  s.pad([-2.6, Y + 0.035, 10.9], [2.3, 0.02, 1.7], 0.008, '#8f2f3f'); // rug
  s.pad([-2.6, Y + 0.043, 10.9], [2, 0.016, 1.4], 0.006, '#e0c27a');
  s.pad([-2.6, Y + 0.05, 10.9], [1.8, 0.014, 1.2], 0.005, '#8f2f3f');
  // Dresser with a television, books and a racing cup.
  s.pad([shelf.u, Y + 0.3, shelf.v], [shelf.w, 0.6, shelf.d], 0.02, '#8a5a34');
  for (const e of [-1, 1]) s.pad([shelf.u - shelf.w / 2 - 0.01, Y + 0.3, shelf.v + e * 0.42], [0.025, 0.5, 0.78], 0.01, '#a06c40');
  s.pad([shelf.u + 0.05, Y + 1.0, shelf.v - 0.15], [0.05, 0.62, 1.05], 0.015, '#14171a');
  s.box([shelf.u + 0.02, Y + 0.65, shelf.v - 0.15], [0.16, 0.1, 0.3], '#14171a');
  s.lathe([shelf.u, Y + 0.6, shelf.v + 0.62], [[0.06, 0], [0.06, 0.03], [0.015, 0.06], [0.015, 0.11], [0.07, 0.17], [0.075, 0.27], [0.06, 0.27], [0.01, 0.18]], '#e0ab36', 16);
  // The display cabinet: a back, shelves and uprights, a lamp strip over each row, a carved crown.
  {
    const { u, v, w, d } = cabinet;
    const { rows, cols, foot, tall } = CABINET;
    const top = foot + rows * tall;
    const [wood, trim] = ['#7a4a2a', '#c9973f'];
    s.box([u + w / 2 - 0.015, Y + top / 2, v], [0.03, top, d], '#e9dcc0');
    s.pad([u, Y + foot / 2, v], [w, foot, d], 0.012, wood);
    for (let c = 0; c < cols; c++) s.pad([u - w / 2 - 0.004, Y + foot / 2, v - d / 2 + ((c + 0.5) * d) / cols], [0.02, foot - 0.1, d / cols - 0.06], 0.006, '#96602f');
    for (let r = 0; r <= rows; r++) {
      s.pad([u, Y + foot + r * tall + 0.005, v], [w, 0.03, d], 0.006, wood);
      s.box([u - w / 2 - 0.003, Y + foot + r * tall + 0.005, v], [0.008, 0.012, d], trim);
      if (r) lit.box([u + 0.08, Y + foot + r * tall - 0.016, v], [0.03, 0.012, d - 0.1], '#fff1cf');
    }
    for (let c = 0; c <= cols; c++) s.pad([u, Y + (foot + top) / 2, v - d / 2 + (c * d) / cols], [w, top - foot, 0.03], 0.006, wood);
    s.pad([u, Y + top + 0.06, v], [w + 0.06, 0.09, d + 0.08], 0.02, wood);
    for (let i = -3; i <= 3; i++) s.box([u - w / 2 - 0.03, Y + top + 0.06, v + i * 0.27], [0.012, 0.05, 0.05], trim, [Math.PI / 4, 0, 0]);
  }
  // Pictures: a boat, a mosque dome, a sunset.
  const picture = (u: number, y: number, v: number, w: number, h: number, colors: string[], face: number) => {
    s.box([u, Y + y, v], [0.03, h + 0.08, w + 0.08], '#5c3b22');
    colors.forEach((c, i) => s.box([u + face * 0.018, Y + y + h / 2 - (h * (i + 0.5)) / colors.length, v], [0.01, h / colors.length, w], c));
  };
  picture(1.78, 1.6, 7.2, 0.9, 0.6, ['#f0b04a', '#e07a4a', '#35607a', '#24475c'], 1);
  picture(-4.9, 1.65, 10.95, 0.62, 0.5, ['#a9d2e4', '#dfe9e8', '#5f8a4a'], 1);
  // Hanging lamps and a fan.
  for (const [u, v] of [[-2.2, 8.2], [-2.6, 10.9], [3.3, 9.2]]) {
    s.rod([u, Y + 2.15, v], [u, Y + 2.67, v], 0.01, 0.01, '#222', 4);
    s.lathe([u, Y + 1.98, v], [[0.2, 0], [0.16, 0.1], [0.04, 0.18]], '#c98a4a', 16);
    lit.ball([u, Y + 2.0, v], 0.07, '#fff1cf', [1, 0.8, 1], 10);
  }
  s.rod([-0.6, Y + 2.45, 9.6], [-0.6, Y + 2.67, 9.6], 0.06, 0.05, '#e9e6dc', 10);
  for (let i = 0; i < 3; i++) s.pad([-0.6 + Math.cos(i * 2.094) * 0.42, Y + 2.46, 9.6 + Math.sin(i * 2.094) * 0.42], [0.66, 0.015, 0.13], 0.006, '#b98a5a', [0, -i * 2.094, 0.0]);
}

function decks(k: Kit): void {
  const [deck, pile, plain, lit] = [k.of('Deck'), k.of('Pile'), k.of('Plain'), k.of('Lit')];
  const { gangway: g, deck: d, steps, jetty: j, head: h } = FLOORS;
  const PLANK = '#a98a64';
  for (const f of [d, j, h]) {
    deck.box([(f.u0 + f.u1) / 2, f.y0 - 0.06, (f.v0 + f.v1) / 2], [f.u1 - f.u0, 0.12, f.v1 - f.v0], PLANK);
    pile.box([(f.u0 + f.u1) / 2, f.y0 - 0.2, (f.v0 + f.v1) / 2], [f.u1 - f.u0 - 0.3, 0.18, f.v1 - f.v0 - 0.3], '#8a6f50');
    for (let v = f.v0 + 0.4; v <= f.v1; v += (f.v1 - f.v0 - 0.8) / Math.max(1, Math.round((f.v1 - f.v0) / 3))) {
      for (let u = f.u0 + 0.25; u <= f.u1; u += (f.u1 - f.u0 - 0.5) / Math.max(1, Math.round((f.u1 - f.u0) / 3.4))) pile.rod([u, -4, v], [u, f.y0 - 0.1, v], 0.12, 0.11, '#7a6248', 8);
    }
  }
  deck.bar([0, g.y0 - 0.06, g.v0], [0, g.y1 - 0.06, g.v1], g.u1 - g.u0, 0.12, PLANK);
  const n = 9;
  for (let i = 0; i < n; i++) deck.box([0, steps.y0 - ((i + 0.5) / n) * (steps.y0 - steps.y1) - 0.04, steps.v0 + ((i + 0.5) / n) * (steps.v1 - steps.v0)], [2.3, 0.08, 0.31], PLANK);
  for (const e of [-1, 1]) pile.bar([e * 1.18, steps.y0 - 0.2, steps.v0], [e * 1.18, steps.y1 - 0.15, steps.v1], 0.1, 0.26, '#7a6248');
  // Railings: round the deck but for its two ways out, and down both slopes.
  const rail = (a: V, b: V) => {
    const posts = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.4));
    const at = (t: number, y: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i <= posts; i++) plain.box(at(i / posts, 0.48), [0.08, 0.96, 0.08], TRIM);
    plain.bar(at(0, 0.96), at(1, 0.96), 0.12, 0.06, TRIM);
    for (const y of [0.2, 0.72]) plain.bar(at(0, y), at(1, y), 0.05, 0.05, TRIM);
    for (let i = 0; i < posts; i++) plain.bar(at(i / posts, 0.2), at((i + 1) / posts, 0.72), 0.03, 0.04, TRIM), plain.bar(at((i + 1) / posts, 0.2), at(i / posts, 0.72), 0.03, 0.04, TRIM);
  };
  const [L, R] = [d.u0 + 0.06, d.u1 - 0.06];
  for (const [u, e] of [[L, -1], [R, 1]]) {
    rail([u, Y, d.v0 + 0.06], [u, Y, d.v1 - 0.06]);
    for (const v of [d.v0 + 0.06, d.v1 - 0.06]) rail([u, Y, v], [e * 1.25, Y, v]);
    rail([e * 1.15, g.y0, g.v0], [e * 1.15, g.y1, g.v1]);
    rail([e * 1.2, steps.y0, steps.v0], [e * 1.2, steps.y1, steps.v1]);
  }
  // Along the jetty: cleats, tyres to lie against, and lamps.
  for (const v of [21.6, 27, 32.4]) for (const e of [-1, 1]) {
    plain.rod([e * 1.02, j.y0 + 0.07, v - 1.3], [e * 1.02, j.y0 + 0.07, v - 0.95], 0.03, 0.03, '#3a3f45', 8);
    pile.add(new THREE.TorusGeometry(0.27, 0.1, 8, 16), '#1f2022', new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(e * 1.27, j.y0 - 0.28, v), true);
  }
  for (const [u, v] of [[-1.05, 19.1], [-2.6, 39.2], [2.6, 39.2]]) {
    plain.rod([u, j.y0, v], [u, j.y0 + 2.3, v], 0.045, 0.035, '#2f3a3a', 8);
    plain.lathe([u, j.y0 + 2.42, v], [[0.2, 0], [0.06, 0.12], [0.01, 0.16]], '#2f3a3a', 12);
    lit.ball([u, j.y0 + 2.36, v], 0.11, '#fff1cf', [1, 1, 1], 10);
  }
  // The gateway at the head.
  for (const e of [-1, 1]) plain.rod([e * 2.2, h.y0, 36.4], [e * 2.2, h.y0 + 2.9, 36.4], 0.08, 0.07, TRIM, 10);
  plain.pad([0, h.y0 + 2.85, 36.4], [4.9, 0.62, 0.1], 0.04, '#1f5a4c');
  // Bench, pots of bougainvillea, washing on the line.
  const { bench, pots } = FURNITURE;
  for (let i = 0; i < 4; i++) deck.box([bench.u - 0.2 + i * 0.13, Y + 0.45, bench.v], [0.11, 0.04, bench.d], '#b98350');
  for (const e of [-1, 1]) plain.box([bench.u, Y + 0.22, bench.v + e * 0.8], [0.45, 0.44, 0.07], '#7a4a2a');
  for (let i = 0; i < 3; i++) {
    const v = pots.v - 0.65 + i * 0.65;
    plain.lathe([pots.u, Y, v], [[0.13, 0], [0.21, 0.3], [0.23, 0.32], [0.2, 0.34], [0.01, 0.3]], i % 2 ? '#3f6f8e' : '#b5653a', 16);
    for (let q = 0; q < 22; q++) {
      const [a, r, y] = [q * 2.4, 0.3 * Math.sqrt(q / 22), 0.5 + 0.42 * (1 - q / 22) + 0.1 * Math.sin(q * 5)];
      plain.ball([pots.u + Math.cos(a) * r, Y + y, v + Math.sin(a) * r], 0.085, q % 3 ? ['#d8327f', '#f08a3a', '#ec5aa0'][i] : '#3f7a3a', [1, 0.8, 1], 7);
    }
  }
  for (const v of [7, 11.5]) plain.rod([7.3, Y - 0.1, v], [7.3, Y + 2, v], 0.04, 0.04, '#7a6248', 6);
  plain.rod([7.3, Y + 1.9, 7], [7.3, Y + 1.9, 11.5], 0.008, 0.008, '#ddd', 4);
  for (const [i, c] of ['#d9493b', '#f2efe6', '#e2b22c', '#3c8f7a', '#7a5aa0'].entries()) {
    const v = 7.4 + i * 0.8;
    plain.quad([7.3, Y + 1.9, v], [7.3, Y + 1.9, v + 0.6], [7.42, Y + 1.15, v + 0.56], [7.36, Y + 1.1, v + 0.04], c, true);
  }
}

function yard(k: Kit): void {
  const [plain, lit] = [k.of('Plain'), k.of('Lit')];
  const ground = (u: number, v: number) => isletY(Math.hypot(u, v - YARD.v) / YARD.r);
  // Stepping stones from the gangway to the fire.
  for (let v = -3.2, i = 0; v > FIRE.v + 3; v -= 0.85, i++) plain.lathe([Math.sin(i * 1.9) * 0.16, ground(0, v) - 0.03, v], [[0.42 + 0.05 * Math.sin(i * 3), 0], [0.4, 0.07], [0.3, 0.085], [0.01, 0.09]], i % 2 ? '#a39c8c' : '#b3ac9b', 9, true, [1, 1, 0.8]);
  // A fire in a ring of stones, and logs to sit on.
  const y = ground(FIRE.u, FIRE.v);
  for (let i = 0; i < 11; i++) plain.ball([FIRE.u + Math.cos(i * 0.571) * 0.72, y + 0.06, FIRE.v + Math.sin(i * 0.571) * 0.72], 0.17, i % 2 ? '#8b8579' : '#77726a', [1, 0.75, 1], 8);
  for (let i = 0; i < 4; i++) plain.tube([[FIRE.u + Math.cos(i * 1.57) * 0.5, y + 0.06, FIRE.v + Math.sin(i * 1.57) * 0.5], [FIRE.u, y + 0.3, FIRE.v]], [0.06, 0.05], '#4a3423', 7, 0.2);
  for (let i = 0; i < 5; i++) lit.lathe([FIRE.u + Math.cos(i * 1.3) * 0.14, y + 0.12, FIRE.v + Math.sin(i * 1.3) * 0.14], [[0.05, 0], [0.09, 0.1], [0.05, 0.28 + 0.06 * (i % 3)], [0.005, 0.46 + 0.08 * (i % 3)]], ['#ffb43a', '#ff7a2a', '#ffd36a'][i % 3], 8);
  for (const l of LOGS) {
    const [c, s] = [Math.cos(l.turn + Math.PI / 2) * 0.75, Math.sin(l.turn + Math.PI / 2) * 0.75];
    const g = ground(l.u, l.v) + 0.2;
    plain.tube([[l.u - c, g, l.v - s], [l.u + c, g, l.v + s]], [0.24, 0.22], '#6a4d33', 12, 0.05);
    for (const e of [-1, 1]) plain.tube([[l.u + e * c * 1.004, g, l.v + e * s * 1.004], [l.u + e * c * 1.02, g, l.v + e * s * 1.02]], [0.19, 0.18], '#c9a273', 12, 0);
  }
  // The kitchen garden: a bed edged with planks, rows of greens, chillies and pineapples.
  const b = ground(GARDEN.u, GARDEN.v);
  plain.pad([GARDEN.u, b, GARDEN.v], [GARDEN.w, 0.34, GARDEN.d], 0.05, '#4a3423');
  for (const e of [-1, 1]) {
    plain.box([GARDEN.u, b + 0.06, GARDEN.v + (e * GARDEN.d) / 2], [GARDEN.w + 0.1, 0.36, 0.07], '#9a7a55');
    plain.box([GARDEN.u + (e * GARDEN.w) / 2, b + 0.06, GARDEN.v], [0.07, 0.36, GARDEN.d], '#9a7a55');
  }
  for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) {
    const [u, v] = [GARDEN.u - 1.5 + i * 0.43, GARDEN.v - 0.95 + row * 0.63];
    for (let q = 0; q < 6; q++) {
      const a = q * 1.05 + i;
      const reach = row === 3 ? 0.2 : 0.17;
      plain.tube([[u, b + 0.16, v], [u + Math.cos(a) * reach * 0.6, b + 0.32 + (row === 3 ? 0.08 : 0), v + Math.sin(a) * reach * 0.6], [u + Math.cos(a) * reach, b + 0.3, v + Math.sin(a) * reach]], [[0.02, 0.01], [0.05, 0.012], [0.012, 0.006]], ['#5f9c3a', '#3f7a35', '#79a94a', '#5a8a6a'][row], 5, 0.3);
    }
    if (row === 1) plain.tube([[u + 0.08, b + 0.33, v], [u + 0.1, b + 0.23, v + 0.02]], [0.018, 0.006], '#d9302a', 6);
    if (row === 3 && i % 2) plain.ball([u, b + 0.38, v], 0.075, '#d99a2f', [1, 1.35, 1], 9);
  }
}

export interface HomeScene {
  /** The house's own axes, for whoever walks there. */
  root: THREE.Group;
  setName(name: string): void;
  /** Which boats lie at the jetty: all of hers but the one she is out in. */
  berth(rig: Rig): void;
  /** Put her finds in the cabinet, and round the house. */
  show(hoard: Hoard): void;
  /** Those boats, for a hull to bump into. */
  moored(): { key: HullKey; body: ReturnType<typeof createBoat> }[];
  /** Rock the boats; from far away nothing is drawn. */
  update(eye: THREE.Vector3, surface: (x: number, z: number) => { height: number; nx: number; ny: number; nz: number }): void;
}

/** From here on the house is lost in the haze, its furniture and the boats well before. */
const [SIGHT, NEAR] = [420, 150];

export function buildHome(scene: THREE.Scene): HomeScene {
  const root = new THREE.Group();
  root.position.set(HOME.x, 0, HOME.z);
  root.rotation.y = HOME.yaw;
  const [shell, things] = [new Kit(), new Kit()];
  house(shell);
  decks(shell);
  inside(things);
  yard(things);
  const [, near] = [shell, things].map((k) => {
    const g = new THREE.Group();
    for (const [name, s] of k.parts) {
      if (s.empty) continue;
      const m = s.mesh(material(name));
      if (name === 'Lit') m.castShadow = false;
      g.add(m);
    }
    root.add(g);
    return g;
  });
  const sign = new THREE.Group();
  sign.position.set(0, FLOORS.head.y0 + 2.85, 36.4);
  near.add(sign);
  scene.add(root);
  // Her finds: one mesh for those under the lamps, one for those out of doors.
  const finds = [material('Room'), PAINT].map((m) => {
    const o = new THREE.Mesh(new THREE.BufferGeometry(), m);
    o.castShadow = o.receiveShadow = true;
    near.add(o);
    return o;
  });

  interface Moored { key: HullKey; boat: Boat; look: string; v: { body: ReturnType<typeof createBoat>; yaw: number } }
  const boats = new Map<HullKey, Moored>();
  return {
    root,
    setName(name) {
      for (const c of [...sign.children]) {
        const m = c as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        m.geometry.dispose();
        m.material.map?.dispose();
        m.material.dispose();
        m.removeFromParent();
      }
      for (const e of [-1, 1]) {
        const t = lettering(name ? `RUMAH ${name.toUpperCase()}` : 'RUMAH SAYA', 4.3, 0.46, '#f6e3a8');
        t.position.z = e * 0.056;
        t.rotation.y = e > 0 ? 0 : Math.PI;
        sign.add(t);
      }
    },
    berth(rig) {
      for (const key of Object.keys(HULLS) as HullKey[]) {
        const here = key !== rig.boat && rig.owned.includes(key);
        const old = boats.get(key);
        if (!here) {
          if (old) {
            old.boat.root.removeFromParent();
            old.boat.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
            boats.delete(key);
          }
          continue;
        }
        const look = lookOf({ ...rig, ...parkedOf(rig, key), boat: key });
        const text = JSON.stringify(look);
        if (old?.look === text) continue;
        if (old) {
          old.boat.wear(look);
          old.look = text;
          continue;
        }
        const boat = buildBoat(optionsOf(look));
        boat.crew.visible = false;
        const { x, z, yaw } = homeBerth(key);
        const body = createBoat([x, 0, z], yaw);
        body.hull = HULLS[key].shape;
        scene.add(boat.root);
        boats.set(key, { key, boat, look: text, v: { body, yaw } });
      }
    },
    show({ cabinet, placed }) {
      const [lamps, open] = [new Solid(), new Solid()];
      const { cols, tall } = CABINET;
      cabinet.forEach((what: Thing, i) => {
        const g = catchGeometry(what, true);
        // Whatever it is, it has to go in its niche.
        g.computeBoundingBox();
        const b = g.boundingBox!;
        const k = Math.min(1.5, (FURNITURE.cabinet.d / cols - 0.08) / (b.max.z - b.min.z), (tall - 0.09) / b.max.y, 0.34 / (b.max.x - b.min.x));
        const { u, y, v } = niche(i);
        lamps.take(g.applyMatrix4(place([u, y, v - ((b.max.z + b.min.z) / 2) * k], [0, 0, 0], [k, k, k])));
      });
      for (const p of placed) (indoors(p.u, p.v) ? lamps : open).take(catchGeometry(p, true).applyMatrix4(place([p.u, restAt(p.u, p.v) ?? Y, p.v], [0, p.yaw, 0])));
      [lamps, open].forEach((s, i) => {
        finds[i].geometry.dispose();
        finds[i].visible = !s.empty;
        finds[i].geometry = s.empty ? new THREE.BufferGeometry() : s.geometry();
      });
    },
    moored: () => [...boats.values()].map(({ key, v }) => ({ key, body: v.body })),
    update(eye, surface) {
      const d = Math.hypot(eye.x - HOME.x, eye.z - HOME.z);
      root.visible = d < SIGHT;
      near.visible = d < NEAR;
      for (const { boat, v } of boats.values()) {
        boat.root.visible = d < NEAR;
        if (boat.root.visible) float(boat.root, v, surface(v.body.pos[0], v.body.pos[2]));
      }
    },
  };
}
