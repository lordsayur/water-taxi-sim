import * as THREE from 'three';
import { DECK_Y } from '../shared/prefabs';
import { CABINET, COOP, FIRE, FLOORS, FURNITURE, GARDEN, HOME, HOUSE, HOUSE_WALLS, LOGS, STREET, WING, YARD, blocked, groundAt, homeBerth, indoors, isletY, niche, restAt, type HouseWall } from '../shared/home';
import { createBoat } from '../shared/boat';
import type { Hoard, Thing } from '../shared/fishing';
import { HULLS, lookOf, parkedOf, type HullKey, type Rig } from '../shared/rig';
import { buildBoat, lettering, optionsOf, type Boat } from './boatModel';
import { catchGeometry } from './catches';
import { float } from './river';
import { PAINT, Solid, place, type V } from './solid';
import { batched, lightAtNight, weathered } from './weather';
import { PORTAL } from './portal';

// The player's house on its islet, drawn from the plan in shared/home.ts (where one walks is
// worked out from the same numbers), and the boats that lie at its jetty. Home axes: x across,
// y up, z out over the river.

const Y = DECK_Y;
const [WALL, TRIM, SHUTTER, LINING, DADO] = ['#7fb7a6', '#f3eddc', '#c8643a', '#f1e7d0', '#a9c4b4'];
const [TILE, RIDGE] = ['#8f4733', '#672c1f'];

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
    if (!w.inside) {
      k.of('WallPaint').box(at(t, y, 0.036), size, WALL, [0, turn, 0]);
      // A sill board along the foot, and a plate under the eaves.
      if (!y0) k.of('Plain').box(at(t, 0.1, 0.09), [to - from, 0.2, 0.05], TRIM, [0, turn, 0]);
      if (y1 === HOUSE.eaves) k.of('Plain').box(at(t, y1 - 0.07, 0.09), [to - from, 0.14, 0.05], TRIM, [0, turn, 0]);
    }
    // Within, panelled to the sill under a rail, plastered above, with a cornice.
    for (const e of w.inside ? [-1, 1] : [-1]) {
      const room = k.of('Room');
      const strip = (a: number, b: number, thick: number, color: string) => {
        const [lo, hi] = [Math.max(a, y0), Math.min(b, y1)];
        if (hi - lo > 0.005) room.box(at(t, (lo + hi) / 2, e * (0.036 + thick / 2 - 0.035)), [to - from, hi - lo, thick], color, [0, turn, 0]);
      };
      strip(0, 0.88, 0.07, DADO);
      strip(0.88, HOUSE.eaves, 0.07, LINING);
      strip(0, 0.13, 0.1, TRIM);
      strip(0.86, 0.93, 0.11, TRIM);
      strip(HOUSE.eaves - 0.11, HOUSE.eaves, 0.12, TRIM);
      const n = Math.floor((to - from) / 0.32);
      if (!y0) for (let i = 1; i < n; i++) room.box(at(from + ((to - from) * i) / n, 0.49, e * 0.074), [0.03, Math.min(0.72, y1 - 0.14), 0.012], '#bcd3c5', [0, turn, 0]);
    }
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
    // Over it a fretwork transom, to let the breeze through: a sun with its rays, outside only.
    if (!w.inside) {
      const [lo, hi] = [y1 + 0.09, y1 + 0.42];
      trim.box(at(t, (lo + hi) / 2, 0.075), [wide, hi - lo, 0.02], '#3d5a52', [0, turn, 0]);
      for (const y of [lo, hi]) trim.box(at(t, y, 0.1), [wide + 0.1, 0.04, 0.05], TRIM, [0, turn, 0]);
      const rays = Math.round(wide / 0.16);
      for (let i = 0; i <= rays; i++) trim.bar(at(t + (i / rays - 0.5) * wide * 0.3, lo, 0.1), at(t + (i / rays - 0.5) * wide, hi, 0.1), 0.028, 0.03, TRIM);
    }
    if (!y0) {
      // The door stands open against the wall outside: framed, two carved panels, a brass ring.
      if (!w.inside) {
        const c = t + wide / 2 + wide * 0.46;
        trim.box(at(c, 1.03, 0.13), [wide * 0.88, 2.02, 0.05], SHUTTER, [0, turn, 0]);
        for (const [y, h] of [[0.55, 0.72], [1.48, 0.86]]) {
          trim.box(at(c, y, 0.16), [wide * 0.62, h, 0.02], '#a94f2b', [0, turn, 0]);
          trim.box(at(c, y, 0.172), [wide * 0.4, h * 0.62, 0.02], '#e09a4e', [0, turn, 0]);
          trim.box(at(c, y, 0.185), [0.2, 0.2, 0.02], '#f0d29a', [0, turn, Math.PI / 4]);
        }
        trim.ball(at(c + wide * 0.36, 1.02, 0.18), 0.04, '#e0b040', [1, 1, 1], 8);
      }
      continue;
    }
    trim.box(at(t, y0, 0.04), [wide + 0.24, 0.07, 0.3], TRIM, [0, turn, 0]);
    trim.box(at(t, (y0 + y1) / 2, 0), [0.04, y1 - y0, 0.05], TRIM, [0, turn, 0]);
    trim.box(at(t, y0 + (y1 - y0) * 0.68, 0), [wide, 0.04, 0.05], TRIM, [0, turn, 0]);
    // Louvred shutters folded back outside, a curtain gathered at each side within.
    if (!w.inside) {
      // A flower box under the sill.
      trim.box(at(t, y0 - 0.2, 0.24), [wide * 0.86, 0.2, 0.24], '#8a5a34', [0, turn, 0]);
      for (let i = 0; i < wide * 9; i++) trim.ball(at(t + ((i + 0.5) / (wide * 9) - 0.5) * wide * 0.8, y0 - 0.05 + 0.05 * Math.sin(i * 2.3), 0.24 + 0.05 * Math.cos(i * 3.1)), 0.075, ['#3f7a3a', '#e8557f', '#4d8a42', '#f2b63a'][i % 4], [1, 0.85, 1], 6);
    }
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
  const [paint, plain, room, roof] = [k.of('WallPaint'), k.of('Plain'), k.of('Room'), k.of('RoofTin')];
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
    for (const [d, c, s] of [[0.09, TILE, roof], [0, '#caa77a', k.of('Beam')]] as const) s.quad([-w, Y + a[1] + d, a[0]], [w, Y + a[1] + d, a[0]], [w, Y + b[1] + d, b[0]], [-w, Y + b[1] + d, b[0]], c, true);
    for (const e of [-1, 1]) plain.bar([e * w, Y + a[1] + 0.02, a[0]], [e * w, Y + b[1] + 0.02, b[0]], 0.05, 0.24, TRIM);
  };
  slope([vm, ridge], [v0 - over, eaves - fall * over]);
  slope([vm, ridge], [v1, eaves]);
  slope([v1, eaves], [15.5, eaves - 0.35]);
  plain.bar([-U - over, Y + ridge + 0.12, vm], [U + over, Y + ridge + 0.12, vm], 0.34, 0.1, RIDGE);
  for (const e of [-1, 1]) plain.bar([-U - over, Y + ridge + 0.1, vm], [-U - over - 0.0, Y + ridge + 0.75, vm + e * 0.5], 0.06, 0.12, TRIM), plain.bar([U + over, Y + ridge + 0.1, vm], [U + over, Y + ridge + 0.75, vm + e * 0.5], 0.06, 0.12, TRIM); // crossed finials
  // Along the ridge a row of carved crests; under the gables' bargeboards a fringe.
  for (let u = -U - 0.3; u <= U + 0.31; u += 0.53) plain.lathe([u, Y + ridge + 0.15, vm], [[0.07, 0], [0.09, 0.05], [0.03, 0.14], [0.055, 0.2], [0.005, 0.3]], RIDGE, 7);
  for (const s of [-1, 1]) for (const e of [-1, 1]) for (let i = 1; i < 12; i++) {
    const q = i / 12;
    plain.box([s * (U + over), Y + ridge - q * (ridge - eaves) - 0.16, vm + e * q * (v1 - vm)], [0.045, 0.17, 0.17], TRIM, [Math.PI / 4, 0, 0]);
  }
  frontGable(k);
  wing(k);
  // Porch posts with brackets, and a carved fascia.
  for (const u of [-5.4, -2, 2, 5.4]) {
    plain.box([u, Y + 1.18, 15.2], [0.13, 2.36, 0.13], TRIM);
    for (const e of [-1, 1]) plain.bar([u, Y + 1.85, 15.2], [u + e * 0.45, Y + 2.3, 15.2], 0.06, 0.06, TRIM);
  }
  // Turned balusters of the frieze between them, and ferns hung from it.
  for (const [a, b] of [[-5.4, -2], [2, 5.4]]) {
    plain.bar([a, Y + 2.02, 15.2], [b, Y + 2.02, 15.2], 0.06, 0.05, TRIM);
    for (let u = a + 0.17; u < b; u += 0.17) plain.box([u, Y + 2.17, 15.2], [0.045, 0.27, 0.045], TRIM);
    const u = (a + b) / 2;
    plain.rod([u, Y + 1.72, 15.2], [u, Y + 2, 15.2], 0.008, 0.008, '#3a3a34', 4);
    plain.lathe([u, Y + 1.5, 15.2], [[0.03, 0], [0.15, 0.08], [0.17, 0.2], [0.01, 0.2]], '#8a5a34', 12);
    for (let i = 0; i < 16; i++) {
      const [w, r] = [i * 2.4, 0.2 + 0.1 * ((i * 0.618) % 1)];
      plain.tube([[u, Y + 1.7, 15.2], [u + Math.cos(w) * r * 0.7, Y + 1.82, 15.2 + Math.sin(w) * r * 0.7], [u + Math.cos(w) * r * 1.4, Y + 1.5, 15.2 + Math.sin(w) * r * 1.4]], [[0.015, 0.01], [0.045, 0.01], [0.01, 0.006]], i % 2 ? '#4f8a3c' : '#6aa348', 5, 0.3);
    }
  }
  plain.box([0, Y + eaves - 0.42, 15.52], [(U + over) * 2, 0.2, 0.05], TRIM);
  for (let u = -U - over + 0.15; u < U + over; u += 0.3) plain.box([u, Y + eaves - 0.55, 15.52], [0.15, 0.15, 0.04], TRIM, [0, 0, Math.PI / 4]);
  // Porch lamp, house lamps, dish and water tank.
  k.of('Lit').ball([0, Y + 2.1, 14], 0.13, '#fff1cf', [1, 1, 1], 12);
  plain.rod([0, Y + 2.2, 14], [0, Y + 2.5, 14], 0.012, 0.012, '#222', 5);
  plain.lathe([3.4, Y + 4.1, 7.6], [[0.02, 0], [0.3, 0.06], [0.46, 0.18]], '#d5d8da', 18);
  k.of('Pile').box([-12.3, Y - 0.15, 7.4], [2, 0.2, 2], '#9a7a55');
  for (const [u, v] of [[-13.1, 6.6], [-13.1, 8.2], [-11.5, 6.6], [-11.5, 8.2]]) k.of('Pile').rod([u, -4, v], [u, Y - 0.2, v], 0.13, 0.12, '#7a6248', 8);
  plain.lathe([-12.3, Y - 0.05, 7.4], [[0.75, 0], [0.8, 0.1], [0.77, 0.5], [0.8, 0.55], [0.77, 1], [0.8, 1.05], [0.76, 1.5], [0.3, 1.75], [0.01, 1.78]], '#2f74a8', 22);
}

