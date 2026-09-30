// Bridge receivers: where a bridge attaches to each building, in the same model
// space as models.manifest.json (glTF metres, +Y up, model centred by bounds).
//
// Two sources:
//  - `prefab`: the source Unity prefab (assets/prefabs/*.prefab) wires the
//    building to a Ramp at a fixed transform; that Ramp's world position, mapped
//    into glTF space, is where the pack expects a pier. Authoritative.
//  - `guess`: the pack ships the model standalone (no Ramp child), so the
//    receiver is the model's built-in landing edge -- the deck outside its roof
//    footprint -- pushed out by half a bridge span, so a bridge meets the landing
//    flush. Confirm these in the per-building Storybook stories.
//
// The layout turns each building so its receiver faces the spine and hangs it off
// by one bridge, so the bridge always meets the model where it expects.

export interface Receiver {
  /** Attach point on x, model units. */
  x: number;
  /** Attach point on z, model units. */
  z: number;
  /** True when the pack has no Ramp child; derived from the built-in landing. */
  guess?: boolean;
}

export const RECEIVERS: Record<string, Receiver> = {
  // Prefab Ramp positions, relative to the building mesh, mapped to glTF space.
  house_a: { x: 3.5, z: 16.0 },
  house_b: { x: -2.96, z: 10.17 },
  house_c: { x: 5.5, z: 16.52 },
  house_d: { x: 0, z: 15.46 },
  house_g: { x: 4.22, z: 9.64 },
  tower: { x: -4.59, z: 4.81 },
  // Tambing's prefab Ramp sits on its -z side, opposite its +z stairs.
  tambing: { x: 0, z: -11.0 },

  // No Ramp in the pack: the built-in landing edge pushed out by half a span.
  house_e: { x: -6.31, z: -13.01, guess: true },
  house_f: { x: -11.28, z: 7.45, guess: true },
  house_h: { x: 11.69, z: -3.82, guess: true },
  restaurant: { x: 10.96, z: 2.73, guess: true },
  school: { x: 2.47, z: 16.41, guess: true },
  billboard: { x: 0, z: 4.7, guess: true },
  pondok: { x: 0, z: 7.5, guess: true },
};

export function receiverFor(name: string): Receiver | null {
  return RECEIVERS[name] ?? null;
}