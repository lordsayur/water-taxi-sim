import { readCoop, type Breed } from './chickens';
import { newWallet, readWallet, type Wallet } from './berangan';
import { PLANK, shapeHull, type HullShape, v3 } from './boat';
import { readDrawing } from './drawing';
import { BASKET, COOLER, newHoard, readHoard, type Hoard } from './fishing';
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
  longtail: { name: 'Longtail 25 hp', price: 4000, power: 0.66, thirst: 0.45 },
  outboard60: { name: 'Outboard 60 hp', price: 0, power: 1, thirst: 1 },
  outboard90: { name: 'Outboard 90 hp', price: 25000, power: 1.15, thirst: 1.3 },
  outboard150: { name: 'Outboard 150 hp', price: 70000, power: 1.3, thirst: 1.7 },
  outboard200: { name: 'Outboard 200 hp', price: 150000, power: 1.45, thirst: 2.2 },
} satisfies Record<string, Engine>;
export type EngineKey = keyof typeof ENGINES;

/** Keys are canopy parts of client/boatModel.ts. */
export const ROOFS = {
  none: { name: 'No roof', price: 0 },
  awning: { name: 'Canvas awning', price: 6000 },
  temuai: { name: 'Boarded temuai roof', price: 14000 },
};
export type RoofKey = keyof typeof ROOFS;

export interface HullKind {
  name: string;
  about: string;
  price: number;
  seats: number;
  shape: HullShape;
  /** Comes with her own canopy, so she is never an open boat. */
  roofed?: boolean;
  /** Driven by a crew with paddles, at this share of the standard engine's push: no engine, fuel or roof. */
  paddled?: number;
  /** A water jet built into her, at this share of the standard engine's push, with this thirst: no engine or roof to choose. */
  jet?: { power: number; thirst: number };
  /** Hovers clear of the water, and her rider stands. */
  hovers?: boolean;
  /** Never for sale: only those who were given one see her among the boats. */
  gift?: boolean;
  /** She flies (shared/plane.ts): an engine over the wing, at this share of the standard engine's push on the water, with this
   * thirst. No engine or roof to choose, and nowhere to stand things. */
  wings?: { power: number; thirst: number };
  /** Her colours when new, where they are not the standard boat's. */
  paint?: Partial<Record<PaintKey | 'bottom', string>>;
}
/** The floats under her wing tips: she stands wider in the water, and the wing is slow to roll. */
const onFloats = (h: HullShape): HullShape => ({ ...h, spec: { ...h.spec, points: h.spec.points.map(([x, y, z]) => [x * 1.8, y, z]), inertia: [h.spec.inertia[0], h.spec.inertia[1], h.spec.inertia[2] * 3] } });
/** Half a metre up: what carries her reaches down to the water. Slow to tip, or her own wake or a storm throws her over. */
const hovering = (h: HullShape): HullShape => ({ ...h, ridden: true, spec: { ...h.spec, offset: 0.5, inertia: v3.scale(h.spec.inertia, 2.5) } });
export type HullKey = 'plank' | 'temuai' | 'speed' | 'racer' | 'tourist' | 'regatta' | 'jetski' | 'seaplane' | 'hoverboard';
/** Keys are hull parts of client/boatModel.ts.
 * ponytail: no published measurements of a Brunei racing perahu were found, only crews of 10 to 30;
 * 14 m by 1.3 m for a crew of 14 is judged by eye. */
