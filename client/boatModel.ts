import * as THREE from 'three';
import { halfBeam } from '../shared/boat';
import { HULLS, insideOf, seatsIn, holdIn, type EngineKey, type HullKey, type InsideKey, type Look, type MarkKey, type PropKey, type RoofKey, type StickerKey, type Style } from '../shared/rig';
import { SHEET } from '../shared/drawing';
import { paintDrawing, sheetOf } from './pad';
import { buildPerson } from './people';
import { STANCE, hoverboardHull, underglow } from './hoverboard';
import { SADDLE, jetskiHull } from './jetski';
import { rudder, wings } from './seaplane';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flagMesh, printed } from './flag';
import { PAINT_MANY, Solid, baked, place, type V } from './solid';

// The water taxi, built from parts. A real Kampong Ayer boat is a long narrow plank hull
// with varnished gunwales and painted side bands. Slatted benches run down both sides, so
// passengers face each other over a narrow aisle; aft of them is a boarded platform, and behind
// it the boatman sits low at the starboard quarter, a bolster at his back and one hand on the
// tiller of a big outboard. Every part lives in a slot, so a garage can
// swap one without touching the rest:
//
//   const taxi = buildBoat({ canopy: 'awning', paint: { band: '#c0392b' } });
//   taxi.fit('engine', 'longtail'); taxi.repaint({ band: '#2d6cb5' });
//
// What a boatman adds for himself (sticker, words, neon, props) is `Trim`: `taxi.dress({ ... })`.
//
// To add an option, add a function to PARTS. To add a slot, add a key: `buildBoat`, `fit`
// and the Storybook controls all iterate the table. Parts are drawn for the standard hull, 8 m
// by 1.5 m, and stretched to the size of the one chosen (HULLS in shared/rig.ts), which the
// physics, client/ocean.ts and the seats (`seatsOf`) go by too. A racing crew is not stretched.
//
// Boat space: bow +z, up +y, y = 0 at the resting waterline, metres.

export interface BoatPaint {
  /** Varnished planking and frames. */
  wood: string;
  /** Upper side strake. */
  strake: string;
  /** The painted livery band under it. */
  band: string;
  /** The broad gunwale, and the pinstripes between the two. */
  stripe: string;
  /** Below the chine. */
  bottom: string;
  /** Inside of the hull. */
  inside: string;
  /** Benches and platform. */
  seat: string;
  /** Canopy cloth or boards. */
  canopy: string;
  /** Engine cowl, and the flash along it. */
  cowl: string;
  flash: string;
}

const STERN = -4;
const LEN = 8;
const T = 24; // stations along the hull

/** The hull's lines at t = 0 (transom) .. 1 (stem): half beam, sheer, keel. */
export function lines(t: number): { z: number; b: number; top: number; keel: number; chine: number } {
  const b = halfBeam(t);
  const top = 0.36 + 0.05 * (1 - t) + 0.56 * Math.max(0, (t - 0.4) / 0.6) ** 2.1;
  const rise = Math.max(0, (t - 0.66) / 0.34);
  const keel = -0.55 + 0.05 * (1 - t) + (top - 0.12 + 0.55) * rise ** 2.4;
  return { z: STERN + LEN * t, b, top, keel, chine: Math.min(keel + 0.2 + 0.1 * rise, top - 0.05) };
}

/** Hulls built of planks; the rest are moulded. */
const TIMBER: HullKey[] = ['plank', 'temuai', 'racer'];

const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mirror = (p: V): V => [-p[0], p[1], p[2]];
const FLOOR = -0.2;

/** One side's outline points at station t: gunwale, chine, keel; `inset` moves inboard. */
function section(t: number, inset = 0) {
  const l = lines(t);
  const b = Math.max(0.01, l.b - inset);
  return { gun: [b, l.top, l.z] as V, chine: [Math.max(0.008, b * 0.74), l.chine + inset, l.z] as V, keel: [0, l.keel + inset, l.z] as V };
}

/** The same paint on another plank: planks are three stations long, their butts staggered. */
const grain = (color: string, i: number, row: number): THREE.Color => {
  const n = Math.sin(Math.floor((i + row * 1.5) / 3) * 12.9898 + row * 78.233) * 43758.5453;
  return new THREE.Color(color).multiplyScalar(0.88 + 0.2 * (n - Math.floor(n)));
};

/** Aluminium tube and trim, and what a boat rubs against a stair with. */
const [ALLOY, RUBBER] = ['#d3d8da', '#3a2c24'];

type Part = (p: BoatPaint, o: BoatOptions) => THREE.Object3D;

/** `planked`, or moulded in one smooth piece. */
function hull(p: BoatPaint, planked = true): THREE.Object3D {
  const s = new Solid();
  const skin = (a: V, b: V, c: V, d: V, color: THREE.ColorRepresentation) => s.quad(d, c, b, a, color);
  const seam = new THREE.Color(p.strake).multiplyScalar(0.45);
  for (let i = 0; i < T; i++) {
    const [a, c] = [section(i / T), section((i + 1) / T)];
    const [ia, ic] = [section(i / T, 0.045), section((i + 1) / T, 0.045)];
    // Side strakes, top to bottom: two planks with the seam between, a pair of pinstripes, livery band.
    const cuts = planked ? [0, 0.235, 0.25, 0.42, 0.445, 0.5, 0.525, 1] : [0, 0.235, 0.25, 0.42, 0.5, 1];
    const colors = planked ? [grain(p.strake, i, 0), seam, grain(p.strake, i, 1), p.stripe, p.strake, p.stripe, p.band] : [p.strake, p.strake, p.strake, p.stripe, p.band];
    for (let k = 0; k < colors.length; k++) {
      const [a0, a1, c0, c1] = [mix(a.gun, a.chine, cuts[k]), mix(a.gun, a.chine, cuts[k + 1]), mix(c.gun, c.chine, cuts[k]), mix(c.gun, c.chine, cuts[k + 1])];
      skin(a1, c1, c0, a0, colors[k]);
      skin(mirror(a0), mirror(c0), mirror(c1), mirror(a1), colors[k]);
    }
    skin(a.keel, c.keel, c.chine, a.chine, p.bottom);
    skin(mirror(a.chine), mirror(c.chine), c.keel, a.keel, p.bottom);
    // Inside skin.
    skin(ia.gun, ic.gun, ic.chine, ia.chine, p.inside);
    skin(mirror(ia.chine), mirror(ic.chine), mirror(ic.gun), mirror(ia.gun), p.inside);
    // Rub rail and capped gunwale.
    for (const f of [(q: V) => q, mirror]) {
      s.bar(f(mix(a.gun, a.chine, 0.1)), f(mix(c.gun, c.chine, 0.1)), 0.05, 0.05, planked ? RUBBER : p.wood);
      // On planks a broad painted board, edged outside in bright metal.
      const w = planked ? 0.16 : 0.11;
      const cap = ({ gun: [x, y, z] }: typeof a): V => [Math.max(0.01, x - (planked ? 0.045 : 0.015)), y + 0.014, z];
      s.bar(f(cap(a)), f(cap(c)), w, 0.04, planked ? p.stripe : p.wood);
      if (planked) s.bar(f([a.gun[0] + 0.04, a.gun[1] + 0.008, a.gun[2]]), f([c.gun[0] + 0.04, c.gun[1] + 0.008, c.gun[2]]), 0.022, 0.05, ALLOY);
    }
  }
  // Transom: outside, inside, and its cap.
  const [o, n] = [section(0), section(0, 0.045)];
  for (const [q, zz, flip] of [[o, 0, false], [n, 0.07, true]] as const) {
    const pt = [q.gun, q.chine, q.keel, mirror(q.chine), mirror(q.gun)].map((v) => [v[0], v[1], v[2] + zz] as V);
    const tri = (a: V, b: V, c: V) => (flip ? s.quad(a, b, c, c, p.strake) : s.quad(c, b, a, a, p.strake));
    tri(pt[0], pt[1], pt[2]);
    tri(pt[0], pt[2], pt[3]);
    tri(pt[0], pt[3], pt[4]);
  }
  s.bar([-o.gun[0], o.gun[1] + 0.012, STERN + 0.03], [o.gun[0], o.gun[1] + 0.012, STERN + 0.03], 0.12, 0.05, p.wood);
  // The pad the engine is clamped to, inside and out.
  s.box([0, 0.2, STERN + 0.035], [0.46, 0.5, 0.13], p.wood);
  // Frames.
  for (let z = -3.2; z < 2.6; z += 0.72) {
    const f = section((z - STERN) / LEN, 0.05);
    for (const g of [(q: V) => q, mirror]) s.bar(g(f.gun), g(f.chine), 0.045, 0.05, p.wood);
  }
  // Stem post.
  const [t0, t1] = [lines(0.86), lines(1)];
  s.bar([0, t0.keel - 0.01, t0.z], [0, t1.keel + 0.02, t1.z + 0.01], 0.06, 0.08, p.wood);
  s.bar([0, t1.keel, t1.z + 0.01], [0, t1.top + 0.1, t1.z + 0.05], 0.07, 0.08, p.wood);
  const g = new THREE.Group();
  g.add(s.mesh());
  g.name = 'BoatHull';
  return g;
}

/** The long boat: the same planks, with the tall carved ends of the old temuai. */
function temuaiHull(p: BoatPaint): THREE.Object3D {
  const g = hull(p);
  const s = new Solid();
  const horn = (z: number, y: number, way: number, h: number) => {
    let last: V = [0, y, z];
    for (let i = 1; i <= 6; i++) {
      const k = i / 6;
      const next: V = [0, y + h * k, z + way * (0.34 * k - 0.42 * k * k)];
      s.bar(last, next, 0.09 - 0.04 * k, 0.17 - 0.1 * k, i > 4 ? p.stripe : p.strake);
      last = next;
    }
    s.ball(last, 0.05, p.stripe, [1, 1, 0.8], 8);
  };
  horn(3.96, lines(1).top, 1, 0.55);
  for (const side of [-1, 1]) s.bar([side * 0.58, lines(0).top, -3.95], [side * 0.6, lines(0).top + 0.34, -4.02], 0.05, 0.12, p.band);
  g.add(s.mesh());
  return g;
}

/** The racer: planks, with a low screen and a bright bow. */
function racerHull(p: BoatPaint): THREE.Object3D {
  const g = hull(p);
  const s = new Solid();
  const [a, b] = [lines(0.8), lines(0.768)];
  s.quad([-a.b * 0.9, a.top + 0.02, a.z], [a.b * 0.9, a.top + 0.02, a.z], [b.b * 0.86, a.top + 0.3, b.z], [-b.b * 0.86, a.top + 0.3, b.z], '#8fb6c4', true);
  s.bar([-b.b * 0.86, a.top + 0.3, b.z], [b.b * 0.86, a.top + 0.3, b.z], 0.03, 0.03, '#d9dde0');
  for (const x of [-0.09, 0.09]) for (let i = 0; i < 4; i++) {
    const [q, r] = [lines(0.8 + i * 0.045), lines(0.8 + (i + 1) * 0.045)];
    s.bar([x * (1 - i * 0.12), q.top + 0.004, q.z], [x * (1 - (i + 1) * 0.12), r.top + 0.004, r.z], 0.08, 0.02, p.stripe);
  }
  g.add(s.mesh());
  return g;
}

/** A white steel rail on stanchions round the gunwale, from station t0 to t1 on both sides. */
function rail(s: Solid, t0: number, t1: number, h: number): void {
  const n = 12;
  const at = (side: number, i: number, y: number): V => {
    const l = lines(t0 + ((t1 - t0) * i) / n);
    return [side * Math.max(0.02, l.b - 0.05), l.top + y, l.z];
  };
  for (const side of [-1, 1]) {
    for (const y of [h, h * 0.5]) s.tube(Array.from({ length: n + 1 }, (_, i) => at(side, i, y)), Array(n + 1).fill(y === h ? 0.016 : 0.01), '#e8eaea', 6);
    for (let i = 0; i <= n; i += 3) s.rod(at(side, i, 0), at(side, i, h), 0.014, 0.014, '#e8eaea', 6);
  }
}

/** The speedboat: moulded fibreglass, a raked screen across the bow and a pulpit rail. */
function speedHull(p: BoatPaint): THREE.Object3D {
  const g = hull(p, false);
  const s = new Solid();
  const n = 8;
  const base = lines(0.78);
  // The screen curves round from side to side.
  const at = (i: number, k: number): V => {
    const u = (i / n) * 2 - 1;
    return [u * base.b * (0.94 - 0.05 * k), base.top + 0.01 + k * 0.32 * (1 - 0.25 * u * u), base.z - 0.34 * u * u - 0.2 * k];
  };
  for (let i = 0; i < n; i++) {
    s.quad(at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1), '#7fa6b4', true);
    s.bar(at(i, 1), at(i + 1, 1), 0.026, 0.026, '#d9dde0');
    s.bar(at(i, 0), at(i + 1, 0), 0.03, 0.04, '#d9dde0');
  }
  rail(s, 0.84, 0.985, 0.2);
  // Rubber fender strip along the sheer.
  for (const side of [-1, 1]) s.tube(Array.from({ length: 13 }, (_, i): V => { const l = lines(i / 12); return [side * (l.b + 0.02), l.top - 0.03, l.z]; }), Array(13).fill(0.032), '#2a2d31', 7);
  g.add(s.mesh());
  return g;
}

/** The river cruiser: moulded, railed from end to end but for the gap at the bow where guests step off. */
function touristHull(p: BoatPaint): THREE.Object3D {
  const g = hull(p, false);
  const s = new Solid();
  rail(s, 0.08, 0.72, 0.3);
  // A boarding step on the foredeck with a non-slip tread.
  const l = lines(0.86);
  s.pad([0, l.top + 0.03, l.z], [l.b * 1.3, 0.05, 0.5], 0.02, '#dfe3e2');
  s.box([0, l.top + 0.058, l.z], [l.b * 1.15, 0.006, 0.42], '#33383d');
  g.add(s.mesh());
  return g;
}

/** The grand tour boat: moulded, a rubbing strake and railed all along, lifebuoys on the rail, steps on the foredeck. */
function ferryHull(p: BoatPaint): THREE.Object3D {
  const g = hull(p, false);
  const s = new Solid();
  rail(s, 0.06, 0.74, 0.3);
  rail(s, 0.86, 0.985, 0.22);
  for (const side of [-1, 1]) {
    s.tube(Array.from({ length: 17 }, (_, i): V => { const l = lines(i / 16); return [side * (l.b + 0.02), l.top - 0.05, l.z]; }), Array(17).fill(0.04), '#2a2d31', 7);
    for (const t of [0.18, 0.44]) {
      const l = lines(t);
      for (let i = 0; i < 8; i++) s.add(new THREE.TorusGeometry(0.15, 0.036, 6, 4, Math.PI / 4).rotateZ((i * Math.PI) / 4), i % 2 ? '#f4f1e6' : '#e0542a', place([side * (l.b + 0.035), l.top + 0.17, l.z], [0, Math.PI / 2, 0], [0.55, 1, 1]), true);
    }
  }
  for (const [t, h] of [[0.8, 0.05], [0.86, 0.04]]) {
    const l = lines(t);
    s.pad([0, l.top + h / 2, l.z], [l.b * 1.3, h, 0.24], 0.015, '#dfe3e2');
    s.box([0, l.top + h + 0.004, l.z], [l.b * 1.15, 0.006, 0.18], '#33383d');
  }
  g.add(s.mesh());
  return g;
}

