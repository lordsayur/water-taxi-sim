import { DOCKS } from './docks';
import { buildAuthoredVillage } from './authoredVillage';
import { buildVillages, type Village } from './village';
import { BRIDGE_SPAN, modelFootprint, modelReceiver } from './villageLayout';
import type { Dock } from './docks';

// The world's villages and docks: the three generated villages (one Tambing
// each, off the DOCKS list) plus the hand-authored multi-Tambing region from the
// design sketch. One ordered source, so the dock list the game steps and the
// walk layouts it indexes stay in step.

/** World [x, z] the authored region sits at, clear of the generated villages. */
const REGION_ORIGIN: [number, number] = [120, -40];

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