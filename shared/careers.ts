import { newCourier, readCourier, type Courier } from './food';
import { JONG_BATU_VIEW, RIPAS, SWAMP } from './islands';

// Work on the river: the three services one can train for at their own station (shared/harbour.ts), the permits a boatman
// needs for tourists and for trade goods, and the waters where nobody may fish. Pure; money is in sen, times in ms.

export type Duty = 'police' | 'fire' | 'rescue';
export type Job = 'taxi' | Duty;
export const CAREERS: Record<Duty, { name: string; icon: string; what: string; price: number; tasks: string }> = {
  police: { name: 'River police', icon: '🚓', what: 'police officer', price: 15000, tasks: 'Spot missing life vests with binoculars, check permits, and keep fishers out of closed waters' },
  fire: { name: 'Fire brigade', icon: '🚒', what: 'firefighter', price: 12000, tasks: 'Put out burning boats and houses, fetch kittens off roofs, and catch snakes in houses' },
  rescue: { name: 'River assistance', icon: '🛟', what: 'rescuer', price: 10000, tasks: 'Turn boats upright, and tow in the damaged and those out of fuel' },
};
export const DUTIES = Object.keys(CAREERS) as Duty[];

const DAY = 24 * 3600e3;
export const PERMITS = {
  tourist: { name: 'Tourist licence', icon: '🧳', about: 'to carry tourists', price: 6000, days: 365 },
  insurance: { name: 'Passenger insurance', icon: '🛡️', about: 'to carry tourists', price: 2000, days: 7 },
  cargo: { name: 'Cargo licence', icon: '📦', about: 'to carry trade goods', price: 4000, days: 365 },
};
export type Permit = keyof typeof PERMITS;
const PERMIT_KEYS = Object.keys(PERMITS) as Permit[];

export interface Papers {
  /** What he works as: taken up again when the game is next opened. */
  job: Job;
  certified: Duty[];
  /** Until when each is good, ms. */
  permits: Partial<Record<Permit, number>>;
  /** Tasks done in each service. */
  done: Record<Duty, number>;
  /** What he is with the food delivery (shared/food.ts): done in his own boat, beside the taxi. */
  food: Courier;
}
export const newPapers = (): Papers => ({ job: 'taxi', certified: [], permits: {}, done: { police: 0, fire: 0, rescue: 0 }, food: newCourier() });
export function readPapers(raw: unknown): Papers {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const [permits, done] = [r.permits, r.done].map((v) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>);
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const certified = DUTIES.filter((d) => Array.isArray(r.certified) && r.certified.includes(d));
  return {
    job: certified.find((d) => d === r.job) ?? 'taxi',
    certified,
    permits: Object.fromEntries(PERMIT_KEYS.flatMap((k) => (count(permits[k]) ? [[k, count(permits[k])]] : []))),
    done: { police: count(done.police), fire: count(done.fire), rescue: count(done.rescue) },
    food: readCourier(r.food),
  };
}
export const holds = (p: Papers, k: Permit, now: number): boolean => (p.permits[k] ?? 0) > now;
/** Bought early, it runs on from where the old one ends. */
export function renew(p: Papers, k: Permit, now: number): void {
  p.permits[k] = Math.max(now, p.permits[k] ?? 0) + PERMITS[k].days * DAY;
}
/** What the law wants for what is aboard and he has not got. */
export const lacking = (p: Papers, aboard: { tourists: boolean; trade: boolean }, now: number): Permit[] =>
  PERMIT_KEYS.filter((k) => (k === 'cargo' ? aboard.trade : aboard.tourists) && !holds(p, k, now));

/** Sen: for each permit missing, and for fishing where it is closed. */
export const PERMIT_FINE = 2000;
export const POACH_FINE = 4000;
/** Seconds between two random checks of the player, and how often one is made of a patrol passing by. */
export const CHECK = { every: 150, chance: 0.6 };

/** Closed to fishing, and where in it someone who does it anyway lies. */
export const CLOSED = [
  { name: 'Paya Bakau', x: SWAMP.x, z: SWAMP.z, r: 46, spot: [SWAMP.x - 24, SWAMP.z] as [number, number] },
  { name: 'the RIPAS bridge', x: RIPAS.x, z: RIPAS.pylonZ, r: 32, spot: [RIPAS.x + 20, RIPAS.pylonZ + 16] as [number, number] },
  { name: 'Jong Batu', x: JONG_BATU_VIEW.x, z: JONG_BATU_VIEW.z, r: 30, spot: [JONG_BATU_VIEW.x, JONG_BATU_VIEW.z] as [number, number] },
];
export const closedAt = (x: number, z: number) => CLOSED.find((c) => Math.hypot(c.x - x, c.z - z) < c.r);
/** How often a ranger sees the player take a fish there. */
export const SEEN = 0.35;

/** What each task of the services pays, sen; a tow by the metre too, and the police for each vest, permit or closed water. */
export const PAY = { boat: 3000, house: 5000, kitten: 2000, snake: 3000, upright: 2500, tow: 1500, perMetre: 6, check: 200, vest: 1000, permit: 1500, poach: 3000 };

/** A tourist who rings to be fetched: when he is at the jetty, ms; how long he waits past that; and times the fare. */
export const BOOKING = { first: [90e3, 180e3], every: [300e3, 540e3], notice: [3, 6], rings: 25e3, keeps: 90e3, waits: 150e3, pay: 1.5 } as const;