/** The cargo boat: steel, with stout bulwarks round the hold, old tyres all along her, and a loading ramp folded up at the bow. */
function bargeHull(p: BoatPaint): THREE.Object3D {
  const g = hull(p, false);
  const s = new Solid();
  for (const side of [-1, 1]) {
    for (let i = 3; i < 16; i++) {
      const [a, b] = [lines(i / T), lines((i + 1) / T)];
      s.bar([side * a.b, a.top + 0.24, a.z], [side * b.b, b.top + 0.24, b.z], 0.05, 0.06, p.stripe);
      s.quad([side * a.b, a.top, a.z], [side * b.b, b.top, b.z], [side * b.b, b.top + 0.22, b.z], [side * a.b, a.top + 0.22, a.z], p.strake, true);
      if (i % 3 === 0) s.box([side * (a.b + 0.012), a.top + 0.11, a.z], [0.03, 0.24, 0.05], p.wood);
    }
    for (const t of [0.14, 0.26, 0.38, 0.5, 0.62, 0.74]) {
      const l = lines(t);
      s.add(new THREE.TorusGeometry(0.15, 0.055, 6, 12), '#1f2022', place([side * (l.b + 0.03), l.top - 0.16, l.z], [0, Math.PI / 2, 0], [0.62, 1, 1]), true);
    }
  }
  const [a, b] = [lines(0.88), lines(0.985)];
  s.box([0, a.top + 0.03, a.z], [a.b * 1.6, 0.04, 0.3], p.wood);
  for (const side of [-1, 1]) s.rod([side * a.b * 0.7, a.top + 0.03, a.z], [side * b.b * 2, b.top + 0.3, b.z], 0.02, 0.02, ALLOY, 6);
  g.add(s.mesh());
  return g;
}

/** The racing perahu: low and very long, painted lozenges down her sides, a horn at each end. */
function regattaHull(p: BoatPaint): THREE.Object3D {
  const g = hull(p, false);
  const s = new Solid();
  const horn = (z: number, y: number, way: number, h: number) => {
    const path = Array.from({ length: 9 }, (_, i): V => { const k = i / 8; return [0, y - 0.12 + (h + 0.12) * k ** 1.15, z + way * (0.3 * k - 0.36 * k ** 3)]; });
    s.tube(path, path.map((_, i): [number, number] => [0.055 - 0.004 * i, 0.12 - 0.011 * i]), p.strake, 10);
    for (const i of [2, 4, 6]) s.tube([path[i], mix(path[i], path[i + 1], 0.4)], [[0.062 - 0.004 * i, 0.128 - 0.011 * i], [0.06 - 0.004 * i, 0.124 - 0.011 * i]], i === 4 ? p.stripe : p.band, 10);
    s.ball(path[8], 0.055, '#c23b2c', [1, 1.2, 0.8], 10);
  };
  horn(3.97, lines(1).top, 1, 0.95);
  horn(-3.97, lines(0).top, -1, 0.7);
  for (let i = 2; i < T - 2; i += 2) for (const f of [(q: V) => q, mirror]) {
    const at = (j: number, k: number): V => { const q = section(j / T); const v = mix(q.gun, q.chine, k); return f([v[0] + 0.007, v[1], v[2]]); };
    s.quad(at(i, 0.27), at(i + 1, 0.16), at(i + 2, 0.27), at(i + 1, 0.39), i % 4 ? '#c23b2c' : p.band, true);
  }
  g.add(s.mesh());
  return g;
}

/** A plank floor over the bilge. */
function deck(p: BoatPaint): THREE.Object3D {
  const s = new Solid();
  const w = 0.115;
  const shade = new THREE.Color(p.wood);
  for (let k = -5; k <= 5; k++) {
    const x = k * w;
    let [z0, z1] = [NaN, NaN]; // where this plank is inside the hull at floor height
    for (let t = 0.012; t < 0.93; t += 0.01) {
      const q = section(t, 0.05);
      const h = (FLOOR - q.chine[1]) / (q.gun[1] - q.chine[1]);
      const half = q.chine[0] + (q.gun[0] - q.chine[0]) * Math.max(0, h);
      if (h > -0.2 && half > Math.abs(x) + w / 2) {
        if (Number.isNaN(z0)) z0 = q.gun[2];
        z1 = q.gun[2];
      }
    }
    if (Number.isNaN(z0)) continue;
    s.box([x, FLOOR, (z0 + z1) / 2], [w - 0.012, 0.03, z1 - z0], shade.clone().multiplyScalar(0.62 + 0.1 * ((k * 7 + 35) % 3)));
  }
  return s.mesh();
}

/** The planked foredeck and its coaming, where the slogan goes. */
function foredeck(p: BoatPaint, o: BoatOptions): THREE.Object3D {
  const s = new Solid();
  const [t0, n] = [0.76, 9];
  const y = (t: number) => lines(t).top - 0.012;
  for (let i = 0; i < n; i++) {
    const [ta, tb] = [t0 + ((1 - t0) * i) / n, t0 + ((1 - t0) * (i + 0.94)) / n];
    const [a, c] = [lines(ta), lines(tb)];
    const tone = new THREE.Color(p.wood).multiplyScalar(0.92 + 0.08 * (i % 3));
    s.quad([-c.b, y(tb), c.z], [c.b, y(tb), c.z], [a.b, y(ta), a.z], [-a.b, y(ta), a.z], tone, true);
  }
  if (TIMBER.includes(o.hull)) for (let i = 1; i < n - 1; i++) {
    // Painted, inside a border of the gunwale's colour.
    const [a, c] = [lines(t0 + ((1 - t0) * i) / n), lines(t0 + ((1 - t0) * (i + 1)) / n)];
    for (const [inset, h, color] of [[0.1, 0.003, p.stripe], [0.135, 0.006, p.strake]] as const) {
      const [wa, wc] = [Math.max(0.01, a.b - inset), Math.max(0.01, c.b - inset)];
      const at = (x: number, l: typeof a): V => [x, l.top - 0.012 + h, l.z];
      s.quad(at(-wc, c), at(wc, c), at(wa, a), at(-wa, a), color, true);
    }
  }
  const l = lines(t0);
  s.box([0, l.top - 0.03, l.z], [l.b * 2, 0.17, 0.04], p.stripe);
  // The headlamp on its post: what a boat steers by at night.
  const [x, h, z] = LAMP;
  s.rod([x, lines(0.93).top, z], [x, h - 0.06, z], 0.03, 0.026, '#c9ccd0');
  s.tube([[x, h, z - 0.1], [x, h, z - 0.04], [x, h, z + 0.05]], [0.045, 0.072, 0.082], '#23262b', 14);
  s.rod([x, h, z + 0.05], [x, h, z + 0.095], 0.088, 0.088, '#c9ccd0', 16);
  s.rod([x, h, z + 0.09], [x, h, z + 0.1], 0.072, 0.072, '#f5efd9', 16);
  const g = new THREE.Group();
  g.add(s.mesh(), beam(LAMP, 1.5, 9, 0.075));
  if (o.name) {
    const sign = lettering(o.name, l.b * 1.8, 0.14);
    sign.position.set(0, l.top - 0.03, l.z - 0.022);
    sign.rotation.y = Math.PI;
    g.add(sign);
  }
  return g;
}

