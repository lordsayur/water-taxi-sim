import type { Wall } from './boat';
import { readDrawing } from './drawing';
import { GROWN, HOME, STREET, toWorld } from './home';
import { PLANS, placeWalls, type BuildKind, type Place } from './places';

// The player's own village: a walkway from the deck of their house with a plot either side of it, what may be built there and
// what that earns, and the boatmen who work for them, a house each. client/kampong.ts draws it, client/main.ts runs it.
// What the boatmen bring in is a share of what they really take on the river (shared/traffic.ts); the rest goes by the clock.

export const BUILDINGS: Record<Exclude<BuildKind, 'resort'>, { name: string; icon: string; about: string; price: number; more: number; hour: number }> = {
  house: { name: 'House', icon: '🏠', about: 'room for one boatman to work for you', price: 100000, more: 0.5, hour: 0 },
  shop: { name: 'Kedai runcit', icon: '🏪', about: 'a grocery shop', price: 150000, more: 0.6, hour: 4000 },
  restaurant: { name: 'Restaurant', icon: '🍽️', about: 'ambuyat with a view', price: 400000, more: 0.6, hour: 9000 },
  homestay: { name: 'Homestay', icon: '🏡', about: 'rooms for visitors', price: 700000, more: 0.6, hour: 14000 },
  mosque: { name: 'Mosque', icon: '🕌', about: 'brings people to the village: everything here earns 25% more', price: 1500000, more: 0, hour: 0 },
};
export type Building = keyof typeof BUILDINGS;
export const BUILDING_KEYS = Object.keys(BUILDINGS) as Building[];
const BLESSED = 1.25;
/** Hours the till fills for before somebody has to empty it. */
export const TILL_HOURS = 8;
/** The boatmen, as in TAXIS (shared/traffic.ts): what each asks to sign on. The quicker ones earn more. */
export const SIGNING = [30000, 45000, 40000, 80000, 30000, 90000];
/** The player's share of what they take. */
export const CUT = 0.3;

/** Colours for the walls and the roofs of the village. */
export const WALLS = ['#e9c983', '#9fc7c0', '#e3a58c', '#b9cfa0', '#c3b4d8', '#efe6d2'];
export const ROOFS = ['#b8574a', '#4a7f96', '#5f8a6b', '#a9794e', '#7d6a9a', '#7a8288'];
/** Where the village shows its design. */
export const SIGNS = { flag: 'Flags', sign: 'Signboards', wall: 'House walls', gate: 'The gate' };
export type SignKey = keyof typeof SIGNS;

export const COLUMNS = 5;
export interface Company {
  /** What stands on each plot, down the walkway: even ones towards the islet, odd ones towards the river. */
  plots: (Building | null)[];
  /** Who works for the player, as numbers in TAXIS. */
  staff: number[];
  /** In the till at `since`, sen. */
  till: number;
  /** When that was, by the device's clock, ms. */
  since: number;
  wall: string;
  roof: string;
  drawing: string;
  marks: SignKey[];
}
export const newCompany = (): Company => ({ plots: Array.from({ length: COLUMNS * 2 }, () => null), staff: [], till: 0, since: 0, wall: WALLS[0], roof: ROOFS[0], drawing: '', marks: ['flag', 'sign', 'gate'] });

export const countOf = (c: Company, k: Building): number => c.plots.filter((p) => p === k).length;
/** The next one of a kind costs more than the last. */
export const priceOf = (c: Company, k: Building): number => Math.round((BUILDINGS[k].price * (1 + BUILDINGS[k].more * countOf(c, k))) / 1000) * 1000;
const share = (c: Company) => (countOf(c, 'mosque') ? BLESSED : 1);
/** What the buildings earn, sen an hour. */
export const hourly = (c: Company): number => Math.round(c.plots.reduce((n, k) => n + (k ? BUILDINGS[k].hour : 0), 0) * share(c));
/** What is in the till by now. */
export const takings = (c: Company, now: number): number => Math.floor(c.till + (hourly(c) * Math.min(TILL_HOURS * 3600e3, Math.max(0, now - c.since))) / 3600e3);
/** Count the till, before anything changes that it earns by. */
const count = (c: Company, now: number) => Object.assign(c, { till: takings(c, now), since: now });
/** Empty it. */
export function collect(c: Company, now: number): number {
  const sen = takings(c, now);
  Object.assign(c, { till: 0, since: now });
  return sen;
}
/** Why `k` cannot be built, money aside. */
export const whyNot = (c: Company, k: Building): string => (k === 'mosque' && countOf(c, k) ? 'one is enough' : '');
export function construct(c: Company, plot: number, k: Building, now: number): boolean {
  if (c.plots[plot] !== null || whyNot(c, k)) return false;
  count(c, now);
  c.plots[plot] = k;
  return true;
}
/** Half of what the next one would cost less its own step up, so building and selling never pays. */
export const worthOf = (c: Company, plot: number): number => {
  const k = c.plots[plot];
  return k ? Math.round((priceOf({ ...c, plots: c.plots.map((p, i) => (i === plot ? null : p)) }, k) * 0.5) / 1000) * 1000 : 0;
};
/** Take it down for `worthOf`; not a house someone still lives in. */
export function takeDown(c: Company, plot: number, now: number): number {
  const k = c.plots[plot];
  if (!k || (k === 'house' && countOf(c, 'house') <= c.staff.length)) return 0;
  const back = worthOf(c, plot);
  count(c, now);
  c.plots[plot] = null;
  return back;
}
export const roomFor = (c: Company): number => countOf(c, 'house') - c.staff.length;
export function hire(c: Company, who: number): boolean {
  if (!(who in SIGNING) || c.staff.includes(who) || roomFor(c) < 1) return false;
  c.staff.push(who);
  return true;
}
/** One of them has just taken `sen` in fares: the player's share goes into the till. */
export function cutOf(c: Company, sen: number): number {
  const cut = Math.round(sen * CUT * share(c));
  c.till += cut;
  return cut;
}

