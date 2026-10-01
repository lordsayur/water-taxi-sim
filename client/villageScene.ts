import * as THREE from 'three';
import { COMPOSITES, DECK_Y, assemble, placePrefab, pillarColliders, stairFor, stairWall, type Collider, type Wall, type WorldStair } from './prefabs';
import type { Village } from '../shared/village';
import { BRIDGE_SPAN, modelFootprint, modelReceiver } from '../shared/villageLayout';
import { worldDocks, worldVillages } from '../shared/worldDocks';
import { DOCKS } from '../shared/docks';

// Instantiate the village layout (shared/village.ts) into a three.js scene, the
// one place both the game and the Storybook village story build from, so they
// can never disagree about placement. Every prefab is levelled to DECK_Y by
// placePrefab and every bridge runs along its segment.

/** The world's villages (three generated plus the authored region). */
export function layoutVillages(seed = 1): Village[] {
  return worldVillages(seed);
}

/** Every model name a village needs, composites expanded to their parts. */
export function villageModelNames(villages: Village[]): Set<string> {
  const names = new Set<string>(['tambing']);
  for (const p of COMPOSITES.bridge) names.add(p.name);
  for (const p of COMPOSITES.flyover_bridge) names.add(p.name);
  for (const v of villages) for (const b of v.buildings) names.add(b.name);
  return names;
}

/** Add one village's Tambings, buildings and bridges to `scene`, appending the
 * world-space pillar colliders and stair walls of everything placed. */
function addVillage(
  scene: THREE.Scene,
  sources: Map<string, THREE.Object3D>,
  v: Village,
  colliders: Collider[],
  walls: Wall[],
): void {
  for (const dock of v.docks) {
    const yawDeg = THREE.MathUtils.radToDeg(dock.yaw);
    const model = assemble('tambing', sources);
    if (!model) continue;
    scene.add(placePrefab(model, 'tambing', dock.pos[0], dock.pos[2], yawDeg, { deckHeight: DECK_Y }).object);
    colliders.push(...pillarColliders('tambing', dock.pos[0], dock.pos[2], yawDeg));
    // The Tambing's stair is the loading/unloading area: one inclined-rectangle
    // wall the boat noses up to.
    const wall = stairWall('tambing', dock.pos[0], dock.pos[2], yawDeg);
    if (wall) walls.push(wall);
  }
  for (const b of v.buildings) {
    const src = assemble(b.name, sources);
    if (!src) continue;
    scene.add(placePrefab(src, b.name, b.x, b.z, b.yaw, { deckHeight: DECK_Y }).object);
    colliders.push(...pillarColliders(b.name, b.x, b.z, b.yaw));
  }
  for (const s of v.segments) {
    const dx = s.to[0] - s.from[0];
    const dz = s.to[1] - s.from[1];
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-3) continue;
    const yaw = THREE.MathUtils.radToDeg(Math.atan2(dx, dz));
    const count = Math.max(1, Math.round(dist / BRIDGE_SPAN));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const bridge = assemble('bridge', sources);
      if (!bridge) return;
      const bx = s.from[0] + dx * t;
      const bz = s.from[1] + dz * t;
      scene.add(placePrefab(bridge, 'bridge', bx, bz, yaw, { deckHeight: DECK_Y }).object);
      // Only the pillars collide; the ramp deck is overhead, so the boat passes
      // under the span and hits the pier legs.
      colliders.push(...pillarColliders('bridge', bx, bz, yaw));
    }
  }
  // A flyover is one composite spanning its whole run, so place one per segment,
  // centred on it and turned along it.
  for (const s of v.flyovers) {
    const dx = s.to[0] - s.from[0];
    const dz = s.to[1] - s.from[1];
    if (Math.hypot(dx, dz) < 1e-3) continue;
    const yaw = THREE.MathUtils.radToDeg(Math.atan2(dx, dz));
    const fly = assemble('flyover_bridge', sources);
    if (!fly) continue;
    const mx = (s.from[0] + s.to[0]) / 2;
    const mz = (s.from[1] + s.to[1]) / 2;
    scene.add(placePrefab(fly, 'flyover_bridge', mx, mz, yaw, { deckHeight: DECK_Y }).object);
    colliders.push(...pillarColliders('flyover_bridge', mx, mz, yaw));
  }
}

/** One village's static collision and its Tambing stair loading area. */
export interface VillageResult {
  colliders: Collider[];
  walls: Wall[];
  /** The Tambing stair's low (waterline) and high (deck) world points per dock. */
  stairs: (WorldStair | null)[];
}

/** Add every village to `scene`, returning the collision and stair geometry. */
export function addVillages(
  scene: THREE.Scene,
  sources: Map<string, THREE.Object3D>,
  villages: Village[],
): VillageResult {
  const colliders: Collider[] = [];
  const walls: Wall[] = [];
  const stairs: (WorldStair | null)[] = [];
  for (const v of villages) {
    addVillage(scene, sources, v, colliders, walls);
    // One stair per Tambing, in dock order, so stairs[i] matches dock i.
    for (const d of v.docks) {
      stairs.push(stairFor('tambing', d.pos[0], d.pos[2], THREE.MathUtils.radToDeg(d.yaw), DECK_Y));
    }
  }
  return { colliders, walls, stairs };
}