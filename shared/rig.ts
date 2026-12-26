import type { Customer } from './game';

// What the boatman owns and what it costs to keep: the engine, roof and life vests fitted, the
// fuel in the tank and the state of the hull. Pure; money is in sen, as in shared/game.ts.

export interface Engine {
  name: string;
  price: number;
  /** Thrust and thirst, as shares of the standard engine's. */
  power: number;
  thirst: number;
}
/** Keys are engine parts of client/boatModel.ts. */
export const ENGINES = {
  longtail: { name: 'Longtail 25 hp', price: 4000, power: 0.72, thirst: 0.45 },
  outboard60: { name: 'Outboard 60 hp', price: 0, power: 1, thirst: 1 },
  outboard90: { name: 'Outboard 90 hp', price: 25000, power: 1.15, thirst: 1.3 },
  outboard150: { name: 'Outboard 150 hp', price: 70000, power: 1.3, thirst: 1.7 },
} satisfies Record<string, Engine>;
export type EngineKey = keyof typeof ENGINES;

/** Keys are canopy parts of client/boatModel.ts. */
export const ROOFS = {
  none: { name: 'No roof', price: 0 },
  awning: { name: 'Canvas awning', price: 6000 },
  temuai: { name: 'Boarded temuai roof', price: 14000 },
};
export type RoofKey = keyof typeof ROOFS;

export const VEST_PRICE = 1000;
export const MAX_VESTS = 4;
/** Litres in a full tank, litres a second flat out, and sen per litre. */
export const TANK = 40;
const BURN = 0.085;
export const FUEL_PRICE = 53;
/** Sen to mend one per cent of the hull. */
export const REPAIR_PRICE = 60;
/** Sen: a tow, a ticket per passenger without a vest, and a passenger left in the river. */
export const TOW_FEE = 1500;
export const VEST_FINE = 1000;
export const LOST_FINE = 3000;
/** Litres a station lets a penniless boatman have on the tab. */
const TAB_LITRES = 8;

export interface Rig {
  engine: EngineKey;
  roof: RoofKey;
  vests: number;
  /** Engines and roofs paid for: they can be swapped back in free. */
  owned: string[];
  fuel: number;
  /** Hull, 100 sound to 0 wrecked. */
  hull: number;
}

export const newRig = (): Rig => ({ engine: 'outboard60', roof: 'none', vests: 2, owned: ['outboard60', 'none'], fuel: TANK, hull: 100 });

/** A rig read back from storage, with anything missing or odd replaced. */
export function readRig(raw: unknown): Rig {
  const r = { ...newRig(), ...(raw && typeof raw === 'object' ? (raw as Partial<Rig>) : {}) };
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : max);
  return {
    engine: Object.hasOwn(ENGINES, r.engine) ? r.engine : 'outboard60',
    roof: Object.hasOwn(ROOFS, r.roof) ? r.roof : 'none',
    vests: Math.floor(num(r.vests, MAX_VESTS)),
    owned: [...new Set(['outboard60', 'none', ...(Array.isArray(r.owned) ? r.owned.filter((k) => typeof k === 'string') : [])])],
    fuel: num(r.fuel, TANK),
    hull: num(r.hull, 100),
  };
}

/** Per cent of hull below which she takes on water and slows; river assistance tows her in free. */
export const HOLED = 40;
/** How much of its power a hull in this state lets the engine use: a holed boat wallows. */
export const soundness = (hull: number): number => 0.4 + 0.6 * Math.min(1, hull / HOLED);

/** Burn fuel for `dt` seconds at this throttle. */
export function burn(rig: Rig, throttle: number, dt: number): void {
  rig.fuel = Math.max(0, rig.fuel - BURN * ENGINES[rig.engine].thirst * Math.abs(throttle) * dt);
}

/** Speed in m/s a hull shrugs off: landing at a stair is under this. */
const SOFT = 1.6;
/** Knock the hull at `impact` m/s. Returns the per cent lost. */
export function knock(rig: Rig, impact: number): number {
  const loss = Math.min(rig.hull, Math.max(0, impact - SOFT) * 4);
  rig.hull -= loss;
  return loss;
}

/** How many units at `price` a purse can pay for, of `want`. */
const afford = (money: number, price: number, want: number) => Math.min(want, Math.max(0, money) / price);

/** Filling up: litres and their cost. Down to the last drops, some goes on the tab. */
export function fillUp(rig: Rig, money: number): { litres: number; cost: number } {
  const want = TANK - rig.fuel;
  const litres = Math.max(afford(money, FUEL_PRICE, want), Math.min(want, TAB_LITRES - rig.fuel), 0);
  return { litres, cost: Math.ceil(litres * FUEL_PRICE) };
}

/** Mending: per cent and cost, as far as the money goes. */
export function mend(rig: Rig, money: number): { points: number; cost: number } {
  const points = afford(money, REPAIR_PRICE, 100 - rig.hull);
  return { points, cost: Math.ceil(points * REPAIR_PRICE) };
}

const bare = (aboard: Customer[]) => aboard.filter((c) => !c.vest);
/** Vests still in the locker. */
export const spareVests = (rig: Rig, aboard: Customer[]): number => Math.max(0, rig.vests - aboard.filter((c) => c.vest).length);
/** How many could be handed a vest now. */
export const vestsToGive = (rig: Rig, aboard: Customer[]): number => Math.min(spareVests(rig, aboard), bare(aboard).length);
export function handOutVests(rig: Rig, aboard: Customer[]): void {
  for (const c of bare(aboard).slice(0, vestsToGive(rig, aboard))) c.vest = true;
}

/** The river police look the boat over: a ticket for each passenger without a vest, once. */
export function inspect(aboard: Customer[]): number {
  const caught = bare(aboard).filter((c) => !c.fined);
  for (const c of caught) c.fined = true;
  return caught.length * VEST_FINE;
}
