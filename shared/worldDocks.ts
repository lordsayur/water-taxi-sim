import { DOCKS } from './docks';
import { buildAuthoredVillage } from './authoredVillage';
import { buildVillages, type Village } from './village';
import { BRIDGE_SPAN, modelFootprint, modelReceiver } from './villageLayout';
import type { Dock } from './docks';

// The world's villages and docks: the three generated villages (one Tambing
// each, off the DOCKS list) plus the hand-authored multi-Tambing region from the
// design sketch. One ordered source, so the dock list the game steps and the
// walk layouts it indexes stay in step.

/**
 * World [x, z] the authored region sits at. The region is ~250 x 360 m and the
 * generated villages reach out to x ~245 (the school village), so it is placed
 * east of them with its west edge at x ~312, a clear channel between the two.
 */
const REGION_ORIGIN: [number, number] = [320, 0];

export function worldVillages(seed = 1): Village[] {
  return [
    ...buildVillages(DOCKS, {
      seed,
      span: BRIDGE_SPAN,
      footprint: modelFootprint,
      receiver: modelReceiver,
    }),
    buildAuthoredVillage({
      origin: REGION_ORIGIN,
      footprint: modelFootprint,
      receiver: modelReceiver,
      seed,
    }),
  ];
}

/** Every dock in the world, in the same order as `worldVillages` flattens them. */
export function worldDocks(villages: Village[]): Dock[] {
  return villages.flatMap((v) => v.docks);
}

export { REGION_ORIGIN };