/** The gable over the front steps, let into the porch roof: a rising sun in fretwork. */
function frontGable(k: Kit): void {
  const { eaves, ridge, v0, v1 } = HOUSE;
  const [plain, roof] = [k.of('Plain'), k.of('RoofTin')];
  const [wide, low, high, front] = [2.1, eaves - 0.35, 3.9, 16];
  // Where its slopes run into the porch roof, the break above the front wall, and the main roof.
  const pitch = (ridge - eaves) / ((v1 - v0) / 2);
  const [back, turn] = [v1 - (high - eaves) / pitch, (wide * (high - eaves)) / (high - low)];
  for (const [lift, c, s] of [[0.09, TILE, roof], [0, '#caa77a', k.of('Beam')]] as const) for (const e of [-1, 1]) {
    const p = ([u, y, v]: V): V => [u * e, Y + y + lift, v];
    const [top, end, bend, foot, eave] = ([[0, high, front], [0, high, back], [turn, eaves, v1], [wide, low, 15.5], [wide, low, front]] as V[]).map(p);
    s.quad(top, end, bend, foot, c, true);
    s.quad(top, foot, eave, eave, c, true);
  }
  const [y0, y1] = [Y + low, Y + high];
  plain.quad([-wide + 0.15, y0, 15.7], [wide - 0.15, y0, 15.7], [0, y1 - 0.12, 15.7], [0, y1 - 0.12, 15.7], '#5f9a8a', true);
  for (const r of [0.34, 0.42]) for (let i = 0; i < 14; i++) {
    const [a, b] = [i, i + 1].map((q) => (q / 14) * Math.PI);
    plain.bar([Math.cos(a) * r, y0 + 0.12 + Math.sin(a) * r, 15.74], [Math.cos(b) * r, y0 + 0.12 + Math.sin(b) * r, 15.74], 0.05, 0.05, r < 0.4 ? '#e8b13a' : TRIM);
  }
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    // Each ray as far as the bargeboard.
    const far = Math.min(1.75, (high - low - 0.3) / (Math.sin(a) + ((high - low) / wide) * Math.abs(Math.cos(a)) + 1e-6));
    plain.bar([Math.cos(a) * 0.44, y0 + 0.12 + Math.sin(a) * 0.44, 15.74], [Math.cos(a) * far, y0 + 0.12 + Math.sin(a) * far, 15.74], i % 2 ? 0.05 : 0.09, 0.04, i % 2 ? '#e8b13a' : TRIM);
  }
  plain.box([0, y0 + 0.04, 15.76], [wide * 2, 0.16, 0.1], TRIM);
  for (const e of [-1, 1]) {
    plain.bar([0, y1 + 0.02, front], [e * wide, y0 + 0.02, front], 0.06, 0.24, TRIM);
    for (let i = 1; i < 9; i++) plain.box([(e * wide * i) / 9, y1 - ((y1 - y0) * i) / 9 - 0.16, front], [0.15, 0.15, 0.045], TRIM, [0, 0, Math.PI / 4]);
    plain.bar([0, y1 + 0.05, front], [e * 0.36, y1 + 0.62, front], 0.1, 0.06, TRIM); // crossed horns
  }
  plain.bar([0, y1 + 0.12, front], [0, y1 + 0.12, back], 0.28, 0.1, RIDGE);
}