export const HULLS: Record<HullKey, HullKind> = {
  plank: { name: 'Village perahu', about: '4 seats, 8 m', price: 0, seats: 4, shape: PLANK },
  temuai: { name: 'Long temuai', about: '6 seats, 10 m, steady but slow to turn', price: 60000, seats: 6, shape: shapeHull(1.25, 1.08, 1250, 88), paint: { strake: '#2c8c8a', band: '#c65a2e', stripe: '#f0e6cf', inside: '#caa56a', seat: '#d9a35c' } },
  speed: { name: 'Fibreglass speedboat', about: '5 seats, 7.5 m, quick and handy', price: 70000, seats: 5, shape: shapeHull(0.94, 1.12, 840, 78), paint: { strake: '#f2f1ec', band: '#e9a21c', stripe: '#c8302a', wood: '#e6e4dc', inside: '#dfe3e2', seat: '#c9cfd0' } },
  racer: { name: 'Slim racer', about: '2 seats, light and fast', price: 80000, seats: 2, shape: shapeHull(1.06, 0.92, 740, 70), paint: { strake: '#a8382b', band: '#23303f', stripe: '#f0e6cf', inside: '#6f9aa8', seat: '#c98a4b' } },
  tourist: { name: 'River cruise boat', about: '12 seats and a canopy, 12 m, too wide for the lanes', price: 180000, seats: 12, roofed: true, shape: shapeHull(1.5, 1.5, 2300, 92), paint: { strake: '#20407a', band: '#16294d', stripe: '#f2efe4', wood: '#e8e4d8', inside: '#cfd8dc', seat: '#c98a4b', canopy: '#2b5fa3' } },
  regatta: { name: 'Regatta perahu', about: 'crew of 14 with paddles, 14 m: no passengers, no fuel', price: 120000, seats: 0, paddled: 0.5, shape: shapeHull(1.75, 0.9, 1500, 90), paint: { strake: '#f0c22e', band: '#1a1a1a', stripe: '#f4f1e6', wood: '#8a4f28', inside: '#8a5a34', seat: '#b98350' } },
  seaplane: { name: 'Seaplane', about: '4 seats under a wing, 8 m: takes off and lands on the river. Tourists pay 3 times as much to fly', price: 500000, seats: 4, roofed: true, wings: { power: 1.3, thirst: 2 }, shape: onFloats(shapeHull(1, 1, 950, 62)), paint: { strake: '#f4f1e6', band: '#d8432b', stripe: '#1f3a5f', wood: '#e6e4dc', inside: '#dfe3e2', seat: '#b5653a', canopy: '#f2b824', cowl: '#d8432b' } },
  jetski: { name: 'Jet ski', about: 'rider only, 3.2 m, the fastest thing on the river: she leaps over waves', price: 90000, seats: 0, jet: { power: 0.66, thirst: 1.1 }, shape: { ...shapeHull(0.4, 0.8, 380, 15, 330), ridden: true }, paint: { strake: '#f4f5f6', band: '#0f8fb8', stripe: '#ff5a1f', wood: '#1b1e23', bottom: '#1b1e23', inside: '#2a2f36', seat: '#16181c' } },
  hoverboard: { name: 'Water hoverboard', about: 'a present from lordsayur: rider only, floats over the river on jets of water', price: 0, seats: 0, gift: true, hovers: true, jet: { power: 0.42, thirst: 0.4 }, shape: hovering(shapeHull(0.28, 0.55, 240, 16, 60)), paint: { strake: '#f07d1a', band: '#c8302a', stripe: '#ffd24a', wood: '#23272d', bottom: '#1b2a4a', inside: '#2a2f36', seat: '#1b2a4a' } },
};
/** The boats there are to see for whoever owns these: a present shows only once it is hers. */
export const boatsFor = ({ owned }: Pick<Rig, 'owned'>): HullKey[] => (Object.keys(HULLS) as HullKey[]).filter((k) => !HULLS[k].gift || owned.includes(k));
/** Nothing about her can be swapped: no engine, no roof, nowhere to stand things. */
export const fixed = (k: HullKey): boolean => !!HULLS[k].paddled || !!HULLS[k].jet || !!HULLS[k].wings;

export const VEST_PRICE = 1000;
export const MAX_VESTS = 12;
/** Litres in the tank every boat comes with, litres a second flat out, and sen per litre. */
export const TANK = 40;
/** Bigger ones, for sale: once hers, one goes in whichever boat she sails. */
export const TANKS = {
  tank60: { name: 'Bigger tank, 60 litres', price: 12000, litres: 60 },
  tank100: { name: 'Long-range tank, 100 litres', price: 30000, litres: 100 },
};
export type TankKey = keyof typeof TANKS;
/** Litres she can carry. */
export const tankOf = ({ owned }: Pick<Rig, 'owned'>): number => Math.max(TANK, ...Object.entries(TANKS).map(([k, { litres }]) => (owned.includes(k) ? litres : 0)));
/** Fitted once, and in whichever boat she sails, like a bigger tank. */
export const FITTINGS = {
  rails: { name: 'Handrails', about: 'passengers hold on twice as long', price: 15000 },
  fins: { name: 'Stabiliser fins', about: 'less rolling and pitching at speed, when you play alone', price: 40000 },
};
export type FittingKey = keyof typeof FITTINGS;
/** How well passengers hold on, for stepGrip. */
export const holdOf = ({ owned }: Pick<Rig, 'owned'>): number => (owned.includes('rails') ? 2 : 1);
const BURN = 0.085;
export const FUEL_PRICE = 53;
/** Sen to mend one per cent of the hull. */
export const REPAIR_PRICE = 60;
/** Sen: a ticket per passenger without a vest, and a passenger left in the river. */
export const VEST_FINE = 1000;
export const LOST_FINE = 3000;

