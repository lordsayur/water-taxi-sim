import { ISLANDS, JONG_BATU, QUAY, RIPAS } from './islands';
import { SIBUNGOR } from './shore';
import { villageRegions } from './villageManifest';

// Fishing: what lives (and lies) in the river and where, and the fight between a hook and a hand.
// Pure: client/fishing.ts holds the rod and draws it. Money is in sen, lengths in centimetres.

export const AREAS = {
  village: 'Between the houses',
  city: 'City front and Kianggeh',
  islets: 'By the mangrove islets',
  deep: 'Deep river',
  bridge: 'Under the bridge',
  rock: 'Jong Batu',
};
export type Area = keyof typeof AREAS;
export type Sort = 'fish' | 'junk' | 'antique' | 'fruit';
export interface CatchKind {
  name: string;
  about: string;
  sort: Sort;
  /** Sen, for one of the usual size, and that size. */
  price: number;
  cm: number;
  /** How hard it fights, 0 to 1; junk and antiques only weigh. */
  pull: number;
  /** How likely it is in each place against the others of its sort; none for what does not come out of the river. */
  where: Partial<Record<Area, number>>;
}
const kind = (sort: Sort, name: string, about: string, price: number, cm: number, pull: number, where: CatchKind['where']): CatchKind => ({ sort, name, about, price, cm, pull, where });
const ANYWHERE = { village: 1, city: 1, islets: 1, deep: 1, bridge: 1, rock: 1 };

/** Keys are models in client/catches.ts. Prices and sizes are the game's, not a market's. */
export const CATCHES = {
  tilapia: kind('fish', 'Tilapia', 'Happy in any ditch', 70, 24, 0.2, { city: 5, village: 3 }),
  belanak: kind('fish', 'Belanak (mullet)', 'Jumps for no reason at all', 90, 30, 0.28, { village: 4, city: 4, islets: 2, deep: 1 }),
  duri: kind('fish', 'Ikan duri (sea catfish)', 'Mind the spines', 100, 35, 0.32, { village: 5, city: 2, deep: 3, bridge: 3 }),
  sembilang: kind('fish', 'Sembilang (eel catfish)', 'Whiskers, and a sting', 180, 45, 0.42, { islets: 5, village: 2, rock: 1 }),
  kitang: kind('fish', 'Kitang (spotted scat)', 'Nibbles at the house posts', 170, 22, 0.35, { village: 4, bridge: 3, islets: 1 }),
  buntal: kind('fish', 'Buntal (puffer)', 'Cross, round and not for eating', 60, 18, 0.18, { village: 2, islets: 3, city: 2, rock: 2 }),
  ketam: kind('fish', 'Ketam (mud crab)', 'Will not let go, which is how you got it', 420, 16, 0.25, { islets: 4, rock: 1 }),
  udang: kind('fish', 'Udang galah (river prawn)', 'Long blue claws, and worth the wait', 480, 26, 0.3, { bridge: 3, rock: 3, deep: 1 }),
  ungah: kind('fish', 'Ungah (mangrove snapper)', 'Runs for the roots', 520, 48, 0.68, { islets: 3, bridge: 2, rock: 2 }),
  siakap: kind('fish', 'Selungsong (barramundi)', 'The pride of the river', 640, 70, 0.78, { deep: 3, bridge: 3, islets: 1, rock: 1 }),
  pari: kind('fish', 'Pari (stingray)', 'Sits on the bottom and will not budge', 560, 60, 0.74, { deep: 3, rock: 1 }),
  kerapu: kind('fish', 'Kerapu (grouper)', 'Heavy, spotted and stubborn', 900, 62, 0.88, { bridge: 1.2, rock: 2.5 }),
  alu: kind('fish', 'Alu-alu (barracuda)', 'All teeth and temper', 850, 95, 1, { deep: 1.6, bridge: 0.6 }),

  tin: kind('junk', 'Rusty tin', 'Once had sardines in it', 10, 11, 0, ANYWHERE),
  bottle: kind('junk', 'Plastic bottle', 'Better in the boat than in the river', 10, 24, 0, ANYWHERE),
  slipper: kind('junk', 'Lost selipar', 'The left one. It is always the left one', 15, 27, 0, { village: 3, city: 2, islets: 1 }),
  noodles: kind('junk', 'Noodle cup', 'Chicken flavour, by the look of it', 5, 11, 0, { city: 3, village: 2, bridge: 1 }),
  tyre: kind('junk', 'Old tyre', 'Heavy going for so little', 60, 58, 0, { deep: 2, bridge: 2, city: 1, rock: 1 }),
  net: kind('junk', 'Tangle of net', 'Out of the river, where it can do no harm', 45, 40, 0, { islets: 2, deep: 2, rock: 2 }),
  handphone: kind('junk', 'Drowned handphone', '37 missed calls', 90, 14, 0, { village: 1, city: 2, bridge: 1 }),

  pitis: kind('antique', 'String of pitis', 'Tin coins of the old sultanate', 1500, 16, 0, { village: 3, city: 3, rock: 1 }),
  celapa: kind('antique', 'Brass celapa', 'A betel box, its lid still tight', 2800, 18, 0, { village: 3, city: 2 }),
  kettle: kind('antique', 'Brass kettle', 'From the old foundries of Kampong Ayer', 3500, 28, 0, { village: 3, islets: 1, deep: 1 }),
  gong: kind('antique', 'Bronze gong', 'It still hums if you tap it', 4500, 42, 0, { village: 1, deep: 2, bridge: 2 }),
  bowl: kind('antique', 'Blue and white bowl', 'Came by junk from China, and fell off', 5200, 26, 0, { city: 2, deep: 2, bridge: 1, rock: 1 }),
  tajau: kind('antique', 'Dragon jar (tajau)', 'Glazed brown, with a dragon round it', 7000, 60, 0, { deep: 1, islets: 2, rock: 1 }),
  keris: kind('antique', 'Keris', 'Thirteen waves in the blade', 9000, 44, 0, { rock: 2, city: 1, islets: 1 }),
  meriam: kind('antique', 'Small bronze cannon', 'A bedil, cast with a crocodile mouth', 12000, 72, 0, { rock: 2, deep: 1, bridge: 1 }),
  gigi: kind('antique', 'Crocodile tooth', 'Si Buaya has plenty more', 1800, 9, 0, { islets: 0.3 }),
  pearl: kind('antique', 'River pearl', 'They say the ship at Jong Batu was looking for it', 20000, 14, 0, { rock: 1 }),

  kelapa: kind('fruit', 'Coconut (kelapa)', 'You climbed all that way for it', 120, 24, 0, {}), // never on a line: shared/climb.ts
} satisfies Record<string, CatchKind>;
export type CatchKey = keyof typeof CATCHES;
export const CATCH_KEYS = Object.keys(CATCHES) as CatchKey[];
/** One thing out of the river. */
export interface Thing { k: CatchKey; cm: number }

