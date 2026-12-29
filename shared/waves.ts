export const G = 9.81;
export const RHO = 1000;

export interface Vec2 {
  x: number;
  z: number;
}

export interface SurfSample {
  height: number;
  nx: number;
  ny: number;
  nz: number;
}

export interface GerstnerSample {
  dx: number;
  dy: number;
  dz: number;
  normal: [number, number, number];
  jacobian: number;
}

export type Wave = [dirX: number, dirZ: number, steepness: number, wavelength: number];

export const WAVES: Wave[] = [
  [1.0, 0.25, 0.07, 17],
  [0.7, 0.7, 0.1, 5.5],
  [0.25, 1.0, 0.09, 3.6],
  [-0.65, 0.75, 0.07, 2.3],
];

export interface PreparedWave {
  dx: number;
  dz: number;
  q: number;
  k: number;
  a: number;
  c: number;
}

export function prepareWaves(waves: Wave[]): PreparedWave[] {
  return waves.map(([dx, dz, q, L]) => {
    const len = Math.hypot(dx, dz) || 1;
    const k = (2 * Math.PI) / L;
    return { dx: dx / len, dz: dz / len, q, k, a: q / k, c: Math.sqrt(G / k) };
  });
}

const PREPARED = prepareWaves(WAVES);
/** The waves there are just now: all of them, or on light water only the long ones. */
let SEA = PREPARED;
/** How many waves light water has, the first of WAVES. */
export const LIGHT_WAVES = 2;
let light = false;
/** The river as it is, or calmer: a share of its waves' height, for everything that floats here. The water drawn follows
 * with `setSwell` in client/ocean.ts. `cheap` is light water, for slow devices: fewer waves, and nobody
 * feels a wake. Only for a river nobody shares. */
export function setSea(share: number, cheap = false): void {
  light = cheap;
  SEA = cheap ? PREPARED.slice(0, LIGHT_WAVES) : PREPARED;
  prepareWaves(WAVES).forEach((w, i) => Object.assign(PREPARED[i], { q: w.q * share, a: w.a * share }));
}

export function gerstner(x: number, z: number, t: number, waves: PreparedWave[] = SEA): GerstnerSample {
  let dx = 0;
  let dy = 0;
  let dz = 0;
  let tx = 1;
  let ty = 0;
  let tz = 0;
  let bx = 0;
  let by = 0;
  let bz = 1;

  for (const w of waves) {
    const f = w.k * (w.dx * x + w.dz * z - w.c * t);
    const cos = Math.cos(f);
    const sin = Math.sin(f);
    dx += w.dx * w.a * cos;
    dy += w.a * sin;
    dz += w.dz * w.a * cos;

    tx += -w.dx * w.dx * w.q * sin;
    ty += w.dx * w.q * cos;
    tz += -w.dx * w.dz * w.q * sin;
    bx += -w.dx * w.dz * w.q * sin;
    by += w.dz * w.q * cos;
    bz += -w.dz * w.dz * w.q * sin;
  }

  const nx = by * tz - bz * ty;
  const ny = bz * tx - bx * tz;
  const nz = bx * ty - by * tx;
  const nl = Math.hypot(nx, ny, nz) || 1;

  return {
    dx,
    dy,
    dz,
    normal: [nx / nl, ny / nl, nz / nl],
    jacobian: tx * bz - tz * bx,
  };
}

export interface Wake {
  count: number;
  interval: number;
  wavelength: number;
  width: number;
  decay: number;
  amplitude: number;
  fullSpeed: number;
  sources: Float32Array;
  index: number;
  /** Last emit time per emitter, so boats sharing one wake buffer each keep their own rate. */
  emits: Map<number, number>;
  /** The boat now, between emits: x, z, time, speed. The foam trail (client/foam.ts) starts here. */
  head: Float32Array;
  /** Everywhere the rings reach (min x, min z, max x, max z) until the water's clock leaves `from`..`until`. */
  reach: { box: [number, number, number, number]; from: number; until: number };
}

export const WAKE = {
  // A long trail: sources are kept for count * interval seconds (12.8 s) and
  // `decay` is the e-folding time of the wake amplitude, so a boat's trail
  // stays visible for roughly five seconds behind it.
  count: 128,
  interval: 0.1,
  wavelength: 2.2,
  width: 0.9,
  decay: 5,
  amplitude: 0.12,
  fullSpeed: 8,
};

