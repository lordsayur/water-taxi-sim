import * as THREE from 'three';
import { Solid, place, type V } from './solid';

// The water taxi, built from parts. A real Kampong Ayer boat is a long narrow plank hull
// with varnished gunwales, painted side bands, flat ply thwarts and one big outboard; the
// boatman sits at the stern with the tiller. Every part lives in a slot, so a garage can
// swap one without touching the rest:
//
//   const taxi = buildBoat({ canopy: 'awning', paint: { band: '#c0392b' } });
//   taxi.fit('engine', 'longtail'); taxi.repaint({ band: '#2d6cb5' });
//
// To add an option, add a function to PARTS. To add a slot, add a key: `buildBoat`, `fit`
// and the Storybook controls all iterate the table. Parts are only looks: the physics hull
// in shared/boat.ts (8 m, 1.5 m beam) is the same for every fit-out.
//
// Boat space: bow +z, up +y, y = 0 at the resting waterline, metres.

export interface BoatPaint {
  /** Varnished planking and gunwales. */
  wood: string;
  /** Upper side strake. */
  strake: string;
  /** The painted livery band under it. */
  band: string;
  /** Pinstripe between the two. */
  stripe: string;
  /** Below the chine. */
  bottom: string;
  /** Inside of the hull. */
  inside: string;
  /** Thwarts and cushions. */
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
  const b = t < 0.5 ? 0.6 + 0.15 * Math.sin((t / 0.5) * (Math.PI / 2)) : 0.75 * (1 - ((t - 0.5) / 0.5) ** 2.3) + 0.025;
  const top = 0.36 + 0.05 * (1 - t) + 0.56 * Math.max(0, (t - 0.4) / 0.6) ** 2.1;
  const rise = Math.max(0, (t - 0.66) / 0.34);
  const keel = -0.55 + 0.05 * (1 - t) + (top - 0.12 + 0.55) * rise ** 2.4;
  return { z: STERN + LEN * t, b, top, keel, chine: Math.min(keel + 0.2 + 0.1 * rise, top - 0.05) };
}

const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mirror = (p: V): V => [-p[0], p[1], p[2]];
const FLOOR = -0.2;

/** One side's outline points at station t: gunwale, chine, keel; `inset` moves inboard. */
function section(t: number, inset = 0) {
  const l = lines(t);
  const b = Math.max(0.01, l.b - inset);
  return { gun: [b, l.top, l.z] as V, chine: [Math.max(0.008, b * 0.74), l.chine + inset, l.z] as V, keel: [0, l.keel + inset, l.z] as V };
}

type Part = (p: BoatPaint, o: BoatOptions) => THREE.Object3D;

