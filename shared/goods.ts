import type { Dock } from './docks';

// Goods to be carried from one landing to another: people's own things between their houses and the city, and trade, which
// pays more and needs a cargo licence (shared/careers.ts). They go in the hold, and past that take seats. Pure; money is in sen.

export interface Good { name: string; seats: number; trade?: boolean; bulk?: boolean; look: 'box' | 'sack' | 'crate' }
export const GOODS: Good[] = [
  { name: '🧺 the week\'s shopping', seats: 1, look: 'box' },
  { name: '🪑 a table and chairs', seats: 2, look: 'crate' },
  { name: '📺 a new television', seats: 1, look: 'box' },
  { name: '🛏️ a mattress', seats: 2, look: 'sack' },
  { name: '🎂 a wedding cake', seats: 1, look: 'box' },
  { name: '🍚 sacks of rice', seats: 2, trade: true, look: 'sack' },
  { name: '🐟 boxes of fish', seats: 2, trade: true, look: 'box' },
  { name: '🧱 cement and nails', seats: 3, trade: true, look: 'sack' },
  { name: '🥤 crates of drinks', seats: 2, trade: true, look: 'crate' },
  { name: '🥬 vegetables', seats: 1, trade: true, look: 'crate' },
  // Bulk: only for a boat with a hold (INSIDES in shared/rig.ts).
  { name: '🛵 two motorbikes', seats: 4, bulk: true, look: 'crate' },
  { name: '🏠 a family moving house', seats: 8, bulk: true, look: 'box' },
  { name: '🪵 timber for a new house', seats: 6, bulk: true, trade: true, look: 'crate' },
  { name: '🧱 a pallet of cement', seats: 10, bulk: true, trade: true, look: 'sack' },
  { name: '🏪 a month of stock for a shop', seats: 12, bulk: true, trade: true, look: 'box' },
];
/** `good` is its place in GOODS. */
export interface Load {
  id: number;
  good: number;
  from: number;
  to: number;
  sen: number;
  /** Pieces still to come aboard, and pieces already ashore again: a piece a space. */
  left?: number;
  off?: number;
}
export const aboardOf = (l: Load): number => GOODS[l.good].seats - (l.left ?? 0) - (l.off ?? 0);

/** Somebody at a landing who carries a piece down the steps, or fetches one up. `p`: 0 to 1 going down, to 2 handing it
 * over at the rail, to 3 going back up. */
export interface Porter { who: number; load: number; look: Good['look'] | 'meal'; way: 'in' | 'out'; dock: number; p: number; /** Which piece of the load. */ piece: number }
/** Food, which is no Load. */
export const MEAL = -1;
/** How many carry at once; seconds down or up the steps, for a handing over, and between one and the next. */
export const CREW = { most: 4, walk: 3.4, hand: 0.55, apart: 1 } as const;
export const carries = ({ way, p }: Porter): boolean => (way === 'in' ? p < 1 : p >= 2);

/** `dt` seconds of loading and unloading. `dock` is where she lies, or null: then nobody hands anything over, and nobody new
 * sets out, nor while `busy`, with people on the steps. Gives the loads that are now all aboard, and all ashore. */
export function stepPorters(crew: Porter[], hold: Load[], dock: number | null, busy: boolean, dt: number): { loaded: Load[]; landed: Load[] } {
  const done = { loaded: [] as Load[], landed: [] as Load[] };
  for (const q of [...crew]) {
    const was = q.p;
    q.p += dt / (was >= 1 && was < 2 ? CREW.hand : CREW.walk);
    if (was < 1 && q.p >= 1 && dock !== q.dock) q.p = 0.999; // at the edge, waiting for her
    const l = hold.find((o) => o.id === q.load);
    if (l && q.way === 'in' && was < 2 && q.p >= 2 && !(l.left = Math.max(0, (l.left ?? 0) - 1))) {
      delete l.left;
      done.loaded.push(l);
    }
    if (l && q.way === 'out' && was < 1 && q.p >= 1) l.off = (l.off ?? 0) + 1;
    if (q.p < 3) continue;
    crew.splice(crew.indexOf(q), 1);
    if (l && q.way === 'out' && !aboardOf(l) && !crew.some((o) => o.load === l.id)) done.landed.push(l);
  }
  if (dock === null || busy || crew.length >= CREW.most || crew.some((q) => q.p * CREW.walk < CREW.apart)) return done;
  for (const l of hold) {
    const way = l.left && l.from === dock ? 'in' : !l.left && l.to === dock ? 'out' : null;
    if (!way) continue;
    const coming = crew.filter((q) => q.load === l.id && (way === 'in' ? q.p < 2 : q.p < 1)).length;
    const more = (way === 'in' ? l.left! : aboardOf(l)) - coming;
    if (more <= 0) continue;
    // The first in goes at the bottom, and the last one in comes out first.
    crew.push({ who: [0, 1, 2, 3].find((w) => !crew.some((q) => q.who === w))!, load: l.id, look: GOODS[l.good].look, way, dock, p: 0, piece: way === 'in' ? GOODS[l.good].seats - more : more - 1 });
    break;
  }
  return done;
}

/** Landings with something waiting at any one time. */
export const OFFERS = 14;
/** How many of them are bulk. */
const BULK = 0.35;
const pick = <T>(of: T[], random: () => number): T => of[Math.min(of.length - 1, Math.floor(random() * of.length))];

/** Fill up what is waiting: one load at a landing, always from land to a water village or back. */
export function restockGoods(waiting: Load[], docks: Dock[], random = Math.random): void {
  while (waiting.length < OFFERS) {
    const free = docks.map((_, i) => i).filter((i) => !waiting.some((l) => l.from === i));
    // From land every other time, though it has fewer jetties.
    const land = random() < 0.5;
    const some = free.filter((i) => !!docks[i].land === land);
    const from = pick(some.length ? some : free, random);
    const to = pick(docks.map((_, i) => i).filter((i) => !!docks[i].land !== !!docks[from].land), random);
    const bulk = random() < BULK;
    const good = pick(GOODS.map((_, i) => i).filter((i) => !!GOODS[i].bulk === bulk), random);
    waiting.push({ id: Math.floor(random() * 2 ** 32), good, from, to, sen: carriage(good, docks[from], docks[to]) });
  }
}
/** B$2 and B$0.40 per 100 m, more for each space it takes, half as much more past the third, and for trade 1.6 times that. */
export function carriage(good: number, from: Dock, to: Dock): number {
  const { seats, trade } = GOODS[good];
  const metres = Math.hypot(from.pos[0] - to.pos[0], from.pos[2] - to.pos[2]);
  return Math.round(((200 + 4 * metres) * (0.6 + 0.4 * Math.min(3, seats) + 0.2 * Math.max(0, seats - 3)) * (trade ? 1.6 : 1)) / 10) * 10;
}
export const seatsOfGoods = (aboard: Load[]): number => aboard.reduce((n, l) => n + GOODS[l.good].seats, 0);
export const hasTrade = (aboard: Load[]): boolean => aboard.some((l) => GOODS[l.good].trade);
