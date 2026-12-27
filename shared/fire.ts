import type { Body } from './boat';

// Fire aboard: a hard enough knock can set a boat alight. It grows until water is put on it, by bucket
// or by a hose, and leaves her fit for nothing but the workshop. Who comes to put it out is in shared/traffic.ts.

export interface Fire {
  /** The boat that burns. */
  body: Body;
  /** 0 out .. 1 ablaze from end to end. */
  heat: number;
  /** Seconds since it broke out. */
  age: number;
}

/** Whether a knock at `impact` m/s starts one: never below the first figure, and at most this often. */
const SPARK = { from: 3.2, per: 0.09, most: 0.55 };
export const catches = (impact: number, roll = Math.random()): boolean => roll < Math.min(SPARK.most, (impact - SPARK.from) * SPARK.per);

export const kindle = (body: Body): Fire => ({ body, heat: 0.35, age: 0 });
/** How fast it grows a second, and seconds until there is nothing left to burn. */
const [GROWS, FUELLED] = [0.035, 150];
/** One step of a fire. False once it is out. */
export function stepFire(f: Fire, dt: number): boolean {
  f.age += dt;
  f.heat = Math.min(1, f.heat + (f.age < FUELLED ? GROWS : -0.1) * dt);
  return f.heat > 0;
}
/** Water on it: a bucket is about 0.06, a second under the hose HOSE.douse. */
export const douse = (f: Fire, water: number): void => { f.heat -= water; };
export const BUCKET = 0.06;
/** A fire boat's gun: metres it reaches, and what it takes off a fire each second. */
export const HOSE = { reach: 28, douse: 0.13 };
/** Hull a fire takes off her each second at its hottest, and what is left of her at worst; and the most there can be after one: too little to work with. */
export const CHARS = { rate: 1.6, floor: 12, after: 30 };
