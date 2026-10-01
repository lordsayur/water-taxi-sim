import type { Dock } from './docks';
import { BERTH_Z } from './docks';
import type { BridgeSegment, Placement, Village } from './village';

// A hand-authored village, transcribed from the design sketch: a big central
// block of houses crossed by two long level bridges (black) and a flyover ramp
// (orange), with a school at the top, four Tambings (one on each side) and a
// south-west spur of houses. The sketch is diagrammatic, so it is turned into
// the game's real units here: a grid pitch wide enough that buildings never
// overlap, bridges between the block edges the sketch marks, and walk paths that
// follow those bridges. Every placement passes through the same prefab contract
// the generated villages use.

export interface AuthoredVillageOptions {
  origin?: [number, number];
  footprint?: (name: string) => [number, number];
  receiver?: (name: string) => [number, number];
  seed?: number;
}

const HOUSES = ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f', 'house_g', 'house_h'];

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rotate(x: number, z: number, yaw: number): [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x * c + z * s, -x * s + z * c];
}

export function buildAuthoredVillage(options: AuthoredVillageOptions = {}): Village {
  const {
    origin = [0, 0],
    footprint = () => [9, 13] as [number, number],
    receiver = () => [0, 0] as [number, number],
    seed = 7,
  } = options;
  const rng = mulberry32(seed);
  const pick = <T>(list: T[]): T => list[Math.floor(rng() * list.length)];

  const at = (x: number, z: number): [number, number] => [origin[0] + x, origin[1] + z];

  // Grid pitch: wide enough for the largest building in any direction plus a
  // gap, so a house grid never overlaps. Houses measure up to ~17 x 24 m and the
  // school ~26 m, so a guessed pitch would overlap them.
  const cell =
    Math.max(
      ...HOUSES.map((h) => Math.max(footprint(h)[0], footprint(h)[1])),
      footprint('school')[0],
      footprint('school')[1],
    ) + 4;
  const colX = (col: number) => col * cell;
  const rowZ = (row: number) => row * cell;

  const buildings: Placement[] = [];
  const segments: BridgeSegment[] = [];
  const flyovers: BridgeSegment[] = [];

  // Turn a building so its receiver faces `dir` (+1 = +z/south, -1 = north;
  // on the x axis +1 = east), snapped to 90 degrees so the rows stay tidy.
  const faceToward = (name: string, dir: -1 | 0 | 1, axis: 'x' | 'z') => {
    const [lx, lz] = receiver(name);
    const want = dir === 0 ? 0 : axis === 'z' ? (dir > 0 ? 0 : Math.PI) : Math.atan2(-dir, 0);
    const ideal = want - Math.atan2(lx, lz);
    const local = Math.round(ideal / (Math.PI / 2)) * (Math.PI / 2);
    const [rx, rz] = rotate(lx, lz, local);
    return { yaw: local, rx, rz };
  };

  /** Nodes from a building to a Tambing: the building centre, its edge toward
   * the bridge, the bridge node, then the Tambing. */
  const pathTo = (centre: [number, number], edge: [number, number], bridge: [number, number], tambing: [number, number]): [number, number][] => [
    at(centre[0], centre[1]),
    at(edge[0], edge[1]),
    at(bridge[0], bridge[1]),
    at(tambing[0], tambing[1]),
  ];

  // --- The central block ---------------------------------------------------
  // A 2x2 group of house grids around a central cross of level bridges. Rows 1-2
  // sit above the middle bridge, rows 3-4 below it; a vertical bridge splits the
  // left and right halves.
  const midZ = rowZ(2); // the middle horizontal spine
  const leftX = colX(0); // the left vertical spine
  const rightX = colX(7); // the right edge (flyover)
  const midX = colX(4); // the middle vertical spine

  const houseGrid = (colStart: number, colEnd: number, rowStart: number, rowEnd: number, spineX: number, spineZ: number, tambing: [number, number]) => {
    for (let r = rowStart; r <= rowEnd; r++) {
      for (let c = colStart; c <= colEnd; c++) {
        const name = pick(HOUSES);
        const z = rowZ(r);
        const x = colX(c);
        const dir: -1 | 1 = z < midZ ? -1 : 1;
        const f = faceToward(name, dir, 'z');
        const edge = dir < 0 ? z - footprint(name)[1] / 2 : z + footprint(name)[1] / 2;
        buildings.push({
          name,
          x: at(x, z)[0],
          z: at(x, z)[1],
          yaw: (f.yaw * 180) / Math.PI,
          path: pathTo([x, z], [x, edge], [x, spineZ], tambing),
        });
      }
    }
  };

  // Tambings (placed after the spines below so the index order is clear).
  const tambings = {
    nw: [-1, midZ] as [number, number],
    ne: [colX(8), rowZ(-2)] as [number, number],
    sw: [leftX, rowZ(7)] as [number, number],
    se: [colX(8) + 4, rowZ(5)] as [number, number],
  };

  houseGrid(1, 3, 0, 1, midX, midZ, tambings.nw);
  houseGrid(5, 6, 0, 1, midX, midZ, tambings.ne);
  houseGrid(1, 2, 3, 4, midX, midZ, tambings.sw);
  houseGrid(4, 6, 3, 4, midX, midZ, tambings.se);

  // --- The skeleton bridges ------------------------------------------------
  segments.push({ from: at(leftX, midZ), to: at(rightX, midZ) }); // middle horizontal
  segments.push({ from: at(midX, rowZ(-1)), to: at(midX, rowZ(5)) }); // middle vertical
  segments.push({ from: at(leftX, rowZ(-1)), to: at(leftX, rowZ(7)) }); // left vertical to SW tambing
  segments.push({ from: at(midX, midZ), to: at(rightX, rowZ(1)) }); // a short link toward the flyover
  flyovers.push({ from: at(rightX, rowZ(-1)), to: at(rightX + 4, rowZ(5)) }); // right flyover

  // --- The school, above the top of the middle vertical --------------------
  {
    const name = 'school';
    const z = rowZ(-3);
    const x = midX;
    const f = faceToward(name, 1, 'z');
    buildings.push({
      name,
      x: at(x, z)[0],
      z: at(x, z)[1],
      yaw: (f.yaw * 180) / Math.PI,
      path: pathTo([x, z], [x, z + footprint(name)[1] / 2], [midX, rowZ(-1)], tambings.nw),
    });
  }

  // --- The south-west spur of houses --------------------------------------
  for (let i = 0; i < 4; i++) {
    const name = pick(HOUSES);
    const x = leftX - (i + 1) * 2;
    const z = rowZ(6 + i);
    const f = faceToward(name, 1, 'z');
    buildings.push({
      name,
      x: at(x, z)[0],
      z: at(x, z)[1],
      yaw: (f.yaw * 180) / Math.PI,
      path: pathTo([x, z], [x, z - footprint(name)[1] / 2], [leftX, rowZ(7)], tambings.sw),
    });
  }

  // --- The four Tambings ---------------------------------------------------
  // The Tambing's stairs are on its +z side, so each is turned to face its open
  // water: west ones face -x, east ones +x.
  const dockAt = (x: number, z: number, yaw: number, name: string): Dock => ({
    name,
    pos: [at(x, z)[0], 0, at(x, z)[1]],
    yaw,
    size: [4, 0.5, 14],
    berth: [0, BERTH_Z],
  });
  const docks: Dock[] = [
    dockAt(tambings.nw[0], tambings.nw[1], -Math.PI / 2, 'Northwest Tambing'),
    dockAt(tambings.ne[0], tambings.ne[1], Math.PI / 2, 'Northeast Tambing'),
    dockAt(tambings.sw[0], tambings.sw[1], -Math.PI / 2, 'Southwest Tambing'),
    dockAt(tambings.se[0], tambings.se[1], Math.PI / 2, 'Southeast Tambing'),
  ];

  return { docks, special: 'school', buildings, segments, flyovers };
}