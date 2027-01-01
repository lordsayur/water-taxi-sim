import { newCompany, readCompany, type Company } from './kampong';
import { readCoop, type Breed } from './chickens';
import { newPapers, readPapers, type Papers } from './careers';
import { newWallet, readWallet, type Wallet } from './berangan';
import { PLANK, shapeHull, type HullShape, v3 } from './boat';
import { readDrawing } from './drawing';
import { BASKET, COOLER, newHoard, readHoard, type Hoard } from './fishing';
import { headsOf, type Customer } from './game';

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
  longtail: { name: 'Longtail 25 hp', price: 8000, power: 0.66, thirst: 0.45 },
  outboard60: { name: 'Outboard 60 hp', price: 0, power: 1, thirst: 1 },
  outboard90: { name: 'Outboard 90 hp', price: 75000, power: 1.15, thirst: 1.3 },
  outboard150: { name: 'Outboard 150 hp', price: 240000, power: 1.3, thirst: 1.7 },
  outboard200: { name: 'Outboard 200 hp', price: 600000, power: 1.45, thirst: 2.2 },
} satisfies Record<string, Engine>;
export type EngineKey = keyof typeof ENGINES;

/** Keys are canopy parts of client/boatModel.ts. */
export const ROOFS = {
  none: { name: 'No roof', price: 0 },
  awning: { name: 'Canvas awning', price: 15000 },
  temuai: { name: 'Boarded temuai roof', price: 45000 },
};
export type RoofKey = keyof typeof ROOFS;

