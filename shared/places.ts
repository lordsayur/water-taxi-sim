import type { Wall } from './boat';
import { BERTH_Z, type Dock } from './docks';

// Where visitors go: places to eat and to stay at the open ends of the villages' walkways, and resorts on stilts before
// the mangroves with a jetty of their own. Tourists ask to be taken there and back (shared/game.ts), and one can walk
// round them (shared/town.ts). client/places.ts draws them from the same plans.

export type PlaceKind = 'restaurant' | 'homestay' | 'resort';
/** And what else a player may put up in their own village (shared/kampong.ts). */
export type BuildKind = PlaceKind | 'house' | 'shop' | 'mosque';
export interface Place<K extends BuildKind = BuildKind> {
  kind: K;
  name: string;
  /** Where its own axes start, and which way +z goes from there: the open end of the walkway it is joined to, and away
   * from the village; or the middle of a resort's jetty, and out over the river. */
  x: number;
  z: number;
  yaw: number;
  /** The village landing its guests use; a resort's own is named after it. */
  stairs?: string;
}
export const PLACES: Place<PlaceKind>[] = [
  { kind: 'restaurant', name: 'Warung Ambuyat', x: -58.02, z: 38, yaw: Math.PI / 2, stairs: 'Kg Pekan Lama' },
  { kind: 'restaurant', name: 'Selera Ayer', x: -90, z: 221.99, yaw: 0.3665, stairs: 'Kg Pandai Besi' },
  { kind: 'restaurant', name: 'Kopi Senja', x: -221.4, z: 348.12, yaw: -2.1991, stairs: 'Kg Pg Bendahara Lama' },
  { kind: 'homestay', name: 'Homestay Nini Bulan', x: -85.07, z: 377.95, yaw: 0.9425, stairs: 'Kg Pg Tajuddin Hitam' },
  { kind: 'homestay', name: 'Homestay Pelangi', x: 550.02, z: -252.03, yaw: -0.733, stairs: "Kg Setia 'B'" },
  { kind: 'homestay', name: 'Homestay Tepi Bakau', x: 592.03, z: -712, yaw: -Math.PI / 2, stairs: "Kg Bolkiah 'B' Hilir" },
  { kind: 'resort', name: 'Paya Bakau Resort', x: 527.6, z: -720.4, yaw: Math.atan2(-0.378, 0.926) },
  { kind: 'resort', name: 'Jong Batu Mangrove Resort', x: 294.6, z: 552.9, yaw: Math.atan2(-0.743, 0.669) },
];

/** What a kind of place is to its guests: its sign, and times the usual fare they pay to get there. */
export const KINDS: Record<PlaceKind, { icon: string; pay: number }> = {
  restaurant: { icon: '🍽️', pay: 1.2 },
  homestay: { icon: '🏡', pay: 1.35 },
  resort: { icon: '🌴', pay: 1.6 },
};

