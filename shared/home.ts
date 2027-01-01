import type { Wall } from './boat';
import { DECK_Y } from './prefabs';
import { ISLANDS, JONG_BATU, onRiver } from './islands';
import { onPlace, placeBlocked, type Place } from './places';
import { HULLS, type HullKey } from './rig';

// The player's home: a stilt house reached from its own islet, with a jetty where the boats lie.
// This is the plan, and where one can walk; client/home.ts draws it from the same numbers. All of
// it is in the home's own axes: u across, v out over the river from the islet's shore.
// The village the player builds joins on to the deck (shared/kampong.ts).

/** Out in the river below the bridge, across from Kg Setia: the only thing here that is not where it is in life. */
export const ISLET = ISLANDS[1];
/** `v` runs along +x in the world, `u` along -z. */
export const HOME = { x: ISLET.x + 32, z: ISLET.z, yaw: Math.PI / 2 };
const [S, C] = [Math.sin(HOME.yaw), Math.cos(HOME.yaw)];
export const toWorld = (u: number, v: number): [number, number] => [HOME.x + u * C + v * S, HOME.z - u * S + v * C];
export const toHome = (x: number, z: number): [number, number] => [(x - HOME.x) * C - (z - HOME.z) * S, (x - HOME.x) * S + (z - HOME.z) * C];

/** Height of an islet's ground at `k` of its radius: drawn by client/landmarks.ts, walked on here. */
export const ISLET_PROFILE: [k: number, y: number][] = [[0, 0.95], [0.25, 0.92], [0.5, 0.8], [0.7, 0.64], [0.86, 0.45], [0.95, 0.18], [1, -0.1]];
export function isletY(k: number): number {
  const i = Math.max(1, ISLET_PROFILE.findIndex(([r]) => r >= k));
  const [[a, y0], [b, y1]] = [ISLET_PROFILE[i - 1], ISLET_PROFILE[i]];
  return y0 + ((y1 - y0) * (Math.min(1, k) - a)) / (b - a);
}
/** The islet's middle, in home axes, and its radius. */
export const YARD = { v: ISLET.x - HOME.x, r: ISLET.r };

/** A floor, rising or falling evenly from v0 to v1. */
export interface Floor { u0: number; u1: number; v0: number; v1: number; y0: number; y1: number }
const JETTY_Y = 1;
export const FLOORS = {
  gangway: { u0: -1.1, u1: 1.1, v0: -2.6, v1: 4, y0: isletY((-2.6 - YARD.v) / YARD.r) + 0.08, y1: DECK_Y },
  deck: { u0: -11, u1: 7, v0: 4, v1: 16, y0: DECK_Y, y1: DECK_Y },
  steps: { u0: -1.2, u1: 1.2, v0: 16, v1: 18.6, y0: DECK_Y, y1: JETTY_Y },
  jetty: { u0: -1.2, u1: 1.2, v0: 18.6, v1: 41.4, y0: JETTY_Y, y1: JETTY_Y },
  head: { u0: -2.8, u1: 2.8, v0: 41.4, v1: 44.9, y0: JETTY_Y, y1: JETTY_Y },
} satisfies Record<string, Floor>;

/** The house: walls between two corners, with doors to walk through and windows to look out of,
 * each `at` metres from the first corner to its middle. */
export interface HouseWall { a: [number, number]; b: [number, number]; doors?: [at: number, wide: number][]; windows?: [at: number, wide: number][]; inside?: boolean }
export const HOUSE = { u: 5, v0: 6, v1: 12.6, eaves: 2.7, ridge: 5 };
export const HOUSE_WALLS: HouseWall[] = [
  { a: [-5, 12.6], b: [5, 12.6], doors: [[5, 1.4]], windows: [[2.2, 1.8], [8.1, 1.7]] },
  { a: [-5, 6], b: [5, 6], doors: [[5, 1.3]], windows: [[2, 1.5], [8.1, 1.5]] },
  { a: [-5, 10.2], b: [-5, 12.6], windows: [[1.2, 1.1]] },
  { a: [5, 6], b: [5, 12.6], windows: [[3.3, 1.8]] },
  { a: [1.7, 6], b: [1.7, 12.6], doors: [[3.3, 1.2]], inside: true },
  // The kitchen wing: through from the living room, and out to the back of the deck.
  { a: [-5, 6], b: [-5, 10.2], doors: [[2.2, 1.4]], inside: true },
  { a: [-9.4, 10.2], b: [-5, 10.2], windows: [[2.1, 1.8]] },
  { a: [-9.4, 6], b: [-5, 6], doors: [[3.3, 1.1]] },
  { a: [-9.4, 6], b: [-9.4, 10.2], windows: [[2.6, 1.4]] },
];
/** That wing, u0 to the house's side, under a lower roof of its own. */
export const WING = { u0: -9.4, v0: 6, v1: 10.2, ridge: 4 };