export interface HullKind {
  name: string;
  about: string;
  price: number;
  seats: number;
  shape: HullShape;
  /** How she is fitted out inside when new: benches when left out. */
  inside?: InsideKey;
  /** Goods that go in for each seat taken out of her: HOLD when left out. */
  hold?: number;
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
export type HullKey = 'plank' | 'temuai' | 'speed' | 'racer' | 'tourist' | 'ferry' | 'barge' | 'regatta' | 'jetski' | 'seaplane' | 'hoverboard';
/** Keys are hull parts of client/boatModel.ts.
 * ponytail: no published measurements of a Brunei racing perahu were found, only crews of 10 to 30;
 * 14 m by 1.3 m for a crew of 14 is judged by eye. */
export const HULLS: Record<HullKey, HullKind> = {
  plank: { name: 'Village perahu', about: '4 seats, 8 m', price: 0, seats: 4, shape: PLANK },
  temuai: { name: 'Long temuai', about: '6 seats, 10 m, steady but slow to turn', price: 180000, seats: 6, shape: shapeHull(1.25, 1.08, 1250, 88), paint: { strake: '#2c8c8a', band: '#c65a2e', stripe: '#f0e6cf', inside: '#caa56a', seat: '#d9a35c' } },
  speed: { name: 'Fibreglass speedboat', about: '5 seats, 7.5 m, quick and handy', price: 240000, seats: 5, shape: shapeHull(0.94, 1.12, 840, 78), paint: { strake: '#f2f1ec', band: '#e9a21c', stripe: '#c8302a', wood: '#e6e4dc', inside: '#dfe3e2', seat: '#c9cfd0' } },
  racer: { name: 'Slim racer', about: '2 seats, light and fast', price: 280000, seats: 2, shape: shapeHull(1.06, 0.92, 740, 70), paint: { strake: '#a8382b', band: '#23303f', stripe: '#f0e6cf', inside: '#6f9aa8', seat: '#c98a4b' } },
  tourist: { name: 'River cruise boat', about: '12 seats and a canopy, 12 m, too wide for the lanes', price: 650000, seats: 12, inside: 'cushions', roofed: true, shape: shapeHull(1.5, 1.5, 2300, 92), paint: { strake: '#20407a', band: '#16294d', stripe: '#f2efe4', wood: '#e8e4d8', inside: '#cfd8dc', seat: '#c98a4b', canopy: '#2b5fa3' } },
  ferry: { name: 'Grand tour boat', about: '24 seats under a long roof, 15 m: for whole coach parties. Heavy, and slow to turn', price: 1800000, seats: 24, inside: 'cushions', roofed: true, shape: shapeHull(1.9, 1.75, 3600, 108), paint: { strake: '#f4f1e6', band: '#1f6f78', stripe: '#e2b22c', wood: '#e8e4d8', inside: '#dfe3e2', seat: '#b5653a', canopy: '#1f6f78', cowl: '#f4f1e6' } },
  barge: { name: 'Cargo boat', about: '3 seats and an open hold for 23 loads, 13 m: takes what no taxi can', price: 800000, seats: 12, inside: 'hold', hold: 2.5, shape: shapeHull(1.6, 1.6, 2900, 104), paint: { strake: '#2f5f8f', band: '#1b2a3a', stripe: '#e0662a', wood: '#8f9a9c', inside: '#6d7a80', seat: '#a8794a', cowl: '#e0662a' } },
  regatta: { name: 'Regatta perahu', about: 'crew of 14 with paddles, 14 m: no passengers, no fuel', price: 360000, seats: 0, paddled: 0.5, shape: shapeHull(1.75, 0.9, 1500, 90), paint: { strake: '#f0c22e', band: '#1a1a1a', stripe: '#f4f1e6', wood: '#8a4f28', inside: '#8a5a34', seat: '#b98350' } },
  seaplane: { name: 'Seaplane', about: '4 seats under a wing, 8 m: takes off and lands on the river. Tourists pay 3 times as much to fly', price: 2200000, seats: 4, roofed: true, wings: { power: 1.3, thirst: 2 }, shape: onFloats(shapeHull(1, 1, 950, 62)), paint: { strake: '#f4f1e6', band: '#d8432b', stripe: '#1f3a5f', wood: '#e6e4dc', inside: '#dfe3e2', seat: '#b5653a', canopy: '#f2b824', cowl: '#d8432b' } },
  jetski: { name: 'Jet ski', about: 'rider only, 3.2 m, the fastest thing on the river: she leaps over waves', price: 320000, seats: 0, jet: { power: 0.66, thirst: 1.1 }, shape: { ...shapeHull(0.4, 0.8, 380, 15, 330), ridden: true }, paint: { strake: '#f4f5f6', band: '#0f8fb8', stripe: '#ff5a1f', wood: '#1b1e23', bottom: '#1b1e23', inside: '#2a2f36', seat: '#16181c' } },
  hoverboard: { name: 'Water hoverboard', about: 'a present from lordsayur: rider only, floats over the river on jets of water', price: 0, seats: 0, gift: true, hovers: true, jet: { power: 0.42, thirst: 0.4 }, shape: hovering(shapeHull(0.28, 0.55, 240, 16, 60)), paint: { strake: '#f07d1a', band: '#c8302a', stripe: '#ffd24a', wood: '#23272d', bottom: '#1b2a4a', inside: '#2a2f36', seat: '#1b2a4a' } },
};
/** The boats there are to see for whoever owns these: a present shows only once it is hers. */
export const boatsFor = ({ owned }: Pick<Rig, 'owned'>): HullKey[] => (Object.keys(HULLS) as HullKey[]).filter((k) => !HULLS[k].gift || owned.includes(k));
/** Nothing about her can be swapped: no engine, no roof, nowhere to stand things. */
export const fixed = (k: HullKey): boolean => !!HULLS[k].paddled || !!HULLS[k].jet || !!HULLS[k].wings;

/** What she is fitted out for between bow and helm; keys are `seats` of client/boatModel.ts. `keeps` is the share of her seats left, `treat` times the
 * fare tourists pay for the comfort. Out go seats, in goes a hold. */
export const INSIDES = {
  benches: { name: 'Benches', about: 'every seat she has', price: 0, keeps: 1, treat: 1 },
  cushions: { name: 'Padded seats', about: 'tourists pay 10% more', price: 25000, keeps: 1, treat: 1.1 },
  lounge: { name: 'Lounge chairs', about: 'a third fewer seats, tourists pay 35% more', price: 90000, keeps: 2 / 3, treat: 1.35 },
  mixed: { name: 'Half hold', about: 'half the seats, goods behind them', price: 18000, keeps: 0.5, treat: 1 },
  hold: { name: 'Open hold', about: 'a seat or two, the rest for goods', price: 40000, keeps: 0.25, treat: 1 },
};
export type InsideKey = keyof typeof INSIDES;
/** Goods that go in for each seat taken out. */
const HOLD = 1.2;
export const insideOf = (boat: HullKey): InsideKey => HULLS[boat].inside ?? 'benches';
/** People she seats as she is fitted out, and goods her hold takes before they need seats. */
export const seatsIn = ({ boat, inside }: Pick<Rig, 'boat' | 'inside'>): number => (fixed(boat) ? HULLS[boat].seats : Math.max(1, Math.round(HULLS[boat].seats * INSIDES[inside].keeps)));
export const holdIn = (r: Pick<Rig, 'boat' | 'inside'>): number => (r.inside === 'mixed' || r.inside === 'hold' ? Math.round((HULLS[r.boat].seats - seatsIn(r)) * (HULLS[r.boat].hold ?? HOLD)) : 0);

export const VEST_PRICE = 1000;
export const MAX_VESTS = 24;
/** Litres in the tank every boat comes with, litres a second flat out, and sen per litre. */
export const TANK = 40;
/** Bigger ones, for sale: once hers, one goes in whichever boat she sails. */
export const TANKS = {
  tank60: { name: 'Bigger tank, 60 litres', price: 35000, litres: 60 },
  tank100: { name: 'Long-range tank, 100 litres', price: 100000, litres: 100 },
};
export type TankKey = keyof typeof TANKS;
/** Litres she can carry. */
export const tankOf = ({ owned }: Pick<Rig, 'owned'>): number => Math.max(TANK, ...Object.entries(TANKS).map(([k, { litres }]) => (owned.includes(k) ? litres : 0)));
/** Fitted once, and in whichever boat she sails, like a bigger tank. */
export const FITTINGS = {
  rails: { name: 'Handrails', about: 'passengers hold on twice as long', price: 40000 },
  fins: { name: 'Stabiliser fins', about: 'less rolling and pitching at speed, when you play alone', price: 150000 },
};
export type FittingKey = keyof typeof FITTINGS;
/** How well passengers hold on, for stepGrip. */
export const holdOf = ({ owned }: Pick<Rig, 'owned'>): number => (owned.includes('rails') ? 2 : 1);
const BURN = 0.085;
export const FUEL_PRICE = 53;
/** A spare bottle of fuel: litres, its price, dearer than from the pump, and how many she carries. */
export const BOTTLE = { litres: 10, price: 700, most: 3 } as const;
/** How much of the throttle two people with paddles make up for on a dry tank. */
export const PADDLING = 0.12;
/** Sen to mend one per cent of the hull. */
export const REPAIR_PRICE = 60;
/** Sen: a ticket per passenger without a vest, and a passenger left in the river. */
export const VEST_FINE = 1000;
export const LOST_FINE = 3000;

/** What can stand on her; keys are PROPS of client/boatModel.ts. */
export const PROPS = {
  spot: { name: '🔦 Big spotlight', price: 12000 },
  fairy: { name: '✨ Fairy lights', price: 8000 },
  speaker: { name: '🔊 Speaker', price: 14000 },
  umbrella: { name: '⛱️ Boatman\'s umbrella', price: 4000 },
  flag: { name: '🚩 Streamer', price: 2000 },
  flowers: { name: '🌺 Bougainvillea', price: 3000 },
  cooler: { name: '🧊 Cool box', price: 6000 },
  guide: { name: '📢 Tour guide\'s set', price: 40000, about: 'tourists pay 15% more' },
  derrick: { name: '🏗️ Loading crane', price: 60000, about: 'goods pay 20% more' },
  hotbox: { name: '🍱 Hot food box', price: 12000, about: 'food stays hot 60% longer' },
  lifebuoy: { name: '🛟 Lifebuoy', price: 4000 },
  banner: { name: '🏴 Big flag', price: 7000 },
  bunting: { name: '🎏 Bunting', price: 4000 },
  lanterns: { name: '🏮 Lanterns', price: 9000 },
  rods: { name: '🎣 Fishing rods', price: 5000 },
  fruit: { name: '🍌 Fruit baskets', price: 2500 },
  cat: { name: '🐈 Ship\'s cat', price: 20000 },
  figurehead: { name: '🐲 Naga figurehead', price: 30000 },
};
export type PropKey = keyof typeof PROPS;
/** Times the fare for tourists in her, and for goods. */
export const treatOf = ({ boat, inside, style }: Pick<Rig, 'boat' | 'inside' | 'style'>): number => (fixed(boat) ? 1 : INSIDES[inside].treat * (style.props.includes('guide') ? 1.15 : 1));
export const haulageOf = ({ style }: Pick<Rig, 'style'>): number => (style.props.includes('derrick') ? 1.2 : 1);
export const NEON_PRICE = 20000;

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

/** Where on her the player's own design can go, besides the big flag and the `own` sticker; as many as wanted. */
export const MARKS = {
  wrap: 'Whole sides',
  quarter: 'Rear sides',
  deck: 'Foredeck',
  roof: 'Roof',
  engine: 'Engine',
  stern: 'Stern',
};
export type MarkKey = keyof typeof MARKS;
/** Why it cannot go there, or ''. */
export const markBlocked = (k: MarkKey, { boat, engine, roof }: Pick<Rig, 'boat' | 'engine' | 'roof'>): string =>
  HULLS[boat].jet ? 'not on this one'
    : k === 'roof' ? (HULLS[boat].wings ? 'not on her wing' : hasRoof({ boat, roof }) ? '' : 'she has no roof')
      : k === 'engine' && fixed(boat) ? 'she has none to paint' : k === 'engine' && engine === 'longtail' ? 'a longtail has no cover' : '';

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
  /** Drawn by hand (shared/drawing.ts), for the big flag, the `own` sticker and wherever `marks` says. */
  drawing: string;
  marks: MarkKey[];
  /** The big flag's cloth. */
  cloth: string;
}