/** The kitchen wing's own roof, gable and floor; its walls are among HOUSE_WALLS. */
function wing(k: Kit): void {
  const { u0, v0, v1, ridge } = WING;
  const { u: U, eaves } = HOUSE;
  const [plain, room] = [k.of('Plain'), k.of('Room')];
  const [vm, um, over] = [(v0 + v1) / 2, (u0 - U) / 2, 0.55];
  const fall = (ridge - eaves) / (v1 - vm);
  for (const [d, c, s] of [[0.09, TILE, k.of('RoofTin')], [0, '#caa77a', k.of('Beam')]] as const) for (const e of [-1, 1]) {
    s.quad([u0 - over, Y + ridge + d, vm], [-U, Y + ridge + d, vm], [-U, Y + eaves - over * fall + d, vm + e * (v1 - vm + over)], [u0 - over, Y + eaves - over * fall + d, vm + e * (v1 - vm + over)], c, true);
  }
  k.of('WallPaint').quad([u0, Y + eaves, v0], [u0, Y + eaves, v1], [u0, Y + ridge, vm], [u0, Y + ridge, vm], WALL, true);
  plain.bar([u0 - over, Y + ridge + 0.12, vm], [-U, Y + ridge + 0.12, vm], 0.3, 0.1, RIDGE);
  for (const e of [-1, 1]) {
    const low: V = [u0 - over, Y + eaves - over * fall + 0.02, vm + e * (v1 - vm + over)];
    plain.bar([u0 - over, Y + ridge + 0.02, vm], low, 0.05, 0.22, TRIM);
    plain.bar(low, [-U, low[1], low[2]], 0.05, 0.16, TRIM);
    plain.bar([u0 - over, Y + ridge + 0.05, vm], [u0 - over, Y + ridge + 0.6, vm + e * 0.36], 0.06, 0.1, TRIM);
    plain.box([u0, Y + eaves / 2, e > 0 ? v1 : v0], [0.2, eaves, 0.2], TRIM);
  }
  // A round vent in the gable, and the hob's flue.
  for (let i = 0; i < 12; i++) plain.bar([u0 - 0.03, Y + eaves + 0.55, vm], [u0 - 0.03, Y + eaves + 0.55 + Math.sin(i * 0.524) * 0.36, vm + Math.cos(i * 0.524) * 0.36], 0.04, 0.04, TRIM);
  plain.add(new THREE.TorusGeometry(0.38, 0.045, 6, 20), TRIM, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(u0 - 0.03, Y + eaves + 0.55, vm), true);
  plain.rod([-8.95, Y + 2.8, 7.1], [-8.95, Y + 4.25, 7.1], 0.11, 0.11, '#9aa1a5', 12);
  plain.lathe([-8.95, Y + 4.3, 7.1], [[0.2, 0], [0.02, 0.14]], '#7d8488', 12);
  // Tiles underfoot, in two shades.
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
    const [du, dv] = [(-U - u0) / 9, (v1 - v0) / 9];
    room.box([u0 + (i + 0.5) * du, Y + 0.012, v0 + (j + 0.5) * dv], [du - 0.012, 0.02, dv - 0.012], (i + j) % 2 ? '#d9cdb4' : '#b4664a');
  }
  room.box([um, Y + eaves, vm], [-U - u0, 0.06, v1 - v0], '#f4eedf');
}