/** Read back from storage, with anything odd left out. */
export function readCompany(raw: unknown): Company {
  const [d, r] = [newCompany(), (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Company, unknown>>];
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  let mosques = 0;
  const plots = d.plots.map((_, i) => {
    const k = list(r.plots)[i];
    return typeof k === 'string' && Object.hasOwn(BUILDINGS, k) && (k !== 'mosque' || !mosques++) ? (k as Building) : null;
  });
  return {
    plots,
    staff: [...new Set(list(r.staff))].filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < SIGNING.length).slice(0, plots.filter((p) => p === 'house').length),
    till: num(r.till),
    since: num(r.since),
    wall: WALLS.includes(r.wall as string) ? (r.wall as string) : d.wall,
    roof: ROOFS.includes(r.roof as string) ? (r.roof as string) : d.roof,
    drawing: readDrawing(r.drawing),
    marks: r.marks === undefined ? d.marks : (Object.keys(SIGNS) as SignKey[]).filter((k) => list(r.marks).includes(k)),
  };
}

// --- on the river -------------------------------------------------------------------------

/** Across, the middle of the first pair of plots, and how far apart they are. */
const [FIRST, APART] = [32, 18];
/** A plot as a place of its own: its axes start at the edge of the walkway. */
export function plotAt(i: number): Omit<Place, 'kind' | 'name'> {
  const [x, z] = toWorld(FIRST + APART * Math.floor(i / 2), i % 2 ? STREET.v1 : STREET.v0);
  return { x, z, yaw: HOME.yaw + (i % 2 ? 0 : Math.PI) };
}
/** Where the walkway ends: just past the last building. */
export const streetEnd = (c: Company): number => {
  const last = c.plots.reduce((n, p, i) => (p ? i : n), -1);
  return last < 0 ? STREET.stub : FIRST + APART * Math.floor(last / 2) + 3;
};
/** Put it where one can walk on it (GROWN in shared/home.ts), and give back what a hull bumps. */
export function settleIn(c: Company | null): Wall[] {
  GROWN.end = c ? streetEnd(c) : STREET.stub;
  GROWN.places = c ? c.plots.flatMap((kind, i) => (kind ? [{ kind, name: '', ...plotAt(i) }] : [])) : [];
  return [streetWall(GROWN.end), ...placeWalls(GROWN.places)];
}
function streetWall(end: number): Wall {
  const half = (STREET.v1 - STREET.v0) / 2;
  const [[x1, z1], [x2, z2]] = [toWorld(STREET.u0, STREET.v0 + half), toWorld(end - half, STREET.v0 + half)];
  return { x1, z1, x2, z2, r: half };
}
/** The water kept free for all of it, so that no other boat plans its way through. */
export function reserved(): Wall[] {
  const deep = Math.max(...BUILDING_KEYS.flatMap((k) => PLANS[k].decks.map((r) => r[3])));
  const [v0, v1, r] = [STREET.v0 - deep, STREET.v1 + deep, 5];
  return Array.from({ length: Math.ceil((v1 - v0) / 8) }, (_, i): Wall => {
    const v = Math.min(v1 - r, v0 + r + i * 8);
    const [[x1, z1], [x2, z2]] = [toWorld(FIRST - 4, v), toWorld(FIRST + APART * (COLUMNS - 1) + 4, v)];
    return { x1, z1, x2, z2, r };
  });
}