export const newStyle = (): Style => ({ paint: {}, name: 'KE MANA BOS?', words: '', sticker: '', ink: '#f4f1e6', neon: '', props: [], drawing: '', marks: [], cloth: '#f4f1e6' });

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
    marks: (Object.keys(MARKS) as MarkKey[]).filter((k) => Array.isArray(r.marks) && r.marks.includes(k)),
    cloth: hex(r.cloth, d.cloth),
  };
}

/** What stays with a boat while she lies at home and another one is out. */
export interface Parked {
  engine: EngineKey;
  roof: RoofKey;
  inside: InsideKey;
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
  inside: InsideKey;
  style: Style;
  vests: number;
  /** Boats, engines, roofs, neon and props paid for: they can be swapped back in free. */
  owned: string[];
  fuel: number;
  /** Full bottles of fuel kept aboard for an emergency; whichever boat is out. */
  bottles: number;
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
  /** What he is trained for, works as, and has permits for. */
  papers: Papers;
  /** The village he builds beside his house, and who works for him. */
  company: Company;
  /** The police have looked into their money, which they do once. */
  audited: boolean;
}

/** Most a saved balance keeps when the police look into it, in sen. */
export const AUDIT_KEEP = 10_000_00;
/** The fine in sen, once only: whatever is over `AUDIT_KEEP`. */
export function audit(rig: Rig, money: number): number {
  const fine = rig.audited ? 0 : Math.max(0, money - AUDIT_KEEP);
  rig.audited = true;
  return fine;
}

