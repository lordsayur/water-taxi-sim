import * as THREE from 'three';
import { COMPOSITES, DECK_Y, floorHeight, measure, scaleFor, type ModelMeasure } from '../shared/prefabs';

// Renderer-side prefab placement. The measurement contract — sizes, floor
// heights, world-space colliders, the scale rules — lives in shared/prefabs.ts
// (pure, no three.js) so the multiplayer server and the physics can read it too.
// Everything is re-exported here so existing callers keep one import path.

export * from '../shared/prefabs';

export interface PrefabOptions {
  /** Metres above the water to sit the floor at (game DECK_Y, story 0). */
  deckHeight?: number;
  /** Uniform scale. Defaults to `scaleFor(name)`. */
  scale?: number;
  /**
   * Instance size in world units, scaling the prefab so its largest measured
   * dimension equals this. Overrides `scale`.
   */
  targetSize?: number;
}

export interface PrefabPlacement {
  /** The clone, scaled/rotated/recentred and raised to its anchor. */
  object: THREE.Object3D;
  /** Metres above the water its floor sits at. */
  y: number;
}

/**
 * A prefab template: a single model, or a composite assembled from its parts at
 * their fixed offsets. Returns null if any required source is missing, so a
 * caller can skip the instance rather than place a half-built unit.
 */
export function assemble(name: string, sources: Map<string, THREE.Object3D>): THREE.Object3D | null {
  const parts = COMPOSITES[name];
  if (!parts) return sources.get(name)?.clone(true) ?? null;
  const group = new THREE.Group();
  group.name = name;
  for (const part of parts) {
    const src = sources.get(part.name);
    if (!src) return null; // a composite is all-or-nothing
    const clone = src.clone(true);
    if (part.scale) clone.scale.set(part.scale[0], part.scale[1], part.scale[2]);
    if (part.rot) {
      clone.rotation.set(
        THREE.MathUtils.degToRad(part.rot[0]),
        THREE.MathUtils.degToRad(part.rot[1]),
        THREE.MathUtils.degToRad(part.rot[2]),
      );
    }
    clone.position.set(part.offset[0], part.offset[1], part.offset[2]);
    group.add(clone);
  }
  return group;
}

/**
 * Clone a prefab `source` and place it. It is scaled, yawed, recentred on x/z by
 * its measured bounds, and raised so its floor sits at the requested height.
 * Leaving the internal origin intact keeps a ramp's tiling and a building's
 * stilts consistent.
 */
export function placePrefab(
  source: THREE.Object3D,
  name: string,
  x: number,
  z: number,
  yawDeg: number,
  opts: PrefabOptions = {},
): PrefabPlacement {
  const m: ModelMeasure = measure(name);
  const obj = source.clone(true);

  // Uniform scale, either derived from a target size or given directly.
  let scale = opts.scale ?? scaleFor(name);
  if (opts.targetSize) {
    const largest = Math.max(m.max[0] - m.min[0], m.top - m.foot, m.max[2] - m.min[2]);
    if (largest > 0) scale = opts.targetSize / largest;
  }
  obj.scale.setScalar(scale);
  const yaw = THREE.MathUtils.degToRad(yawDeg);
  obj.rotation.set(0, yaw, 0);

  // Recentre on x/z by the measured bounds so the model's middle, not its
  // exporter origin, lands on (x, z). Y is the floor sitting on its anchor. The
  // offset is rotated by the yaw, since the bounds are in unrotated model space.
  const cx = (m.min[0] + m.max[0]) / 2;
  const cz = (m.min[2] + m.max[2]) / 2;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const floor = floorHeight(m, name);
  const y = (opts.deckHeight ?? DECK_Y) - floor * scale;
  obj.position.set(x - (cx * cos + cz * sin) * scale, y, z - (-cx * sin + cz * cos) * scale);

  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) o.renderOrder = 0;
  });
  return { object: obj, y };
}