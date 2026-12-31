import river from './river.json';

// Where the river ends and the land begins: the real Brunei River round Kampong Ayer, traced from OpenStreetMap by
// tools/trace_river.py. Everything that asks (what holds a boat, the ways boats find, the land that is drawn, the
// maps, the crocodile, whoever flies) asks the same field here, so none of them can disagree.

type Pt = [x: number, z: number];
/** The bank all the way round, and Pulau Sibungor in the river. */
export const BANK = river.bank as Pt[];
export const ISLES = river.isles as Pt[][];

/** Where boats are turned back on the water, for the river itself goes on: upstream, and down towards the sea. */
export const ENDS = { z0: -800, z1: 740 };

const CELL = 6;
/** The corner of the field, and its size in cells: the river as far as one sees it, and the land behind its banks. */
const [X0, Z0, NX, NZ] = [-560, -1290, 340, 410];
const RINGS = [BANK, ...ISLES];
const SEGS = RINGS.flatMap((ring) => ring.map((a, i) => [...a, ...ring[(i + 1) % ring.length]]));

const toSeg = (x: number, z: number, [ax, az, bx, bz]: number[]): number => {
  const [dx, dz] = [bx - ax, bz - az];
  const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * u - x, az + dz * u - z);
};

/** Metres to the bank at every corner of the cells, less than 0 on land. Each cell takes the nearest piece of bank from
 * its neighbours, there and back over the map, instead of looking at all of them. */
const FIELD = (() => {
  const near = new Int16Array(NX * NZ).fill(-1);
  const off = new Float32Array(NX * NZ).fill(1e9);
  const at = (i: number, j: number): Pt => [X0 + i * CELL, Z0 + j * CELL];
  const offer = (i: number, j: number, s: number) => {
    const k = j * NX + i;
    if (s < 0 || i < 0 || j < 0 || i >= NX || j >= NZ || near[k] === s) return;
    const d = toSeg(...at(i, j), SEGS[s]);
    if (d < off[k]) [off[k], near[k]] = [d, s];
  };
  SEGS.forEach(([ax, az, bx, bz], s) => {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / CELL) || 1;
    for (let k = 0; k <= n; k++) {
      const [i, j] = [Math.floor((ax + ((bx - ax) * k) / n - X0) / CELL), Math.floor((az + ((bz - az) * k) / n - Z0) / CELL)];
      for (let di = -1; di <= 2; di++) for (let dj = -1; dj <= 2; dj++) offer(i + di, j + dj, s);
    }
  });
  for (const [from, to, by] of [[0, NZ, 1], [NZ - 1, -1, -1]]) for (let j = from; j !== to; j += by) {
    for (const side of [1, -1]) for (let i = side > 0 ? 0 : NX - 1; i >= 0 && i < NX; i += side) {
      for (const [di, dj] of [[-side, 0], [0, -by], [-1, -by], [1, -by]]) if (i + di >= 0 && i + di < NX && j + dj >= 0 && j + dj < NZ) offer(i, j, near[(j + dj) * NX + i + di]);
    }
  }
  // Which side: every crossing of a row turns land into water and back.
  for (let j = 0; j < NZ; j++) {
    const z = Z0 + j * CELL + 1e-4;
    const cuts = SEGS.filter(([, az, , bz]) => az > z !== bz > z).map(([ax, az, bx, bz]) => ax + ((bx - ax) * (z - az)) / (bz - az)).sort((a, b) => a - b);
    for (let i = 0, c = 0; i < NX; i++) {
      while (c < cuts.length && cuts[c] < X0 + i * CELL) c++;
      if (!(c % 2)) off[j * NX + i] *= -1;
    }
  }
  return off;
})();

/** Metres from (x, z) to the nearest bank: more than 0 over the river, less on land. */
export function shoreAt(x: number, z: number): number {
  const [u, v] = [Math.max(0, Math.min(NX - 1.001, (x - X0) / CELL)), Math.max(0, Math.min(NZ - 1.001, (z - Z0) / CELL))];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [a, b, k] = [u - i, v - j, j * NX + i];
  return (FIELD[k] * (1 - a) + FIELD[k + 1] * a) * (1 - b) + (FIELD[k + NX] * (1 - a) + FIELD[k + NX + 1] * a) * b;
}
/** How high the land stands `d` metres in from the bank: a low bank, then ridges. Bukit Subok down river of the city is
 * steep; behind the villages and on Pulau Berambang it is low, and Sibungor is all mangrove. */
export function hillAt(x: number, z: number, d = -shoreAt(x, z)): number {
  if (d <= 0) return Math.max(-4, d * 0.35);
  const low = Math.min(0.9, d * 0.3);
  if (Math.hypot(x - SIBUNGOR.x, z - SIBUNGOR.z) < 130) return low;
  const ridge = 34 + 15 * Math.sin(x * 0.011 + z * 0.006 + 1) + 12 * Math.sin(z * 0.017 - x * 0.005 + 2.2) + 7 * Math.sin((x + z) * 0.037) + 3 * Math.sin(x * 0.09) * Math.sin(z * 0.083);
  const k = Math.min(1, Math.max(0, (d - 12) / 130));
  const steep = 1 / (1 + Math.exp((z + 150) / 45)) / (1 + Math.exp((x - 420) / 45));
  return low + ridge * k * k * (3 - 2 * k) * (0.4 + 0.6 * steep);
}
/** The middle of Pulau Sibungor. */
export const SIBUNGOR = { x: 525, z: -510 };

/** The same for a boat, which is turned back at the ends of the river too. */
export const roomAt = (x: number, z: number): number => Math.min(shoreAt(x, z), z - ENDS.z0, ENDS.z1 - z);
/** The way out from the bank at (x, z), one metre long. */
export function outward(x: number, z: number): Pt {
  const [dx, dz] = [roomAt(x + 2, z) - roomAt(x - 2, z), roomAt(x, z + 2) - roomAt(x, z - 2)];
  const d = Math.hypot(dx, dz) || 1;
  return [dx / d, dz / d];
}
