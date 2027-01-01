import { PLACES, PLANS, RESORT_DOCKS, fromPlace, placeWalls } from './places';
import type { Wall } from './boat';
import { STAIR_FOOT, STAIR_HALF, BERTH_Z, BOW_OVER, type Dock } from './docks';
import type { BuildingPoint, DockLayout } from './game';
import { serviceWalls } from './harbour';
import { homeWalls } from './home';
import { CANAL, CANALS, KEDAYAN, QUAY, jongWall } from './islands';
import { DECK_Y, type Collider, type WorldStair } from './prefabs';
import { villageCollision, villageDocks, villageLayouts } from './villageManifest';

// Bandar Seri Begawan's waterfront, the land side of most trips. Seen from the river, as in
// life, from left to right: the eco corridor at the mouth of the Sungai Kedayan, Yayasan with the mosque
// behind it, the Waterfront with its golden monument and museum, and Sungai Kianggeh with its Tamu. Pulled together and squared up to fit the map.
// This is the plan (jetties, walks, what a hull hits); client/city.ts draws it.

/** The river's compass here: the city faces +x, and downstream is -z. */
export const YAYASAN = { x0: -328, x1: -394, z: 110, gap: 13, wing: 20 };
export const TAMU = { x0: -330, x1: -428, z: -131, depth: 15 };
/** Shophouses across Jalan McArthur from the Waterfront: centre z of each frontage, at x = SHOP_X. */
export const SHOP_X = -353;
export const SHOPS = [-62, -38, -14, 10, 34, 58];

/** Stair top and foot from a jetty's centre, metres: the same steps as a Tambing's, so the
 * landing rules (shared/docks.ts) hold for both. */
export const STAIR = { hi: 1.24, lo: 4.03, hiY: 2.4 };
const HALF_PI = Math.PI / 2;
/** Jalan Masjid Omar Ali Saifuddien, between the river steps and Yayasan. As in life (OpenStreetMap): two
 * one-way carriageways of two lanes with a strip between them, and a zebra crossing at the steps. From
 * kerb to kerb in x, end to end in z; `link` is the short street from it to Jalan McArthur, and at the other end
 * it turns inland, `turn` wide, towards the mosque: from there on the river bank is the park's. */
export const ROAD = { x0: -310, x1: -324, median: 2, z0: 68.5, z1: 154, link: 6, turn: 7, zebra: { z: YAYASAN.z, half: 2.6 } };
/** A small blue car at the kerb by the crossing: the way to another game. */
export const CAR = { x: ROAD.x0 - 1.15, z: YAYASAN.z + 7, w: 1.75, d: 3.9 };
/** Omar Ali Saifuddien Mosque, on Yayasan's axis, and its lagoon towards the river. */
export const MOSQUE = { x: -454, z: YAYASAN.z };
/** Downtown behind the Waterfront: x, z, width, depth, height, colour. */
export const OFFICES: [number, number, number, number, number, string][] = [
  [-380, -70, 22, 22, 34, '#a9cdd0'], [-380, -34, 20, 26, 24, '#dba08c'], [-380, 2, 24, 20, 42, '#8fc0b8'], [-380, 36, 20, 24, 20, '#efd9a2'],
  [-412, -58, 24, 28, 27, '#ece7dc'], [-412, -14, 24, 24, 50, '#e8d3b4'], [-412, 28, 22, 26, 30, '#a9cf9f'], [-452, -40, 28, 30, 36, '#b3cbdc'], [-452, 14, 28, 30, 24, '#e9b9a6'],
  [-460, 180, 30, 26, 20, '#ece0c2'], [-470, -160, 30, 30, 24, '#b5d3c4'], [-336, -182, 20, 18, 12, '#efd9a2'], [-364, -184, 22, 18, 15, '#9fc3dc'],
];

// The Waterfront and the eco corridor, in the order they stand along the real river (OpenStreetMap)
// at about half the distances, and shaped after photographs on Wikimedia Commons.