/** What a thing sells for at the Tamu, sen. A bigger fish is worth more than its length. */
export function worth({ k, cm }: Thing): number {
  const { price, cm: usual, sort } = CATCHES[k];
  return sort === 'fish' ? Math.max(5, Math.round((price * (cm / usual) ** 1.5) / 5) * 5) : price;
}

const HOUSES = villageRegions().flatMap((r) => r.buildings);
const inCity = (x: number, z: number) => x < QUAY.x + 55 && z > QUAY.z0 && z < QUAY.z1;
export function areaAt(x: number, z: number): Area {
  if (Math.hypot(x - JONG_BATU.x, z - JONG_BATU.z) < 45) return 'rock';
  if (Math.abs(x - RIPAS.x) < 26 && Math.abs(z - RIPAS.pylonZ) < RIPAS.half) return 'bridge';
  if (inCity(x, z)) return 'city';
  if (HOUSES.some((h) => Math.hypot(h.x - x, h.z - z) < 28)) return 'village';
  return Math.hypot(SIBUNGOR.x - x, SIBUNGOR.z - z) < 130 || ISLANDS.some((i) => Math.hypot(i.x - x, i.z - z) < i.r + 48) ? 'islets' : 'deep';
}

type Random = () => number;
/** How often it is junk, and how often something old. */
const ODDS: Record<Area, [junk: number, antique: number]> = { village: [0.24, 0.04], city: [0.32, 0.05], islets: [0.16, 0.03], deep: [0.14, 0.04], bridge: [0.18, 0.04], rock: [0.12, 0.11] };
/** What takes the hook there. */
export function bite(area: Area, random: Random = Math.random): Thing {
  const r = random();
  const [junk, antique] = ODDS[area];
  const sort: Sort = r < antique ? 'antique' : r < antique + junk ? 'junk' : 'fish';
  const list = CATCH_KEYS.flatMap((k) => {
    const c: CatchKind = CATCHES[k];
    return c.sort === sort && c.where[area] ? [{ k, w: c.where[area] }] : [];
  });
  let at = random() * list.reduce((n, { w }) => n + w, 0);
  const k = (list.find(({ w }) => (at -= w) < 0) ?? list[0]).k;
  const s = random();
  // Mostly small ones; now and then one to tell of.
  return { k, cm: Math.round(CATCHES[k].cm * (sort === 'fish' ? 0.65 + 0.4 * s + 0.6 * s ** 6 : 1)) };
}

