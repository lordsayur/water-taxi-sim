import type { Dock } from '../shared/docks';

// Village layout: a grid of houses off each dock's Tambing, generated from the
// dock contract (shared/docks.ts). Pure geometry -- names and coordinates only --
// so it runs under `node --test` and the game just instantiates what it returns.
//
// The Tambing sits at the grid origin with its stairs on the +z side (measured on
// the model), so a bridge spine runs -z from it -- the opposite side -- and each
// house is reached by a single perpendicular bridge off the spine:
//
// ```
//   z=-4                special
//   z=-3   house  |  spine  |  house
//   z=-2   house  |  spine  |  house
//   z=-1   house  |  spine  |  house
//   z=0                 tambing            (stairs on +z)
// ```
//
// Houses are packed against the spine with their near edge one bridge-length out,
// on both sides, and rows are spaced by the deepest footprint so nothing overlaps.

export interface Placement {
  name: string;
  x: number;
  z: number;
  /** Degrees, aligned to the village. */
  yaw: number;
}

/** One run of bridges connecting two points, in world metres. */
export interface BridgeSegment {
  from: [number, number];
  to: [number, number];
}

export interface Village {
  dock: Dock;
  /** The signature building for this village (tower, school or billboard). */
  special: string;
  buildings: Placement[];
  segments: BridgeSegment[];
}

export interface VillageOptions {
  seed?: number;
  /** World-metre footprint (x, z) of a model, for non-overlapping packing. */
  footprint?: (name: string) => [number, number];
  /** One bridge unit's world length, in metres. */
  span?: number;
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

export function buildVillages(docks: Dock[], options: VillageOptions = {}): Village[] {
  const { seed = 1, footprint = () => DEFAULT_FOOTPRINT, span = 2.7 } = options;
  const rng = mulberry32(seed);
  const pick = <T>(list: T[]): T => list[Math.floor(rng() * list.length)];

  return docks.map((dock, vi) => {
    const cos = Math.cos(dock.yaw);
    const sin = Math.sin(dock.yaw);
    const yaw = (dock.yaw * 180) / Math.PI;
    // Local village coords (x = lateral, z = along the spine) -> world.
    const at = (x: number, z: number): [number, number] => [
      dock.pos[0] + (x * cos + z * sin),
      dock.pos[2] + (-x * sin + z * cos),
    ];
    const place = (name: string, x: number, z: number): Placement => {
      const [wx, wz] = at(x, z);
      return { name, x: wx, z: wz, yaw };
    };

    const special = SPECIALS[vi % SPECIALS.length];
    const houseCount = 10 + Math.floor(rng() * 6); // 10-15

    // Draw each house's type; some villages swap one house for a restaurant.
    const drawn = Array.from({ length: houseCount }, () => pick(HOUSES));
    if (rng() < 0.6) drawn[Math.floor(rng() * houseCount)] = 'restaurant';

    // Row spacing: the deepest building plus a margin, so consecutive rows can
    // never overlap. Lateral edge gap is one bridge, so opposite houses are two
    // bridge-lengths apart and never meet.
    const maxDepth = Math.max(footprint(special)[1], ...drawn.map((n) => footprint(n)[1]));
    const pitch = maxDepth + 2;
    // The Tambing's deck already runs -z; start the spine clear of it.
    const origin = footprint('tambing')[1] / 2;

    const buildings: Placement[] = [];
    const segments: BridgeSegment[] = [];

    const rowCount = Math.ceil(houseCount / 2);
    let placed = 0;
    for (let row = 0; row < rowCount; row++) {
      const z = origin - (row + 1) * pitch;
      for (const side of [-1, 1]) {
        if (placed >= houseCount) break;
        const name = drawn[placed++];
        const halfWidth = footprint(name)[0] / 2;
        // The house's near edge sits one bridge-length off the spine, so the
        // branch is a single bridge unit; the house is centred beyond it.
        buildings.push(place(name, side * (span + halfWidth), z));
        segments.push({ from: at(0, z), to: at(side * span, z) });
      }
    }

    // The signature building heads the spine, a full pitch past the last row.
    const specialZ = origin - (rowCount + 1) * pitch;
    buildings.push(place(special, 0, specialZ));
    // Spine: one tiled run from the Tambing out past the special.
    segments.push({ from: at(0, origin), to: at(0, specialZ) });

    return { dock, special, buildings, segments };
  });
}