/** Mercu Dirgahayu 60, the golden ٦٠ given for the Sultan's 60th birthday: middle of its pool, and the
 * reach of its lowest step. */
export const MERCU = { x: -318, z: 45, r: 8.6 };
/** The old Royal Customs House at the royal wharf, now the Brunei Energy Hub, the museum: its middle, half
 * its width and length, how far the glass hall stands out (river side, street side) and the round end's radius. */
export const HUB = { x: -323, z: -40, w: 5.5, l: 28, hall: { l: 8, out: 3.4, back: 3.4 }, round: 5.5 };
/** The cafe under two white tents beside it. */
export const TENTS = { x: -323, z: 18, w: 8, d: 13 };
/** Taman Mahkota Jubli Emas, the eco corridor, laid out after OpenStreetMap: a strip of green along the river from Yayasan to
 * the Kedayan's mouth, widening there to an almost round garden with the bridge landing on its rim. The garden's middle
 * and half-axes, and what stands in it. */
export const PARK = { x: -344, z: 196, rx: 33, rz: 34 };
const inPark = (a: number, k: number): { x: number; z: number } => ({ x: PARK.x + Math.cos(a) * PARK.rx * k, z: PARK.z + Math.sin(a) * PARK.rz * k });
/** Stone globes on white cubes, along the beds. */
export const GLOBES = Array.from({ length: 9 }, (_, i) => inPark(i * 2.4 + 0.5, 0.3 + 0.055 * i));
/** Shade trees round the oval, open towards the river and the bridge. */
export const PARK_TREES = [
  ...Array.from({ length: 26 }, (_, i) => ({ i, ...inPark(((i + 0.5) / 26) * 2 * Math.PI, 1.13) })).filter(({ x, z }) => x < -318 && z > ROAD.z1 + 4 && z < KEDAYAN.z0 - 9 && !(x > -334 && z > 208)),
  ...[0.9, 2.2, 3.5, 5.2].map((a, i) => ({ i: i + 40, ...inPark(a, 0.62) })),
];
/** The playground's floor, and the climbing frame in it. */
export const PLAY = { x: PARK.x - 17, z: PARK.z - 17, r: 6.5 };

/** The bridges: the road over the Kianggeh's mouth, the footbridge by the market, and over the Kedayan's mouth the
 * Sultan Omar Ali Saifuddien pedestrian bridge: two decks that swing apart and meet again, like an eye, with a round
 * platform in the middle of it (CRESCENT). Middle, width, headroom, ramp, and how far it swings out. */
export interface Span { over: typeof CANAL; x: number; w: number; clear: number; ramp: number; bow?: number }
export const SPANS: Span[] = [
  { over: CANAL, x: -307, w: 9, clear: 5.2, ramp: 24 },
  { over: CANAL, x: -421, w: 3, clear: 4.8, ramp: 15 },
  { over: KEDAYAN, x: -318, w: 3.8, clear: 4.8, ramp: 18, bow: 10.5 },
  { over: KEDAYAN, x: -318, w: 3.8, clear: 4.8, ramp: 18, bow: -10.5 },
];
/** The platform between them, over the middle of the river, where the golden crescent stands: its radius, and the
 * half width and reach of the short ways to it from either deck. */
