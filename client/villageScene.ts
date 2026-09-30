import * as THREE from 'three';
import { COMPOSITES, DECK_Y, PREFAB_SCALE, assemble, measure, pillarColliders, placePrefab, type Collider } from './prefabs';
import { receiverFor } from './receivers';
import { buildVillages, type Village } from './village';
import { DOCKS } from '../shared/docks';

// Instantiate the village layout (client/village.ts) into a three.js scene, the
// one place both the game and the Storybook village story build from, so they
// can never disagree about placement. Every prefab is levelled to DECK_Y by
// placePrefab and every bridge runs along its segment.

export const BRIDGE_SPAN = (measure('bridge').max[2] - measure('bridge').min[2]) * PREFAB_SCALE;

/** World-metre footprint (x, z) of a model, for the layout's packing. */
export function modelFootprint(name: string): [number, number] {
  const m = measure(name);
  return [(m.max[0] - m.min[0]) * PREFAB_SCALE, (m.max[2] - m.min[2]) * PREFAB_SCALE];
}

/** A model's bridge receiver in world metres (client/receivers.ts). */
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

// The bridge composite's parts, so a caller can load them flat.
const BRIDGE_PARTS = COMPOSITES.bridge.map((p) => p.name);

/** Add one village's Tambing, buildings and bridges to `scene`, appending the
 * world-space pillar colliders of everything placed to `colliders`. */
function addVillage(
  scene: THREE.Scene,
  sources: Map<string, THREE.Object3D>,
  v: Village,
  colliders: Collider[],
): void {
  const yawDeg = THREE.MathUtils.radToDeg(v.dock.yaw);
  const dock = assemble('tambing', sources);
  if (dock) {
    scene.add(placePrefab(dock, 'tambing', v.dock.pos[0], v.dock.pos[2], yawDeg, { deckHeight: DECK_Y }).object);
    colliders.push(...pillarColliders('tambing', v.dock.pos[0], v.dock.pos[2], yawDeg));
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
}

/** Add every village to `scene`, returning the pillar colliders for physics. */
export function addVillages(
  scene: THREE.Scene,
  sources: Map<string, THREE.Object3D>,
  villages: Village[],
): Collider[] {
  const colliders: Collider[] = [];
  for (const v of villages) addVillage(scene, sources, v, colliders);
  return colliders;
}