import { DOCKS } from './docks';
import { DECK_Y, PREFAB_SCALE, measure, stairFor, type Collider, type Wall, type WorldStair } from './prefabs';
import { receiverFor } from './receivers';
import { buildVillages, type Village } from './village';
import type { DockLayout } from './game';

// The village layout for the game's docks, plus the pure measurement helpers it
// needs. Renderer-free, so the server builds the same world the client shows.

/** The bridge composite's parts, so a caller can load them flat. */
export const BRIDGE_PARTS = ['pier_pillar_a', 'pier_pillar_b', 'pier_ramp'];

/** One bridge span's world length, from the measured ramp. */
export const BRIDGE_SPAN = (measure('bridge').max[2] - measure('bridge').min[2]) * PREFAB_SCALE;

/** World-metre footprint (x, z) of a model, for the layout's packing. */
export function modelFootprint(name: string): [number, number] {
  const m = measure(name);
  return [(m.max[0] - m.min[0]) * PREFAB_SCALE, (m.max[2] - m.min[2]) * PREFAB_SCALE];
}

/** A model's bridge receiver in world metres (shared/receivers.ts). */
export function modelReceiver(name: string): [number, number] {
  const r = receiverFor(name);
  return [(r?.x ?? 0) * PREFAB_SCALE, (r?.z ?? 0) * PREFAB_SCALE];
}

/** The village layout for the game's docks, packed and bridged by measurement. */
export function layoutVillages(seed = 1): Village[] {
  return buildVillages(DOCKS, {
    seed,
    span: BRIDGE_SPAN,
    footprint: modelFootprint,
    receiver: modelReceiver,
  });
}

/** Every model name a village needs, composites expanded to their parts. */
export function villageModelNames(villages: Village[]): Set<string> {
  const names = new Set<string>(['tambing']);
  for (const p of BRIDGE_PARTS) names.add(p);
  for (const v of villages) for (const b of v.buildings) names.add(b.name);
  return names;
}

/** One village's world collision and its Tambing stair loading area. */
export interface VillageResult {
  colliders: Collider[];
  walls: Wall[];
  /** The Tambing stair's low (waterline) and high (deck) world points per dock. */
  stairs: (WorldStair | null)[];
}

/**
 * The customer-walk layout for each village: where they wait at the Tambing
 * (the stair's deck end) and the world centre of every building they can walk
 * to or from. Pure, so the server and client derive the same walk paths.
 */
export function dockLayouts(villages: Village[]): DockLayout[] {
  return villages.map((v) => {
    const yaw = (v.dock.yaw * 180) / Math.PI;
    const stair = stairFor('tambing', v.dock.pos[0], v.dock.pos[2], yaw, DECK_Y);
    const wait: [number, number] = stair ? [stair.hi[0], stair.hi[1]] : [v.dock.pos[0], v.dock.pos[2]];
    const buildings = v.buildings.map((b) => ({
      centre: [b.x, b.z] as [number, number],
      path: b.path,
    }));
    return { wait, buildings };
  });
}