function inside(k: Kit): void {
  const [s, lit] = [k.of('Room'), k.of('Lit')];
  const { bed, wardrobe, kitchen, table, sofa, shelf, cabinet, fridge, desk, coffee, plant, bedside, dresser } = FURNITURE;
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
  // Chairs drawn up to it, their backs carved.
  for (const [a, b, turn] of [[-0.32, 0.62, Math.PI], [0.32, 0.62, Math.PI], [-0.32, -0.62, 0], [0.32, -0.62, 0]]) {
    const [u, v, back] = [table.u + a, table.v + b, turn ? 1 : -1];
    s.pad([u, Y + 0.45, v], [0.4, 0.05, 0.38], 0.02, '#c98a4b');
    for (const e of [-1, 1]) {
      s.rod([u + e * 0.17, Y, v - back * 0.15], [u + e * 0.17, Y + 0.44, v - back * 0.15], 0.018, 0.022, '#7a4a2a', 6);
      s.rod([u + e * 0.17, Y, v + back * 0.17], [u + e * 0.17, Y + 0.98, v + back * 0.21], 0.02, 0.02, '#7a4a2a', 6);
    }
    for (const y of [0.66, 0.92]) s.pad([u, Y + y, v + back * 0.2], [0.36, 0.09, 0.025], 0.01, '#8a5a34');
    for (const e of [-0.09, 0, 0.09]) s.box([u + e, Y + 0.79, v + back * 0.2], [0.03, 0.2, 0.015], '#8a5a34');
  }
  // Refrigerator, hood over the hob, pans on a rail, tiles behind the worktop.
  s.pad([fridge.u, Y + 0.88, fridge.v], [fridge.w, 1.76, fridge.d], 0.05, '#e9eceb');
  for (const [y, h] of [[0.58, 1.08], [1.46, 0.56]]) s.pad([fridge.u + fridge.w / 2 + 0.01, Y + y, fridge.v], [0.035, h, fridge.d - 0.05], 0.015, '#f6f8f7');
  for (const [y, h] of [[0.85, 0.36], [1.36, 0.22]]) s.pad([fridge.u + fridge.w / 2 + 0.05, Y + y, fridge.v - 0.27], [0.025, h, 0.025], 0.008, '#a9b0b4');
  for (const [a, y, c] of [[0.05, 1.52, '#e2b22c'], [0.16, 1.42, '#c8643a'], [0.12, 1.02, '#3f6f8e']] as const) s.box([fridge.u + fridge.w / 2 + 0.03, Y + y, fridge.v + a], [0.01, 0.07, 0.06], c);
  s.lathe([kitchen.u - 0.02, Y + 1.58, kitchen.v - 0.65], [[0.4, 0], [0.4, 0.06], [0.14, 0.34], [0.12, 1.1]], '#b5bcc0', 4, false);
  for (let i = 0; i < 13; i++) for (let j = 0; j < 3; j++) s.box([kitchen.u - 0.305, Y + 1.0 + j * 0.155, kitchen.v - 1.2 + i * 0.2], [0.012, 0.145, 0.19], (i + j) % 2 ? '#f4efe2' : '#7fb0ae');
  s.rod([-7.7, Y + 2.2, 6.2], [-6.9, Y + 2.2, 6.2], 0.012, 0.012, '#7d6a4a', 6);
  for (const [i, c] of ['#3a3f45', '#b06a3a', '#c9ced1'].entries()) {
    s.rod([-7.6 + i * 0.3, Y + 1.92, 6.2], [-7.6 + i * 0.3, Y + 2.2, 6.2], 0.01, 0.01, '#55504a', 5);
    s.add(new THREE.CylinderGeometry(0.13 - i * 0.015, 0.11 - i * 0.015, 0.05, 16), c, place([-7.6 + i * 0.3, Y + 1.8, 6.19], [Math.PI / 2, 0, 0]), true);
  }
  // Coffee table with a tray, a newspaper and a bowl.
  s.pad([coffee.u, Y + 0.4, coffee.v], [coffee.w, 0.05, coffee.d], 0.02, '#9a6536');
  s.pad([coffee.u, Y + 0.16, coffee.v], [coffee.w - 0.12, 0.03, coffee.d - 0.14], 0.01, '#8a5a34');
  legs(coffee, 0.39, '#7a4a2a');
  s.lathe([coffee.u, Y + 0.425, coffee.v - 0.25], [[0.05, 0], [0.12, 0.05], [0.14, 0.09], [0.12, 0.08], [0.02, 0.02]], '#c9973f', 16);
  s.box([coffee.u + 0.02, Y + 0.432, coffee.v + 0.25], [0.26, 0.012, 0.36], '#e9e6dc', [0, 0.25, 0]);
  s.box([coffee.u + 0.02, Y + 0.44, coffee.v + 0.3], [0.2, 0.004, 0.12], '#7d8488', [0, 0.25, 0]);
  // Desk under the window: the radio, a lamp, books; its chair.
  s.pad([desk.u, Y + 0.74, desk.v], [desk.w, 0.05, desk.d], 0.015, '#8a5a34');
  legs(desk, 0.72, '#6a3f22');
  s.pad([desk.u + 0.55, Y + 0.6, desk.v], [0.5, 0.24, desk.d - 0.08], 0.015, '#96602f');
  s.pad([desk.u - 0.5, Y + 0.89, desk.v - 0.05], [0.44, 0.25, 0.16], 0.03, '#b5483a');
  s.add(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16), '#2a2522', place([desk.u - 0.6, Y + 0.89, desk.v + 0.035], [Math.PI / 2, 0, 0]), true);
  s.box([desk.u - 0.42, Y + 0.92, desk.v + 0.035], [0.17, 0.07, 0.01], '#f0e4bd');
  for (const [i, c] of ['#3f6f8e', '#7a9a55', '#c8643a', '#e2b22c', '#6a3f6a'].entries()) s.box([desk.u + 0.32 + i * 0.055, Y + 0.89, desk.v - 0.12], [0.045, 0.22 + 0.03 * (i % 3), 0.17], c);
  s.pad([desk.u - 0.05, Y + 0.45, desk.v + 0.55], [0.42, 0.06, 0.38], 0.02, '#c98a4b');
  for (const e of [-1, 1]) for (const f of [-1, 1]) s.rod([desk.u - 0.05 + e * 0.17, Y, desk.v + 0.55 + f * 0.15], [desk.u - 0.05 + e * 0.15, Y + 0.43, desk.v + 0.55 + f * 0.13], 0.018, 0.02, '#7a4a2a', 6);
  // A palm in a glazed jar.
  s.lathe([plant.u, Y, plant.v], [[0.12, 0], [0.2, 0.18], [0.2, 0.32], [0.14, 0.4], [0.17, 0.43], [0.01, 0.4]], '#35607a', 18);
  for (let i = 0; i < 13; i++) {
    const [a, up] = [i * 2.4, 1.05 + 0.35 * ((i * 0.618) % 1)];
    s.tube([[plant.u, Y + 0.4, plant.v], [plant.u + Math.cos(a) * 0.12, Y + up, plant.v + Math.sin(a) * 0.12], [plant.u + Math.cos(a) * 0.36, Y + up - 0.12, plant.v + Math.sin(a) * 0.36]], [[0.012, 0.008], [0.06, 0.008], [0.008, 0.005]], i % 2 ? '#3f7a3a' : '#5c9a48', 6, 0.3);
  }
  // Bedroom: a table and lamp by the bed, a dresser with its looking-glass, a mat.
  s.pad([bedside.u, Y + 0.26, bedside.v], [bedside.w, 0.52, bedside.d], 0.02, '#8a5a34');
  s.box([bedside.u, Y + 0.36, bedside.v - bedside.d / 2 - 0.005], [0.34, 0.16, 0.02], '#a06c40');
  s.lathe([bedside.u, Y + 0.52, bedside.v], [[0.07, 0], [0.03, 0.05], [0.05, 0.12], [0.015, 0.2]], '#3f8f8a', 12);
  lit.lathe([bedside.u, Y + 0.72, bedside.v], [[0.13, 0], [0.08, 0.16]], '#ffe6b0', 14);
  s.pad([dresser.u, Y + 0.38, dresser.v], [dresser.w, 0.76, dresser.d], 0.02, '#8a5a34');
  for (const e of [-1, 1]) for (const y of [0.22, 0.54]) {
    s.pad([dresser.u + e * 0.28, Y + y, dresser.v + dresser.d / 2], [0.5, 0.27, 0.025], 0.01, '#a06c40');
    s.ball([dresser.u + e * 0.28, Y + y, dresser.v + dresser.d / 2 + 0.025], 0.018, '#d9b24a', [1, 1, 1], 7);
  }
  s.tube([[dresser.u + 0.36, Y + 0.76, dresser.v], [dresser.u + 0.36, Y + 1.0, dresser.v - 0.02], [dresser.u + 0.36, Y + 1.24, dresser.v - 0.04]], [[0.05, 0.015], [0.19, 0.016], [0.06, 0.015]], '#c9973f', 18);
  s.tube([[dresser.u + 0.36, Y + 0.84, dresser.v + 0.01], [dresser.u + 0.36, Y + 1.0, dresser.v], [dresser.u + 0.36, Y + 1.18, dresser.v - 0.02]], [[0.05, 0.016], [0.155, 0.017], [0.06, 0.016]], '#bcd8e2', 18);
  for (const [i, c] of ['#d98aa8', '#7fb0ae', '#e2b84c'].entries()) s.lathe([dresser.u - 0.4 + i * 0.14, Y + 0.76, dresser.v], [[0.035, 0], [0.04, 0.07], [0.015, 0.1], [0.018, 0.13]], c, 10);
  s.pad([3.0, Y + 0.035, 8.7], [1.5, 0.02, 1.1], 0.008, '#2f6f6d');
  s.pad([3.0, Y + 0.044, 8.7], [1.26, 0.016, 0.86], 0.006, '#e9dcc0');
  s.pad([3.0, Y + 0.052, 8.7], [0.9, 0.014, 0.5], 0.005, '#c8643a');
  // Overhead: dark beams across the ceiling. On the wall a brass gong, a clock and a rack of hats.
  for (const v of [7.3, 8.95, 10.6, 12.1]) s.box([0, Y + 2.62, v], [HOUSE.u * 2 - 0.15, 0.13, 0.13], '#6a4327');
  for (const u of [-8, -6.4]) s.box([u, Y + 2.62, (WING.v0 + WING.v1) / 2], [0.12, 0.13, WING.v1 - WING.v0 - 0.15], '#6a4327');
  s.add(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 28), '#c9973f', place([-3.95, Y + 1.72, 12.47], [Math.PI / 2, 0, 0]), true).ball([-3.95, Y + 1.72, 12.44], 0.09, '#e6bd62', [1, 1, 0.6], 12);
  s.add(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 24), '#6a3f22', place([-0.95, Y + 2.3, 6.1], [Math.PI / 2, 0, 0]), true);
  s.add(new THREE.CylinderGeometry(0.145, 0.145, 0.045, 24), '#f7f3e6', place([-0.95, Y + 2.3, 6.105], [Math.PI / 2, 0, 0]), true);
  s.box([-0.95, Y + 2.345, 6.135], [0.014, 0.09, 0.008], '#222');
  s.box([-0.915, Y + 2.3, 6.135], [0.07, 0.014, 0.008], '#222');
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
  // Dresser with a television (its screen is hung in buildHome), books and a racing cup.
  s.pad([shelf.u, Y + 0.3, shelf.v], [shelf.w, 0.6, shelf.d], 0.02, '#8a5a34');
  for (const e of [-1, 1]) s.pad([shelf.u - shelf.w / 2 - 0.01, Y + 0.3, shelf.v + e * 0.42], [0.025, 0.5, 0.78], 0.01, '#a06c40');
  s.pad([TV.u + 0.05, TV.y, TV.v], [0.08, TV.h + 0.07, TV.w + 0.07], 0.015, '#14171a');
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
  picture(1.6, 1.85, 11.3, 1.1, 0.5, ['#a9d2e4', '#dfe9e8', '#5f8a4a'], -1);
  // Hanging lamps and a fan.
  for (const [u, v] of [[-7, 8.6], [-2.6, 10.9], [3.3, 9.2], [-3.1, 7.9]]) {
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
    if (e < 0) rail([u, Y, d.v0 + 0.06], [u, Y, d.v1 - 0.06]);
    else for (const [a, b] of [[d.v0 + 0.06, STREET.v0], [STREET.v1, d.v1 - 0.06]]) rail([u, Y, a], [u, Y, b]); // open to the village
    for (const v of [d.v0 + 0.06, d.v1 - 0.06]) rail([u, Y, v], [e * 1.25, Y, v]);
    rail([e * 1.15, g.y0, g.v0], [e * 1.15, g.y1, g.v1]);
    rail([e * 1.2, steps.y0, steps.v0], [e * 1.2, steps.y1, steps.v1]);
  }
  // Braces between the piles under the deck.
  for (const v of [d.v0 + 0.4, d.v1 - 0.4]) for (let u = d.u0 + 0.3; u < d.u1 - 3; u += 3.5) {
    pile.bar([u, 0.5, v], [u + 3.4, d.y0 - 0.35, v], 0.07, 0.1, '#7a6248');
    pile.bar([u + 3.4, 0.5, v], [u, d.y0 - 0.35, v], 0.07, 0.1, '#7a6248');
  }
  sunDeck(k);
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
  for (const v of [5.4, 9.9]) plain.rod([7.3, Y - 0.1, v], [7.3, Y + 2, v], 0.04, 0.04, '#7a6248', 6);
  plain.rod([7.3, Y + 1.9, 5.4], [7.3, Y + 1.9, 9.9], 0.008, 0.008, '#ddd', 4);
  for (const [i, c] of ['#d9493b', '#f2efe6', '#e2b22c', '#3c8f7a', '#7a5aa0'].entries()) {
    const v = 5.8 + i * 0.8;
    plain.quad([7.3, Y + 1.9, v], [7.3, Y + 1.9, v + 0.6], [7.42, Y + 1.15, v + 0.56], [7.36, Y + 1.1, v + 0.04], c, true);
  }
}

