import villageJson from '../client/village.manifest.json';
import { BERTH_Z } from './docks';
import type { Dock } from './docks';
import type { BridgeSegment, Village } from './village';
import { DECK_Y, pillarColliders, stairFor, stairWall, type Collider, type Wall, type WorldStair } from './prefabs';
import type { DockLayout } from './game';

// The baked village: assets/blender/world/village.blend is the source of truth,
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
}

export const VILLAGE_MANIFEST = villageJson as unknown as VillageManifest;

/** Every dock in the world, in manifest order. */
export function villageDocks(m: VillageManifest = VILLAGE_MANIFEST): Dock[] {
  return m.docks.map((d) => ({
    name: d.name,
    pos: [d.x, 0, d.z],
    yaw: (d.yaw * Math.PI) / 180,
    size: [4, 0.5, 14],
    berth: d.berth ?? [0, BERTH_Z],
  }));
}

/** The world's instances as Villages: one per manifest `village`, so the game's
 * walk layouts and the rendered placements share the authored grouping. */
export function villageRegions(m: VillageManifest = VILLAGE_MANIFEST): Village[] {
  const regions = new Map<number, Village>();
  const region = (v: number): Village => {
    let r = regions.get(v);
    if (!r) {
      r = { docks: [], special: '', buildings: [], segments: [] as BridgeSegment[], flyovers: [] as BridgeSegment[] };
      regions.set(v, r);
    }
    return r;
  };
  for (const d of m.docks) {
    const yawRad = (d.yaw * Math.PI) / 180;
    region(d.village).docks.push({
      name: d.name, pos: [d.x, 0, d.z], yaw: yawRad, size: [4, 0.5, 14], berth: d.berth ?? [0, BERTH_Z],
    });
  }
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
  const colliders: Collider[] = [];
  const walls: Wall[] = [];
  for (const inst of m.instances) {
    colliders.push(...pillarColliders(inst.model, inst.x, inst.z, inst.yaw));
    if (inst.model === 'tambing') {
      const wall = stairWall('tambing', inst.x, inst.z, inst.yaw);
      if (wall) walls.push(wall);
    }
  }
  // One stair per dock, in dock order, so stairs[i] matches dock i.
  const stairs = m.docks.map((d) => stairFor('tambing', d.x, d.z, d.yaw, DECK_Y));
  return { colliders, walls, stairs };
}

/** The customer-walk layout for each dock, from the baked manifest. */
export function villageLayouts(m: VillageManifest = VILLAGE_MANIFEST): DockLayout[] {
  return m.docks.map((d) => {
    const stair = stairFor('tambing', d.x, d.z, d.yaw, DECK_Y);
    const wait: [number, number] = stair ? [stair.hi[0], stair.hi[1]] : [d.x, d.z];
    const buildings = m.buildings
      .filter((b) => b.village === d.village)
      .map((b) => ({ centre: [b.x, b.z] as [number, number], path: b.path }));
    return { wait, buildings };
  });
}