/** What can stand on her; keys are PROPS of client/boatModel.ts. */
export const PROPS = {
  spot: { name: '🔦 Big spotlight', price: 4500 },
  fairy: { name: '✨ Fairy lights', price: 3000 },
  speaker: { name: '🔊 Speaker', price: 5000 },
  umbrella: { name: '⛱️ Boatman\'s umbrella', price: 1500 },
  flag: { name: '🚩 Streamer', price: 800 },
  flowers: { name: '🌺 Bougainvillea', price: 1200 },
  cooler: { name: '🧊 Cool box', price: 2000 },
  lifebuoy: { name: '🛟 Lifebuoy', price: 1500 },
  banner: { name: '🏴 Big flag', price: 2500 },
  bunting: { name: '🎏 Bunting', price: 1500 },
  lanterns: { name: '🏮 Lanterns', price: 3500 },
  rods: { name: '🎣 Fishing rods', price: 1800 },
  fruit: { name: '🍌 Fruit baskets', price: 1000 },
  cat: { name: '🐈 Ship\'s cat', price: 6000 },
  figurehead: { name: '🐲 Naga figurehead', price: 9000 },
};
export type PropKey = keyof typeof PROPS;
export const NEON_PRICE = 8000;

/** The colours a boatman can choose; keys are paint of client/boatModel.ts. */
export const PAINTS = { strake: 'Sides', band: 'Lower band', stripe: 'Pinstripe', wood: 'Trim', inside: 'Inside', seat: 'Benches', canopy: 'Roof', cowl: 'Engine' };
export type PaintKey = keyof typeof PAINTS;
export const NAME_LENGTH = 16;

export interface StickerKind {
  name: string;
  /** Races won or tours finished before she may wear it; free when left out. */
  needs?: { wins?: number; tours?: number };
}
/** Keys are STICKER_ART of client/boatModel.ts. */
export const STICKERS = {
  flames: { name: '🔥 Flames' },
  shark: { name: '🦈 Shark' },
  waves: { name: '🌊 Ombak' },
  bolt: { name: '⚡ Kilat' },
  checker: { name: '🏁 Racer' },
  simpur: { name: '🌼 Simpur' },
  songket: { name: '💠 Songket' },
  stripes: { name: '🏎️ Stripes' },
  stars: { name: '⭐ Bintang' },
  batik: { name: '🌿 Batik' },
  tambang: { name: '🛶 Penambang' },
  own: { name: '✏️ My drawing' },
  juara: { name: '🏆 Juara', needs: { wins: 1 } },
  naga: { name: '🐉 Naga', needs: { wins: 3 } },
  bekantan: { name: '🐒 Bekantan', needs: { tours: 1 } },
  buaya: { name: '🐊 Buaya', needs: { tours: 3 } },
} satisfies Record<string, StickerKind>;
export type StickerKey = keyof typeof STICKERS;
/** What is still to be done for a sticker, or '' when it is hers to use. */
export function stickerNeeds(key: StickerKey, { wins, tours }: Pick<Rig, 'wins' | 'tours'>): string {
  const { needs }: StickerKind = STICKERS[key];
  const [w, t] = [(needs?.wins ?? 0) - wins, (needs?.tours ?? 0) - tours];
  return w > 0 ? `win ${w} race${w > 1 ? 's' : ''}` : t > 0 ? `finish ${t} tour${t > 1 ? 's' : ''}` : '';
}

/** How she is done up. Paint, stickers and words are free. */
export interface Style {
  paint: Partial<Record<PaintKey, string>>;
  /** On the board facing the passengers, and along the sides. */
  name: string;
  words: string;
  sticker: StickerKey | '';
  ink: string;
  /** '' is off. */
  neon: string;
  props: PropKey[];
  /** Drawn by hand (shared/drawing.ts), for the big flag and the `own` sticker. */
  drawing: string;
  /** The big flag's cloth. */
  cloth: string;
}

export const newStyle = (): Style => ({ paint: {}, name: 'KE MANA BOS?', words: '', sticker: '', ink: '#f4f1e6', neon: '', props: [], drawing: '', cloth: '#f4f1e6' });