/** The open deck in front of the kitchen: a table under a parasol, deck chairs, fishing gear, and lights strung over it. */
function sunDeck(k: Kit): void {
  const [plain, lit, deck] = [k.of('Plain'), k.of('Lit'), k.of('Deck')];
  const { parasol: p, crates: c } = FURNITURE;
  plain.lathe([p.u, Y + 0.7, p.v], [[0.02, 0], [0.56, 0.005], [0.57, 0.03], [0.02, 0.045]], '#e9e2cf', 24);
  plain.lathe([p.u, Y, p.v], [[0.28, 0], [0.24, 0.06], [0.05, 0.09]], '#4b5058', 16);
  plain.rod([p.u, Y, p.v], [p.u, Y + 2.5, p.v], 0.028, 0.024, '#c9b28a', 8);
  for (let i = 0; i < 8; i++) {
    const at = (j: number, r: number, y: number): V => [p.u + Math.cos((j * Math.PI) / 4) * r, Y + y, p.v + Math.sin((j * Math.PI) / 4) * r];
    plain.quad(at(i, 1.5, 2.02), at(i + 1, 1.5, 2.02), at(i + 1, 0.02, 2.52), at(i, 0.02, 2.52), i % 2 ? '#f4efe0' : '#d8573a', true);
    plain.quad(at(i, 1.5, 2.02), at(i + 1, 1.5, 2.02), at(i + 1, 1.51, 1.86), at(i, 1.51, 1.86), i % 2 ? '#d8573a' : '#f4efe0', true);
  }
  plain.lathe([p.u + 0.2, Y + 0.745, p.v + 0.15], [[0.05, 0], [0.08, 0.02], [0.09, 0.16], [0.05, 0.2]], '#9fd0d8', 14);
  for (const [a, b] of [[-0.28, 0.1], [0.05, -0.32]]) plain.lathe([p.u + a, Y + 0.745, p.v + b], [[0.03, 0], [0.036, 0.1], [0.03, 0.1], [0.026, 0.01]], '#f0b04a', 10);
  // Two slung chairs, looking out at the river.
  for (const [u, v, turn, cloth] of [[-9.7, 12.2, 0.5, '#3f8f8a'], [-6.9, 13.7, -0.35, '#e2b22c']] as const) {
    const at = (x: number, y: number, z: number): V => [u + x * Math.cos(turn) + z * Math.sin(turn), Y + y, v - x * Math.sin(turn) + z * Math.cos(turn)];
    for (const e of [-0.3, 0.3]) {
      plain.bar(at(e, 0.03, 0.45), at(e, 0.95, -0.5), 0.05, 0.04, '#9a6536');
      plain.bar(at(e, 0.03, -0.4), at(e, 0.42, 0.5), 0.05, 0.04, '#9a6536');
    }
    const seat: V[] = [[0, 0.93, -0.48], [0, 0.55, -0.22], [0, 0.33, 0.06], [0, 0.4, 0.48]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
      const [x0, x1] = [-0.27 + j * 0.135, -0.135 + j * 0.135];
      plain.quad(at(x0, seat[i][1], seat[i][2]), at(x1, seat[i][1], seat[i][2]), at(x1, seat[i + 1][1], seat[i + 1][2]), at(x0, seat[i + 1][1], seat[i + 1][2]), j % 2 ? '#f4efe0' : cloth, true);
    }
  }
  // Crates and crab pots, floats on a net thrown over the rail.
  for (const [u, y, v, turn] of [[-0.22, 0.2, -0.2, 0.1], [0.3, 0.2, 0.24, -0.25], [-0.1, 0.6, 0, 0.4]]) {
    for (let i = 0; i < 3; i++) for (const e of [-1, 1]) {
      const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
      deck.box([c.u + u + e * 0.24 * sn, Y + y - 0.13 + i * 0.13, c.v + v + e * 0.24 * cs], [0.52, 0.1, 0.025], '#c09a68', [0, turn, 0]);
      deck.box([c.u + u + e * 0.25 * cs, Y + y - 0.13 + i * 0.13, c.v + v - e * 0.25 * sn], [0.025, 0.1, 0.48], '#b08a58', [0, turn, 0]);
    }
  }
  for (const [i, col] of ['#e0531f', '#f2c41d', '#e0531f', '#ffffff'].entries()) plain.ball([c.u - 0.72, Y + 0.72 - 0.12 * (i % 2), c.v - 1.6 + i * 0.42], 0.11, col, [1, 1, 1], 10);
  for (let i = 0; i < 9; i++) plain.bar([c.u - 0.69, Y + 0.98, c.v - 1.8 + i * 0.2], [c.u - 0.7, Y + 0.25, c.v - 1.9 + i * 0.2 + 0.2 * (i % 2)], 0.012, 0.012, '#4f7f7a');
  // Bulbs on a line from post to post and back to the eaves.
  const posts: V[] = [[-5.4, Y + 2.35, 15.2], [-10.85, Y + 2.7, 15.85], [-10.85, Y + 2.7, 10.9], [-5.6, Y + 2.45, 10.6]];
  for (const q of posts.slice(1, 3)) plain.rod([q[0], Y, q[2]], q, 0.045, 0.035, '#7a6248', 8);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 14; j++) {
    const on = (t: number): V => [posts[i][0] + (posts[i + 1][0] - posts[i][0]) * t, posts[i][1] + (posts[i + 1][1] - posts[i][1]) * t - 0.42 * Math.sin(t * Math.PI), posts[i][2] + (posts[i + 1][2] - posts[i][2]) * t];
    const [a, b] = [on(j / 14), on((j + 1) / 14)];
    plain.bar(a, b, 0.012, 0.012, '#23262b');
    if (j) lit.ball([a[0], a[1] - 0.06, a[2]], 0.05, ['#ffe2a0', '#ffb98a', '#ffe2a0', '#bfe8d0'][j % 4], [1, 1.2, 1], 7);
  }
  // A songbird's cage by the front door.
  const cage: V = [-1.35, Y + 1.72, 14.6];
  for (let i = 0; i < 12; i++) {
    const [x, z] = [Math.cos(i * 0.524) * 0.15, Math.sin(i * 0.524) * 0.15];
    plain.tube([[cage[0] + x, cage[1], cage[2] + z], [cage[0] + x, cage[1] + 0.28, cage[2] + z], [cage[0], cage[1] + 0.44, cage[2]]], [0.006, 0.006, 0.006], '#c9973f', 4);
  }
  plain.lathe(cage, [[0.01, -0.02], [0.16, -0.01], [0.16, 0.02], [0.01, 0.02]], '#8a5a34', 14);
  plain.rod([cage[0], cage[1] + 0.44, cage[2]], [cage[0], Y + 2.42, cage[2]], 0.006, 0.006, '#23262b', 4);
  plain.ball([cage[0], cage[1] + 0.13, cage[2]], 0.045, '#e8b13a', [0.8, 1, 1.4], 8);
}

