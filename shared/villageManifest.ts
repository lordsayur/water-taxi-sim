import villageJson from '../client/village.manifest.json';
import { BERTH_Z, BOW_OVER } from './docks';
import type { Dock } from './docks';
import type { Village } from './village';
import { DECK_Y, measure, modelToWorld, pillarColliders, scaleFor, stairFor, stairWall, type Collider, type Wall, type WorldStair } from './prefabs';
import type { BuildingPoint, DockLayout } from './game';
import { BILLBOARDS, ISLANDS, JONG_BATU_ROCKS, RIPAS_PIERS, boardPosts } from './islands';
import { receiverFor } from './receivers';

// The baked village: assets/blender/organisms/village_<i>.blend is the source of truth,
// exported to client/village.manifest.json by tools/export_world.py. Both the
// authoritative server and the client read this, so collision and the rendered
// scene come from one place. No runtime generation.

export interface VillageInstance {
  model: string;
  x: number;
  z: number;
  /** Degrees. */
  yaw: number;
}

export interface VillageManifestDock {
  name: string;
  x: number;
  z: number;
  yaw: number;
  berth: [number, number];
  village: number;
}

export interface VillageManifestBuilding {
  name: string;
  x: number;
  z: number;
  yaw: number;
  path: [number, number][];
  village: number;
}

export interface VillageManifest {
  version: number;
  docks: VillageManifestDock[];
  buildings: VillageManifestBuilding[];
  instances: VillageInstance[];
  /** Residents' boats tied up behind the houses: solid, drawn and floated by the client. */
  moored: { x: number; z: number; yaw: number }[];
}

export const VILLAGE_MANIFEST = villageJson as unknown as VillageManifest;

function toDock(d: VillageManifestDock): Dock {
  return {
    name: d.name,
    pos: [d.x, 0, d.z],
    yaw: (d.yaw * Math.PI) / 180,
    size: [4, 0.5, 14],
    berth: d.berth ?? [0, BERTH_Z],
  };
}

/** Every dock in the world, in manifest order. */
export function villageDocks(m: VillageManifest = VILLAGE_MANIFEST): Dock[] {
  return m.docks.map(toDock);
}

/** The world's instances as Villages: one per manifest `village`, so the game's
 * walk layouts and the rendered placements share the authored grouping. */