/** `rig` is what she has earned and paid for; null trusts it, for another player's boat. */
function readStyle(raw: unknown, rig: Pick<Rig, 'owned' | 'wins' | 'tours'> | null): Style {
  const [r, d] = [(raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, newStyle()];
  const hex = (v: unknown, or: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : or);
  const text = (v: unknown, or: string) => (typeof v === 'string' ? v.replace(/\p{C}/gu, '').slice(0, NAME_LENGTH) : or);
  const has = (k: string) => !rig || rig.owned.includes(k);
  const sticker = typeof r.sticker === 'string' && Object.hasOwn(STICKERS, r.sticker) ? (r.sticker as StickerKey) : '';
  const paint = (r.paint && typeof r.paint === 'object' ? r.paint : {}) as Record<string, unknown>;
  return {
    paint: Object.fromEntries(Object.keys(PAINTS).flatMap((k) => (hex(paint[k], '') ? [[k, paint[k]]] : []))),
    name: text(r.name, d.name),
    words: text(r.words, ''),
    sticker: sticker && rig && stickerNeeds(sticker, rig) ? '' : sticker,
    ink: hex(r.ink, d.ink),
    neon: has('neon') ? hex(r.neon, '') : '',
    props: (Object.keys(PROPS) as PropKey[]).filter((k) => has(k) && Array.isArray(r.props) && r.props.includes(k)),
    drawing: readDrawing(r.drawing),
    cloth: hex(r.cloth, d.cloth),
  };
}

/** What stays with a boat while she lies at home and another one is out. */
export interface Parked {
  engine: EngineKey;
  roof: RoofKey;
  style: Style;
  fuel: number;
  hull: number;
}

export interface Rig {
  boat: HullKey;
  /** The other boats, as they were left. One bought but never sailed is not in here. */
  parked: Partial<Record<HullKey, Parked>>;
  engine: EngineKey;
  roof: RoofKey;
  style: Style;
  vests: number;
  /** Boats, engines, roofs, neon and props paid for: they can be swapped back in free. */
  owned: string[];
  fuel: number;
  /** Hull, 100 sound to 0 wrecked. */
  hull: number;
  /** Races won and tours finished, for the stickers they earn. */
  wins: number;
  tours: number;
  /** What was fished out of the river: aboard, at home, and in the book. */
  hoard: Hoard;
  /** The chickens in the cage at home. */
  coop: Breed[];
  /** Cashless fares, once he has joined. */
  berangan: Wallet;
}

export const newRig = (): Rig => ({ boat: 'plank', parked: {}, engine: 'outboard60', roof: 'none', style: newStyle(), vests: 2, owned: ['plank', 'outboard60', 'none'], fuel: TANK, hull: 100, wins: 0, tours: 0, hoard: newHoard(), coop: [], berangan: newWallet() });

/** A rig read back from storage, with anything missing or odd replaced. */
export function readRig(raw: unknown): Rig {
  const r = { ...newRig(), ...(raw && typeof raw === 'object' ? (raw as Partial<Rig>) : {}) };
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : max);
  const count = (v: unknown) => (typeof v === 'number' && v > 0 && Number.isFinite(v) ? Math.floor(v) : 0);
  const [wins, tours] = [count(r.wins), count(r.tours)];
  const owned = [...new Set(['plank', 'outboard60', 'none', ...(Array.isArray(r.owned) ? r.owned.filter((k) => typeof k === 'string') : [])])];
  const kept = (b: Partial<Parked>): Parked => ({
    engine: b.engine && Object.hasOwn(ENGINES, b.engine) ? b.engine : 'outboard60',
    roof: b.roof && Object.hasOwn(ROOFS, b.roof) ? b.roof : 'none',
    style: readStyle(b.style, { owned, wins, tours }),
    fuel: num(b.fuel ?? TANK, tankOf({ owned })),
    hull: num(b.hull, 100),
  });
  const boat = Object.hasOwn(HULLS, r.boat) && owned.includes(r.boat) ? r.boat : 'plank';
  const parked = (r.parked && typeof r.parked === 'object' ? r.parked : {}) as Record<string, unknown>;
  return {
    boat,
    parked: Object.fromEntries((Object.keys(HULLS) as HullKey[]).flatMap((k) => {
      const b = Object.hasOwn(parked, k) ? parked[k] : null;
      return k !== boat && owned.includes(k) && b && typeof b === 'object' ? [[k, kept(b)]] : [];
    })),
    vests: Math.floor(num(r.vests, MAX_VESTS)),
    ...kept(r),
    owned,
    wins,
    tours,
    hoard: readHoard(r.hoard),
    coop: readCoop(r.coop),
    berangan: readWallet(r.berangan),
  };
}
/** How many catches she carries, with or without a cool box. */
export const basketOf = (rig: Rig): number => (rig.style.props.includes('cooler') ? COOLER : BASKET);