/** What stands in the way indoors and on the deck: middle and size. Keys are what client/home.ts draws there. */
export const FURNITURE = {
  bed: { u: 3.95, v: 11, w: 1.7, d: 2.3 },
  wardrobe: { u: 4.6, v: 6.7, w: 0.6, d: 1.1 },
  kitchen: { u: -9, v: 7.8, w: 0.7, d: 2.6 },
  fridge: { u: -8.98, v: 9.65, w: 0.7, d: 0.72 },
  table: { u: -7, v: 8.6, w: 1.3, d: 0.9 },
  desk: { u: -3.1, v: 6.42, w: 1.7, d: 0.6 },
  coffee: { u: -2.85, v: 10.95, w: 0.6, d: 1.15 },
  plant: { u: -4.55, v: 9.55, w: 0.42, d: 0.42 },
  bedside: { u: 2.8, v: 11.95, w: 0.42, d: 0.42 },
  dresser: { u: 3.1, v: 6.38, w: 1.15, d: 0.46 },
  parasol: { u: -8.4, v: 13.2, w: 1.15, d: 1.15 },
  crates: { u: -10.2, v: 15.1, w: 1.1, d: 1.1 },
  sofa: { u: -4.45, v: 11, w: 0.85, d: 2 },
  shelf: { u: 1.35, v: 11.3, w: 0.45, d: 1.7 },
  cabinet: { u: 1.44, v: 7.35, w: 0.42, d: 1.96 },
  bench: { u: -5.6, v: 14.6, w: 0.6, d: 2 },
  pots: { u: 6.3, v: 14.9, w: 0.8, d: 1.8 },
} satisfies Record<string, { u: number; v: number; w: number; d: number }>;

/** The display cabinet: rows of niches, open towards the room (-u), and where a thing stands in the i-th. */
export const CABINET = { rows: 3, cols: 4, foot: 0.3, tall: 0.56 };
export function niche(i: number): { u: number; y: number; v: number } {
  const { u, v, d } = FURNITURE.cabinet;
  const [row, col] = [CABINET.rows - 1 - Math.floor(i / CABINET.cols), i % CABINET.cols];
  return { u: u - 0.02, y: DECK_Y + CABINET.foot + row * CABINET.tall + 0.03, v: v - d / 2 + ((col + 0.5) * d) / CABINET.cols };
}

/** Trees of the islet, round a clearing with a path to the house. */
export interface HomeTree { u: number; v: number; s: number; r: number; kind: 'palm' | 'mangrove' }
export const HOME_TREES: HomeTree[] = Array.from({ length: 84 }, (_, k): HomeTree => {
  const a = k * 2.399963;
  const d = 22 + 9.4 * Math.sqrt((k + 0.5) / 84);
  return { u: Math.cos(a) * d, v: YARD.v + Math.sin(a) * d, s: 0.75 + 0.5 * ((k * 0.618) % 1), r: a * 1.7, kind: d < 27.5 ? 'palm' : 'mangrove' };
}).filter((t) => !(Math.abs(t.u) < 5 && t.v > YARD.v) && (t.kind === 'mangrove' || Math.floor(t.r) % 2 === 0));
/** The coconut palms on the grass, which can be climbed (shared/climb.ts): `h` metres tall, leaning `lean` metres at the top the way `r` points.
 * The third is the lookout: most of Kampong Ayer lies below whoever sits on it. */
export interface Coconut { u: number; v: number; h: number; lean: number; r: number }
export const COCONUTS: Coconut[] = [[-10, -27, 6.4, 0.9], [11, -23, 5.6, 0.7], [-13, -41, 26, 2.2], [3, -47, 6, 0.5], [14, -39, 6.8, 1], [-4, -37, 5.8, 0.8]].map(([u, v, h, lean], i) => ({ u, v, h, lean, r: i * 1.3 }));
/** The fire in the middle of the clearing, the logs round it, and the kitchen garden. */
export const FIRE = { u: 0, v: -19, r: 0.8 };
export const LOGS = [0.7, 2.4, 4.3].map((a) => ({ u: FIRE.u + Math.cos(a) * 2.6, v: FIRE.v + Math.sin(a) * 2.6, turn: a }));
export const GARDEN = { u: -5.4, v: -14.6, w: 3.6, d: 2.6 };
/** The cage for the chickens she catches (shared/chickens.ts), its door towards the house. */
export const COOP = { u: 7, v: -31, w: 3.6, d: 2.4 };

// --- walking ------------------------------------------------------------------------------

export interface Walker { u: number; v: number; y: number }
/** Half a person's width, and the highest step they take without a ladder, metres. */
const [WIDE, STEP_UP] = [0.27, 0.42];