export function createWake(): Wake {
  return { ...WAKE, sources: new Float32Array(WAKE.count * 4), index: 0, emits: new Map(), head: new Float32Array(4), reach: { box: [0, 0, 0, 0], from: 0, until: -Infinity } };
}

export function emitWake(wake: Wake, x: number, z: number, speed: number, t: number, emitter = 0): boolean {
  wake.head[0] = x;
  wake.head[1] = z;
  wake.head[2] = t;
  wake.head[3] = speed;
  if (speed < 0.3) return false;
  if (t - (wake.emits.get(emitter) ?? -Infinity) < wake.interval - 1e-9) return false;
  const i = wake.index * 4;
  wake.sources[i] = x;
  wake.sources[i + 1] = z;
  wake.sources[i + 2] = t;
  wake.sources[i + 3] = speed;
  wake.index = (wake.index + 1) % wake.count;
  wake.emits.set(emitter, t);
  wake.reach.until = -Infinity;
  return true;
}

/** Metres of ripple too small to see: a source this faint is not worth a pass over every vertex. */
const FAINT = 0.006;

export interface PackedWakes {
  /** Up to WAKE.count sources, (x, z, time, speed) each, `count` of them live. */
  sources: Float32Array;
  count: number;
  /** min x, min z, max x, max z of everywhere they reach. */
  box: [number, number, number, number];
}

/**
 * Gather several boats' wakes into the fixed number of sources the water shader draws.
 * When they do not all fit, the freshest and nearest to (x, z) win, so a crowd shortens
 * the old and distant trails first.
 */
export function packWakes(out: PackedWakes, wakes: Wake[], t: number, x: number, z: number): void {
  const live: { s: Float32Array; j: number; cost: number }[] = [];
  for (const { sources: s, count, amplitude, fullSpeed, decay } of wakes) {
    for (let j = 0; j < count * 4; j += 4) {
      const [age, speed] = [t - s[j + 2], s[j + 3]];
      if (speed <= 0 || age < 0) continue;
      const height = (amplitude * Math.min(speed / fullSpeed, 1.2) * Math.exp(-age / decay)) / Math.sqrt(1.7 + (speed / 3) * age);
      if (height > FAINT) live.push({ s, j, cost: age + Math.hypot(s[j] - x, s[j + 1] - z) / 10 });
    }
  }
  if (live.length > WAKE.count) live.sort((a, b) => a.cost - b.cost).length = WAKE.count;
  out.count = live.length;
  out.box = [Infinity, Infinity, -Infinity, -Infinity];
  live.forEach(({ s, j }, i) => {
    for (let k = 0; k < 4; k++) out.sources[i * 4 + k] = s[j + k];
    const r = 0.7 + (s[j + 3] / 3) * (t - s[j + 2]) + 3 * WAKE.width; // the ring's outer edge
    out.box = [Math.min(out.box[0], s[j] - r), Math.min(out.box[1], s[j + 1] - r), Math.max(out.box[2], s[j] + r), Math.max(out.box[3], s[j + 1] + r)];
  });
}

export interface WakeSample {
  h: number;
  gx: number;
  gz: number;
}