/** A boat of hers that is not out: as she was left, or as she comes when new. */
export const parkedOf = (rig: Rig, key: HullKey): Parked =>
  rig.parked[key] ?? { engine: rig.engine, roof: 'none', style: { ...newStyle(), paint: { ...HULLS[key].paint } }, fuel: TANK, hull: 100 };
/** Sail another of her boats; the one she was in is left as she is. */
export function takeOut(rig: Rig, key: HullKey): void {
  if (key === rig.boat || !rig.owned.includes(key)) return;
  const { engine, roof, style, fuel, hull } = rig;
  const next = parkedOf(rig, key);
  rig.parked[rig.boat] = { engine, roof, style, fuel, hull };
  delete rig.parked[key];
  Object.assign(rig, next, { boat: key });
}
/** The push of whatever drives her, as a share of the standard engine's. */
export const powerOf = ({ boat, engine }: Pick<Rig, 'boat' | 'engine'>): number => HULLS[boat].paddled ?? HULLS[boat].jet?.power ?? HULLS[boat].wings?.power ?? ENGINES[engine].power;
/** Whether passengers stay dry in her. */
export const hasRoof = ({ boat, roof }: Pick<Rig, 'boat' | 'roof'>): boolean => !!HULLS[boat].roofed || (roof !== 'none' && !fixed(boat));

/** How a boat looks to everyone else, and what she is as far as the water cares. */
export interface Look {
  boat: HullKey;
  engine: EngineKey;
  roof: RoofKey;
  style: Style;
  wear: number;
}
export const lookOf = ({ boat, engine, roof, style, hull }: Rig): Look => ({ boat, engine, roof, style, wear: wearOf(hull) });
/** A look sent by another player's game: only known parts, colours and short words get through.
 * ponytail: what it cost is not checked, careers live on each device; upgrade path is accounts. */
export function readLook(raw: unknown): Look {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = <K extends string>(v: unknown, from: Record<K, unknown>, or: K): K => (typeof v === 'string' && Object.hasOwn(from, v) ? (v as K) : or);
  return {
    boat: pick(r.boat, HULLS, 'plank'),
    engine: pick(r.engine, ENGINES, 'outboard60'),
    roof: pick(r.roof, ROOFS, 'none'),
    style: readStyle(r.style, null),
    wear: [1, 2, 3].find((n) => n === r.wear) ?? 0,
  };
}
/** How battered she looks: 0 sound, 1 scuffed, 2 scratched, 3 dented and patched. */
export const wearOf = (hull: number): number => (hull > 85 ? 0 : hull > 65 ? 1 : hull > HOLED ? 2 : 3);

/** Per cent of hull below which she takes on water and slows; river assistance tows her in free. */
export const HOLED = 40;
/** How much of its power a hull in this state lets the engine use: a holed boat wallows. */
export const soundness = (hull: number): number => 0.4 + 0.6 * Math.min(1, hull / HOLED);

/** Burn fuel for `dt` seconds at this throttle. */
export function burn(rig: Rig, throttle: number, dt: number): void {
  if (HULLS[rig.boat].paddled) return;
  rig.fuel = Math.max(0, rig.fuel - BURN * (HULLS[rig.boat].jet ?? HULLS[rig.boat].wings ?? ENGINES[rig.engine]).thirst * Math.abs(throttle) * dt);
}

/** Speed in m/s a hull shrugs off: landing at a stair is under this. */
const SOFT = 1.6;
/** Knock the hull at `impact` m/s. Returns the per cent lost. */
export function knock(rig: Rig, impact: number): number {
  const loss = Math.min(rig.hull, Math.max(0, impact - SOFT) * 2);
  rig.hull -= loss;
  return loss;
}

/** How many units at `price` a purse can pay for, of `want`. */
const afford = (money: number, price: number, want: number) => Math.min(want, Math.max(0, money) / price);

/** Filling up: litres and their cost, as far as the money goes, or all of it on a loan.
 * A debt is simply money below nothing, so the next fares pay it back. */
export function fillUp(rig: Rig, money: number, loan = false): { litres: number; cost: number } {
  const want = tankOf(rig) - rig.fuel;
  const litres = loan ? want : afford(money, FUEL_PRICE, want);
  return { litres, cost: Math.ceil(litres * FUEL_PRICE) };
}

/** Mending: per cent and cost, as far as the money goes, or all of it on a loan. */
export function mend(rig: Rig, money: number, loan = false): { points: number; cost: number } {
  const points = loan ? 100 - rig.hull : afford(money, REPAIR_PRICE, 100 - rig.hull);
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