function hull(p: BoatPaint): THREE.Object3D {
  const s = new Solid();
  const skin = (a: V, b: V, c: V, d: V, color: string) => s.quad(d, c, b, a, color);
  for (let i = 0; i < T; i++) {
    const [a, c] = [section(i / T), section((i + 1) / T)];
    const [ia, ic] = [section(i / T, 0.045), section((i + 1) / T, 0.045)];
    // Side strakes, top to bottom: varnish, pinstripe, livery band.
    const cuts = [0, 0.42, 0.5, 1];
    const colors = [p.strake, p.stripe, p.band];
    for (let k = 0; k < 3; k++) {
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
      s.bar(f(mix(a.gun, a.chine, 0.1)), f(mix(c.gun, c.chine, 0.1)), 0.05, 0.05, p.wood);
      s.bar(f([a.gun[0] - 0.015, a.gun[1] + 0.012, a.gun[2]]), f([c.gun[0] - 0.015, c.gun[1] + 0.012, c.gun[2]]), 0.11, 0.035, p.wood);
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
  const l = lines(t0);
  s.box([0, l.top - 0.03, l.z], [l.b * 2, 0.17, 0.04], p.stripe);
  s.rod([0, lines(0.93).top, lines(0.93).z], [0, lines(0.93).top + 0.16, lines(0.93).z], 0.03, 0.035, '#c9ccd0');
  const g = new THREE.Group();
  g.add(s.mesh());
  if (o.name) {
    const sign = lettering(o.name, l.b * 1.8, 0.14);
    sign.position.set(0, l.top - 0.03, l.z - 0.022);
    sign.rotation.y = Math.PI;
    g.add(sign);
  }
  return g;
}

/** Flat lettering on a canvas, dark on nothing. No DOM (tests): an empty group. */
function lettering(text: string, w: number, h: number, color = '#1c1a17'): THREE.Object3D {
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

/** Where passengers sit, and the boatman: hips on the seat, facing the bow. */
export const SEAT_Y = 0.12;
export const SEATS: V[] = [[0.27, SEAT_Y, 0.95], [-0.27, SEAT_Y, 0.95], [0.29, SEAT_Y, -0.35], [-0.29, SEAT_Y, -0.35]];
export const HELM: V = [0.12, SEAT_Y, -3.15];
const THWARTS = [2.0, 0.95, -0.35, -1.6, -3.15];

function thwarts(p: BoatPaint): Solid {
  const s = new Solid();
  for (const z of THWARTS) {
    const q = section((z - STERN) / LEN, 0.05);
    const k = (SEAT_Y - 0.03 - q.chine[1]) / (q.gun[1] - q.chine[1]);
    const half = q.chine[0] + (q.gun[0] - q.chine[0]) * k;
    s.box([0, SEAT_Y - 0.03, z], [half * 2, 0.035, 0.42], p.seat);
    s.box([0, SEAT_Y - 0.09, z + 0.18], [half * 1.9, 0.09, 0.03], p.wood);
    s.box([0, (SEAT_Y + FLOOR) / 2 - 0.02, z], [0.05, SEAT_Y - FLOOR - 0.04, 0.05], p.wood);
  }
  return s;
}

/** A 60 hp outboard. The group's origin is its swivel, so steering is `rotation.y`. */
function outboard(p: BoatPaint, big: boolean): THREE.Object3D {
  const s = new Solid();
  const k = big ? 1 : 0.78;
  const steel = '#53575c';
  s.box([0, -0.04, 0.06], [0.24 * k, 0.34, 0.1], steel); // clamp
  s.rod([0, -0.62, -0.16], [0, 0.12, -0.16], 0.1 * k, 0.12 * k, steel, 8); // leg
  s.box([0, -0.7, -0.2], [0.05, 0.42, 0.26 * k], steel); // skeg
  s.box([0, -0.5, -0.24], [0.22 * k, 0.02, 0.34 * k], steel); // cavitation plate
  s.rod([0, -0.74, -0.42 * k], [0, -0.74, -0.02], 0.06, 0.045, steel, 8);
  for (let i = 0; i < 3; i++) s.add(new THREE.BoxGeometry(0.07, 0.17, 0.02), '#b08a3e', place([0, 0, 0], [0, 0, (i * Math.PI * 2) / 3]).premultiply(place([0, -0.74, -0.44 * k])).multiply(place([0, 0.1, 0], [0, 0.5, 0])));
  // Cowl: three stacked blocks, wider in the middle, the flash wrapping round it.
  s.box([0, 0.2, -0.17], [0.34 * k, 0.16, 0.5 * k], '#2a2c30');
  s.box([0, 0.33, -0.17], [0.4 * k, 0.13, 0.58 * k], p.cowl);
  s.box([0, 0.42, -0.17], [0.405 * k, 0.055, 0.585 * k], p.flash);
  s.box([0, 0.5, -0.17], [0.39 * k, 0.12, 0.56 * k], p.cowl);
  s.box([0, 0.58, -0.17], [0.31 * k, 0.06, 0.46 * k], p.cowl);
  s.bar([0, 0.2, 0.05], [0.04, 0.26, 0.62], 0.045, 0.045, '#2a2c30'); // tiller
  s.rod([0.04, 0.26, 0.6], [0.05, 0.27, 0.76], 0.035, 0.035, '#111', 8);
  const g = new THREE.Group();
  g.add(s.mesh());
  if (big) {
    for (const side of [-1, 1]) {
      const n = lettering('60', 0.2, 0.09, '#eee');
      n.position.set(side * 0.2, 0.335, -0.17);
      n.rotation.y = (side * Math.PI) / 2;
      g.add(n);
    }
  }
  return g;
}

/** The old way: a small air-cooled motor on a long shaft. */
function longtail(p: BoatPaint): THREE.Object3D {
  const s = new Solid();
  s.box([0, 0.16, 0.02], [0.3, 0.26, 0.36], p.cowl);
  s.box([0, 0.31, 0.02], [0.24, 0.06, 0.28], p.flash);
  s.rod([0.1, 0.3, 0.1], [0.1, 0.52, 0.1], 0.03, 0.04, '#777');
  s.rod([0, 0.1, -0.1], [0, -0.62, -1.5], 0.03, 0.025, '#8b9094');
  s.add(new THREE.BoxGeometry(0.26, 0.05, 0.02), '#b08a3e', place([0, -0.63, -1.52], [0.4, 0, 0.6]));
  s.bar([0, 0.2, 0.18], [0, 0.4, 0.95], 0.035, 0.035, '#333');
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

/** Every slot and what can go in it. `none` leaves the slot empty. */
export const PARTS = {
  hull: { plank: hull },
  deck: { boards: deck },
  bow: { foredeck },
  seats: {
    thwarts: (p) => thwarts(p).mesh(),
    cushions: (p) => {
      const s = thwarts(p);
      for (const z of THWARTS.slice(1, 3)) for (const x of [-0.29, 0.29]) s.box([x, SEAT_Y + 0.015, z], [0.5, 0.06, 0.38], p.band);
      return s.mesh();
    },
  },
  canopy: {
    none: () => new THREE.Group(),
    // Tarpaulin stretched over hoops.
    awning: (p) => {
      const s = new Solid();
      const h = canopyFrame(s, p, -2.2, 1.9, 1.75);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const [a, b] = [i / n, (i + 1) / n].map((k) => [(k - 0.5) * 1.5, h + 0.03 + 0.17 * Math.sin(k * Math.PI)]);
        s.quad([a[0], a[1], -2.45], [a[0], a[1], 2.15], [b[0], b[1], 2.15], [b[0], b[1], -2.45], i % 2 ? p.canopy : '#efe9da', true);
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
    outboard60: (p) => outboard(p, true),
    outboard25: (p) => outboard(p, false),
    longtail,
  },
  extras: {
    none: () => new THREE.Group(),
    // What every working boat carries: fuel can, tyre fender, bailer, a coil of rope.
    working: () => {
      const s = new Solid();
      s.box([-0.3, FLOOR + 0.16, -3.45], [0.26, 0.3, 0.4], '#c23b2c');
      s.rod([-0.3, FLOOR + 0.31, -3.4], [-0.3, FLOOR + 0.36, -3.4], 0.04, 0.04, '#222');
      s.rod([0.34, FLOOR + 0.02, 2.35], [0.34, FLOOR + 0.09, 2.35], 0.14, 0.17, '#cdb88c', 10);
      s.rod([-0.3, FLOOR + 0.02, 1.5], [-0.3, FLOOR + 0.2, 1.5], 0.08, 0.11, '#3d7dc4', 10);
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
export interface BoatOptions extends Fit {
  paint: BoatPaint;
  /** Painted on the bow coaming; empty for none. */
  name: string;
}

/** The base boat: varnished planks, dark band with a yellow pinstripe, a grey 60. */
export const BASE_BOAT: BoatOptions = {
  hull: 'plank', deck: 'boards', bow: 'foredeck', seats: 'thwarts', canopy: 'none', engine: 'outboard60', extras: 'working',
  name: 'KE MANA BOS?',
  paint: {
    wood: '#b98350', strake: '#a8602f', band: '#2b3a2e', stripe: '#e2b22c', bottom: '#5b2f25', inside: '#7d8a5a',
    seat: '#b06a42', canopy: '#2f7fa8', cowl: '#4a4f56', flash: '#d0342c',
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

const ENGINE_AT: V = [0, 0.33, STERN - 0.06];

export interface Boat {
  root: THREE.Group;
  options: BoatOptions;
  /** The engine slot; set `rotation.y` to steer. */
  engine: THREE.Object3D;
  /** Swap one slot's part. */
  fit<S extends Slot>(slot: S, part: Fit[S]): void;
  /** Change colours; every part is rebuilt in the new paint. */
  repaint(paint: Partial<BoatPaint>): void;
}

/** Build a boat. Anything not given comes from BASE_BOAT. */
export function buildBoat(opts: Partial<Omit<BoatOptions, 'paint'>> & { paint?: Partial<BoatPaint> } = {}): Boat {
  const options: BoatOptions = { ...BASE_BOAT, ...opts, paint: { ...BASE_BOAT.paint, ...opts.paint } };
  const root = new THREE.Group();
  const slots = {} as Record<Slot, THREE.Group>;
  const fill = (slot: Slot) => {
    const g = slots[slot];
    for (const c of [...g.children]) {
      c.removeFromParent();
      c.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.MeshStandardMaterial).map?.dispose(); // lettering owns its texture
      });
    }
    const make = (PARTS[slot] as Record<string, Part>)[options[slot]];
    if (!make) throw new Error(`no ${slot} part called "${options[slot]}"`);
    g.add(make(options.paint, options));
  };
  for (const slot of Object.keys(PARTS) as Slot[]) {
    slots[slot] = new THREE.Group();
    slots[slot].name = slot;
    root.add(slots[slot]);
    fill(slot);
  }
  slots.engine.position.set(...ENGINE_AT);
  root.add(waterMask());
  // Boats move but the shadow map is only redrawn now and then, so they do not cast.
  root.traverse((o) => { o.castShadow = false; });
  return {
    root,
    options,
    engine: slots.engine,
    fit(slot, part) {
      options[slot] = part as never;
      fill(slot);
    },
    repaint(paint) {
      Object.assign(options.paint, paint);
      for (const slot of Object.keys(PARTS) as Slot[]) fill(slot);
    },
  };
}

/** An invisible lid over the open hull: it writes depth only, so the river (drawn after
 * it) does not show inside the boat. */
function waterMask(): THREE.Mesh {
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
  b.root.updateMatrixWorld(true);
  const s = new Solid();
  const parts: THREE.BufferGeometry[] = [];
  b.root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry.attributes.color) parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  return s.join(parts);
}
