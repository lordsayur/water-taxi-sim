import * as THREE from 'three';
import { DECK_Y, placePrefab, type Collider, type Wall, type WorldStair } from './prefabs';
import { VILLAGE_MANIFEST, villageCollision, type VillageManifest } from '../shared/villageManifest';

// Instantiate the baked village into a three.js scene. Placement comes from
// client/village.manifest.json (assets/blender/world/village.blend is the source
// of truth), so the game and the Storybook village story can never disagree.
// Every instance is levelled to DECK_Y by placePrefab.

/** Every model name the world places, so a caller knows what to load. */
export function villageModelNames(m: VillageManifest = VILLAGE_MANIFEST): Set<string> {
  return new Set(m.instances.map((i) => i.model));
}

/** One village's static collision and its Tambing stair loading area. */
export interface VillageResult {
  colliders: Collider[];
  walls: Wall[];
  /** The Tambing stair's low (waterline) and high (deck) world points per dock. */
  stairs: (WorldStair | null)[];
}

/** Add every baked instance to `scene`, returning the collision and stairs. */
export function addVillages(
  scene: THREE.Scene,
  sources: Map<string, THREE.Object3D>,
  m: VillageManifest = VILLAGE_MANIFEST,
): VillageResult {
  for (const inst of m.instances) {
    const src = sources.get(inst.model);
    if (!src) continue;
    scene.add(placePrefab(src.clone(true), inst.model, inst.x, inst.z, inst.yaw, { deckHeight: DECK_Y }).object);
  }
  const { colliders, walls, stairs } = villageCollision(m);
  return { colliders, walls, stairs };
}