/** The walkway from the deck to the player's own village: across from u0, between v0 and v1, and as far as `stub` while there is none. */
export const STREET = { u0: 6.6, v0: 10.6, v1: 13.4, stub: 14 };
/** What of it stands now (`settleIn` in shared/kampong.ts). */
export const GROWN: { end: number; places: Place[] } = { end: STREET.stub, places: [] };

/** The ground under (u, v), or null over the water. */
export function groundAt(u: number, v: number): number | null {
  for (const f of Object.values(FLOORS)) {
    if (u >= f.u0 && u <= f.u1 && v >= f.v0 && v <= f.v1) return f.y0 + ((f.y1 - f.y0) * (v - f.v0)) / (f.v1 - f.v0);
  }
  if (u >= STREET.u0 && u < GROWN.end - 0.25 && v > STREET.v0 + (u > FLOORS.deck.u1 ? 0.25 : 0) && v < STREET.v1 - (u > FLOORS.deck.u1 ? 0.25 : 0)) return DECK_Y;
  if (u > STREET.stub && GROWN.places.length && onPlace(...toWorld(u, v), 0.25, GROWN.places)) return DECK_Y;
  const k = Math.hypot(u, v - YARD.v) / YARD.r;
  return k < 0.95 ? isletY(k) : null;
}

/** The solid parts of a wall: what is left between its doors. */
export function solidParts({ a, b, doors = [] }: HouseWall): [number, number][] {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const cuts = doors.flatMap(([at, w]) => [at - w / 2, at + w / 2]).sort((p, q) => p - q);
  const ends = [0, ...cuts, long];
  return ends.flatMap((from, i): [number, number][] => (i % 2 || ends[i + 1] - from < 0.01 ? [] : [[from, ends[i + 1]]]));
}

/** Each wall as a line with its solid stretches, worked out once: `blocked` is asked hundreds of times a frame. */
const SOLID_WALLS = HOUSE_WALLS.map((w) => {
  const long = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  return { a: w.a, du: (w.b[0] - w.a[0]) / long, dv: (w.b[1] - w.a[1]) / long, parts: solidParts(w) };
});
const STANDING = Object.values(FURNITURE);
/** Whether something other than the ground stops a person, or a thing `wide` metres across its half, standing at (u, v). */
export function blocked(u: number, v: number, wide = WIDE): boolean {
  const inBox = (u: number, v: number, o: { u: number; v: number; w: number; d: number }) => Math.abs(u - o.u) < o.w / 2 + wide && Math.abs(v - o.v) < o.d / 2 + wide;
  const inRound = (u: number, v: number, o: { u: number; v: number }, r: number) => Math.hypot(u - o.u, v - o.v) < r + wide;
  if (STANDING.some((o) => inBox(u, v, o)) || inBox(u, v, GARDEN) || inBox(u, v, COOP)) return true;
  if (inRound(u, v, FIRE, FIRE.r) || LOGS.some((l) => inRound(u, v, l, 0.55))) return true;
  if (HOME_TREES.some((t) => inRound(u, v, t, (t.kind === 'palm' ? 0.2 : 0.9) * t.s)) || COCONUTS.some((t) => inRound(u, v, t, 0.17))) return true;
  if (u > STREET.stub && GROWN.places.length && placeBlocked(...toWorld(u, v), wide, GROWN.places)) return true;
  return SOLID_WALLS.some(({ a, du, dv, parts }) => {
    const along = (u - a[0]) * du + (v - a[1]) * dv;
    return parts.some(([from, to]) => {
      const t = Math.max(from, Math.min(to, along));
      return Math.hypot(u - a[0] - du * t, v - a[1] - dv * t) < wide + 0.08;
    });
  });
}

/** Furniture with room on top of it, metres above the floor. */
const TOPS: Partial<Record<keyof typeof FURNITURE, number>> = { table: 0.755, kitchen: 0.92, bench: 0.47, desk: 0.765, coffee: 0.425, bedside: 0.525, parasol: 0.745 };
/** How high a thing put down at (u, v) stands, or null if there is no room for it there. */
export function restAt(u: number, v: number): number | null {
  for (const [k, top] of Object.entries(TOPS)) {
    const o = FURNITURE[k as keyof typeof FURNITURE];
    if (Math.abs(u - o.u) < o.w / 2 && Math.abs(v - o.v) < o.d / 2) return DECK_Y + top;
  }
  return blocked(u, v, 0.12) ? null : groundAt(u, v);
}

/** Somewhere to walk: the ground, or null where there is none, and what is in the way of someone at height `y`. */
export interface Land { groundAt(u: number, v: number): number | null; blocked(u: number, v: number, y: number): boolean }
const HERE: Land = { groundAt, blocked: (u, v) => blocked(u, v) };

