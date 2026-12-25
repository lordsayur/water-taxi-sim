import { measure } from './prefabs';

// Where a walkway meets a model: the middle of its verandah's front edge (or, on a
// Tambing, of its landward edge), in the same model space as models.manifest.json.
// Authored as the RECEIVER anchor in the atom's .blend and measured from the GLB by
// tools/measure_models.py, so moving a verandah in Blender moves its gangway.

export interface Receiver {
  /** Attach point on x, model units. */
  x: number;
  /** Attach point on z, model units. */
  z: number;
}

export function receiverFor(name: string): Receiver | null {
  const r = measure(name).receiver;
  return r ? { x: r[0], z: r[1] } : null;
}