/** The chickens' cage: a timber frame with wire between, under a roof of palm thatch, door to the house. */
function coop(k: Kit, y: number): void {
  const [s, timber, thatch] = [k.of('Plain'), k.of('Deck'), k.of('Thatch')];
  const { u, v, w, d } = COOP;
  const [wood, dark, wire] = ['#9a6f45', '#6d4a2c', '#c9ccc6'];
  const tall = 1.5;
  thatch.box([u, y, v], [w, 0.1, d], '#b99a62'); // straw
  for (const [a, b, long, turn] of [[0, 1, w, 0], [0, -1, w, 0], [1, 0, d, Math.PI / 2], [-1, 0, d, Math.PI / 2]]) {
    const at = (t: number, h: number): V => [u + (a * w) / 2 + (turn ? 0 : t), y + h, v + (b * d) / 2 + (turn ? t : 0)];
    for (const h of [0.1, 0.75, tall]) timber.bar(at(-long / 2, h), at(long / 2, h), 0.08, 0.08, wood);
    const n = Math.round(long / 0.2);
    for (let i = 1; i < n; i++) s.bar(at((i / n - 0.5) * long, 0.1), at((i / n - 0.5) * long, tall), 0.014, 0.014, wire);
    for (let h = 0.26; h < tall; h += 0.16) s.bar(at(-long / 2, h), at(long / 2, h), 0.012, 0.012, wire);
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) timber.box([u + (a * w) / 2, y + tall / 2, v + (b * d) / 2], [0.11, tall + 0.1, 0.11], dark);
  // The door, with its bolt.
  for (const e of [-0.42, 0.42]) s.box([u + e, y + 0.62, v + d / 2 + 0.06], [0.08, 1.1, 0.06], '#c8643a');
  for (const h of [0.12, 1.13]) s.box([u, y + h, v + d / 2 + 0.06], [0.92, 0.08, 0.06], '#c8643a');
  s.bar([u - 0.42, y + 0.14, v + d / 2 + 0.06], [u + 0.42, y + 1.1, v + d / 2 + 0.06], 0.06, 0.04, '#c8643a');
  s.box([u + 0.5, y + 0.66, v + d / 2 + 0.1], [0.2, 0.05, 0.05], '#4a4d50');
  // Thatch, in courses.
  for (const e of [-1, 1]) for (let i = 0; i < 5; i++) thatch.box([u, y + tall + 0.1 + i * 0.125, v + e * (d / 2 + 0.16 - i * 0.29)], [w + 0.5 - (i % 2) * 0.06, 0.07, 0.42], i % 2 ? '#a58a55' : '#8f7443', [e * 0.42, 0, 0]);
  thatch.box([u, y + tall + 0.68, v], [w + 0.56, 0.1, 0.3], '#75603a');
  // Outside, a trough of water and a basin of corn.
  s.box([u - w / 2 - 0.45, y + 0.08, v], [0.34, 0.18, 1.1], dark);
  s.box([u - w / 2 - 0.45, y + 0.165, v], [0.26, 0.02, 1.02], '#6fa9bd');
  s.lathe([u - w / 2 - 0.45, y, v + 1], [[0.12, 0], [0.22, 0.12], [0.2, 0.12], [0.01, 0.08]], '#4f86b8', 14);
  s.ball([u - w / 2 - 0.45, y + 0.08, v + 1], 0.16, '#e9bd3c', [1, 0.4, 1], 9);
}