export const newRig = (): Rig => ({ boat: 'plank', parked: {}, engine: 'outboard60', roof: 'none', inside: 'benches', style: newStyle(), vests: 2, owned: ['plank', 'outboard60', 'none'], fuel: TANK, bottles: 0, hull: 100, wins: 0, tours: 0, hoard: newHoard(), coop: [], berangan: newWallet(), papers: newPapers(), company: newCompany(), audited: true });

/** A rig read back from storage, with anything missing or odd replaced. */
export function readRig(raw: unknown): Rig {
  const r = { ...newRig(), ...(raw && typeof raw === 'object' ? (raw as Partial<Rig>) : {}) };
  // A save from before the police looked has still to be looked at.
  if (raw && typeof raw === 'object') r.audited = (raw as Partial<Rig>).audited === true;
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : max);
  const count = (v: unknown) => (typeof v === 'number' && v > 0 && Number.isFinite(v) ? Math.floor(v) : 0);
  const [wins, tours] = [count(r.wins), count(r.tours)];
  const owned = [...new Set(['plank', 'outboard60', 'none', ...(Array.isArray(r.owned) ? r.owned.filter((k) => typeof k === 'string') : [])])];
  const kept = (b: Partial<Parked>, of: HullKey): Parked => ({
    engine: b.engine && Object.hasOwn(ENGINES, b.engine) ? b.engine : 'outboard60',
    roof: b.roof && Object.hasOwn(ROOFS, b.roof) ? b.roof : 'none',
    inside: b.inside && Object.hasOwn(INSIDES, b.inside) && (b.inside === insideOf(of) || b.inside === 'benches' || owned.includes(b.inside)) ? b.inside : insideOf(of),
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
      return k !== boat && owned.includes(k) && b && typeof b === 'object' ? [[k, kept(b, k)]] : [];
    })),
    vests: Math.floor(num(r.vests, MAX_VESTS)),
    bottles: Math.min(BOTTLE.most, count(r.bottles)),
    ...kept({ ...r, inside: (raw as Partial<Rig> | null)?.inside }, boat),
    owned,
    wins,
    tours,
    hoard: readHoard(r.hoard),
    coop: readCoop(r.coop),
    berangan: readWallet(r.berangan),
    papers: readPapers(r.papers),
    company: readCompany(r.company),
    audited: r.audited,
  };
}
/** How many catches she carries, with or without a cool box. */
export const basketOf = (rig: Rig): number => (rig.style.props.includes('cooler') ? COOLER : BASKET);

