import type { V3 } from './boat';

// A flag: a net of weights held along its hoist, that the wind pushes on wherever it stands across it, and that
// falls when there is none. In the world's axes, so a boat under way flies hers in the wind she makes. Pure; client/flag.ts draws it.

/** What the air does to a square metre of light cloth against its weight, 1/m. */
const CATCH = 4.5;
const G = 9.81;
/** The longest step it takes, seconds, and the most of them at once. */
const STEP = 1 / 72;
const MOST = 4;
/** Times each step the threads are pulled back to their length, and how far they may give at the end of it. */
const [PULLS, GIVE] = [6, 1.03];

export interface Flag {
  /** Pieces along and down; points are listed column by column from the hoist: i * (N + 1) + j. */
  M: number;
  N: number;
  pos: Float64Array;
  was: Float64Array;
  /** Pairs of points (where in `pos`), how far apart they were cut and how hard each pulls. Those from `weave` on are the cloth's own
   * threads, from the hoist outwards; the ones before only keep it from leaning over and creasing. */
  ends: Int32Array;
  long: Float64Array;
  soft: Float64Array;
  weave: number;
  /** How far the eddies off the pole have come along it. */
  eddy: number;
  left: number;
}

/** `points` as it hangs now, at rest. */
export function makeFlag(M: number, N: number, points: ArrayLike<number>): Flag {
  const pos = Float64Array.from(points);
  const ties: { a: number; b: number; long: number; soft: number }[] = [];
  const tie = (di: number, dj: number, soft: number) => {
    for (let i = 0; i + di <= M; i++) for (let j = Math.max(0, -dj); j + Math.max(0, dj) <= N; j++) {
      const [a, b] = [(i * (N + 1) + j) * 3, ((i + di) * (N + 1) + j + dj) * 3];
      ties.push({ a, b, long: Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]), soft });
    }
  };
  tie(2, 0, 0.06);
  tie(0, 2, 0.06);
  tie(1, 1, 0.6);
  tie(1, -1, 0.6);
  const weave = ties.length;
  tie(0, 1, 1);
  tie(1, 0, 1);
  return {
    M, N, pos, was: pos.slice(), weave, eddy: 0, left: 0,
    ends: Int32Array.from(ties.flatMap((t) => [t.a, t.b])), long: Float64Array.from(ties, (t) => t.long), soft: Float64Array.from(ties, (t) => t.soft),
  };
}

/** The normal of the cloth at a point, into `n`. */
export function normalAt({ M, N }: Pick<Flag, 'M' | 'N'>, p: ArrayLike<number>, i: number, j: number, n: V3): V3 {
  const at = (a: number, b: number) => (a * (N + 1) + b) * 3;
  const l = at(Math.max(0, i - 1), j), r = at(Math.min(M, i + 1), j), u = at(i, Math.max(0, j - 1)), d = at(i, Math.min(N, j + 1));
  const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2];
  const bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2];
  n[0] = ay * bz - az * by;
  n[1] = az * bx - ax * bz;
  n[2] = ax * by - ay * bx;
  const long = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  n[0] /= long;
  n[1] /= long;
  n[2] /= long;
  return n;
}

/** Pull the ends of the threads from `from` on back together; with `most`, only those longer than that times their length, and only their outer end. */
function pull({ N, pos, ends, long, soft }: Flag, from: number, most: number): void {
  const held = (N + 1) * 3;
  for (let k = from; k < long.length; k++) {
    const p = ends[k * 2], q = ends[k * 2 + 1];
    if (q < held) continue; // both on the pole
    const x = pos[q] - pos[p], y = pos[q + 1] - pos[p + 1], z = pos[q + 2] - pos[p + 2];
    const d = Math.sqrt(x * x + y * y + z * z) || 1e-9;
    const to = long[k] * (most || 1);
    if (most && d <= to) continue;
    const g = (soft[k] * (d - to)) / d;
    const outer = p < held || most ? g : g / 2;
    pos[q] -= x * outer;
    pos[q + 1] -= y * outer;
    pos[q + 2] -= z * outer;
    if (outer === g) continue;
    pos[p] += x * outer;
    pos[p + 1] += y * outer;
    pos[p + 2] += z * outer;
  }
}

const n: V3 = [0, 0, 0];
/** `hoist` is where its first column is held by the end of `dt`, x, y, z of each point; `wind` is over the ground, m/s. */
export function stepFlag(f: Flag, hoist: ArrayLike<number>, wind: V3, dt: number): void {
  const { M, N, pos, was } = f;
  const held = (N + 1) * 3;
  const speed = Math.hypot(wind[0], wind[1], wind[2]);
  f.left = Math.min(f.left + dt, STEP * MOST);
  for (let steps = Math.floor(f.left / STEP + 1e-9); steps > 0; steps--) {
    f.left -= STEP;
    f.eddy += speed * STEP * 3.4;
    for (let i = 1; i <= M; i++) {
      // Eddies come off the pole to one side and the other: that is what makes a flag wave and not just stream.
      const along = i / M;
      const first = 0.3 * Math.sin(f.eddy - along * 5);
      for (let j = 0; j <= N; j++) {
        const o = (i * (N + 1) + j) * 3;
        const swing = first + 0.14 * Math.sin(f.eddy * 1.73 - along * 8 + j * 0.5);
        const vx = (pos[o] - was[o]) / STEP, vy = (pos[o + 1] - was[o + 1]) / STEP, vz = (pos[o + 2] - was[o + 2]) / STEP;
        const rx = wind[0] - wind[2] * swing - vx, ry = wind[1] + speed * 0.1 * Math.sin(f.eddy * 0.61 + j) - vy, rz = wind[2] + wind[0] * swing - vz;
        normalAt(f, pos, i, j, n);
        // The air can bring it up to its own speed and no further, however hard it blows.
        const c = CATCH * Math.sqrt(rx * rx + ry * ry + rz * rz) * STEP;
        const push = (c / (1 + c)) * (rx * n[0] + ry * n[1] + rz * n[2]);
        const rub = (0.05 * c) / (1 + 0.05 * c);
        was[o] = pos[o];
        was[o + 1] = pos[o + 1];
        was[o + 2] = pos[o + 2];
        pos[o] += (vx + push * n[0] + rub * rx) * STEP;
        pos[o + 1] += (vy + push * n[1] + rub * ry - G * STEP) * STEP;
        pos[o + 2] += (vz + push * n[2] + rub * rz) * STEP;
      }
    }
    // The pole goes there evenly.
    for (let k = 0; k < held; k++) {
      was[k] = pos[k];
      pos[k] += (hoist[k] - pos[k]) / steps;
    }
    for (let r = 0; r < PULLS; r++) pull(f, 0, 0);
    pull(f, f.weave, GIVE); // last, nothing is left stretched
  }
}