function yard(k: Kit): void {
  const [plain, lit, deck] = [k.of('Plain'), k.of('Lit'), k.of('Deck')];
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
    deck.tube([[l.u - c, g, l.v - s], [l.u + c, g, l.v + s]], [0.24, 0.22], '#6a4d33', 12, 0.05);
    for (const e of [-1, 1]) plain.tube([[l.u + e * c * 1.004, g, l.v + e * s * 1.004], [l.u + e * c * 1.02, g, l.v + e * s * 1.02]], [0.19, 0.18], '#c9a273', 12, 0);
  }
  coop(k, ground(COOP.u, COOP.v));
  // Flowers about the lawn; the grass is in client/landmarks.ts.
  for (let i = 0; i < 90; i++) {
    const [a, d] = [i * 2.399963, 26 * Math.sqrt((i + 0.5) / 90)];
    const [u, v] = [Math.cos(a) * d, YARD.v + Math.sin(a) * d];
    if (blocked(u, v) || (Math.abs(u) < 1 && v > FIRE.v)) continue;
    const y = ground(u, v);
    if (i % 2) plain.rod([u, y, v], [u + 0.04, y + 0.26, v], 0.012, 0.009, '#7fae4c', 4).ball([u + 0.05, y + 0.27, v], 0.06, ['#f7da55', '#fff8ec', '#f27a9c'][((i - 1) / 2) % 3], [1, 0.6, 1], 6);
  }
  // The kitchen garden: a bed edged with planks, rows of greens, chillies and pineapples.
  const b = ground(GARDEN.u, GARDEN.v);
  plain.pad([GARDEN.u, b, GARDEN.v], [GARDEN.w, 0.34, GARDEN.d], 0.05, '#4a3423');
  for (const e of [-1, 1]) {
    deck.box([GARDEN.u, b + 0.06, GARDEN.v + (e * GARDEN.d) / 2], [GARDEN.w + 0.1, 0.36, 0.07], '#9a7a55');
    deck.box([GARDEN.u + (e * GARDEN.w) / 2, b + 0.06, GARDEN.v], [0.07, 0.36, GARDEN.d], '#9a7a55');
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
  /** Whether the television is what a ray meets first, from inside the room. */
  onTv(ray: THREE.Raycaster): boolean;
  /** Rock the boats; from far away nothing is drawn. */
  update(eye: THREE.Vector3, surface: (x: number, z: number) => { height: number; nx: number; ny: number; nz: number }): void;
}