/** x0, x1, z0, z1 in the place's own axes, metres. */
export type Rect = [number, number, number, number];
type Pt = [number, number];
/** Middles of a resort's huts, across. */
export const HUTS = [-24, -13, 13, 24];
interface Plan {
  /** Floors, each overlapping the next. */
  decks: Rect[];
  /** Walls one cannot walk through. */
  solids: Rect[];
  /** Tables, half as wide as TABLE. */
  tables: Pt[];
  /** From inside each door to where the way to the boats begins. */
  ways: Pt[][];
}
export const TABLE = 1.1;
const way: Pt[] = [[0, 4.6], [0, 0]];
export const PLANS: Record<BuildKind, Plan> = {
  house: { decks: [[-1.3, 1.3, -0.6, 4.6], [-6, 6, 4, 15]], solids: [[-4.4, 4.4, 6, 12]], tables: [], ways: [[[0, 6.4], ...way]] },
  shop: { decks: [[-1.3, 1.3, -0.6, 4.6], [-6.5, 6.5, 4, 14]], solids: [[-5.2, 5.2, 7, 13]], tables: [], ways: [[[0, 7.4], ...way]] },
  mosque: { decks: [[-1.3, 1.3, -0.6, 4.6], [-8, 8, 4, 19]], solids: [[-5.4, 5.4, 7, 17.4], [5.9, 7.5, 5, 6.6]], tables: [], ways: [[[0, 7.4], ...way]] },
  restaurant: {
    decks: [[-1.3, 1.3, -0.6, 4.6], [-8, 8, 4, 19]],
    solids: [[-7.2, -2, 5, 9.4]],
    tables: [[4.6, 7], [4.6, 11.2], [-4.6, 12], [-5, 16.7], [0, 16.9], [5, 16.7]],
    ways: [[[1.4, 9], [0, 7], ...way]],
  },
  homestay: {
    decks: [[-1.3, 1.3, -0.6, 4.6], [-8, 8, 4, 19]],
    solids: [[-5.8, 5.8, 6.2, 14.2]],
    tables: [[-4.4, 16.8]],
    ways: [[[0, 6.6], ...way]],
  },
  resort: {
    decks: [[-3, 3, -9, 1.55], [-1.4, 1.4, -13, -8.4], [-28, 28, -14.4, -11.8], [-8, 8, -27, -13.8], ...HUTS.map((x): Rect => [x - 4, x + 4, -12.4, -2.4])],
    solids: [...HUTS.map((x): Rect => [x - 2.9, x + 2.9, -10.4, -5]), [-2.6, 2.6, -26, -24.4]],
    tables: [[-5, -17], [5, -17], [-5, -21.6], [5, -21.6]],
    ways: [[[0, -20], [0, -1]], ...HUTS.map((x): Pt[] => [[x, -10], [x, -13.1], [0, -13.1], [0, -1]])],
  },
};

export const toPlace = (p: Place, x: number, z: number): Pt => {
  const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  return [(x - p.x) * c - (z - p.z) * s, (x - p.x) * s + (z - p.z) * c];
};
export const fromPlace = (p: Place, u: number, v: number): Pt => {
  const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  return [p.x + u * c + v * s, p.z - u * s + v * c];
};
const REACH = 42;
const within = (x: number, z: number, places: Place[], test: (plan: Plan, u: number, v: number) => boolean): boolean =>
  places.some((p) => Math.abs(x - p.x) < REACH && Math.abs(z - p.z) < REACH && test(PLANS[p.kind], ...toPlace(p, x, z)));
const inRect = ([x0, x1, z0, z1]: Rect, u: number, v: number, grow: number): boolean => u > x0 - grow && u < x1 + grow && v > z0 - grow && v < z1 + grow;
/** Whether (x, z) is on one of their floors, `edge` metres from its rail. */
export const onPlace = (x: number, z: number, edge: number, places: Place[] = PLACES): boolean => within(x, z, places, ({ decks }, u, v) => decks.some((r) => inRect(r, u, v, -edge)));
/** Whether whoever is `wide` metres round stands in a wall or a table there. */
export const placeBlocked = (x: number, z: number, wide: number, places: Place[] = PLACES): boolean =>
  within(x, z, places, ({ solids, tables }, u, v) => solids.some((r) => inRect(r, u, v, wide)) || tables.some(([a, b]) => Math.hypot(u - a, v - b) < TABLE / 2 + wide));

/** What a hull meets: the edges of every floor. */
export const placeWalls = (places: Place[] = PLACES): Wall[] => places.flatMap((p) => PLANS[p.kind].decks.flatMap(([x0, x1, z0, z1]) => {
  const r = 0.2;
  const c = ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as Pt[]).map(([u, v]) => fromPlace(p, u + (u === x0 ? r : -r), v + (v === z0 ? r : -r)));
  return c.map(([ax, az], i): Wall => ({ x1: ax, z1: az, x2: c[(i + 1) % 4][0], z2: c[(i + 1) % 4][1], r }));
}));

/** The resorts' own landings. */
export const RESORT_DOCKS: Dock[] = PLACES.filter((p) => p.kind === 'resort').map((p) => ({ name: p.name, pos: [p.x, 0, p.z], yaw: p.yaw, size: [4, 0.5, 14], berth: [0, BERTH_Z] }));
