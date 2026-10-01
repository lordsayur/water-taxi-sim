import type { Dock } from './docks';

// Village layout: a grid of houses off each dock's Tambing, generated from the
// dock contract (shared/docks.ts). Pure geometry -- names and coordinates only --
// so it runs under `node --test` and the game just instantiates what it returns.
//
// The Tambing sits at the grid origin with its stairs on the +z side (measured on
// the model), so a bridge spine runs -z from it -- the opposite side -- and each
// building hangs off the spine by one bridge:
//
// ```
//   z=-4                special
//   z=-3   house  |  spine  |  house
//   z=-2   house  |  spine  |  house
//   z=-1   house  |  spine  |  house
//   z=0                 tambing            (stairs on +z)
// ```
//
// Every building is turned so its bridge receiver (client/receivers.ts) faces the
// spine, and sits so that receiver lands one bridge-length from the spine, so the
// single bridge meets the building exactly where the model expects.

export interface Placement {
  name: string;
  x: number;
  z: number;
  /** Degrees, aligned to the village. */
  yaw: number;
  /**
   * World waypoints from the building to the Tambing end of the spine, following
   * its bridge: building centre -> its bridge receiver -> the spine -> the spine
   * origin. Customers walk this so they use the bridges, never the water.
   */
  path: [number, number][];
}

/** One run of bridges connecting two points, in world metres. */
export interface BridgeSegment {
  from: [number, number];
  to: [number, number];
}

export interface Village {
  /**
   * The Tambings in this village. A generated village has one; an authored
   * region (shared/authoredVillage.ts) may have several, so a village is a set
   * of loading points sharing one layout, not one dock.
   */
  docks: Dock[];
  /** The signature building for this village (tower, school or billboard). */
  special: string;
  buildings: Placement[];
  /** Ordinary (black) bridge runs, drawn one bridge unit at a time. */
  segments: BridgeSegment[];
  /** Flyover (orange) bridge runs: a road rising over its own span. */
  flyovers: BridgeSegment[];
}

export interface VillageOptions {
  seed?: number;
  /** World-metre footprint (x, z) of a model, for non-overlapping packing. */
  footprint?: (name: string) => [number, number];
  /** One bridge unit's world length, in metres. */
  span?: number;
  /**
   * A building's bridge receiver in its own local frame, world metres
   * (client/receivers.ts). Turning the building so it faces the spine and sitting
   * the receiver at one bridge-length out is what makes the bridge connect.
   */
  receiver?: (name: string) => [number, number];
}

const HOUSES = [
  'house_a',
  'house_b',
  'house_c',
  'house_d',
  'house_e',
  'house_f',
  'house_g',
  'house_h',
];
const SPECIALS = ['tower', 'school', 'billboard'];

/** Conservative default so a caller without measurements still packs cleanly. */
const DEFAULT_FOOTPRINT: [number, number] = [9, 13];

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rotate a local (x, z) by a yaw, matching placePrefab's convention. */
function rotate(x: number, z: number, yaw: number): [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x * c + z * s, -x * s + z * c];
}

/** Extent along z of a w-by-d footprint turned by `yaw`. */
function zExtent(w: number, d: number, yaw: number): number {
  return w * Math.abs(Math.sin(yaw)) + d * Math.abs(Math.cos(yaw));
}