export function wakeAt(wake: Wake, x: number, z: number, t: number, minAge = 0): WakeSample {
  const K = (2 * Math.PI) / wake.wavelength;
  let h = 0;
  let gx = 0;
  let gz = 0;
  const s = wake.sources;
  // Most of what floats is nowhere near this trail.
  const { reach } = wake;
  if (t < reach.from || t > reach.until) {
    Object.assign(reach, { from: t, until: t + 0.25 });
    reach.box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let j = 0; j < wake.count * 4; j += 4) {
      if (s[j + 3] === 0) continue;
      const r = 0.7 + (s[j + 3] / 3) * Math.max(0, reach.until - s[j + 2]) + 3 * wake.width;
      reach.box = [Math.min(reach.box[0], s[j] - r), Math.min(reach.box[1], s[j + 1] - r), Math.max(reach.box[2], s[j] + r), Math.max(reach.box[3], s[j + 1] + r)];
    }
  }
  const [x0, z0, x1, z1] = reach.box;
  if (x < x0 || z < z0 || x > x1 || z > z1) return { h, gx, gz };
  for (let i = 0; i < wake.count; i++) {
    const j = i * 4;
    const speed = s[j + 3];
    if (speed === 0) continue;
    const tau = t - s[j + 2];
    if (tau < minAge) continue;
    const px = x - s[j];
    const pz = z - s[j + 1];
    const r = Math.sqrt(px * px + pz * pz); // Math.hypot is many times slower, and this is the hottest loop
    if (r < 1e-6) continue;
    const R = 0.7 + (speed / 3) * tau;
    const u = (r - R) / wake.width;
    if (Math.abs(u) > 3) continue;
    const A = (wake.amplitude * Math.min(speed / wake.fullSpeed, 1.2) * Math.exp(-tau / wake.decay)) / Math.sqrt(1 + R);
    const e = Math.exp(-u * u);
    const phase = K * (r - R);
    const sin = Math.sin(phase);
    const cos = Math.cos(phase);
    h += A * e * sin;
    const dhdr = A * e * (K * cos - ((2 * u) / wake.width) * sin);
    gx += (dhdr * px) / r;
    gz += (dhdr * pz) / r;
  }
  return { h, gx, gz };
}

export function waterAt(x: number, z: number, t: number, wake?: Wake, minAge = 0): SurfSample {
  let px = x;
  let pz = z;
  // Find the grid point the swell carried here; only the sideways shift is needed for that.
  for (let i = light ? 2 : 4; i > 0; i--) {
    let dx = 0;
    let dz = 0;
    for (const v of SEA) {
      const c = Math.cos(v.k * (v.dx * px + v.dz * pz - v.c * t));
      dx += v.dx * v.a * c;
      dz += v.dz * v.a * c;
    }
    px = x - dx;
    pz = z - dz;
  }
  const w = gerstner(px, pz, t);
  let height = w.dy;
  let [nx, ny, nz] = w.normal;
  if (wake && !light) {
    const wk = wakeAt(wake, px, pz, t, minAge);
    height += wk.h;
    nx = nx / ny - wk.gx;
    nz = nz / ny - wk.gz;
    ny = 1;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
  }
  return { height, nx, ny, nz };
}

export function flatWater(): SurfSample {
  return { height: 0, nx: 0, ny: 1, nz: 0 };
}

/** The breeze: which way it blows (world x, z), with the longest waves. */
export const WIND = { x: 0.97, z: 0.24 };
/** How hard it blows just now, 0 to 1: long gusts with shorter ones on top. */
export const gust = (t: number): number => 0.5 + 0.3 * Math.sin(t * 0.53) + 0.2 * Math.sin(t * 1.31 + 1);

/** How a big ship lies on the water: metres up, and radians about her own x (bow down) and z (port side up). */
export interface Lie { heave: number; pitch: number; roll: number }
/** The plane through the river under her whole hull, a heel away from the wind, and her own slow roll.
 * ponytail: the river's waves (17 m at most) all but cancel out under a long hull, so her own roll and pitch are
 * sines at about her natural periods; upgrade path is stepping her as a Body on floaters like the small boats. */
export function shipLie(x: number, z: number, yaw: number, { length, beam }: { length: number; beam: number }, t: number): Lie {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  let [up, along, across, ll, bb] = [0, 0, 0, 0, 0];
  for (let i = -4; i <= 4; i++) for (const j of [-1, 0, 1]) {
    const [f, s] = [(i / 8) * length, (j / 3) * beam];
    const h = gerstner(x + f * sin + s * cos, z + f * cos - s * sin, t).dy;
    up += h / 27;
    along += h * f;
    across += h * s;
    ll += f * f;
    bb += s * s;
  }
  const w = (2 * Math.PI) / (3 + 0.35 * beam);
  const spell = 0.65 + 0.35 * Math.sin(t * 0.17); // bigger ones come in sets
  return {
    heave: up + 0.16 * spell * Math.sin(w * 0.8 * t + 2),
    pitch: -0.6 * (along / ll) + (0.35 / length) * spell * Math.sin(w * 1.3 * t + 1),
    roll: 0.5 * (across / bb) + 0.026 * spell * Math.sin(w * t) - 0.022 * gust(t) * (WIND.x * cos - WIND.z * sin),
  };
}
