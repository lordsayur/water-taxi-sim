import type { Dock } from './docks';

// laparku, a made-up food delivery service: orders ring on the phone, are fetched at the city's jetties and brought to people's
// stairs while they are hot and in one piece. In the player's own boat, with or without passengers. Pure; money in sen, times in seconds.

export interface Dish { name: string; /** How badly it takes a knock, times the ordinary. */ spills: number }
export const DISHES: Dish[] = [
  { name: '🍗 nasi katok', spills: 0.7 },
  { name: '🍜 mee soto', spills: 1.8 },
  { name: '🍛 nasi lemak', spills: 0.8 },
  { name: '🥣 ambuyat and dips', spills: 1.5 },
  { name: '🍢 satay', spills: 0.6 },
  { name: '🧋 teh tarik and kuih', spills: 1.6 },
  { name: '🎂 a birthday cake', spills: 2 },
];
export interface Order {
  id: number;
  dish: number;
  /** Portions. */
  n: number;
  who: string;
  from: number;
  to: number;
  sen: number;
  /** Seconds it stays hot once fetched. */
  keeps: number;
  /** When it was fetched, or null while it waits at the kitchen. */
  taken: number | null;
  /** 1 as it left the kitchen, 0 all over the bilge. */
  whole: number;
}
/** What he has with the service: open for orders, how many brought, and his stars out of five, 0 before the first. */
export interface Courier { on: boolean; done: number; stars: number }
export const newCourier = (): Courier => ({ on: false, done: 0, stars: 0 });
export function readCourier(raw: unknown): Courier {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, most: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, v)) : 0);
  return { on: r.on === true, done: Math.floor(num(r.done, 1e9)), stars: num(r.stars, 5) };
}

/** Orders at once; seconds an offer rings; seconds between offers; and times as long it keeps hot in the box from the workshop. */
export const CARRY = { most: 3, rings: 5, keeps: 180, first: [6, 15], every: [20, 45], box: 1.6 } as const;
/** From these stars up they pay a tenth more. */
export const TOP = { stars: 4.5, pay: 1.1 };
const TIP = 0.6;
const WHO = ['Hjh Aminah', 'Zul', 'Cikgu Rosli', 'Siti', 'Dayang Nur', 'Ah Meng', 'Bibi Salmah', 'Hakim'];
const pick = <T>(of: T[], random: () => number): T => of[Math.min(of.length - 1, Math.floor(random() * of.length))];

/** A new order for someone at (x, z): from a kitchen not far off, in the city, to a water village. B$2, B$4 per 100 m, and B$0.50 a portion. */
export function newOrder(docks: Dock[], x: number, z: number, { stars }: Courier, box: boolean, random = Math.random): Order {
  const all = docks.map((_, i) => i);
  const off = (i: number) => Math.hypot(docks[i].pos[0] - x, docks[i].pos[2] - z);
  const from = pick(all.filter((i) => docks[i].land).sort((a, b) => off(a) - off(b)).slice(0, 3), random);
  const metres = (i: number) => Math.hypot(docks[i].pos[0] - docks[from].pos[0], docks[i].pos[2] - docks[from].pos[2]);
  // Nobody orders from the other end of the river.
  const to = pick(all.filter((i) => !docks[i].land && metres(i) > 60).sort((a, b) => metres(a) - metres(b)).slice(0, 8), random);
  const n = 1 + Math.floor(random() * 4);
  return {
    id: Math.floor(random() * 2 ** 32), dish: Math.floor(random() * DISHES.length) % DISHES.length, n, who: pick(WHO, random), from, to,
    sen: Math.round(((200 + 4 * metres(to) + 50 * n) * (stars >= TOP.stars ? TOP.pay : 1)) / 10) * 10,
    keeps: Math.round((metres(to) / 5 + 50) * (box ? CARRY.box : 1)), taken: null, whole: 1,
  };
}
/** 1 straight from the kitchen, 0 stone cold: it holds for half the time it keeps, then cools over as long as it keeps. */
export const heatOf = ({ taken, keeps }: Order, now: number): number => (taken === null ? 1 : Math.max(0, Math.min(1, 1.5 - (now - taken) / keeps)));
/** The hull hits something at `impact` m/s. */
export const shakeUp = (o: Order, impact: number): void => {
  if (o.taken !== null) o.whole = Math.max(0, o.whole - Math.max(0, impact - 1.2) * 0.07 * DISHES[o.dish].spills);
};
/** Brought: what they pay, tip and all, and the stars they give. Cold or spilt they pay half. */
export function handOver(o: Order, now: number, courier: Courier): { sen: number; stars: number } {
  const good = heatOf(o, now) * 0.5 + o.whole * 0.5;
  const stars = Math.max(1, Math.round(good * 5));
  // The last twenty count.
  const weight = Math.min(courier.done, 19);
  courier.stars = (courier.stars * weight + stars) / (weight + 1);
  courier.done++;
  return { sen: Math.round((o.sen * (good < 0.4 ? 0.5 : 1 + TIP * Math.max(0, (good - 0.5) * 2))) / 10) * 10, stars };
}