// --- the line -----------------------------------------------------------------------------

/** Metres the shortest and the longest throw go. */
export const THROW: [number, number] = [6, 24];
/** Seconds a cast is in the air, and a bite lasts. */
export const FLIGHT = 0.75;
const HOLDS = 1.3;
/** Metres: brought to hand, and the end of the reel. */
const [AT_HAND, SPOOL] = [1.8, 42];

export interface Line {
  phase: 'out' | 'wait' | 'bite' | 'fight';
  /** Seconds in this phase. */
  t: number;
  what: Thing;
  /** Seconds to wait for the bite. */
  bites: number;
  /** Metres to the hook, and how far it has gone to the right of the throw. */
  far: number;
  side: number;
  /** What the line bears, 1 is all; `strain` is how long it has been past that, `loose` slack. */
  tension: number;
  strain: number;
  loose: number;
  /** Which way it is running: -1 left, 1 right, 0 resting; until when, and what fight is left in it. */
  runs: -1 | 0 | 1;
  until: number;
  spirit: number;
  /** The crocodile has it: he fights for it, and leaves a tooth behind if he loses. */
  croc?: boolean;
  /** A stronger rod bears more. */
  rod: number;
}
export type LineEvent = 'plop' | 'nibble' | 'bite' | 'missed' | 'run' | 'landed' | 'snapped' | 'slipped';

export const cast = (far: number, what: Thing, rod = 1, random: Random = Math.random): Line =>
  ({ phase: 'out', t: 0, what, bites: 3 + random() * 6, far, side: 0, tension: 0, strain: 0, loose: 0, runs: 0, until: 0, spirit: 1, rod });

/** The hand jerks the rod: on the hook in time, or the line comes in empty. */
export function strike(l: Line): boolean {
  if (l.phase !== 'bite') return false;
  Object.assign(l, { phase: 'fight', t: 0, tension: 0.4, until: 0.6 });
  return true;
}
/** Whether it pulls back, or only weighs. */
export const fights = (l: Line): boolean => !!l.croc || CATCHES[l.what.k].sort === 'fish';
/** The crocodile takes the fish, hook and all. */
export function snatch(l: Line): void {
  Object.assign(l, { croc: true, what: { k: 'gigi', cm: CATCHES.gigi.cm }, spirit: 1, runs: 0, until: l.t + 0.8, strain: 0, tension: Math.min(l.tension, 0.5) });
}
/** How hard it fights now. */
const force = (l: Line): number => {
  if (l.croc) return 0.95 * (0.35 + 0.65 * l.spirit);
  const c = CATCHES[l.what.k];
  return Math.min(1.1, c.pull * (l.what.cm / c.cm) ** 0.5) * (0.35 + 0.65 * l.spirit);
};
/** One step. `lean` is the rod: -1 left to 1 right, best held against the run. */
export function stepLine(l: Line, { lean, reel }: { lean: number; reel: boolean }, dt: number, random: Random = Math.random): LineEvent | null {
  const before = l.t;
  l.t += dt;
  const next = (phase: Line['phase']) => { l.phase = phase; l.t = 0; };
  if (l.phase === 'out') return l.t < FLIGHT ? null : (next('wait'), 'plop');
  if (l.phase === 'wait') {
    if (l.t >= l.bites) return next('bite'), 'bite';
    // A touch or two first, for those who strike too soon.
    return [1.7, 0.8].some((k) => before < l.bites - k && l.t >= l.bites - k) ? 'nibble' : null;
  }
  if (l.phase === 'bite') return l.t > HOLDS ? 'missed' : null;
  const c = CATCHES[l.what.k];
  const fish = fights(l);
  let event: LineEvent | null = null;
  if (fish && l.t > l.until) {
    l.runs = l.runs ? 0 : random() < 0.5 ? -1 : 1;
    l.until = l.t + (l.runs ? 1.1 + random() * 1.3 : 1.1 + random() * 1.5) * (l.runs ? 0.7 + 0.6 * l.spirit : 1.3 - 0.4 * l.spirit);
    if (l.runs) event = 'run';
  }
  const f = force(l);
  const heavy = fish ? 0 : Math.min(1, c.cm / 60);
  const give = Math.max(-1, Math.min(1, lean)) * l.runs; // 1: the rod gives way to it
  const load = (reel ? 0.42 + 0.22 * heavy : 0.08) + (l.runs ? f * 1.05 * (1 + 0.4 * give) : f * 0.08);
  l.tension += (load / l.rod - l.tension) * (1 - Math.exp(-dt * 3.4));
  l.strain = l.tension > 1 ? l.strain + dt : Math.max(0, l.strain - dt * 2);
  if (l.strain > 0.45) return 'snapped';
  l.loose = fish && l.tension < 0.2 ? l.loose + dt : 0;
  if (l.loose > 4) return 'slipped';
  // It tires as it runs, sooner with the rod held against it.
  if (l.runs) l.spirit = Math.max(0, l.spirit - dt * (0.07 - 0.06 * give));
  if (l.runs) l.side += l.runs * f * dt * 2.2 * (1 + 0.4 * give);
  else l.side *= 1 - dt * 0.5;
  l.far += (l.runs ? f * 2.6 * (1 + 0.4 * give) : 0) * dt - (reel ? 2.1 * (1 - 0.45 * heavy) * (l.runs ? 1 - 0.55 * f : 1) : 0) * dt;
  if (l.far > SPOOL) return 'slipped';
  return l.far < AT_HAND ? 'landed' : event;
}