export function villageRegions(m: VillageManifest = VILLAGE_MANIFEST): Village[] {
  const regions = new Map<number, Village>();
  const region = (v: number): Village => {
    let r = regions.get(v);
    if (!r) {
      r = { docks: [], buildings: [] };
      regions.set(v, r);
    }
    return r;
  };
  for (const d of m.docks) region(d.village).docks.push(toDock(d));
  for (const b of m.buildings) {
    region(b.village).buildings.push({ name: b.name, x: b.x, z: b.z, yaw: b.yaw, path: b.path });
  }
  return [...regions.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

/** World-space pillar colliders and stair walls for every placed instance. */
export function villageCollision(m: VillageManifest = VILLAGE_MANIFEST): {
  colliders: Collider[];
  walls: Wall[];
  stairs: (WorldStair | null)[];
} {
  const colliders: Collider[] = [...ISLANDS, ...RIPAS_PIERS, ...JONG_BATU_ROCKS, ...BILLBOARDS.flatMap(boardPosts)];
  const walls: Wall[] = [];
  for (const inst of m.instances) {
    colliders.push(...pillarColliders(inst.model, inst.x, inst.z, inst.yaw));
    if (inst.model === 'tambing') {
      const wall = stairWall('tambing', inst.x, inst.z, inst.yaw);
      if (!wall) continue;
      // The wall is round-nosed: start it back from the foot so the nose, not its centre,
      // stands where the bow should stop.
      const k = (wall.r + BOW_OVER) / Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
      walls.push({ ...wall, x1: wall.x1 + (wall.x2 - wall.x1) * k, z1: wall.z1 + (wall.z2 - wall.z1) * k });
    }
  }
  for (const b of m.moored) {
    // Three circles down the hull, the same length as a player's boat.
    const yaw = (b.yaw * Math.PI) / 180;
    for (const t of [-2.6, 0, 2.6]) colliders.push({ x: b.x + Math.sin(yaw) * t, z: b.z + Math.cos(yaw) * t, r: 0.7 });
  }
  // One stair per dock, in dock order, so stairs[i] matches dock i.
  const stairs = m.docks.map((d) => stairFor('tambing', d.x, d.z, d.yaw, DECK_Y));
  return { colliders, walls, stairs };
}

// --- Customer walks ---------------------------------------------------------
// Walks are derived from the walkways that exist, so a customer can never cross
// open water: the bridge and Tambing footprints are rasterised onto a grid, each
// Tambing's wait spot is searched outward over it, and a building counts as
// reached when the walkways come within DOOR_REACH of its receiver (the landing
// where the pack expects a bridge, shared/receivers.ts). The authored `path`
// props in the manifest are no longer read for the game.
// The raised bridges are walkable too: the grid is flat, and archLift raises the walker
// over their footprints. A gangway is the short plank from a walkway to a verandah.
export const WALKWAYS = new Set(['bridge', 'gangway', 'tambing', 'arch_bridge', 'flyover_bridge']);
/** Walk grid cell size, metres. */
const CELL = 0.5;
/** Footprint padding: closes the hairline seams between bridge pieces. */
export const WALK_PAD = 0.4;
/** A building is reached when the walkways come this close to its receiver. */
export const DOOR_REACH = 2;

/** Raised bridges: deck height above DECK_Y against distance from the middle, metres.
 * The same profiles as ARCH_PROF / FLYOVER_PROF in tools/build_kampong.py. */
export const RAISED: Record<string, [number, number][]> = {
  arch_bridge: [[0, 2], [1.7, 2], [6, 0]],
  flyover_bridge: [[0, 3.9], [4, 3.9], [8.5, 3.5], [19, 0]],
};
/** Half the arch's walkable length and its rise at the top, metres. */
export const ARCH_HALF = 6;
export const ARCH_RISE = 2;

/** A placed model's plan footprint: centre, heading and half extents (m). */
export interface Footprint {
  x: number;
  z: number;
  cos: number;
  sin: number;
  hx: number;
  hz: number;
}

/** The footprint of `model` placed at (x, z, yaw), grown by `pad` metres. Instance
 * x/z is the bounds centre (placePrefab recentres), so the box is centred there. */
export function footprint(model: string, x: number, z: number, yawDeg: number, pad = 0): Footprint {
  const m = measure(model);
  const s = scaleFor(model);
  const yaw = (yawDeg * Math.PI) / 180;
  const hx = ((m.max[0] - m.min[0]) / 2) * s + pad;
  const hz = ((m.max[2] - m.min[2]) / 2) * s + pad;
  return { x, z, cos: Math.cos(yaw), sin: Math.sin(yaw), hx, hz };
}

/** Whether a world point lies inside a footprint grown by `grow` metres. */
export function inFootprint(f: Footprint, px: number, pz: number, grow = 0): boolean {
  const dx = px - f.x;
  const dz = pz - f.z;
  // The inverse of modelToWorld's turn: world offset -> model-local offset.
  return Math.abs(dx * f.cos - dz * f.sin) <= f.hx + grow && Math.abs(dx * f.sin + dz * f.cos) <= f.hz + grow;
}

/** A building's receiver in world space: where its bridge lands. */
export function doorOf(b: { name: string; x: number; z: number; yaw: number }): [number, number] {
  const r = receiverFor(b.name);
  if (!r) return [b.x, b.z];
  const m = measure(b.name);
  const yaw = (b.yaw * Math.PI) / 180;
  const cx = (m.min[0] + m.max[0]) / 2;
  const cz = (m.min[2] + m.max[2]) / 2;
  return modelToWorld(r.x, r.z, cx, cz, scaleFor(b.name), Math.cos(yaw), Math.sin(yaw), b.x, b.z);
}

// Cells are keyed by integer grid coordinates; only walkable cells are stored,
// so the open water between villages costs nothing.
const key = (i: number, j: number): number => (i + 0x8000) * 0x10000 + (j + 0x8000);
const cellAt = (x: number, z: number): number => key(Math.round(x / CELL), Math.round(z / CELL));
const centreOf = (k: number): [number, number] => [(Math.floor(k / 0x10000) - 0x8000) * CELL, ((k % 0x10000) - 0x8000) * CELL];

/** Every walkable cell: the padded bridge and Tambing footprints. */
function walkCells(m: VillageManifest): Set<number> {
  const open = new Set<number>();
  for (const inst of m.instances) {
    if (!WALKWAYS.has(inst.model)) continue;
    const f = footprint(inst.model, inst.x, inst.z, inst.yaw, WALK_PAD);
    const r = Math.hypot(f.hx, f.hz);
    for (let i = Math.floor((f.x - r) / CELL); i <= Math.ceil((f.x + r) / CELL); i++) {
      for (let j = Math.floor((f.z - r) / CELL); j <= Math.ceil((f.z + r) / CELL); j++) {
        if (inFootprint(f, i * CELL, j * CELL)) open.add(key(i, j));
      }
    }
  }
  return open;
}

/** Breadth-first search from `start`: each reached cell maps to the cell it was
 * reached from (the start maps to itself). Diagonal steps may not cut a corner. */
function search(open: Set<number>, start: number): Map<number, number> {
  const parent = new Map<number, number>();
  if (!open.has(start)) return parent;
  parent.set(start, start);
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q];
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const n = c + di * 0x10000 + dj;
        if ((!di && !dj) || !open.has(n) || parent.has(n)) continue;
        if (di && dj && (!open.has(c + di * 0x10000) || !open.has(c + dj))) continue;
        parent.set(n, c);
        queue.push(n);
      }
    }
  }
  return parent;
}