export const CRESCENT = { x: -318, z: (KEDAYAN.z0 + KEDAYAN.z1) / 2, r: 5.4, way: 1.4, reach: 8.9 };
export const onCrescent = (x: number, z: number, m = 0): boolean => {
  const [dx, dz] = [x - CRESCENT.x, z - CRESCENT.z];
  return Math.hypot(dx, dz) < CRESCENT.r - m || (Math.abs(dz) < CRESCENT.way - m && Math.abs(dx) < CRESCENT.reach);
};
/** Where a bridge begins and ends, ramps and all. */
export const spanEnds = ({ over, ramp }: Span): [number, number] => [over.z0 - 1 - ramp, over.z1 + 1 + ramp];
/** Middle of its roadway at z. */
export function spanX(b: Span, z: number): number {
  const [z0, z1] = spanEnds(b);
  return b.x + (b.bow ?? 0) * (1 - ((2 * z - z0 - z1) / (z1 - z0)) ** 2);
}
/** Height of its roadway at z: a gentle arc, down a ramp at each bank. */
export function spanY({ over, clear, ramp }: Span, z: number): number {
  const [z0, z1] = [over.z0 - 1, over.z1 + 1];
  const zm = (z0 + z1) / 2;
  const out = Math.max(0, Math.abs(z - zm) - (z1 - z0) / 2);
  return DECK_Y + (clear + 0.9 - DECK_Y) * Math.max(0, 1 - out / ramp) + 0.5 * Math.max(0, 1 - ((z - zm) / (z1 - z0)) ** 2 * 4) + 0.06;
}
const offBridges = (x: number) => SPANS.every((b) => b.over !== CANAL || Math.abs(x - b.x) > b.w / 2 + 1.7);
/** Tamu Kianggeh's two halls, from x to x, and the stalls in them (`i` along the hall, `e` metres in). */
export const HALLS: [number, number][] = [[TAMU.x0, -359], [-371, TAMU.x1]];
export const STALLS = HALLS.flatMap(([a, b]) => Array.from({ length: Math.ceil((a - b - 4.1) / 4.1) }, (_, i) => ({ i, x: a - 2.6 - i * 4.1 })))
  .filter(({ x }) => offBridges(x)).flatMap(({ i, x }) => [2, 7.5, 12.6].map((e) => ({ i, e, x, z: TAMU.z - e })));
/** The older market: umbrellas and mats along both banks. */
export const UMBRELLAS = Array.from({ length: 22 }, (_, i) => ({ i, x: -334 - Math.floor(i / 2) * 9.2, z: i % 2 ? CANAL.z1 + 4 : CANAL.z0 - 3.6 })).filter(({ i, x }) => i % 2 || Math.abs(x + 365) >= 7);
/** The urns of Yayasan's court, and the huts behind every other pair. */
export const URNS = Array.from({ length: 6 }, (_, i) => ({ i, x: YAYASAN.x0 - 3 - i * 11 })).filter(({ x }) => x > YAYASAN.x1);
/** Royal and coconut palms in the gaps. */
export function cityPalms(): { x: number; y: number; z: number; s: number; r: number }[] {
  const out: { x: number; y: number; z: number; s: number; r: number }[] = [];
  const put = (x: number, z: number, s = 1) => out.push({ x, y: DECK_Y, z, s, r: (x * 7.3 + z * 3.1) % 6.28 });
  for (let z = CANAL.z1 + 12; z < QUAY.z1 - 4; z += 13) if (Math.abs(z - YAYASAN.z) > 34 && Math.abs(z - 160) > 9 && (z < HUB.z - 24 || z > HUB.z + 34) && !CITY_DOCKS.some((d) => d.yaw && Math.abs(z - d.pos[2]) < 5) && z < KEDAYAN.z0 - 4) put(-304.5, z, 0.85);
  for (let x = YAYASAN.x0 - 8; x > YAYASAN.x1 + 2; x -= 11) for (const s of [-1, 1]) put(x, YAYASAN.z + s * 7, 0.8);
  for (let z = QUAY.z0 + 8; z < CANAL.z0 - 8; z += 11) put(-306, z);
  for (let x = -330; x > -500; x -= 14) put(x, TAMU.z - TAMU.depth - 9 - ((x * 7) % 5));
  return out;
}
/** The river steps at Yayasan, after photographs: one broad flight straight off the promenade into the
 * water between two sloping walls, where the taxis lie side by side with their bows on the treads.
 * Half their width, and how far they run out from the river wall to the waterline, metres. */