// --- keeping it ---------------------------------------------------------------------------

export interface Placed extends Thing { u: number; v: number; yaw: number }
export interface Hoard {
  basket: Thing[];
  /** In the display cabinet at home, and stood about the house and the islet. */
  cabinet: Thing[];
  placed: Placed[];
  /** Everything ever caught: how many, and the longest. */
  book: Partial<Record<CatchKey, { n: number; best: number }>>;
}
export const [BASKET, COOLER, CABINET_HOLDS, MAX_PLACED] = [12, 24, 12, 40];
export const newHoard = (): Hoard => ({ basket: [], cabinet: [], placed: [], book: {} });
/** Whatever was saved, or pasted from another phone, made safe to use. */
export function readHoard(raw: unknown): Hoard {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const list = (v: unknown, most: number): Partial<Placed>[] => (Array.isArray(v) ? v : []).filter((o) => o && typeof o === 'object' && typeof o.k === 'string' && Object.hasOwn(CATCHES, o.k)).slice(0, most);
  const thing = (o: Partial<Placed>): Thing => {
    const { cm } = CATCHES[o.k!];
    return { k: o.k!, cm: num(o.cm) ? Math.round(Math.max(cm * 0.5, Math.min(cm * 1.7, o.cm))) : cm };
  };
  const book = (r.book && typeof r.book === 'object' ? r.book : {}) as Record<string, { n?: unknown; best?: unknown } | null>;
  return {
    basket: list(r.basket, COOLER).map(thing),
    cabinet: list(r.cabinet, CABINET_HOLDS).map(thing),
    placed: list(r.placed, MAX_PLACED).filter((o) => num(o.u) && num(o.v)).map((o) => ({ ...thing(o), u: o.u!, v: o.v!, yaw: num(o.yaw) ? o.yaw : 0 })),
    book: Object.fromEntries(CATCH_KEYS.flatMap((k) => {
      const b = Object.hasOwn(book, k) ? book[k] : null;
      return b && num(b.n) && b.n >= 1 ? [[k, { n: Math.floor(b.n), best: num(b.best) ? thing({ k, cm: b.best }).cm : CATCHES[k].cm }]] : [];
    })),
  };
}
/** Write it in the book. Says whether it is the first, or the longest so far. */
export function enter(h: Hoard, { k, cm }: Thing): 'first' | 'longest' | '' {
  const old = h.book[k];
  h.book[k] = { n: (old?.n ?? 0) + 1, best: Math.max(old?.best ?? 0, cm) };
  return !old ? 'first' : CATCHES[k].sort === 'fish' && cm > old.best ? 'longest' : '';
}