/** The reached cell nearest `door`, within DOOR_REACH; undefined if none. */
function nearestReached(parent: Map<number, number>, door: [number, number]): number | undefined {
  const r = Math.ceil(DOOR_REACH / CELL);
  const ci = Math.round(door[0] / CELL);
  const cj = Math.round(door[1] / CELL);
  let best: number | undefined;
  let bestD = DOOR_REACH;
  for (let i = ci - r; i <= ci + r; i++) {
    for (let j = cj - r; j <= cj + r; j++) {
      const k = key(i, j);
      const d = Math.hypot(i * CELL - door[0], j * CELL - door[1]);
      if (parent.has(k) && d <= bestD) {
        bestD = d;
        best = k;
      }
    }
  }
  return best;
}

/** Whether the straight line a -> b stays on walkable cells. */
function clear(open: Set<number>, a: [number, number], b: [number, number]): boolean {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL / 2));
  for (let s = 1; s < n; s++) {
    if (!open.has(cellAt(a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n))) return false;
  }
  return true;
}

/** The searched route from `from` back to the start, as few straight legs as
 * line of sight allows: keep the cells where the step turns, then pull taut. */
function route(open: Set<number>, parent: Map<number, number>, from: number): [number, number][] {
  const cells = [from];
  for (let c = from; parent.get(c) !== c; ) cells.push((c = parent.get(c)!));
  const turns = cells.filter((c, k) => k === 0 || k === cells.length - 1 || c - cells[k - 1] !== cells[k + 1] - c);
  const pts = turns.map(centreOf);
  const out = [pts[0]];
  for (let a = 0; a < pts.length - 1; ) {
    let b = a + 1;
    while (b + 1 < pts.length && clear(open, pts[a], pts[b + 1])) b++;
    out.push(pts[b]);
    a = b;
  }
  return out;
}

/** The customer-walk layout for each dock: its wait spot, and every building in
 * its village that the walkways reach, each with its walk to the wait spot. `more` are places built on to the end of a
 * walkway (shared/places.ts), with the way from inside each to that end; they come last. */
export function villageLayouts(m: VillageManifest = VILLAGE_MANIFEST, more: { stairs: string; place: number; way: [number, number][] }[] = []): DockLayout[] {
  const open = walkCells(m);
  return m.docks.map((d) => {
    const stair = stairFor('tambing', d.x, d.z, d.yaw, DECK_Y);
    const wait: [number, number] = stair ? [stair.hi[0], stair.hi[1]] : [d.x, d.z];
    const parent = search(open, cellAt(wait[0], wait[1]));
    const buildings: BuildingPoint[] = [];
    for (const b of m.buildings) {
      if (b.village !== d.village) continue;
      const door = doorOf(b);
      const from = nearestReached(parent, door);
      if (from === undefined) continue;
      // The route ends on the wait spot's cell; villageWalk appends the spot itself.
      const legs = route(open, parent, from).slice(0, -1);
      buildings.push({ centre: [b.x, b.z], path: [[b.x, b.z], door, ...legs] });
    }
    const guests = more.find((q) => q.stairs === d.name);
    const from = guests && nearestReached(parent, guests.way.at(-1)!);
    if (!guests || from === undefined) return { wait, buildings };
    buildings.push({ centre: guests.way[0], path: [...guests.way, ...route(open, parent, from).slice(0, -1)] });
    return { wait, buildings, place: { i: guests.place, first: buildings.length - 1 } };
  });
}

export interface Raised extends Footprint {
  prof: [number, number][];
}

/** Every raised bridge in a manifest, with the profile walkers climb. */
export const raisedBridges = (m: VillageManifest = VILLAGE_MANIFEST): Raised[] =>
  m.instances.filter((i) => RAISED[i.model]).map((i) => ({ ...footprint(i.model, i.x, i.z, i.yaw), prof: RAISED[i.model] }));

const RAISED_HERE = raisedBridges();

/** How far above the deck a walker stands at (x, z): the profile of whichever raised
 * bridge is underfoot, 0 anywhere else. */
export function archLift(x: number, z: number, raised: Raised[] = RAISED_HERE): number {
  for (const f of raised) {
    const dx = x - f.x;
    const dz = z - f.z;
    if (Math.abs(dx * f.cos - dz * f.sin) > f.hx + WALK_PAD) continue;
    const along = Math.abs(dx * f.sin + dz * f.cos);
    for (let i = 1; i < f.prof.length; i++) {
      const [d0, h0] = f.prof[i - 1];
      const [d1, h1] = f.prof[i];
      if (along <= d1) return h0 + ((h1 - h0) * (along - d0)) / (d1 - d0);
    }
  }
  return 0;
}