export const RIVER_STEPS = { half: 17, run: 5.4 };
const jetty = (name: string, x: number, z: number, yaw: number): Dock => ({ name, pos: [x, 0, z], yaw, size: [4, 0.5, 14], berth: [0, BERTH_Z], land: true });

export const CITY_DOCKS: Dock[] = [
  { ...jetty('Yayasan', QUAY.x + RIVER_STEPS.run - STAIR_FOOT, YAYASAN.z, HALF_PI), half: RIVER_STEPS.half },
  jetty('Waterfront BSB', QUAY.x + 11, 10, HALF_PI),
  // Cut into the canal bank, so its steps stand in the canal but its deck does not.
  jetty('Tamu Kianggeh', -365, CANAL.z0 - STAIR.hi, 0),
  jetty('Dermaga Diraja', QUAY.x + 11, -33, HALF_PI),
  jetty('Taman Mahkota Jubli Emas', QUAY.x + 11, 210, HALF_PI),
  jetty('Jeti Darussalam', -396, KEDAYAN.z0 - STAIR.hi, 0),
  jetty('Jeti Residency', QUAY.x + 11, -158, HALF_PI),
];

const along = (d: Dock, t: number, side = 0): [number, number] => [d.pos[0] + Math.sin(d.yaw) * t + Math.cos(d.yaw) * side, d.pos[2] + Math.cos(d.yaw) * t - Math.sin(d.yaw) * side];
/** Top of a city landing's steps, from its centre: the river steps start at the wall itself. */
const topOf = (d: Dock): number => (d.half ? QUAY.x - d.pos[0] : STAIR.hi);

function cityLayouts(): DockLayout[] {
  const at = (centre: [number, number], ...path: [number, number][]): BuildingPoint => ({ centre, path: [centre, ...path] });
  const { x0, z, gap } = YAYASAN;
  const wings = [-1, 1].flatMap((s) => [10, 32, 54].map((d) => at([x0 - d, z + s * (gap + 2)], [x0 - d, z + s * 4], [x0, z])));
  // Over Jalan McArthur and between the museum and the tents.
  const shops = (to: number) => SHOPS.map((sz) => at([SHOP_X, sz], [-338, sz], [-338, 1], [-308, 1], [-308, to]));
  const hub = at([HUB.x + HUB.w + HUB.hall.out + 0.5, HUB.z], [-308, HUB.z]);
  const [mercu, tents] = [[-12, 0, 12].map((e) => at([MERCU.x + 8, MERCU.z + e], [-308, MERCU.z + e])), at([TENTS.x + TENTS.w, TENTS.z], [-308, TENTS.z])];
  const lawn = [0.4, 1.3, 2.4, 3.6, 5.6].map((a) => inPark(a, 0.8)).map(({ x, z: pz }): [number, number] => [x, pz]);
  const bank = KEDAYAN.z0 - 4;
  const stalls = [-338, -350, -380, -395, -412].map((x) => at([x, TAMU.z - 6], [x, TAMU.z + 3], [-365, TAMU.z + 3]));
  return [
    [...wings, at([-398, z], [x0, z])],
    [...shops(10), ...mercu, tents],
    stalls,
    [hub, hub, tents, ...shops(-33).slice(1, 4)],
    lawn.map((p) => at(p, [PARK.x + PARK.rx - 2, PARK.z], [-308, 210])),
    lawn.map((p) => at(p, [PARK.x, PARK.z + PARK.rz], [PARK.x, bank], [-396, bank])),
    [at([-325, -182], [-309, -182], [-309, -158]), at([-352, -184], [-352, -170], [-309, -170], [-309, -158])],
  ].map((buildings, i) => ({ wait: along(CITY_DOCKS[i], topOf(CITY_DOCKS[i]) - (CITY_DOCKS[i].half ? 0.8 : 0)), buildings }));
}