export function buildVillages(docks: Dock[], options: VillageOptions = {}): Village[] {
  const {
    seed = 1,
    footprint = () => DEFAULT_FOOTPRINT,
    span = 2.7,
    receiver = () => [0, 0] as [number, number],
  } = options;
  const rng = mulberry32(seed);
  const pick = <T>(list: T[]): T => list[Math.floor(rng() * list.length)];

  return docks.map((dock, vi) => {
    const cos = Math.cos(dock.yaw);
    const sin = Math.sin(dock.yaw);
    // Local village coords (x = lateral, z = along the spine) -> world.
    const at = (x: number, z: number): [number, number] => [
      dock.pos[0] + (x * cos + z * sin),
      dock.pos[2] + (-x * sin + z * cos),
    ];
    const place = (name: string, x: number, z: number, localYaw: number, path: [number, number][]): Placement => {
      const [wx, wz] = at(x, z);
      return { name, x: wx, z: wz, yaw: (dock.yaw + localYaw) * (180 / Math.PI), path };
    };

    const special = SPECIALS[vi % SPECIALS.length];
    const houseCount = 10 + Math.floor(rng() * 6); // 10-15

    // Draw each house's type; some villages swap one house for a restaurant.
    const drawn = Array.from({ length: houseCount }, () => pick(HOUSES));
    if (rng() < 0.6) drawn[Math.floor(rng() * houseCount)] = 'restaurant';

    // Turn `name` so its receiver faces `side` (-1 = -x, +1 = +x toward the
    // spine). The exact angle would twist every building differently, so snap it
    // to the nearest 90deg: buildings stay axis-aligned (tidy rows) and the tiny
    // residual just keeps the bridge landing on the receiver.
    const face = (name: string, side: -1 | 0 | 1): { yaw: number; rx: number; rz: number } => {
      const [lx, lz] = receiver(name);
      const want = side === 0 ? 0 : Math.atan2(-side, 0); // receiver faces the spine
      const ideal = want - Math.atan2(lx, lz);
      const local = Math.round(ideal / (Math.PI / 2)) * (Math.PI / 2);
      const [rx, rz] = rotate(lx, lz, local);
      return { yaw: local, rx, rz };
    };

    const origin = -footprint('tambing')[1] / 2;
    // The Tambing end of the spine: where every walk path ends.
    const spineOrigin = at(0, origin);

    // Every building's placement, with the row pitch from the deepest rotated
    // footprint so rows cannot overlap. Houses alternate sides down the spine.
    type Row = { side: -1 | 1; name: string; yaw: number; rx: number; rz: number };
    const rows: Row[] = [];
    const first: -1 | 1 = rng() < 0.5 ? -1 : 1;
    for (let n = 0; n < houseCount; n++) {
      const name = drawn[n];
      const side = (n % 2 === 0 ? first : -first) as -1 | 1;
      const f = face(name, side);
      rows.push({ side, name, ...f });
    }
    const specialFace = face(special, 0);

    const pitch =
      Math.max(
        ...rows.map((r) => {
          const [w, d] = footprint(r.name);
          return zExtent(w, d, r.yaw);
        }),
        zExtent(footprint(special)[0], footprint(special)[1], specialFace.yaw),
      ) + 2;

    const buildings: Placement[] = [];
    const segments: BridgeSegment[] = [];

    // Houses: one bridge runs from the spine to the building's receiver, one unit
    // long. The building sits so its receiver lands at the branch's far end and
    // its body extends outward from there.
    const rowCount = Math.ceil(houseCount / 2);
    for (let row = 0; row < rowCount; row++) {
      const z = origin - (row + 1) * pitch;
      for (let k = 0; k < 2 && row * 2 + k < houseCount; k++) {
        const r = rows[row * 2 + k];
        buildings.push(place(r.name, r.side * span - r.rx, z - r.rz, r.yaw, [
          at(r.side * span - r.rx, z - r.rz), // building centre
          at(r.side * span, z), // its bridge receiver (branch far end)
          at(0, z), // the spine at this row
          spineOrigin, // the spine's Tambing end
        ]));
        segments.push({ from: at(0, z), to: at(r.side * span, z) });
      }
    }

    // The special heads the spine, its receiver meeting the spine's far end.
    const specialZ = origin - (rowCount + 1) * pitch;
    buildings.push(place(special, -specialFace.rx, specialZ - specialFace.rz, specialFace.yaw, [
      at(-specialFace.rx, specialZ - specialFace.rz),
      at(0, specialZ),
      at(0, origin),
    ]));
    segments.push({ from: at(0, origin), to: at(0, specialZ) });

    return { docks: [dock], special, buildings, segments, flyovers: [] };
  });
}