/** Flat lettering on a canvas, dark on nothing. No DOM (tests): an empty group. */
export function lettering(text: string, w: number, h: number, color = '#1c1a17'): THREE.Object3D {
  if (typeof document === 'undefined') return new THREE.Group();
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, Math.round((512 * h) / w)];
  const x = c.getContext('2d')!;
  x.fillStyle = color;
  x.font = `800 ${Math.round(c.height * 0.8)}px system-ui, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 256, c.height / 2, 490);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
}

/** Where passengers sit: hips on the bench, turned to face across the boat (`facing`), staggered
 * so nobody's knees meet. And the boatman, at the starboard quarter, facing the bow. */
export const SEAT_Y = 0.12;
export const SEATS: V[] = [[0.45, SEAT_Y, 1.15], [-0.46, SEAT_Y, 0.5], [0.47, SEAT_Y, -0.2], [-0.47, SEAT_Y, -0.9], [0.46, SEAT_Y, -1.55], [-0.42, SEAT_Y, 1.8]];
/** Six a side on the cruiser. */
const CRUISE: V[] = Array.from({ length: 12 }, (_, i) => [i % 2 ? -0.47 : 0.47, SEAT_Y, 1.75 - i * 0.3]);
/** A place on the standard boat, on this one. */
export const aboard = ([x, y, z]: V, hull: HullKey): V => [x * HULLS[hull].shape.beam, y, z * HULLS[hull].shape.length];
/** Twelve a side on the grand tour boat. */
const COACH: V[] = Array.from({ length: 24 }, (_, i) => [i % 2 ? -0.47 : 0.47, SEAT_Y, 1.78 - i * 0.148]);
/** How much of her, bow first, `n` seats take up when the rest is hold: two abreast where she is broad enough. */
const spanFor = (hull: HullKey, n: number): number => {
  const { beam, length } = HULLS[hull].shape;
  return Math.min(3.5, (beam >= 1.4 ? Math.ceil(n / 2) * 0.55 : n * 0.65) / length);
};
/** Every place a passenger can sit on her as she is fitted out, bow first. */
export const seatsOf = (hull: HullKey, inside = insideOf(hull)): V[] => {
  const n = seatsIn({ boat: hull, inside });
  const all = hull === 'ferry' ? COACH : HULLS[hull].seats > SEATS.length ? CRUISE : SEATS;
  if (fixedPlaces(hull) || inside === 'benches' || inside === 'cushions') return all.slice(0, n).map((s) => aboard(s, hull));
  const long = inside === 'lounge' ? 3.5 : spanFor(hull, n);
  return Array.from({ length: n }, (_, i) => aboard([i % 2 ? -0.44 : 0.44, SEAT_Y, 1.85 - (i * (long - 0.2)) / Math.max(1, n - 1)], hull));
};
const fixedPlaces = (hull: HullKey): boolean => !!HULLS[hull].wings || !HULLS[hull].seats;
/** Where goods stand in her hold, on the floor behind the seats: abreast if she is broad, then a second layer. */
export const holdOf = (hull: HullKey, inside = insideOf(hull)): V[] => {
  const n = holdIn({ boat: hull, inside });
  if (!n) return [];
  const { beam, length } = HULLS[hull].shape;
  const from = BENCH[1] * length - spanFor(hull, seatsIn({ boat: hull, inside })) * length - 0.45;
  const rows = Math.max(1, Math.floor((from + 1.62 * length) / 0.74) + 1);
  const across = beam >= 1.4 ? [-0.29 * beam, 0.29 * beam] : [0];
  return Array.from({ length: n }, (_, i): V => {
    const layer = Math.floor(i / (rows * across.length));
    return [across[i % across.length], FLOOR + 0.04 + layer * 0.5, from - (Math.floor(i / across.length) % rows) * 0.74];
  });
};
export const facing = ([x]: V): number => (x > 0 ? -Math.PI / 2 : Math.PI / 2);
export const HELM: V = [-0.26, SEAT_Y, -3.28];
/** Where whoever steers this boat sits. */
export const helmOf = (hull: HullKey): V => (HULLS[hull].hovers ? STANCE : HULLS[hull].jet ? SADDLE : aboard(HELM, hull));
/** On her foredeck, clear of any roof: where the child dances, and where one stands to fish. */
export const FOREDECK: V = [0, lines(0.85).top, lines(0.85).z];
/** The benches run from the platform to the bow; the platform from PLATFORM[0] to the benches. */
const BENCH: [number, number] = [-1.7, 2.02];
const PLATFORM: [number, number] = [-2.62, -1.7];

/** Half the room inside the hull at seat height. */
function room(z: number): number {
  const q = section((z - STERN) / LEN, 0.05);
  return q.chine[0] + ((q.gun[0] - q.chine[0]) * (SEAT_Y - q.chine[1])) / (q.gun[1] - q.chine[1]);
}

/** Slats along a bench, `n` of them from the hull inwards, each `w` wide, as bars at height y. */
function slats(s: Solid, side: number, y: number, n: number, w: number, h: number, tone: (k: number) => THREE.ColorRepresentation, from = BENCH[0]): void {
  const bays = 5;
  for (let i = 0; i < bays; i++) {
    const [z0, z1] = [i, i + 1].map((k) => from + ((BENCH[1] - from) * k) / bays);
    for (let k = 0; k < n; k++) {
      const x = (z: number) => side * Math.max(0.05, room(z) - 0.02 - (k + 0.5) * w);
      s.bar([x(z0), y, z0], [x(z1), y, z1], w - 0.012, h, tone(k));
    }
  }
}

/** Benches from the bow back to `from`, the platform and the helm. */
function benches(p: BoatPaint, from = BENCH[0]): Solid {
  const s = new Solid();
  const tone = (k: number) => new THREE.Color(p.seat).multiplyScalar(0.86 + 0.07 * ((k * 5 + 2) % 4));
  for (const side of [-1, 1]) {
    if (from < BENCH[1]) slats(s, side, SEAT_Y - 0.015, 4, 0.088, 0.03, tone, from);
    // Legs and the rail the slats end on.
    for (let z = from + 0.05; z < BENCH[1]; z += 0.9) {
      const x = side * (room(z) - 0.35);
      s.bar([x, SEAT_Y - 0.05, z], [side * room(z), SEAT_Y - 0.05, z], 0.05, 0.05, p.wood);
      s.box([x, (SEAT_Y + FLOOR) / 2 - 0.03, z], [0.045, SEAT_Y - FLOOR - 0.05, 0.05], p.wood);
    }
  }
  // The platform, boarded across, over a locker.
  const n = 8;
  const step = (PLATFORM[1] - PLATFORM[0]) / n;
  for (let i = 0; i < n; i++) {
    const z = PLATFORM[0] + (i + 0.5) * step;
    s.box([0, SEAT_Y, z], [room(z) * 2, 0.03, step - 0.012], tone(i));
  }
  for (const z of PLATFORM) s.box([0, (SEAT_Y + FLOOR) / 2 - 0.01, z], [room(z) * 1.9, SEAT_Y - FLOOR - 0.02, 0.03], p.wood);
  helmSeat(s, p);
  return s;
}

/** A few benches at the bow, a low rail behind them, and pallets on the floor for goods. */
function holdSeats(p: BoatPaint, o: BoatOptions, inside: InsideKey): THREE.Object3D {
  const from = BENCH[1] - spanFor(o.hull, seatsIn({ boat: o.hull, inside }));
  const s = benches(p, from);
  s.box([0, 0.02, from - 0.03], [room(from) * 1.96, 0.42, 0.04], p.wood);
  const [z0, z1] = [BENCH[0] + 0.08, from - 0.1];
  const n = Math.max(2, Math.round((z1 - z0) / 0.11));
  for (let i = 0; i < n; i++) {
    const z = z0 + ((i + 0.5) * (z1 - z0)) / n;
    s.box([0, FLOOR + 0.03, z], [room(z) * 1.5, 0.025, ((z1 - z0) / n) * 0.72], new THREE.Color('#b08a58').multiplyScalar(0.86 + 0.07 * (i % 3)));
  }
  for (const x of [-0.3, 0, 0.3]) s.box([x, FLOOR + 0.012, (z0 + z1) / 2], [0.05, 0.02, z1 - z0], '#8a6a42');
  return s.mesh();
}
/** An armchair for each, on a carpet. */
function lounge(p: BoatPaint, o: BoatOptions): THREE.Object3D {
  const s = benches(p, BENCH[1]);
  const { beam, length } = HULLS[o.hull].shape;
  s.box([0, FLOOR + 0.022, 0.15], [0.62, 0.012, 3.5], new THREE.Color(p.band).multiplyScalar(0.8));
  for (const [x, , z] of seatsOf(o.hull, 'lounge')) {
    const [cx, cz, side] = [x / beam, z / length, Math.sign(x)];
    const pad = (dx: number, y: number, dz: number, w: number, h: number, d: number, color: THREE.ColorRepresentation) => s.pad([cx + (side * dx) / beam, y, cz + dz / length], [w / beam, h, d / length], 0.03, color);
    pad(0, SEAT_Y - 0.05, 0, 0.44, 0.12, 0.46, p.seat);
    pad(0.02, SEAT_Y - 0.2, 0, 0.3, 0.2, 0.34, p.wood);
    pad(0.22, SEAT_Y + 0.17, 0, 0.09, 0.44, 0.46, p.seat);
    for (const e of [-1, 1]) pad(0.03, SEAT_Y + 0.08, e * 0.24, 0.36, 0.06, 0.06, p.wood);
    pad(0.17, SEAT_Y + 0.33, 0, 0.05, 0.12, 0.28, '#f4f1e6');
  }
  return s.mesh();
}

/** The boatman's seat, and the bolster he leans on. */
function helmSeat(s: Solid, p: BoatPaint): void {
  s.box([HELM[0], SEAT_Y - 0.02, HELM[2]], [0.56, 0.04, 0.42], p.seat);
  s.box([HELM[0], (SEAT_Y + FLOOR) / 2 - 0.03, HELM[2]], [0.46, SEAT_Y - FLOOR - 0.04, 0.3], p.wood);
  s.rod([HELM[0] - 0.24, SEAT_Y + 0.15, HELM[2] - 0.25], [HELM[0] + 0.2, SEAT_Y + 0.15, HELM[2] - 0.25], 0.12, 0.12, '#a8431f', 12);
  for (const x of [-0.15, 0.11]) s.rod([HELM[0] + x, SEAT_Y + 0.15, HELM[2] - 0.25], [HELM[0] + x + 0.02, SEAT_Y + 0.15, HELM[2] - 0.25], 0.124, 0.124, '#7c2f14', 12);
}

/** Where a racing crew sits on the standard boat: two to a thwart, seven thwarts. */
const CREW: V[] = Array.from({ length: 14 }, (_, i) => {
  const z = 2.3 - Math.floor(i / 2) * 0.72;
  return [(i % 2 ? -1 : 1) * Math.min(0.36, room(z) - 0.2), SEAT_Y, z];
});
function thwarts(p: BoatPaint): THREE.Object3D {
  const s = new Solid();
  for (let i = 0; i < CREW.length; i += 2) {
    const z = CREW[i][2];
    s.box([0, SEAT_Y - 0.02, z], [room(z) * 2, 0.04, 0.17], grain(p.seat, i, 3));
    s.box([0, (SEAT_Y + FLOOR) / 2 - 0.02, z], [0.05, SEAT_Y - FLOOR - 0.04, 0.05], p.wood);
  }
  helmSeat(s, p);
  return s.mesh();
}

/** The paddlers of a racing boat, at their real size, and the child who dances on her bow to spur them on. Two draws for all fourteen but for the arms,
 * which swing with the paddles: `stroke(t, power)`. */
function crewOf(hull: HullKey, paint: BoatPaint): { root: THREE.Group; stroke: (t: number, power: number) => void } {
  const root = new THREE.Group();
  const seats = CREW.map((c) => aboard(c, hull));
  const bodies = [0, 1].map((k) => {
    const geo = baked(buildPerson('paddler', paint.band === '#1a1a1a' ? '#c23b2c' : paint.band, { sit: true, seed: k, arms: false }).root);
    const m = new THREE.InstancedMesh(geo, PAINT_MANY, seats.length / 2);
    seats.filter((_, i) => i % 4 === k || i % 4 === 3 - k).forEach(([x, y, z], i) => m.setMatrixAt(i, place([x, y - 0.06, z])));
    root.add(m);
    return m;
  });
  const skin = '#ad7450';
  const arms = [1, -1].map((side) => {
    // Shoulders at the origin; the outer hand low on the shaft, the inner one on its grip.
    const s = new Solid();
    const [low, high]: V[] = [[side * 0.2, -0.2, 0.42], [side * 0.05, 0.12, 0.36]];
    s.tube([[side * 0.19, 0, 0], [side * 0.25, -0.17, 0.2], low], [0.05, 0.04, 0.028], skin, 8);
    s.tube([[side * -0.19, 0, 0], [side * -0.14, -0.04, 0.25], high], [0.05, 0.04, 0.028], skin, 8);
    for (const h of [low, high]) s.ball(h, 0.042, skin, [1, 0.8, 1.1], 8);
    const tip: V = mix(high, low, 3.3);
    s.rod(mix(high, low, -0.12), tip, 0.015, 0.017, '#8a5a34', 7);
    s.tube([mix(high, low, 2.7), mix(high, low, 3.1), tip, mix(high, low, 4)], [[0.02, 0.012], [0.065, 0.013], [0.085, 0.012], [0.06, 0.008]], paint.strake, 10);
    const m = new THREE.InstancedMesh(s.geometry(), PAINT_MANY, seats.length / 2);
    m.frustumCulled = false; // the paddles leave their first bounds
    root.add(m);
    return { m, side, at: seats.filter(([x]) => x * side > 0) };
  });
  for (const m of bodies) m.frustumCulled = false;
  const dancer = buildPerson('dancer', '#1d1c22', { seed: 1 });
  dancer.root.position.set(...aboard(FOREDECK, hull));
  root.add(dancer.root);
  const turn = new THREE.Matrix4();
  const stroke = (t: number, power: number) => {
    const k = t * Math.PI * 2;
    const reach = 0.12 + 0.42 * power;
    for (const { m, side, at } of arms) {
      // Forward through the air, then back through the water.
      turn.makeRotationFromEuler(new THREE.Euler(Math.cos(k) * -reach + 0.1, 0, side * (0.16 + 0.26 * Math.max(0, -Math.sin(k)) * Math.min(1, power * 3))));
      at.forEach(([x, y, z], i) => m.setMatrixAt(i, place([x, y + 0.44, z + 0.03]).multiply(turn)));
      m.instanceMatrix.needsUpdate = true;
    }
    dancer.dance(t * 1.5, Math.min(1, power * 2));
  };
  stroke(0, 0);
  return { root, stroke };
}

/** Side profile of an outboard's cowl, [aft, up] in metres for a 60: raked forward, tapering aft. */
const COWL: [number, number][] = [[0.13, 0.27], [0.15, 0.5], [0.07, 0.6], [-0.36, 0.645], [-0.46, 0.57], [-0.41, 0.27]];

/** How far forward of its swivel the tiller has to reach to come to the boatman's hand. */
export const tillerOf = (o: BoatOptions): number => 0.72 * HULLS[o.hull].shape.length + 0.04;

/** An outboard, `k` times the size of a 60, with its horsepower on the cowl. The group's origin is its swivel, so steering is `rotation.y`. */
function outboard(p: BoatPaint, k: number, hp: string, o: BoatOptions): THREE.Object3D {
  const reach = tillerOf(o);
  const s = new Solid();
  const steel = '#53575c';
  for (const x of [-0.08, 0.08]) s.pad([x * k, -0.02, 0.05], [0.05 * k, 0.32, 0.12], 0.015, steel); // clamp
  s.rod([-0.12 * k, 0.1, 0.02], [0.12 * k, 0.1, 0.02], 0.025, 0.025, '#2a2c30', 10); // tilt tube
  s.tube([[0, 0.14, -0.17], [0, -0.2, -0.17], [0, -0.5, -0.19], [0, -0.72, -0.2]], [[0.085 * k, 0.14 * k], [0.06 * k, 0.12 * k], [0.04 * k, 0.12 * k], [0.03 * k, 0.12 * k]], steel, 14); // leg
  s.pad([0, -0.5, -0.27], [0.2 * k, 0.018, 0.42 * k], 0.008, steel); // cavitation plate
  s.tube([[0, -0.74, 0.02], [0, -0.74, -0.1], [0, -0.74, -0.3 * k], [0, -0.74, -0.4 * k]], [0.018, 0.05, 0.058, 0.045], steel, 14); // gear case
  s.quad([0, -0.76, -0.06], [0, -0.76, -0.3], [0, -0.96, -0.3], [0, -0.92, -0.2], steel, true); // skeg
  s.ball([0, -0.74, -0.46 * k], 0.036, '#8f7034', [1, 1, 1.6], 10);
  for (let i = 0; i < 3; i++) s.add(new THREE.SphereGeometry(1, 10, 6), '#b08a3e', place([0, 0, 0], [0, 0, (i * Math.PI * 2) / 3]).premultiply(place([0, -0.74, -0.44 * k])).multiply(place([0, 0.105, 0], [0, 0.6, 0], [0.055, 0.085, 0.008])), true);
  // The pan, and the cowl on it: a rounded wedge with the flash down each side.
  s.pad([0, 0.19, -0.16], [0.3 * k, 0.17, 0.46 * k], 0.05, '#2a2c30');
  const pts = COWL.map(([z, y]) => new THREE.Vector2(z * k, 0.27 + (y - 0.27) * k));
  const outline = new THREE.Shape();
  pts.forEach((v, i) => {
    const [before, after] = [pts[(i + pts.length - 1) % pts.length], pts[(i + 1) % pts.length]];
    const [a, b] = [v.clone().lerp(before, 0.38), v.clone().lerp(after, 0.38)];
    if (i) outline.lineTo(a.x, a.y);
    else outline.moveTo(a.x, a.y);
    outline.quadraticCurveTo(v.x, v.y, b.x, b.y);
  });
  outline.closePath();
  const wedge = new THREE.ExtrudeGeometry(outline, { depth: 0.24 * k, curveSegments: 5, bevelThickness: 0.07 * k, bevelSize: 0.05 * k, bevelOffset: -0.05 * k, bevelSegments: 5 });
  s.add(wedge, p.cowl, place([0.12 * k, 0, 0], [0, -Math.PI / 2, 0]));
  const up = (y: number) => 0.27 + (y - 0.27) * k;
  for (const x of [-0.193 * k, 0.193 * k]) {
    s.quad([x, up(0.35), 0.07 * k], [x, up(0.43), 0.08 * k], [x, up(0.46), -0.34 * k], [x, up(0.36), -0.32 * k], p.flash, true);
  }
  s.pad([0, up(0.63), -0.14 * k], [0.1 * k, 0.035, 0.2 * k], 0.014, '#1b1d20'); // the grip on top
  const tip = (z: number): V => [0.05 * ((z - 0.05) / 0.7), 0.2 + 0.07 * Math.min(1, (z - 0.05) / 0.55), z];
  s.tube([tip(0.05), tip(0.3), tip(reach - 0.14)], [0.026, 0.022, 0.018], '#2a2c30', 8); // tiller
  s.tube([tip(reach - 0.16), tip(reach)], [0.026, 0.026], '#111', 10);
  const g = new THREE.Group();
  g.add(s.mesh());
  const [w, h] = [0.4 * k, (0.4 * k) / SHEET];
  if (o.marks.includes('engine') && o.drawing) {
    for (const m of marked(o.drawing, [-1, 1].map((side) => ({ n: 1, m: 1, at: (u, v) => [side * 0.2 * k, up(0.435) + h / 2 - v * h, -0.13 * k - side * (u - 0.5) * w] })))) g.add(m);
  } else if (hp) {
    for (const side of [-1, 1]) {
      const n = lettering(`SUNGAI ${hp}`, 0.4 * k, 0.085 * k, new THREE.Color(p.cowl).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5 ? '#1b1e23' : '#e9e6dc'); // readable on a pale cowl too
      n.position.set(side * 0.196 * k, up(0.515), -0.14 * k);
      n.rotation.y = (side * Math.PI) / 2;
      g.add(n);
    }
  }
  return g;
}

/** A steering oar, for a boat with no engine. */
function oar(p: BoatPaint, o: BoatOptions): THREE.Object3D {
  const s = new Solid();
  const reach = tillerOf(o);
  s.tube([[0.03, 0.3, reach], [0, 0.16, 0], [0, -0.35, -1.1]], [0.02, 0.022, 0.02], '#8a5a34', 8);
  s.tube([[0, -0.28, -0.95], [0, -0.42, -1.25], [0, -0.62, -1.7]], [[0.02, 0.02], [0.014, 0.12], [0.01, 0.1]], p.strake, 10);
  s.rod([-0.05, 0.08, 0.02], [0.05, 0.08, 0.02], 0.03, 0.03, '#cdb88c', 8);
  const g = new THREE.Group();
  g.add(s.mesh());
  return g;
}

/** The old way: a small air-cooled motor on a long shaft. */
function longtail(p: BoatPaint, o: BoatOptions): THREE.Object3D {
  const s = new Solid();
  s.box([0, 0.16, 0.02], [0.3, 0.26, 0.36], p.cowl);
  s.box([0, 0.31, 0.02], [0.24, 0.06, 0.28], p.flash);
  s.rod([0.1, 0.3, 0.1], [0.1, 0.52, 0.1], 0.03, 0.04, '#777');
  s.rod([0, 0.1, -0.1], [0, -0.62, -1.5], 0.03, 0.025, '#8b9094');
  s.add(new THREE.BoxGeometry(0.26, 0.05, 0.02), '#b08a3e', place([0, -0.63, -1.52], [0.4, 0, 0.6]));
  s.bar([0, 0.2, 0.18], [0, 0.34, tillerOf(o) + 0.1], 0.035, 0.035, '#333');
  const g = new THREE.Group();
  g.add(s.mesh());
  return g;
}

/** Four posts and a roof between two stations. */
function canopyFrame(s: Solid, p: BoatPaint, z0: number, z1: number, h: number): number {
  for (const z of [z0, (z0 + z1) / 2, z1]) {
    const l = lines((z - STERN) / LEN);
    for (const x of [-1, 1]) s.rod([x * (l.b - 0.03), l.top, z], [x * 0.68, h, z], 0.018, 0.018, '#d9d9d4', 6);
    s.rod([-0.68, h, z], [0.68, h, z], 0.018, 0.018, '#d9d9d4', 6);
  }
  return h;
}

/** An engine's own colours, unless hers have been painted over. */
const badge = (p: BoatPaint, cowl: string, flash: string): BoatPaint => (p.cowl === BASE_BOAT.paint.cowl ? { ...p, cowl, flash } : p);

/** The awning's cloth, u from -1 to 1 across it and v from 0 to 1 forward: crowned across and a little fore and aft, dipping between hoops. */
const AWNING: [number, number] = [-2.35, 2.05];
const awningAt = (u: number, v: number): V => [u * 0.8, 1.93 + 0.2 * (Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.6)) - 1) - 0.07 * (2 * v - 1) ** 2 - 0.018 * Math.sin(v * 3 * Math.PI) ** 2, AWNING[0] + (AWNING[1] - AWNING[0]) * v];
/** The tour boat's long roof, x across from the middle: cambered boards. */
const saloonAt = (x: number, z: number): V => [x, 1.97 - 0.12 * (x / 0.84) ** 2, z];

/** Every slot and what can go in it. `none` leaves the slot empty. */
export const PARTS = {
  hull: { plank: (p) => hull(p), temuai: temuaiHull, speed: speedHull, racer: racerHull, tourist: touristHull, ferry: ferryHull, barge: bargeHull, regatta: regattaHull, jetski: jetskiHull, seaplane: speedHull, hoverboard: hoverboardHull } satisfies Record<HullKey, Part>,
  deck: { none: () => new THREE.Group(), boards: deck },
  bow: { none: () => new THREE.Group(), foredeck },
  seats: {
    none: () => new THREE.Group(),
    thwarts,
    benches: (p) => benches(p).mesh(),
    cushions: (p) => {
      const s = benches(p);
      for (const side of [-1, 1]) slats(s, side, SEAT_Y + 0.02, 1, 0.33, 0.05, () => p.band);
      return s.mesh();
    },
    lounge,
    mixed: (p, o) => holdSeats(p, o, 'mixed'),
    hold: (p, o) => holdSeats(p, o, 'hold'),
  },
  canopy: {
    none: () => new THREE.Group(),
    wings,
    // Canvas stretched tight over aluminium hoops, on legs that cross, and strapped down to bow and stern.
    awning: (p) => {
      const s = new Solid();
      const at = awningAt;
      const [M, N] = [10, 12];
      const piping = new THREE.Color(p.canopy).multiplyScalar(0.62);
      for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) {
        const [a, b, c, d] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => at((x / M) * 2 - 1, y / N));
        s.quad(a, b, c, d, new THREE.Color(p.canopy).multiplyScalar(j % 4 === 0 || j % 4 === 3 ? 1 : 1.12), true);
      }
      for (const v of [0, 1 / 3, 2 / 3, 1]) {
        // A hoop in its sleeve.
        s.tube(Array.from({ length: M + 1 }, (_, i): V => { const [x, y, z] = at((i / M) * 2 - 1, v); return [x, y - 0.012, z]; }), Array(M + 1).fill(0.02), v % 1 ? ALLOY : piping, 7);
      }
      const gunwale = (side: number, z: number): V => { const l = lines((z - STERN) / LEN); return [side * (l.b - 0.02), l.top + 0.03, z]; };
      const strap = (a: V, b: V) => s.bar(a, b, 0.024, 0.006, '#1a1c1f');
      for (const side of [-1, 1]) {
        s.bar(at(side, 0), at(side, 1), 0.012, 0.075, piping); // the hem
        // Two pairs of legs, each a long X, on pivots at the gunwale.
        for (const [foot, tops] of [[-1.1, [0, 1 / 3]], [0.95, [2 / 3, 1]], [-0.2, [1 / 3, 2 / 3]]] as const) {
          for (const v of tops) s.tube([gunwale(side, foot), at(side, v)], [0.017, 0.017], ALLOY, 7);
          const g = gunwale(side, foot);
          s.pad([g[0], g[1], g[2]], [0.05, 0.05, 0.12], 0.015, '#8d9498');
        }
        strap(at(side, 1), gunwale(side, 3));
        strap(at(side, 0), gunwale(side, -3.55));
        for (const v of [0, 1]) s.box(mix(at(side, v), gunwale(side, v ? 3 : -3.55), 0.6), [0.04, 0.03, 0.05], ALLOY); // its buckle
      }
      return s.mesh();
    },
    // The grand tour boat's: a cambered roof on slim posts from the rail, a painted fascia, coolers on top and lights under it.
    saloon: (p) => {
      const s = new Solid();
      const [z0, z1, N, M] = [-2.45, 2.2, 6, 8];
      const half = 0.84;
      for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) {
        const [xa, xb] = [i, i + 1].map((k) => -half + (2 * half * k) / M);
        const [za, zb] = [j, j + 1].map((k) => z0 + ((z1 - z0) * k) / N);
        s.quad(saloonAt(xa, za), saloonAt(xb, za), saloonAt(xb, zb), saloonAt(xa, zb), new THREE.Color(p.canopy).multiplyScalar(j % 2 ? 1 : 1.08), true);
      }
      for (const side of [-1, 1]) {
        s.box([side * half, 1.82, (z0 + z1) / 2], [0.035, 0.15, z1 - z0], p.strake);
        s.box([side * (half + 0.004), 1.8, (z0 + z1) / 2], [0.035, 0.035, z1 - z0], p.stripe);
        for (let k = 0; k <= 6; k++) {
          const z = z0 + 0.06 + ((z1 - z0 - 0.12) * k) / 6;
          const l = lines((z - STERN) / LEN);
          s.rod([side * (l.b - 0.03), l.top, z], [side * 0.8, 1.8, z], 0.017, 0.017, '#e8eaea', 7);
        }
      }
      for (const z of [z0, z1]) for (let i = 0; i < M; i++) {
        const [a, b] = [i, i + 1].map((k) => saloonAt(-half + (2 * half * k) / M, z));
        s.quad([a[0], a[1] - 0.14, z], [b[0], b[1] - 0.14, z], b, a, p.strake, true);
      }
      for (const z of [-1.9, 1.75]) {
        s.pad([0, 2.02, z], [0.62, 0.14, 0.3], 0.03, '#e6e9ea');
        s.box([0, 2.095, z], [0.5, 0.012, 0.2], '#8d9498');
      }
      return s.mesh();
    },
    // The boarded roof of a temuai, the river's roofed passenger boat.
    temuai: (p) => {
      const s = new Solid();
      const h = canopyFrame(s, p, -2.2, 1.9, 1.72);
      s.box([0, h + 0.05, -0.15], [1.6, 0.05, 4.7], p.canopy);
      s.box([0, h + 0.09, -0.15], [1.2, 0.05, 4.4], p.wood);
      for (const x of [-0.8, 0.8]) s.box([x, h + 0.01, -0.15], [0.04, 0.16, 4.7], p.stripe);
      return s.mesh();
    },
  },
  engine: {
    none: () => new THREE.Group(),
    outboard60: (p, o) => outboard(p, 1, '60', o),
    outboard25: (p, o) => outboard(p, 0.78, '', o),
    outboard90: (p, o) => outboard(badge(p, '#20242a', '#e2b22c'), 1.16, '90', o),
    outboard150: (p, o) => outboard(badge(p, '#e9ecee', '#c4242b'), 1.36, '150', o),
    outboard200: (p, o) => outboard(badge(p, '#16202e', '#3fc1e0'), 1.48, '200', o),
    longtail,
    oar,
    rudder,
  },
  extras: {
    none: () => new THREE.Group(),
    // What every working boat carries: fuel can, tyre fender, bailer, a coil of rope.
    working: () => {
      const s = new Solid();
      s.box([0.32, FLOOR + 0.16, -3.4], [0.26, 0.3, 0.4], '#c23b2c');
      s.rod([0.32, FLOOR + 0.31, -3.35], [0.32, FLOOR + 0.36, -3.35], 0.04, 0.04, '#222');
      s.rod([0.1, FLOOR + 0.02, 2.3], [0.1, FLOOR + 0.09, 2.3], 0.12, 0.15, '#cdb88c', 10);
      s.rod([0.3, FLOOR + 0.02, -2.8], [0.3, FLOOR + 0.2, -2.8], 0.08, 0.11, '#3d7dc4', 10);
      for (const [t, x] of [[0.3, 1], [0.62, 1], [0.3, -1], [0.62, -1]]) {
        const l = lines(t);
        s.add(new THREE.TorusGeometry(0.12, 0.045, 6, 12), '#1f2022', place([x * (l.b + 0.03), l.top - 0.2, l.z], [0, Math.PI / 2, 0]), true);
        s.rod([x * l.b, l.top + 0.02, l.z], [x * (l.b + 0.03), l.top - 0.1, l.z], 0.012, 0.012, '#cdb88c', 5);
      }
      return s.mesh();
    },
  },
} satisfies Record<string, Record<string, Part>>;

export type Slot = keyof typeof PARTS;
export type Fit = { [S in Slot]: keyof (typeof PARTS)[S] & string };
/** What a boatman puts on her himself. */
export interface Trim {
  /** Painted on the bow coaming, facing the passengers; empty for none. */
  name: string;
  /** Lettered along both sides. */
  words: string;
  /** Key of STICKER_ART, on both bows; empty for none. */
  sticker: StickerKey | '';
  ink: string;
  /** Neon under the rub rail; empty for none. */
  neon: string;
  props: PropKey[];
  /** Drawn by hand, for the big flag and the `own` sticker; and the flag's cloth. */
  drawing: string;
  cloth: string;
  /** Where else on her the drawing is. */
  marks: MarkKey[];
  /** How battered she is, 0 to 3: see wearOf in shared/rig.ts. */
  wear: number;
}
export interface BoatOptions extends Fit, Trim {
  paint: BoatPaint;
}

/** The base boat, after the boats at the river steps: dark red sides with gold pinstripes under a broad
 * yellow gunwale, red varnished timber inside, a navy canopy if she has one, a grey 60. */
export const BASE_BOAT: BoatOptions = {
  hull: 'plank', deck: 'boards', bow: 'foredeck', seats: 'benches', canopy: 'none', engine: 'outboard60', extras: 'working',
  name: 'KE MANA BOS?', words: '', sticker: '', ink: '#f4f1e6', neon: '', props: [], drawing: '', cloth: '#f4f1e6', marks: [], wear: 0,
  paint: {
    wood: '#b5703c', strake: '#97211d', band: '#6f1518', stripe: '#f0bd1f', bottom: '#4a2520', inside: '#a5572f',
    seat: '#cf8748', canopy: '#223a72', cowl: '#4a4f56', flash: '#d0342c',
  },
};

/** Paint schemes seen on the river, used for other players and moored boats. */
export const LIVERIES: Partial<BoatPaint>[] = [
  {},
  { strake: '#2c8c8a', band: '#c65a2e', stripe: '#f0e6cf', inside: '#caa56a', seat: '#d9a35c' },
  { strake: '#d9a52c', band: '#2d6b3f', stripe: '#f2ead6', inside: '#b98548', seat: '#b98548' },
  { strake: '#a8382b', band: '#23303f', stripe: '#f0e6cf', inside: '#6f9aa8', seat: '#c98a4b', cowl: '#e8e6e0' },
  { strake: '#3a6fa8', band: '#e7dfcb', stripe: '#c23b2c', inside: '#caa56a', seat: '#c98a4b' },
  { strake: '#c98a4b', band: '#8a2f4f', stripe: '#e2b22c', inside: '#8fa07a', seat: '#d08a4a', cowl: '#2c4f8f' },
];

/** The workshop's paint schemes. */
export const SCHEMES: { name: string; paint: Partial<BoatPaint> }[] = [
  ...['River steps', 'Teal', 'Mango', 'Brick', 'River blue', 'Honey'].map((name, i) => ({ name, paint: LIVERIES[i] })),
  { name: 'Varnish', paint: { strake: '#a8602f', band: '#2b3a2e', stripe: '#e2b22c', wood: '#b98350', inside: '#7d8a5a', seat: '#b06a42', canopy: '#2f7fa8' } },
  { name: 'Black gold', paint: { strake: '#1d1f24', band: '#0f1013', stripe: '#e2b22c', wood: '#7a5230', inside: '#4a4236', seat: '#a8752f', canopy: '#1d1f24', cowl: '#15171b' } },
  { name: 'Hibiscus', paint: { strake: '#e0528d', band: '#8f2258', stripe: '#fff1d6', inside: '#f0c3d2', seat: '#d98aa8', canopy: '#e0528d', cowl: '#f4f1e6' } },
  { name: 'Pandan', paint: { strake: '#7fc08a', band: '#2f6b46', stripe: '#fff6d8', inside: '#cfe3bd', seat: '#d9a35c', canopy: '#3f8f5a', cowl: '#f4f1e6' } },
  { name: 'Royal', paint: { strake: '#f2c41d', band: '#1a1a1a', stripe: '#ffffff', inside: '#e8d9a8', seat: '#b98350', canopy: '#f2c41d', cowl: '#1a1a1a' } },
  { name: 'Pearl', paint: { strake: '#f2f1ec', band: '#7f97a8', stripe: '#c9a24a', wood: '#d8c3a0', inside: '#e4e8e8', seat: '#d8c3a0', canopy: '#f2f1ec', cowl: '#f2f1ec' } },
  { name: 'Dusk', paint: { strake: '#5a3a86', band: '#2a1d4a', stripe: '#ff9a5c', inside: '#a08ac0', seat: '#c98a6b', canopy: '#5a3a86', cowl: '#2a1d4a' } },
];

// --- Trim: stickers, words, neon and props -------------------------------------------

export const [ART_W, ART_H] = [1024, 256];
type Art = (x: CanvasRenderingContext2D, ink: string, drawing: string) => void;
/** A star, point up. */
const star = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => shape(x, Array.from({ length: 10 }, (_, i): [number, number] => [cx + Math.sin((i * Math.PI) / 5) * r * (i % 2 ? 0.42 : 1), cy - Math.cos((i * Math.PI) / 5) * r * (i % 2 ? 0.42 : 1)]));
const shape = (x: CanvasRenderingContext2D, pts: [number, number][]) => {
  x.beginPath();
  for (const [a, b] of pts) x.lineTo(a, b);
  x.closePath();
  x.fill();
};
/** Letters as they are painted on the river: heavy, slanted, outlined in black, over the canvas's middle. */
function signpaint(x: CanvasRenderingContext2D, text: string, ink: string, narrow: number): void {
  x.scale(1 / narrow, 1);
  x.font = 'italic 900 186px system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  const at = [ART_W * narrow / 2, ART_H / 2 + 8, ART_W * narrow * 0.94] as const;
  const dark = new THREE.Color(ink).getHSL({ h: 0, s: 0, l: 0 }).l > 0.35 ? '#14110f' : '#f7f2e2';
  x.strokeStyle = x.fillStyle = dark;
  x.lineWidth = 34;
  x.fillText(text, at[0] + 12, at[1] + 12, at[2]);
  x.strokeText(text, ...at);
  x.fillStyle = ink;
  x.fillText(text, ...at);
}
/** A taxi's sides as her owner had them painted: the traditional pattern, and a name amidships. For a hull not stretched. */
export function signwriting(text: string, ink: string): THREE.Group {
  const g = new THREE.Group();
  g.add(decal(...WHOLE, false, (x) => STICKER_ART.tambang(x, '#f0bd1f', '')), decal(0.3, 0.64, 0.12, 0.6, true, (x) => signpaint(x, text, ink, 1.7)));
  return g;
}
/** From end to end of her side, for a pattern that is not only on the bow: see decal. */
const WHOLE = [0.015, 0.985, 0.03, 0.97] as const;
/** Drawn with the bow on the left, on a strip that runs from the stem to amidships. Names, and
 * what has to be won for some, are in shared/rig.ts. */
export const STICKER_ART: Record<StickerKey, Art> = {
  flames: (x, ink) => {
    for (const [color, k] of [[ink, 1], ['#f59a1b', 0.74], ['#ffe05a', 0.46]] as const) {
      x.fillStyle = color;
      x.beginPath();
      x.moveTo(0, 128 - 118 * k);
      const tongues = 5;
      for (let i = 0; i < tongues; i++) {
        const y = 128 + (((i + 0.5) / tongues) * 2 - 1) * 112 * k;
        const tip = (i % 2 ? 620 : 960) * (0.35 + 0.65 * k);
        x.bezierCurveTo(tip * 0.35, y - 50 * k, tip * 0.6, y + 26 * k, tip, y - 12);
        x.bezierCurveTo(tip * 0.6, y + 44 * k, tip * 0.3, y + 10 * k, 150 * k, y + 24 * k);
      }
      x.lineTo(0, 128 + 118 * k);
      x.fill();
    }
  },
  shark: (x, ink) => {
    x.fillStyle = '#7c1420';
    shape(x, [[20, 150], [330, 128], [560, 178], [330, 246], [40, 222]]);
    x.fillStyle = ink;
    for (let i = 0; i < 9; i++) {
      const a = 30 + i * 56;
      const [hi, lo] = [150 - 22 * Math.sin((i / 9) * 2.4) + i * 2.4, 224 + 18 * Math.sin((i / 9) * 2.6) - i * 4.6];
      shape(x, [[a, hi], [a + 56, hi], [a + 26, hi + 40]]);
      shape(x, [[a, lo], [a + 56, lo], [a + 30, lo - 36]]);
    }
    x.beginPath();
    x.ellipse(420, 72, 44, 28, 0.15, 0, 7);
    x.fill();
    x.fillStyle = '#111';
    x.beginPath();
    x.arc(408, 74, 15, 0, 7);
    x.fill();
    x.fillStyle = ink;
    for (let i = 0; i < 3; i++) shape(x, [[690 + i * 46, 80], [712 + i * 46, 80], [684 + i * 46, 200], [664 + i * 46, 200]]);
  },
  waves: (x, ink) => {
    x.strokeStyle = ink;
    x.lineCap = 'round';
    for (let row = 0; row < 3; row++) {
      x.globalAlpha = 1 - row * 0.25;
      x.lineWidth = 24 - row * 6;
      x.beginPath();
      for (let a = 20; a <= 1000; a += 10) x.lineTo(a, 70 + row * 62 + Math.sin(a / 46 + row) * 24 * (1 - a / 1400));
      x.stroke();
    }
  },
  bolt: (x, ink) => {
    x.fillStyle = ink;
    shape(x, [[20, 120], [430, 40], [380, 108], [760, 62], [680, 122], [1010, 116], [600, 196], [650, 142], [280, 206], [330, 140]]);
  },
  checker: (x, ink) => {
    x.fillStyle = ink;
    for (let i = 0; i < 20; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) {
      x.globalAlpha = Math.min(1, (20 - i) / 9);
      x.fillRect(i * 48 + 16, 32 + j * 48, 48, 48);
    }
  },
  simpur: (x, ink) => {
    // Brunei's national flower: five broad petals round a red heart.
    for (const [cx, cy, r] of [[170, 128, 112], [450, 150, 80], [680, 112, 56], [860, 140, 38]]) {
      x.fillStyle = ink;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - 1.57;
        x.beginPath();
        x.ellipse(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.5, r * 0.38, a, 0, 7);
        x.fill();
      }
      x.fillStyle = '#c23b2c';
      x.beginPath();
      x.arc(cx, cy, r * 0.22, 0, 7);
      x.fill();
    }
  },
  songket: (x, ink) => {
    // The diamond lattice of gold-thread cloth.
    x.strokeStyle = x.fillStyle = ink;
    x.lineWidth = 7;
    for (let i = 0; i < 9; i++) {
      const [a, w] = [70 + i * 108, 50];
      x.globalAlpha = Math.min(1, (10 - i) / 5);
      x.beginPath();
      for (const [dx, dy] of [[0, -84], [w, 0], [0, 84], [-w, 0]]) x.lineTo(a + dx, 128 + dy);
      x.closePath();
      x.stroke();
      shape(x, [[a, 128 - 42], [a + 25, 128], [a, 128 + 42], [a - 25, 128]]);
      for (const y of [36, 220]) shape(x, [[a + 54, y - 18], [a + 68, y], [a + 54, y + 18], [a + 40, y]]);
    }
    x.fillRect(10, 8, 960, 7);
    x.fillRect(10, 241, 960, 7);
  },
  stripes: (x, ink) => {
    x.fillStyle = ink;
    for (const [y, h, l] of [[56, 44, 1000], [116, 24, 860], [156, 14, 700]]) shape(x, [[0, y], [l, y], [l - 60, y + h], [0, y + h]]);
  },
  stars: (x, ink) => {
    // Thick at the bow, thinning aft.
    x.fillStyle = ink;
    for (let i = 0; i < 26; i++) {
      const k = i / 26;
      star(x, 40 + k ** 1.25 * 940, 128 + Math.sin(i * 2.4) * (96 - 40 * k), (44 - 30 * k) * (i % 3 ? 0.62 : 1));
    }
  },
  batik: (x, ink) => {
    // Curling shoots and leaves along a stem, as on batik cloth.
    x.strokeStyle = x.fillStyle = ink;
    x.lineCap = 'round';
    x.lineWidth = 11;
    const y = (a: number) => 128 + Math.sin(a / 90) * 34;
    x.beginPath();
    for (let a = 16; a <= 1000; a += 8) x.lineTo(a, y(a));
    x.stroke();
    x.lineWidth = 8;
    for (let i = 0; i < 9; i++) {
      const [a, up] = [70 + i * 108, i % 2 ? 1 : -1];
      x.beginPath();
      for (let k = 0; k <= 26; k++) {
        const [t, q] = [k / 26 * 5.2, 40 - k * 1.25];
        x.lineTo(a + 34 + Math.sin(t) * q, y(a) + up * (62 - Math.cos(t) * q));
      }
      x.stroke();
      for (const [dx, dy, turn] of [[-26, 34, 0.7], [70, 20, -0.6]]) {
        x.beginPath();
        x.ellipse(a + dx, y(a + dx) + up * dy, 26, 10, up * turn, 0, 7);
        x.fill();
      }
    }
  },
  tambang: (x, ink) => {
    // The penambang's own: a row of small diamonds under the gunwale, and chequers on the quarter. The whole side.
    const row = 34;
    x.fillStyle = '#b3201c';
    x.fillRect(0, 0, ART_W, row);
    x.fillStyle = ink;
    for (let a = 0; a < ART_W; a += 14) shape(x, [[a, row / 2], [a + 7, 2], [a + 14, row / 2], [a + 7, row - 2]]);
    const [from, w, h] = [ART_W * 0.83, 11.5, 42];
    for (let i = 0; from + i * w < ART_W; i++) for (let j = 0; j < 5; j++) {
      const lean = j * 5;
      x.fillStyle = (i + j) % 2 ? '#17150f' : ink;
      const a = from + i * w + lean;
      shape(x, [[a, row + j * h], [a + w + 0.5, row + j * h], [a + w + 5.5, row + (j + 1) * h + 0.5], [a + 5, row + (j + 1) * h + 0.5]]);
    }
  },
  own: (x, _, drawing) => {
    // The strip is some seven times as long as it is high, the canvas four.
    const [h, w] = [236, 236 * SHEET * 0.55];
    for (let i = 0; i < 4; i++) {
      x.save();
      x.translate(40 + i * 246, 10);
      paintDrawing(x, drawing, w, h);
      x.restore();
    }
  },
  juara: (x, ink) => {
    // A champion's cup between laurels, and stars trailing aft.
    x.fillStyle = x.strokeStyle = ink;
    shape(x, [[110, 40], [250, 40], [232, 130], [200, 160], [196, 196], [236, 214], [236, 230], [124, 230], [124, 214], [164, 196], [160, 160], [128, 130]]);
    x.lineWidth = 13;
    for (const [cx, a, b] of [[112, 1.4, 4.9], [248, -1.8, 1.7]]) {
      x.beginPath();
      x.arc(cx, 84, 32, a, b);
      x.stroke();
    }
    for (const [i, r] of [66, 52, 42, 32, 24].entries()) star(x, 390 + i * 128, 128 + (i % 2 ? 22 : -14), r);
    x.fillStyle = '#c23b2c';
    star(x, 180, 92, 32);
  },
  naga: (x, ink) => {
    // A river dragon, swimming.
    const y = (a: number) => 128 + Math.sin(a / 78) * 58 * Math.min(1, (a - 60) / 200);
    const w = (a: number) => 40 * (1 - ((a - 200) / 860) ** 2 * 0.9);
    for (const [color, k] of [['#1d1a17', 1.25], [ink, 1]] as const) {
      x.fillStyle = color;
      for (let a = 190; a < 1000; a += 5) {
        x.beginPath();
        x.arc(a, y(a), w(a) * 0.62 * k, 0, 7);
        x.fill();
      }
    }
    x.fillStyle = '#c23b2c';
    for (let a = 230; a < 960; a += 44) shape(x, [[a - 16, y(a) - w(a) * 0.55], [a + 16, y(a + 16) - w(a) * 0.55], [a + 22, y(a) - w(a) * 1.35]]);
    x.fillStyle = ink;
    shape(x, [[24, 118], [70, 70], [150, 56], [226, 92], [236, 160], [170, 178], [120, 150], [64, 156], [52, 142], [110, 128]]);
    shape(x, [[60, 170], [120, 164], [176, 186], [116, 206]]);
    shape(x, [[150, 60], [250, 14], [196, 78]]);
    x.fillStyle = '#1d1a17';
    x.beginPath();
    x.arc(126, 96, 12, 0, 7);
    x.fill();
  },
  bekantan: (x, ink) => {
    // The proboscis monkey of the mangroves, and his family.
    for (const [cx, cy, r] of [[150, 128, 108], [420, 146, 78], [640, 154, 60], [820, 160, 46]]) {
      const oval = (color: string, dx: number, dy: number, rx: number, ry: number) => {
        x.fillStyle = color;
        x.beginPath();
        x.ellipse(cx + dx * r, cy + dy * r, rx * r, ry * r, 0, 0, 7);
        x.fill();
      };
      for (const e of [-0.9, 0.9]) oval('#a85a2c', e, -0.05, 0.2, 0.26);
      oval('#a85a2c', 0, -0.12, 0.92, 0.86);
      oval(ink, 0, 0.08, 0.7, 0.7);
      for (const e of [-0.3, 0.3]) oval('#1d1a17', e, -0.16, 0.1, 0.12);
      oval('#d98a5c', 0, 0.26, 0.2, 0.42);
      oval('#8a4a26', 0, 0.74, 0.26, 0.05);
    }
  },
  buaya: (x, ink) => {
    // A crocodile lying along the side, jaws to the bow.
    x.fillStyle = ink;
    shape(x, [[20, 96], [250, 70], [330, 40], [420, 62], [700, 66], [1010, 128], [700, 190], [420, 196], [330, 172], [300, 128], [40, 118]]);
    shape(x, [[36, 186], [270, 150], [330, 176], [300, 206], [70, 206]]);
    for (const a of [430, 660]) shape(x, [[a, 180], [a + 70, 180], [a + 40, 240], [a - 30, 240]]);
    for (let a = 400; a < 940; a += 46) shape(x, [[a, 72 + Math.max(0, a - 700) * 0.19], [a + 46, 72 + Math.max(0, a - 654) * 0.19], [a + 32, 30 + Math.max(0, a - 700) * 0.24]]);
    x.fillStyle = '#f7f3e4';
    for (let i = 0; i < 9; i++) {
      shape(x, [[52 + i * 27, 116 - i * 0.5], [74 + i * 27, 116 - i * 0.5], [63 + i * 27, 142 - i * 2]]);
      shape(x, [[62 + i * 24, 184 - i * 3.6], [82 + i * 24, 181 - i * 3.6], [72 + i * 24, 160 - i * 3.4]]);
    }
    x.fillStyle = '#c23b2c';
    x.beginPath();
    x.arc(338, 74, 14, 0, 7);
    x.fill();
  },
};

/** Art laid on the planking, following both sides from t0 to t1 (bow last) between two heights
 * (0 gunwale, 1 chine). Writing reads from left to right on both; a picture faces the bow. */
export function decal(t0: number, t1: number, k0: number, k1: number, words: boolean, draw: (x: CanvasRenderingContext2D) => void, lift = 0.008): THREE.Object3D {
  if (typeof document === 'undefined') return new THREE.Group(); // tests
  const c = document.createElement('canvas');
  [c.width, c.height] = [ART_W, ART_H];
  draw(c.getContext('2d')!);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const [pos, uv, index]: [number[], number[], number[]] = [[], [], []];
  // Its columns fall on the hull's own stations, or it would cut in and out of the planking.
  const cols = [t0, ...Array.from({ length: T + 1 }, (_, i) => i / T).filter((t) => t > t0 && t < t1), t1];
  for (const side of [1, -1]) for (const [i, t] of cols.entries()) {
    const u = (t - t0) / (t1 - t0);
    const [lo, hi] = [Math.floor(t * T) / T, Math.ceil(t * T) / T];
    const [a, b] = [section(lo), section(hi)];
    const k01 = hi > lo ? (t - lo) / (hi - lo) : 0;
    const q = { gun: mix(a.gun, b.gun, k01), chine: mix(a.chine, b.chine, k01) };
    for (const k of [k0, k1]) {
      const [x, y, z] = mix(q.gun, q.chine, k);
      pos.push(side * (x + lift), y, z);
      uv.push(words && side < 0 ? u : 1 - u, k === k0 ? 1 : 0);
    }
    const o = pos.length / 3 - 4;
    if (i) index.push(...(side > 0 ? [o, o + 1, o + 2, o + 2, o + 1, o + 3] : [o, o + 2, o + 1, o + 2, o + 3, o + 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
}

/** Knocks showing on her sides: scuffs, then scratches down to bare wood, then dents and a
 * patch nailed over the worst. The same marks every time, and more of them as she gets worse. */
function battered(x: CanvasRenderingContext2D, wear: number): void {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  x.lineCap = 'round';
  for (let i = 0; i < [0, 45, 100, 160][wear]; i++) {
    const [a, b, l] = [rnd() * ART_W, 14 + rnd() * 226, 14 + rnd() ** 2 * (60 + wear * 50)];
    for (const [color, w, d] of [['rgba(30, 18, 10, 0.8)', 9, 4], [i % 3 ? 'rgba(232, 214, 184, 0.9)' : 'rgba(196, 164, 122, 0.95)', 5.5, 0]] as const) {
      x.strokeStyle = color;
      x.lineWidth = w * (0.5 + rnd() * 0.7);
      x.beginPath();
      x.moveTo(a, b + d);
      x.lineTo(a + l, b + d + (rnd() - 0.5) * 20);
      x.stroke();
    }
  }
  if (wear < 2) return;
  for (let i = 0; i < (wear - 1) * 5; i++) {
    const [a, b, r] = [60 + rnd() * (ART_W - 120), 50 + rnd() * 150, 20 + rnd() * 20];
    const dent = x.createRadialGradient(a - r * 0.2, b - r * 0.3, 2, a, b, r);
    dent.addColorStop(0, 'rgba(12, 7, 4, 0.8)');
    dent.addColorStop(0.7, 'rgba(20, 12, 8, 0.45)');
    dent.addColorStop(0.86, 'rgba(240, 226, 200, 0.22)');
    dent.addColorStop(1, 'rgba(240, 226, 200, 0)');
    x.fillStyle = dent;
    x.beginPath();
    x.ellipse(a, b, r, r, 0, 0, 7);
    x.fill();
  }
  if (wear < 3) return;
  for (const [a, b, w] of [[300, 70, 84], [716, 110, 64]]) {
    x.fillStyle = '#1b120c';
    x.fillRect(a - 3, b - 4, w + 6, 100);
    x.fillStyle = '#b59467';
    x.fillRect(a, b, w, 92);
    x.fillStyle = '#4a3a28';
    for (const [dx, dy] of [[7, 8], [w - 11, 8], [7, 80], [w - 11, 80]]) x.fillRect(a + dx, b + dy, 5, 6);
    x.fillRect(a, b + 45, w, 3);
  }
}

/** Anything that gives its own light: bulbs, tubes, lenses. */
const LIT = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
/** A cone of light in the air, and past uv 1 the lens it comes from. */
const uOn = { value: 0 };
const beamOf = (color: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uOn, uTint: { value: new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace) } },
  vertexShader: 'varying float vK; void main() { vK = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform float uOn; uniform vec3 uTint; varying float vK; void main() { gl_FragColor = vec4(uTint * uOn * (vK > 1.5 ? 1.0 : 0.16 * vK * vK), 1.0); }',
});
const BEAM = beamOf('rgb(255, 237, 191)');
/** How bright every lamp's beam shows in the air: 0 by day, 1 at night. */
export const setBeam = (k: number): void => {
  uOn.value = k;
  BEAM.visible = k > 0;
};
export const beamsOn = (): boolean => uOn.value > 0;
/** The headlamp every boat has at her bow, on the standard hull. */
export const LAMP: V = [0, lines(0.93).top + 0.24, lines(0.93).z];
/** The light from a lamp at `at` pointing ahead: `r` wide at `len` metres, its lens `lens`. */
export function beam(at: V, r: number, len: number, lens: number, color = ''): THREE.Mesh {
  const cone = new THREE.ConeGeometry(r, len, 20, 1, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2 + 0.11);
  const glass = new THREE.CircleGeometry(lens, 16).translate(0, 0, 0.012);
  const uv = glass.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 2);
  const m = new THREE.Mesh(mergeGeometries([cone, glass])!, color ? beamOf(color) : BEAM);
  m.position.set(at[0], at[1], at[2] + 0.1);
  m.layers.set(1); // not in the water's mirror
  m.renderOrder = 3;
  return m;
}
/** The spotlight's lamp, boat space. */
export const SPOT: V = [0, 1.22, 3.3];

/** A piece of her with the player's design on it: where the point `u` across and `v` down the design lies, in how many pieces it is cut to
 * follow her, and how often the design comes side by side. */
export interface Patch { at: (u: number, v: number) => V; n: number; m: number; tiles?: number }
/** All the pieces with the one design, in one mesh. */
export function marked(drawing: string, patches: Patch[]): THREE.Mesh[] {
  if (typeof document === 'undefined' || !patches.length) return []; // tests
  const map = new THREE.CanvasTexture(sheetOf(drawing));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  const [pos, uv, index]: [number[], number[], number[]] = [[], [], []];
  for (const { at, n, m, tiles = 1 } of patches) {
    const o = pos.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      pos.push(...at(i / n, j / m));
      uv.push((i / n) * tiles, 1 - j / m);
      if (!i || !j) continue;
      const [a, b] = [o + (i - 1) * (m + 1) + j, o + i * (m + 1) + j];
      index.push(a - 1, a, b, a - 1, b, b - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return [new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }))];
}
/** Where the design goes on this boat; what lies flat is the right way up for whoever looks from behind. The engine has its own (outboard). */
function patchesOf(o: BoatOptions): Patch[] {
  const { beam: wide, length } = HULLS[o.hull].shape;
  const side = (s: number, t: number, k: number, lift: number): V => {
    const [lo, hi] = [Math.min(T - 1, Math.floor(t * T + 1e-6)) / T, (Math.min(T - 1, Math.floor(t * T + 1e-6)) + 1) / T];
    const [a, b] = [section(lo), section(hi)];
    const at = (t - lo) * T;
    const [x, y, z] = mix(mix(a.gun, b.gun, at), mix(a.chine, b.chine, at), k);
    return [s * (x * wide + lift), y, z * length];
  };
  /** Flat on her, `w` metres wide in life about (0, z) of the standard boat. */
  const flat = (w: number, z: number, n: number, m: number, on: (x: number, z: number) => V): Patch => ({ n, m, at: (u, v) => {
    const [x, y, zz] = on(((0.5 - u) * w) / wide, z + ((0.5 - v) * w) / SHEET / length);
    return [x * wide, y, zz * length];
  } });
  const roof = o.canopy === 'temuai' ? flat(1.12 * wide, -0.15, 1, 1, (x, z) => [x, 1.842, z])
    : o.canopy === 'saloon' ? flat(1.5 * wide, -0.1, 8, 1, (x, z) => { const [a, b, c] = saloonAt(x, z); return [a, b + 0.012, c]; })
      : flat(1.36 * wide, -0.15, 10, 8, (x, z) => { const [a, b, c] = awningAt(x / 0.8, (z - AWNING[0]) / (AWNING[1] - AWNING[0])); return [a, b + 0.014, c]; });
  const near = 0.7 / LEN / length; // how much of her length a design on her quarter takes
  const all: Record<Exclude<MarkKey, 'engine'>, () => Patch[]> = {
    wrap: () => [-1, 1].map((s) => ({ n: T, m: 1, tiles: Math.round(7 * length), at: (u, v) => side(s, s < 0 ? u : 1 - u, 0.02 + v * 0.96, 0.007) })),
    quarter: () => [-1, 1].map((s) => ({ n: 4, m: 1, at: (u, v) => side(s, 0.16 + (u - 0.5) * -s * near * 1.6, 0.04 + v * 0.8, 0.0095) })),
    deck: () => [flat(0.72 * wide, 2.62, 4, 4, (x, z) => [x, lines((z - STERN) / LEN).top + 0.012, z])],
    roof: () => [roof],
    stern: () => [-1, 1].map((s) => ({ n: 1, m: 1, at: (u, v) => [(s * 0.4 + (0.5 - u) * 0.34) * wide, 0.35 - (v * 0.34 * wide) / SHEET, STERN * length - 0.014] })),
  };
  return o.marks.flatMap((k) => (k === 'engine' || (k === 'roof' && (o.canopy === 'none' || o.canopy === 'wings')) || HULLS[o.hull].jet ? [] : all[k]()));
}

/** The big flag: the top of its pole, by the port quarter, and its cloth in metres. */
const BANNER: V = [0.58, 2.95, -3.55];
const CLOTH = 0.98;
/** The foot of the streamer's pole, x and z, and its cloth in her two colours, streaming aft. */
const STREAMER = [0.52, -3.9] as const;
const streamer = ({ paint: p }: Pick<BoatOptions, 'paint'>): THREE.Mesh => flagMesh(12, 4, (i, j) => {
  const k = i / 2;
  return [STREAMER[0] + 0.07 * Math.sin(k * 1.15), 1.72 - (0.4 * (1 - i / 12) + 0.04) * (j / 4) - k * 0.018, STREAMER[1] - 0.12 - k * 0.12];
}, (_, j) => (j < 2 ? p.stripe : p.strake));
/** The big flag's cloth, waving aft and a little out so that it can be read from behind, the right way round
 * from both sides. Hung from the origin. */
function bannerCloth({ drawing, cloth, ink }: Pick<Trim, 'drawing' | 'cloth' | 'ink'>): THREE.Object3D {
  const look = printed(768, 512, (x) => paintFlag(x, { drawing, cloth, ink }), 0.22);
  if (!look) return new THREE.Group();
  return flagMesh(16, 9, (i, j) => {
    const k = i / 16;
    const [along, wave] = [k * CLOTH * SHEET, 0.1 * Math.sin(k * 7.5) * Math.min(1, k * 2.5)];
    return [along * 0.42 + wave * 0.9, -(j / 9) * CLOTH - 0.05 * k, -along * 0.9 + wave * 0.42];
  }, look, true);
}
/** The flag as it is painted, filling its canvas: the player's drawing, or a simpur until there is one. */
export function paintFlag(x: CanvasRenderingContext2D, { drawing, cloth, ink }: Pick<Trim, 'drawing' | 'cloth' | 'ink'>): void {
  const { width: w, height: h } = x.canvas;
  x.clearRect(0, 0, w, h);
  if (drawing) paintDrawing(x, drawing, w, h);
  else {
    x.save();
    x.scale(w / 384, h / 256);
    x.translate(22, 0);
    STICKER_ART.simpur(x, ink === cloth ? '#e2b22c' : ink, '');
    x.restore();
  }
  x.save();
  x.globalCompositeOperation = 'destination-over'; // behind, or rubbing out would go through the cloth
  x.fillStyle = cloth;
  x.fillRect(0, 0, w, h);
  x.restore();
}

/** A line along the roof's edge, or between short sticks on the gunwales, to hang things from. */
function strung(s: Solid, o: BoatOptions): { at: (side: number, k: number) => V; n: number; bays: number } {
  const roof = o.canopy !== 'none';
  const [z0, z1, bays] = roof ? [-2.4, 2.1, 4] : [-2.6, 2.4, 5];
  const at = (side: number, k: number): V => {
    const z = z0 + (z1 - z0) * k;
    const sag = Math.abs(Math.sin(k * bays * Math.PI)) * 0.13;
    const l = lines((z - STERN) / LEN);
    return roof ? [side * 0.8, 1.72 - sag, z] : [side * (l.b - 0.01), l.top + 0.52 - sag, z];
  };
  const n = 40;
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) s.rod(at(side, i / n), at(side, (i + 1) / n), 0.006, 0.006, '#23262b', 3);
    if (!roof) for (let i = 0; i <= bays; i++) {
      const top = at(side, i / bays);
      s.rod([top[0], top[1] - 0.52, top[2]], top, 0.014, 0.011, '#d9d9d4', 5);
    }
  }
  return { at, n, bays };
}
/** What hangs from that line, and so is as long as the boat. */
export const STRUNG: PropKey[] = ['fairy', 'bunting', 'lanterns'];

type Prop = (s: Solid, lit: Solid, o: BoatOptions) => void;
/** What can stand on her. Names and prices are in shared/rig.ts. */
const PROPS: Record<PropKey, Prop> = {
  spot: (s, lit) => {
    const [x, y, z] = SPOT;
    s.rod([x, lines(0.91).top - 0.05, z], [x, y - 0.12, z], 0.025, 0.025, '#c9ccd0');
    s.rod([x, y, z - 0.13], [x, y - 0.012, z + 0.06], 0.07, 0.125, '#23262b', 12);
    s.rod([x, y - 0.012, z + 0.05], [x, y - 0.014, z + 0.08], 0.135, 0.135, '#c9ccd0', 12);
    lit.rod([x, y - 0.014, z + 0.075], [x, y - 0.016, z + 0.095], 0.112, 0.112, '#fff3cf', 12);
  },
  fairy: (s, lit, o) => {
    const { at, n } = strung(s, o);
    for (const side of [-1, 1]) for (let i = 1; i < n; i += 2) lit.ball(at(side, i / n), 0.028, ['#ffd27a', '#ff7a5c', '#8fe07a', '#7ac4ff'][((i - 1) / 2) % 4], [1, 1.25, 1], 6);
  },
  bunting: (s, _, o) => {
    const { at, n } = strung(s, o);
    const colors = [o.paint.stripe, '#f4f1e6', o.paint.strake, '#c8302a', '#2f7fa8'];
    for (const side of [-1, 1]) for (let i = 1; i < n - 1; i += 2) {
      const [a, b] = [at(side, i / n), at(side, (i + 1.3) / n)];
      const tip: V = [(a[0] + b[0]) / 2 + side * 0.03, Math.min(a[1], b[1]) - 0.19, (a[2] + b[2]) / 2];
      s.quad(a, b, tip, tip, colors[((i - 1) / 2) % 5], true);
    }
  },
  lanterns: (s, lit, o) => {
    const { at, bays } = strung(s, o);
    for (const side of [-1, 1]) for (let i = 0; i < bays; i++) {
      const [x, y, z] = at(side, (i + 0.5) / bays);
      s.rod([x, y, z], [x, y - 0.05, z], 0.005, 0.005, '#23262b', 3);
      s.rod([x, y - 0.045, z], [x, y - 0.07, z], 0.035, 0.03, '#e2b22c', 8);
      lit.ball([x, y - 0.15, z], 0.1, i % 2 ? '#ff8a2e' : '#f0402a', [1, 0.85, 1], 10);
      s.rod([x, y - 0.25, z], [x, y - 0.23, z], 0.03, 0.035, '#e2b22c', 8);
      s.rod([x, y - 0.33, z], [x, y - 0.25, z], 0.012, 0.006, '#e2b22c', 5);
    }
  },
  // Only the pole: the cloth has a picture on it (bannerCloth).
  banner: (s) => {
    const [x, top, z] = BANNER;
    s.rod([x, 0.1, z], [x, top + 0.06, z], 0.024, 0.017, '#e8e6e0', 8);
    s.ball([x, top + 0.1, z], 0.045, '#e2b22c', [1, 1.2, 1], 8);
  },
  rods: (s) => {
    // Two in their holders, leaning out over the port quarter.
    for (const [z, lean, color] of [[-3.05, 0.55, '#2f5f8f'], [-2.75, 0.4, '#a8382b']] as const) {
      const l = lines((z - STERN) / LEN);
      const [x, y] = [l.b - 0.03, l.top - 0.02];
      const up = (k: number): V => [x + lean * k ** 1.4, y + 1.75 * k, z - 0.45 * k];
      s.rod([x, y - 0.16, z], [x, y + 0.08, z], 0.03, 0.034, '#c9ccd0', 8);
      s.rod(up(0), up(0.16), 0.017, 0.015, '#2a2320', 6);
      for (let i = 1; i < 7; i++) s.rod(up(0.02 + i * 0.14), up(0.02 + (i + 1) * 0.14), 0.013 - i * 0.0014, 0.0116 - i * 0.0014, color, 5);
      const [rx, ry, rz] = up(0.17);
      s.rod([rx - 0.05, ry, rz], [rx + 0.03, ry, rz], 0.045, 0.045, '#d9b23c', 10);
      const tip = up(1);
      s.rod(tip, [tip[0] + 0.02, tip[1] - 0.5, tip[2] - 0.02], 0.003, 0.003, '#e8eaea', 3);
      s.ball([tip[0] + 0.02, tip[1] - 0.52, tip[2] - 0.02], 0.025, '#e0542a', [1, 1.3, 1], 6);
    }
  },
  fruit: (s) => {
    const y = lines(0.8).top;
    const basket = (x: number, z: number, r: number) => {
      s.lathe([x, y, z], [[r * 0.72, 0], [r * 0.9, 0.06], [r, 0.13], [r * 1.06, 0.14], [r * 0.94, 0.13], [r * 0.7, 0.06]], '#c79a5a', 12);
      for (const h of [0.03, 0.09]) s.add(new THREE.TorusGeometry(r * (0.8 + h * 1.5), 0.008, 4, 14), '#8a6234', place([x, y + h, z], [Math.PI / 2, 0, 0]));
    };
    basket(0.27, 2.36, 0.17);
    for (let h = 0; h < 2; h++) for (let i = 0; i < 6; i++) {
      const a = -0.9 + i * 0.34;
      const [x, z] = [0.27 + Math.sin(a) * 0.1, 2.36 - 0.05 + h * 0.1];
      s.tube([[0.27, y + 0.27, z], [x, y + 0.24, z + 0.02], [x + Math.sin(a) * 0.08, y + 0.15, z + 0.04]], [0.012, 0.026, 0.012], i % 3 ? '#f2c930' : '#d9c23a', 6);
    }
    basket(-0.02, 2.3, 0.14);
    for (let i = 0; i < 17; i++) {
      const [a, q] = [i * 2.4, Math.sqrt(i / 17) * 0.11];
      s.ball([-0.02 + Math.cos(a) * q, y + 0.17 - q * 0.45, 2.3 + Math.sin(a) * q], 0.036, i % 4 ? '#c8252c' : '#e0662a', [1, 1, 1], 6);
    }
  },
  cat: (s) => {
    // An orange tabby on the foredeck, watching where they are going.
    const [x, y, z] = [-0.24, lines(0.815).top, 2.52];
    const [fur, pale, dark] = ['#d9853b', '#f6e6cf', '#a8571f'];
    s.tube([[x, y + 0.06, z - 0.08], [x, y + 0.17, z - 0.03], [x, y + 0.27, z + 0.03]], [0.085, 0.08, 0.05], fur, 12);
    for (const [h, r] of [[0.13, 0.087], [0.2, 0.077]]) s.add(new THREE.TorusGeometry(r, 0.009, 5, 14), dark, place([x, y + h, z - 0.05 + h * 0.2], [Math.PI / 2 - 0.35, 0, 0]), true);
    s.ball([x, y + 0.2, z + 0.055], 0.045, pale, [0.9, 1.3, 0.7], 8);
    s.ball([x, y + 0.35, z + 0.06], 0.072, fur, [1.08, 0.95, 1], 12);
    s.ball([x, y + 0.332, z + 0.12], 0.034, pale, [1.2, 0.8, 0.8], 8);
    s.ball([x, y + 0.342, z + 0.147], 0.009, '#c8626a', [1.3, 1, 1], 6);
    for (const side of [-1, 1]) {
      s.rod([x + side * 0.045, y + 0.4, z + 0.055], [x + side * 0.055, y + 0.465, z + 0.05], 0.028, 0.002, fur, 5);
      s.ball([x + side * 0.03, y + 0.362, z + 0.122], 0.013, '#22301c', [1, 1.2, 0.6], 6);
      s.tube([[x + side * 0.04, y + 0.17, z + 0.06], [x + side * 0.042, y + 0.02, z + 0.085], [x + side * 0.042, y + 0.015, z + 0.12]], [0.024, 0.02, 0.018], fur, 7);
      s.ball([x + side * 0.07, y + 0.05, z - 0.03], 0.055, fur, [0.7, 0.9, 1.2], 8);
      for (const h of [-0.006, 0.006]) s.rod([x + side * 0.03, y + 0.33, z + 0.14], [x + side * 0.1, y + 0.33 + h * 3, z + 0.13], 0.0015, 0.001, '#ffffff', 3);
    }
    s.tube([[x, y + 0.03, z - 0.15], [x + 0.1, y + 0.03, z - 0.17], [x + 0.17, y + 0.04, z - 0.09], [x + 0.16, y + 0.06, z - 0.02]], [0.022, 0.021, 0.019, 0.014], fur, 7);
  },
  figurehead: (s, _, { paint: p }) => {
    // The river dragon, rearing over the stem.
    const [y, z] = [lines(1).top, 3.98];
    const [gold, red] = ['#e2b22c', '#c23b2c'];
    const neck: V[] = [[0, y - 0.12, z - 0.02], [0, y + 0.12, z + 0.1], [0, y + 0.34, z + 0.1], [0, y + 0.53, z + 0.06], [0, y + 0.62, z + 0.15]];
    s.tube(neck, [[0.07, 0.11], [0.075, 0.11], [0.07, 0.1], [0.07, 0.095], [0.075, 0.085]], p.strake, 12);
    for (let i = 0; i < 7; i++) {
      const k = i / 6 * 3.4;
      const at = mix(neck[Math.floor(k)], neck[Math.floor(k) + 1], k % 1);
      s.rod([0, at[1], at[2] - 0.07], [0, at[1] + 0.07, at[2] - 0.17], 0.035, 0.002, red, 5); // the crest
      s.add(new THREE.TorusGeometry(0.076, 0.007, 4, 14), gold, place(at, [Math.PI / 2 - (i > 4 ? 0.5 : 0.1), 0, 0], [1, 1.35, 1]), true);
    }
    s.tube([[0, y + 0.66, z + 0.13], [0, y + 0.67, z + 0.27], [0, y + 0.65, z + 0.44]], [[0.09, 0.07], [0.072, 0.05], [0.045, 0.03]], p.strake, 12);
    s.tube([[0, y + 0.57, z + 0.17], [0, y + 0.54, z + 0.28], [0, y + 0.52, z + 0.4]], [[0.06, 0.03], [0.05, 0.022], [0.03, 0.014]], gold, 10);
    s.tube([[0, y + 0.6, z + 0.2], [0, y + 0.58, z + 0.36], [0, y + 0.61, z + 0.5]], [0.022, 0.016, 0.005], red, 6);
    for (const side of [-1, 1]) {
      s.ball([side * 0.062, y + 0.71, z + 0.22], 0.027, '#fff6da', [1, 1, 1], 8);
      s.ball([side * 0.08, y + 0.712, z + 0.236], 0.013, '#1d1a17', [1, 1, 1], 6);
      s.tube([[side * 0.05, y + 0.71, z + 0.13], [side * 0.1, y + 0.84, z + 0.04], [side * 0.08, y + 0.96, z + 0.03]], [0.022, 0.015, 0.004], gold, 7);
      s.tube([[side * 0.04, y + 0.64, z + 0.43], [side * 0.13, y + 0.6, z + 0.44], [side * 0.18, y + 0.68, z + 0.38]], [0.01, 0.008, 0.002], gold, 5);
      for (let i = 0; i < 4; i++) s.rod([side * (0.055 - i * 0.007), y + 0.63, z + 0.28 + i * 0.045], [side * (0.053 - i * 0.007), y + 0.585, z + 0.285 + i * 0.045], 0.01, 0.001, '#fffdf2', 4);
    }
  },
  // Only the pole, again: see streamer.
  flag: (s) => {
    const [x, z] = STREAMER;
    s.rod([x, 0.3, z], [x, 1.75, z - 0.12], 0.016, 0.012, '#e8e6e0', 6);
  },
  umbrella: (s, _, { paint: p }) => {
    const [x, z] = [0.12, -3.12];
    s.rod([x, FLOOR, z], [x, 1.8, z], 0.02, 0.018, '#d9d9d4', 6);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const [a, b] = [i, i + 1].map((k) => (k / n) * Math.PI * 2);
      const rim = (t: number): V => [x + Math.cos(t) * 0.85, 1.6, z + Math.sin(t) * 0.85];
      const rib = (t: number): V => [x + Math.cos(t) * 0.45, 1.83, z + Math.sin(t) * 0.45];
      const color = i % 2 ? p.canopy : '#f2ecdc';
      s.quad(rim(a), rim(b), rib(b), rib(a), color, true);
      s.quad(rib(a), rib(b), [x, 1.92, z], [x, 1.92, z], color, true);
    }
  },
  lifebuoy: (s) => {
    const m = place([0.54, SEAT_Y + 0.28, -1.93], [0, Math.PI / 2, 0]);
    for (let i = 0; i < 8; i++) s.add(new THREE.TorusGeometry(0.21, 0.055, 7, 4, Math.PI / 4).rotateZ((i * Math.PI) / 4), i % 2 ? '#f4f1e6' : '#e0542a', m, true);
  },
  flowers: (s) => {
    // Bougainvillea in tins, as on every verandah in the village.
    for (const x of [-0.52, 0.52]) {
      s.rod([x, SEAT_Y + 0.01, -2.35], [x, SEAT_Y + 0.2, -2.35], 0.08, 0.1, '#5d86a8', 9);
      for (let i = 0; i < 16; i++) {
        const [a, h] = [i * 2.4, (i % 5) / 5];
        s.ball([x + Math.cos(a) * 0.15 * (1 - h * 0.5), SEAT_Y + 0.27 + h * 0.24, -2.35 + Math.sin(a) * 0.15 * (1 - h * 0.5)], 0.055, i % 3 ? (i % 2 ? '#d8327f' : '#ec5aa0') : '#3f7a3a', [1, 0.9, 1], 5);
      }
    }
  },
  cooler: (s) => {
    s.box([0.2, SEAT_Y + 0.15, -2.1], [0.46, 0.26, 0.32], '#2f74b8');
    s.box([0.2, SEAT_Y + 0.305, -2.1], [0.49, 0.06, 0.35], '#f2f4f5');
    s.box([0.2, SEAT_Y + 0.35, -2.1], [0.2, 0.025, 0.04], '#c9ccd0');
  },
  guide: (s) => {
    // A board with the day's route on an easel, facing the guests, and a loudhailer hung on it.
    const [x, z] = [-0.02, -1.82];
    for (const e of [-0.2, 0.2]) s.rod([x + e, SEAT_Y, z], [x + e * 0.8, SEAT_Y + 1.02, z - 0.04], 0.013, 0.013, '#b98350', 6);
    s.box([x, SEAT_Y + 0.72, z + 0.01], [0.56, 0.42, 0.02], '#7a5230');
    s.box([x, SEAT_Y + 0.72, z + 0.022], [0.51, 0.37, 0.01], '#cfe6ee');
    for (const [dx, dy, w, h] of [[-0.17, 0.1, 0.13, 0.12], [0.14, -0.09, 0.18, 0.14], [0.16, 0.13, 0.12, 0.07]]) s.box([x + dx, SEAT_Y + 0.72 + dy, z + 0.029], [w, h, 0.004], '#7fb06a');
    const way: V[] = [[-0.2, -0.12, 0], [-0.06, -0.03, 0], [0.02, 0.09, 0], [0.09, 0.05, 0]].map(([a, b]): V => [x + a, SEAT_Y + 0.72 + b, z + 0.033]);
    for (let i = 1; i < way.length; i++) s.bar(way[i - 1], way[i], 0.012, 0.012, '#c8302a');
    for (const v of way) s.ball(v, 0.016, '#c8302a', [1, 1, 0.5], 6);
    s.rod([x + 0.3, SEAT_Y + 0.52, z - 0.02], [x + 0.3, SEAT_Y + 0.52, z + 0.2], 0.03, 0.09, '#f4f1e6', 12);
    s.rod([x + 0.3, SEAT_Y + 0.52, z + 0.2], [x + 0.3, SEAT_Y + 0.52, z + 0.215], 0.094, 0.094, '#e0542a', 12);
    s.box([x + 0.3, SEAT_Y + 0.45, z + 0.01], [0.025, 0.1, 0.03], '#23262b');
  },
  derrick: (s, _, { paint: p }) => {
    // A mast on the port quarter, its boom over the hold, hook and all.
    const [x, z, top] = [0.46, -2.55, 2.75];
    const head: V = [0.05, 3.05, -0.75];
    s.rod([x, 0.1, z], [x, top, z], 0.05, 0.038, p.stripe, 10);
    for (const y of [0.9, 1.7]) s.rod([x, y, z], [x, y + 0.08, z], 0.056, 0.056, '#23262b', 10);
    s.bar([x, 1.35, z], head, 0.06, 0.07, p.stripe);
    for (const e of [-0.03, 0.03]) s.rod([x + e, top, z], [head[0] + e, head[1], head[2]], 0.008, 0.008, '#3a3f44', 4);
    s.rod([x, 0.75, z + 0.06], [x, 0.75, z + 0.24], 0.09, 0.09, '#53575c', 12); // the winch
    s.rod([x - 0.02, 0.75, z + 0.26], [x + 0.14, 0.86, z + 0.26], 0.012, 0.012, '#c9ccd0', 5);
    s.rod(head, [head[0], 2.35, head[2]], 0.008, 0.008, '#3a3f44', 4);
    s.box([head[0], 2.32, head[2]], [0.07, 0.1, 0.05], '#e2b22c');
    s.add(new THREE.TorusGeometry(0.05, 0.014, 6, 10, Math.PI * 1.5), '#c9ccd0', place([head[0], 2.22, head[2]], [0, 0, Math.PI]), true);
  },
  hotbox: (s) => {
    s.pad([-0.02, SEAT_Y + 0.2, -2.47], [0.44, 0.36, 0.3], 0.035, '#0f8a72');
    s.box([-0.02, SEAT_Y + 0.39, -2.47], [0.4, 0.02, 0.27], '#0a5f4f');
    for (const e of [-1, 1]) s.box([-0.02, SEAT_Y + 0.24, -2.47 + e * 0.152], [0.445, 0.05, 0.006], '#e6eef0');
    s.box([-0.02, SEAT_Y + 0.13, -2.47 - 0.153], [0.16, 0.09, 0.006], '#ffd23f');
    s.tube([[-0.12, SEAT_Y + 0.4, -2.47], [-0.02, SEAT_Y + 0.46, -2.47], [0.08, SEAT_Y + 0.4, -2.47]], [0.012, 0.012, 0.012], '#1d1f24', 6);
  },
  speaker: (s, lit, { neon }) => {
    s.box([-0.2, SEAT_Y + 0.19, -2.1], [0.36, 0.36, 0.24], '#17191d');
    for (const [y, r] of [[0.13, 0.095], [0.29, 0.05]]) {
      s.rod([-0.2, SEAT_Y + y, -1.985], [-0.2, SEAT_Y + y, -1.968], r, r, '#4a4f56', 14);
      lit.add(new THREE.TorusGeometry(r + 0.012, 0.007, 4, 16), neon || '#ff9a3c', place([-0.2, SEAT_Y + y, -1.972]));
    }
  },
};

/** Everything a boatman has put on her, in as few meshes as it takes. What is laid along the hull
 * is stretched with it; the rest only moves to its place on this one, or a buoy would not be round. */
function trimmings(o: BoatOptions): THREE.Group {
  const g = new THREE.Group();
  const [s, lit] = [new Solid(), new Solid()];
  const { beam: wide, length } = HULLS[o.hull].shape;
  const stretch = new THREE.Matrix4().makeScale(wide, 1, length);
  const { jet, wings, hovers } = HULLS[o.hull];
  if (!jet && !wings) for (const k of o.props) {
    const [a, b] = [new Solid(), new Solid()];
    PROPS[k](a, b, o);
    const made = [[a, s], [b, lit]].flatMap(([from, to]) => (from.empty ? [] : [{ geo: from.geometry(), to }]));
    const box = new THREE.Box3();
    for (const { geo } of made) box.union(new THREE.Box3().setFromBufferAttribute(geo.attributes.position as THREE.BufferAttribute));
    const { x, z } = box.getCenter(new THREE.Vector3());
    const m = STRUNG.includes(k) ? stretch : new THREE.Matrix4().makeTranslation(x * (wide - 1), 0, z * (length - 1));
    for (const { geo, to } of made) to.take(geo.applyMatrix4(m));
  }
  if (o.neon && hovers) underglow(lit, o.neon);
  else if (o.neon) for (const side of [-1, 1]) {
    // A tube tucked under the rub rail.
    for (let i = 1; i < T - 1; i++) {
      const [a, b] = [i, i + 1].map((k): V => {
        const q = section(k / T);
        const [x, y, z] = mix(q.gun, q.chine, 0.155);
        return [side * (x + 0.022), y, z];
      });
      lit.bar([a[0] * wide, a[1], a[2] * length], [b[0] * wide, b[1], b[2] * length], 0.026, 0.03, o.neon);
    }
  }
  if (!s.empty) g.add(s.mesh());
  if (!lit.empty) g.add(lit.mesh(LIT));
  if (jet) return g; // no flat sides to letter
  if (o.props.includes('flag') && !wings) {
    const cloth = streamer(o);
    cloth.position.set(STREAMER[0] * (wide - 1), 0, (STREAMER[1] - 0.06) * (length - 1));
    g.add(cloth);
  }
  if (o.props.includes('banner') && !wings) {
    const cloth = bannerCloth(o);
    cloth.position.set(BANNER[0] * wide, BANNER[1], BANNER[2] * length);
    g.add(cloth);
  }
  if (o.props.includes('spot')) g.add(beam([SPOT[0], SPOT[1], SPOT[2] * length], 2.6, 14, 0.112));
  if (o.drawing) for (const m of marked(o.drawing, patchesOf(o))) g.add(m);
  const sides = new THREE.Group();
  sides.scale.set(wide, 1, length);
  g.add(sides);
  const art = o.sticker && STICKER_ART[o.sticker];
  const [t0, t1, k0, k1] = o.sticker === 'tambang' ? WHOLE : [0.52, 0.985, 0.17, 0.92];
  if (art) sides.add(decal(t0, t1, k0, k1, o.sticker === 'own', (x) => art(x, o.ink, o.drawing)));
  if (o.words) sides.add(decal(0.31, 0.62, 0.12, 0.6, true, (x) => signpaint(x, o.words, o.ink, 1.6), 0.01));
  // Her number, white on a black plate: at the bow, or on the quarter where a sticker leaves room for it.
  const plate = art && o.sticker !== 'tambang' ? 0.06 : 0.83;
  if (o.name && TIMBER.includes(o.hull)) sides.add(decal(plate, plate + 0.09, 0.26, 0.5, true, (x) => {
    x.fillStyle = '#121316';
    shape(x, [[70, 10], [ART_W - 4, 10], [ART_W - 70, ART_H - 10], [4, ART_H - 10]]);
    x.fillStyle = '#f7f7f3';
    x.font = '800 190px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('WT 0060', ART_W / 2, ART_H / 2 + 10, ART_W - 190);
  }, 0.011));
  return g;
}

/** One thing for her on its own, for its picture in the workshop. */
export const propAlone = (k: PropKey, style: Style): THREE.Object3D => trimmings({ ...BASE_BOAT, ...style, paint: { ...BASE_BOAT.paint, ...style.paint }, sticker: '', words: '', neon: '', props: [k] });
export const engineAlone = (k: EngineKey, paint: Partial<BoatPaint> = {}): THREE.Object3D => PARTS.engine[k]({ ...BASE_BOAT.paint, ...paint }, BASE_BOAT);

/** On the transom. */
const ENGINE_AT: V = [0, 0.33, -0.06];

export interface Boat {
  root: THREE.Group;
  options: BoatOptions;
  /** The engine slot; set `rotation.y` to steer. */
  engine: THREE.Object3D;
  /** Her paddlers, if she is rowed. Hide them when she is tied up. */
  crew: THREE.Group;
  /** Paddle: strokes made so far, and how hard, 0 to 1. */
  stroke(strokes: number, power: number): void;
  /** Swap one slot's part. */
  fit<S extends Slot>(slot: S, part: Fit[S]): void;
  /** Change what is on her: sticker, words, neon, props. */
  dress(trim: Partial<Trim>): void;
  /** Fit, paint and dress her like this, changing only what is different. */
  wear(look: Look): void;
  /** Change colours; every part is rebuilt in the new paint. */
  repaint(paint: Partial<BoatPaint>): void;
}

/** A boat as someone has her: for buildBoat, or `wear` on one already built. */
export const optionsOf = ({ boat, engine, roof, inside, style: { paint, ...trim }, wear }: Look): Partial<Omit<BoatOptions, 'paint'>> & { paint: Partial<BoatPaint> } => ({ ...fitOf(boat, engine, roof, inside), paint, ...trim, wear });
/** What goes in the slots of this hull: a rowed boat has thwarts and an oar, a cruiser her own canopy, a seaplane her wings. */
export const fitOf = (hull: HullKey, engine: EngineKey, roof: RoofKey, inside = insideOf(hull)): Pick<Fit, 'hull' | 'deck' | 'bow' | 'engine' | 'canopy' | 'seats' | 'extras'> => {
  const { paddled, roofed, jet, wings } = HULLS[hull];
  if (jet) return { hull, deck: 'none', bow: 'none', engine: 'none', canopy: 'none', seats: 'none', extras: 'none' };
  const deck = { deck: 'boards', bow: 'foredeck' } as const;
  if (wings) return { ...deck, hull, engine: 'rudder', canopy: 'wings', seats: 'cushions', extras: 'none' };
  return paddled
    ? { ...deck, hull, engine: 'oar', canopy: 'none', seats: 'thwarts', extras: 'none' }
    : { ...deck, hull, engine, canopy: roofed && roof === 'none' ? (hull === 'ferry' ? 'saloon' : 'awning') : roof, seats: inside, extras: 'working' };
};

/** Build a boat. Anything not given comes from BASE_BOAT. */
export function buildBoat(opts: Partial<Omit<BoatOptions, 'paint'>> & { paint?: Partial<BoatPaint> } = {}): Boat {
  const options: BoatOptions = { ...BASE_BOAT, ...opts, paint: { ...BASE_BOAT.paint, ...opts.paint } };
  const root = new THREE.Group();
  const slots = {} as Record<Slot, THREE.Group>;
  const extras = new THREE.Group();
  extras.name = 'trim';
  root.add(extras);
  // Everything but the engine and the trim is stretched to the size of the hull.
  const shell = new THREE.Group();
  root.add(shell);
  const mask = waterMask();
  const scars = new THREE.Group();
  scars.name = 'wear';
  shell.add(scars);
  const crew = new THREE.Group();
  root.add(crew);
  const empty = (g: THREE.Group) => {
    for (const c of [...g.children]) {
      c.removeFromParent();
      c.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        const { map } = o.material as THREE.MeshStandardMaterial;
        if (map) { // lettering and stickers own their paint
          map.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    }
  };
  const scar = () => {
    empty(scars);
    const marks = decal(0.02, 0.985, 0.03, 0.97, false, (x) => battered(x, options.wear), 0.013);
    marks.visible = options.wear > 0; // there all the same, so its shader is ready
    marks.renderOrder = 1;
    scars.add(marks);
  };
  const adorn = () => {
    empty(extras);
    extras.add(trimmings(options));
  };
  const fill = (slot: Slot) => {
    const g = slots[slot];
    empty(g);
    const make = (PARTS[slot] as Record<string, Part>)[options[slot]];
    if (!make) throw new Error(`no ${slot} part called "${options[slot]}"`);
    g.add(make(options.paint, options));
    if (slot !== 'hull') return;
    const { shape: { beam: wide, length }, paddled, jet } = HULLS[options.hull];
    mask.visible = scars.visible = !jet; // decked over, and no planks to scratch
    shell.scale.set(wide, 1, length);
    slots.engine.position.set(ENGINE_AT[0], ENGINE_AT[1], STERN * length + ENGINE_AT[2]);
    empty(crew);
    boat.stroke = () => {};
    if (!paddled) return;
    const made = crewOf(options.hull, options.paint);
    crew.add(made.root);
    boat.stroke = made.stroke;
  };
  for (const slot of Object.keys(PARTS) as Slot[]) {
    slots[slot] = new THREE.Group();
    slots[slot].name = slot;
    (slot === 'engine' ? root : shell).add(slots[slot]);
  }
  const boat: Boat = {
    root,
    options,
    engine: slots.engine,
    crew,
    stroke() {},
    fit(slot, part) {
      options[slot] = part as never;
      fill(slot);
      if (slot === 'canopy' || slot === 'hull') adorn(); // the lights hang from it
      if (slot !== 'hull') return;
      fill('engine'); // her tiller reaches the helm
      fill('seats'); // and there is room for so many
    },
    dress(trim) {
      const { name, wear } = options;
      const cowl = () => (options.marks.includes('engine') ? options.drawing : '');
      const [was, had] = [JSON.stringify(options), cowl()];
      Object.assign(options, trim);
      if (options.wear !== wear) scar();
      if (options.name !== name) fill('bow');
      if (cowl() !== had) fill('engine');
      if (JSON.stringify({ ...options, wear, name }) !== was) adorn();
    },
    repaint(paint) {
      Object.assign(options.paint, paint);
      for (const slot of Object.keys(PARTS) as Slot[]) fill(slot);
      adorn();
    },
    wear(look) {
      const { paint, ...rest } = optionsOf(look);
      const slotted = fitOf(look.boat, look.engine, look.roof, look.inside);
      const trim = Object.fromEntries(Object.entries(rest).filter(([k]) => !(k in slotted)));
      const want = { ...BASE_BOAT.paint, ...paint };
      for (const [slot, part] of Object.entries(slotted) as [Slot, never][]) if (options[slot] !== part) boat.fit(slot, part);
      if (Object.entries(want).some(([k, v]) => options.paint[k as keyof BoatPaint] !== v)) boat.repaint(want);
      boat.dress(trim);
    },
  };
  for (const slot of Object.keys(PARTS) as Slot[]) fill(slot);
  adorn();
  scar();
  shell.add(mask);
  // Boats move but the shadow map is only redrawn now and then, so they do not cast.
  root.traverse((o) => { o.castShadow = false; });
  return boat;
}

/** An invisible lid over the open hull: it writes depth only, so the river (drawn after
 * it) does not show inside the boat. */
export function waterMask(): THREE.Mesh {
  const pts: number[] = [];
  for (let i = 0; i < T; i++) {
    const [a, c] = [section(i / T, 0.03), section((i + 1) / T, 0.03)];
    const lid = (q: V): V => [q[0], q[1] - 0.03, q[2]];
    const [p, q] = [lid(a.gun), lid(c.gun)];
    pts.push(...p, ...mirror(p), ...q, ...q, ...mirror(p), ...mirror(q));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
  m.name = 'WaterMask';
  m.renderOrder = 1;
  return m;
}

/** A whole boat merged to one geometry, for the instanced boats tied up at the houses. */
export function boatGeometry(paint: Partial<BoatPaint>, fit: Partial<Fit> = {}): THREE.BufferGeometry {
  const b = buildBoat({ ...fit, paint, name: '' });
  b.engine.rotation.x = 0; // running gear stays down: it is half hidden by the river anyway
  return baked(b.root);
}