/** The television on the living room wall: the middle of its screen, and its size. */
const TV = { u: 1.52, y: Y + 1.62, v: 11.2, w: 2, h: 1.125 };
/** What it shows: a title, then each game in turn, its picture cut out of one of the games' home page.
 * ponytail: names and places by hand; take a new picture and look at SLIDES when that page changes. */
const SLIDES: { name: string; about: string; x?: number; rim: string }[] = [
  { name: 'PLAY TOGETHER', about: 'One big screen. Your phones are the controllers', rim: '#ffd24a' },
  { name: 'COIN CLASH', about: 'Climb, grab the coins, shove your friends', x: 30, rim: '#ff9a4a' },
  { name: 'AYAM RUSH', about: 'Two neighbours, nineteen loose chickens', x: 355, rim: '#9cf04a' },
  { name: 'PANJAT KELAPA', about: 'Climb a coconut palm together', x: 682, rim: '#4af0c0' },
];
/** Call `play` each frame: it paints only when something on the screen changes, twice a second, and gives the light round it. */
function makeReel(): { map: THREE.CanvasTexture; play(): string } {
  const c = document.createElement('canvas');
  const [W, H] = [c.width, c.height] = [768, 432];
  const x = c.getContext('2d')!;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const page = new Image();
  page.src = './ad-coop-games.webp';
  let was = -1;
  const write = (text: string, y: number, size: number, color: string) => {
    x.font = `900 ${size}px system-ui, sans-serif`;
    x.lineWidth = size / 6;
    x.strokeText(text, W / 2, y, W - 40);
    x.fillStyle = color;
    x.fillText(text, W / 2, y, W - 40);
  };
  return { map, play() {
    const beat = Math.floor(performance.now() / 500);
    const { name, about, x: from, rim } = SLIDES[Math.floor(beat / 7) % SLIDES.length];
    if (beat === was || !page.complete) return rim;
    was = beat;
    x.fillStyle = '#2b2350';
    x.fillRect(0, 0, W, H);
    if (from !== undefined && page.naturalWidth) x.drawImage(page, from, 278, 312, 175, 0, 0, W, H);
    x.textAlign = 'center';
    x.lineJoin = 'round';
    x.strokeStyle = '#17122e';
    if (from === undefined) write('📺 📱📱📱📱', 120, 76, '#fff');
    write(name, from === undefined ? 232 : 84, 84, rim);
    write(about, from === undefined ? 290 : 134, 32, '#fff');
    x.fillStyle = beat % 2 ? '#ffd24a' : '#fff';
    x.beginPath();
    x.roundRect(W / 2 - 170, H - 100, 340, 76, 38);
    x.fill();
    x.fillStyle = '#17122e';
    x.font = '900 40px system-ui, sans-serif';
    x.fillText('▶ TAP TO PLAY', W / 2, H - 47, 310);
    map.needsUpdate = true;
    return rim;
  } };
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
  const reel = PORTAL ? null : makeReel(); // it is about another of our sites, so on a portal the screen is dark
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(TV.w, TV.h), new THREE.MeshBasicMaterial({ map: reel?.map, color: reel ? 0xffffff : 0x1b2226, toneMapped: false }));
  tv.position.set(TV.u, TV.y, TV.v);
  tv.rotation.y = -Math.PI / 2;
  near.add(tv);
  // Light all round its edge, on the wall behind.
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(TV.w + 0.2, TV.h + 0.2), new THREE.MeshBasicMaterial({ toneMapped: false }));
  rim.position.set(TV.u + 0.07, TV.y, TV.v);
  rim.rotation.y = tv.rotation.y;
  if (reel) near.add(rim);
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
      for (const p of placed) (indoors(p.u, p.v) ? lamps : open).take(catchGeometry(p, true).applyMatrix4(place([p.u, restAt(p.u, p.v) ?? groundAt(p.u, p.v) ?? Y, p.v], [0, p.yaw, 0])));
      [lamps, open].forEach((s, i) => {
        finds[i].geometry.dispose();
        finds[i].visible = !s.empty;
        finds[i].geometry = s.empty ? new THREE.BufferGeometry() : s.geometry();
      });
    },
    onTv: (ray) => ray.intersectObject(tv)[0]?.distance < 9 && ray.intersectObject(root, true)[0].object === tv,
    moored: () => [...boats.values()].map(({ key, v }) => ({ key, body: v.body })),
    update(eye, surface) {
      const d = Math.hypot(eye.x - HOME.x, eye.z - HOME.z);
      root.visible = d < SIGHT;
      near.visible = d < NEAR;
      if (reel && d < 40) rim.material.color.set(reel.play());
      for (const { boat, v } of boats.values()) {
        boat.root.visible = d < NEAR;
        if (boat.root.visible) float(boat.root, v, surface(v.body.pos[0], v.body.pos[2]));
      }
    },
  };
}