/** A boat of hers that is not out: as she was left, or as she comes when new. */
export const parkedOf = (rig: Rig, key: HullKey): Parked =>
  rig.parked[key] ?? { engine: rig.engine, roof: 'none', inside: insideOf(key), style: { ...newStyle(), paint: { ...HULLS[key].paint } }, fuel: TANK, hull: 100 };
/** Sail another of her boats; the one she was in is left as she is. */
export function takeOut(rig: Rig, key: HullKey): void {
  if (key === rig.boat || !rig.owned.includes(key)) return;
  const { engine, roof, inside, style, fuel, hull } = rig;
  const next = parkedOf(rig, key);
  rig.parked[rig.boat] = { engine, roof, inside, style, fuel, hull };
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
  /** As she came when new, if left out. */
  inside?: InsideKey;
  style: Style;
  wear: number;
}
export const lookOf = ({ boat, engine, roof, inside, style, hull }: Rig): Look => ({ boat, engine, roof, inside, style, wear: wearOf(hull) });
/** A look sent by another player's game: only known parts, colours and short words get through.
 * ponytail: what it cost is not checked, careers live on each device; upgrade path is accounts. */
export function readLook(raw: unknown): Look {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = <K extends string>(v: unknown, from: Record<K, unknown>, or: K): K => (typeof v === 'string' && Object.hasOwn(from, v) ? (v as K) : or);
  const boat = pick(r.boat, HULLS, 'plank');
  return {
    boat,
    engine: pick(r.engine, ENGINES, 'outboard60'),
    roof: pick(r.roof, ROOFS, 'none'),
    inside: pick(r.inside, INSIDES, insideOf(boat)),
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

/** Empty a spare bottle into the tank, if there is one and room for it. */
export function pour(rig: Rig): boolean {
  if (!rig.bottles || rig.fuel + BOTTLE.litres > tankOf(rig)) return false;
  rig.bottles--;
  rig.fuel += BOTTLE.litres;
  return true;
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
const heads = (all: Customer[]) => all.reduce((n, c) => n + headsOf(c), 0);
/** Vests still in the locker. */
export const spareVests = (rig: Rig, aboard: Customer[]): number => Math.max(0, rig.vests - heads(aboard.filter((c) => c.vest)));
/** Who could be handed vests now: a party gets one each, or none. */
const toDress = (rig: Rig, aboard: Customer[]): Customer[] => {
  let left = spareVests(rig, aboard);
  return bare(aboard).filter((c) => headsOf(c) <= left && ((left -= headsOf(c)), true));
};
export const vestsToGive = (rig: Rig, aboard: Customer[]): number => heads(toDress(rig, aboard));
export function handOutVests(rig: Rig, aboard: Customer[]): void {
  for (const c of toDress(rig, aboard)) c.vest = true;
}

/** The river police look the boat over: a ticket for each passenger without a vest, once. */
export function inspect(aboard: Customer[]): number {
  const caught = bare(aboard).filter((c) => !c.fined);
  for (const c of caught) c.fined = true;
  return heads(caught) * VEST_FINE;
}