/** Take a step, sliding along whatever is in the way. Returns the metres covered. */
export function walk(w: Walker, du: number, dv: number, land = HERE): number {
  for (const [a, b] of [[du, dv], [du, 0], [0, dv]]) {
    if (!a && !b) continue;
    const y = land.groundAt(w.u + a, w.v + b);
    if (y === null || Math.abs(y - w.y) > STEP_UP || land.blocked(w.u + a, w.v + b, y)) continue;
    w.u += a;
    w.v += b;
    w.y = y;
    return Math.hypot(a, b);
  }
  return 0;
}

/** Whether a float thrown to (x, z), in the world, comes down in the river: not on the city, an islet, the rock or this jetty. */
export function wet(x: number, z: number): boolean {
  if (!onRiver(x, z)) return false;
  if (Math.hypot(x - JONG_BATU.x, z - JONG_BATU.z) < 10) return false;
  return !ISLANDS.some((i) => Math.hypot(i.x - x, i.z - z) < i.r) && groundAt(...toHome(x, z)) === null;
}

/** Under the roof, porch included, where a camera behind one's back would be outside the wall. */
export const indoors = (u: number, v: number): boolean => v > HOUSE.v0 - 0.7 && ((Math.abs(u) < HOUSE.u + 0.7 && v < 15.5) || (u > WING.u0 - 0.7 && u < 0 && v < WING.v1 + 0.7));

// --- the boats ----------------------------------------------------------------------------

export interface Berth { x: number; z: number; yaw: number }
/** Every kind of boat has a place of her own, four a side and three at the end, bow to the jetty. */
const SLOTS: HullKey[] = ['plank', 'speed', 'temuai', 'tourist', 'racer', 'regatta', 'ferry', 'barge'];
/** At the jetty's head: two small, and one whose wings need the room. Which side, and how far out. */
const AT_HEAD: Partial<Record<HullKey, { side: number; v: number }>> = { jetski: { side: 1, v: 44.1 }, hoverboard: { side: 1, v: 42.2 }, seaplane: { side: -1, v: 43.2 } };
const slotOf = (key: HullKey) => {
  const head = AT_HEAD[key];
  if (head) return head;
  const i = SLOTS.indexOf(key);
  return { side: i % 2 ? 1 : -1, v: 21.6 + Math.floor(i / 2) * 5.4 };
};
export function homeBerth(key: HullKey): Berth {
  const { side, v } = slotOf(key);
  const [x, z] = toWorld(side * ((AT_HEAD[key] ? FLOORS.head : FLOORS.jetty).u1 + 0.6 + 4 * HULLS[key].shape.length), v);
  const [bx, bz] = toWorld(0, v);
  return { x, z, yaw: Math.atan2(bx - x, bz - z) };
}
/** Where one stands on the jetty to step into her. */
export function boardingSpot(key: HullKey): Walker {
  const { side, v } = slotOf(key);
  return { u: side * (AT_HEAD[key] ? 2.3 : 0.7), v, y: JETTY_Y };
}

/** Metres from the jetty at which, nearly stopped, one can moor. */
const MOOR = 17;
export function atHome(x: number, z: number, speed: number): boolean {
  const [u, v] = toHome(x, z);
  return speed < 1.5 && Math.abs(u) < MOOR && v > 15 && v < FLOORS.head.v1 + 11;
}
/** Off the end of the jetty: where the guide leads, and where a boat setting out is put. */
export const HOME_GATE = ((): Berth => {
  const [x, z] = toWorld(0, FLOORS.head.v1 + 13);
  return { x, z, yaw: HOME.yaw };
})();

/** Where a new player's boat lies: beside the house, with open water all the way to the stairs
 * where their first fare waits (tests/home.test.ts holds that). */
export const FIRST_START = { x: HOME.x + 12, z: HOME.z + 30, stairs: "Kg Setia 'A'" };

/** What a hull bumps: round the deck, and along the jetty. */
export function homeWalls(): Wall[] {
  const wall = (u1: number, v1: number, u2: number, v2: number, r: number): Wall => {
    const [[x1, z1], [x2, z2]] = [toWorld(u1, v1), toWorld(u2, v2)];
    return { x1, z1, x2, z2, r };
  };
  const { deck: d, jetty: j, head: h } = FLOORS;
  return [
    wall(d.u0, d.v0 - 3, d.u0, d.v1, 0.3), wall(d.u1, d.v0 - 3, d.u1, d.v1, 0.3), wall(d.u0, d.v1, d.u1, d.v1, 0.3),
    wall(0, d.v1, 0, h.v1 - 1.2, j.u1),
    wall(h.u0 + 0.8, h.v0 + 1.2, h.u1 - 0.8, h.v0 + 1.2, 1.2), wall(h.u0 + 0.8, h.v1 - 1.2, h.u1 - 0.8, h.v1 - 1.2, 1.2),
  ];
}