const stairOf = (d: Dock): WorldStair => ({ lo: along(d, STAIR.lo), hi: along(d, topOf(d)), loY: 0, hiY: STAIR.hiY });
/** A jetty's steps, for collideWalls. */
function stepsOf(d: Dock): Wall {
  const [[x1, z1], [x2, z2]] = [along(d, STAIR.lo - STAIR_HALF - BOW_OVER), along(d, STAIR.hi)];
  return { x1, z1, x2, z2, r: STAIR_HALF };
}
function cityCollision(): { colliders: Collider[]; walls: Wall[]; stairs: WorldStair[] } {
  const stairs = CITY_DOCKS.map(stairOf);
  const steps = CITY_DOCKS.flatMap((d): Wall[] => {
    if (d.half) {
      // A front as long as the steps, and a side wall at each end.
      const [out, w] = [STAIR.lo - STAIR_HALF - BOW_OVER, d.half - STAIR_HALF];
      const line = (a: [number, number], b: [number, number], r: number): Wall => ({ x1: a[0], z1: a[1], x2: b[0], z2: b[1], r });
      return [line(along(d, out, -w), along(d, out, w), STAIR_HALF), ...[-1, 1].map((s) => line(along(d, topOf(d), s * (d.half! + 0.2)), along(d, STAIR.lo - 0.6, s * (d.half! + 0.2)), 0.4))];
    }
    return [stepsOf(d)];
  });
  const bank = (x1: number, z1: number, x2: number, z2: number): Wall => ({ x1, z1, x2, z2, r: 0.5 });
  const x = QUAY.x;
  const banks = [
    ...CANALS.flatMap(({ x1: end, z0, z1 }) => [bank(x, z0, end, z0), bank(end, z0, end, z1), bank(end, z1, x, z1)]),
    bank(x, QUAY.z0, x, CANAL.z0), bank(x, CANAL.z1, x, KEDAYAN.z0), bank(x, KEDAYAN.z1, x, QUAY.z1),
  ];
  return { colliders: jettyPiles(), walls: [...steps, ...banks], stairs };
}

/** The piles a jetty over the water stands on. */
export function jettyPiles(): Collider[] {
  return CITY_DOCKS.filter((d) => d.yaw && !d.half).flatMap((d) =>
    [1, -3, -7].flatMap((t) => [-2.6, 2.6].map((side) => ({ x: d.pos[0] + t, z: d.pos[2] + side, r: 0.3 }))).filter((p) => p.x > QUAY.x + 0.5));
}

// --- the whole world: villages first, so their dock numbers never move ---------------

export const worldDocks = (): Dock[] => [...villageDocks(), ...CITY_DOCKS, ...RESORT_DOCKS];
export function worldLayouts(): DockLayout[] {
  const all = PLACES.map((p, place) => ({ p, place, ways: PLANS[p.kind].ways.map((w) => w.map(([u, v]) => fromPlace(p, u, v))) }));
  const resorts = all.filter(({ p }) => !p.stairs).map(({ p, place, ways }): DockLayout => ({ wait: fromPlace(p, 0, STAIR.hi), buildings: ways.map((path) => ({ centre: path[0], path })), place: { i: place, first: 0 } }));
  return [...villageLayouts(undefined, all.flatMap(({ p, place, ways }) => (p.stairs ? [{ stairs: p.stairs, place, way: ways[0] }] : []))), ...cityLayouts(), ...resorts];
}
export function worldCollision(): { colliders: Collider[]; walls: Wall[]; stairs: (WorldStair | null)[] } {
  const [v, c] = [villageCollision(), cityCollision()];
  const r = RESORT_DOCKS.map((d) => ({ stair: stairOf(d), wall: stepsOf(d) }));
  return { colliders: [...v.colliders, ...c.colliders], walls: [...v.walls, ...c.walls, ...serviceWalls(), ...homeWalls(), jongWall(), ...placeWalls(), ...r.map((q) => q.wall)], stairs: [...v.stairs, ...c.stairs, ...r.map((q) => q.stair)] };
}
export { DECK_Y };
