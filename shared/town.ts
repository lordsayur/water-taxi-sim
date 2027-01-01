import { CAR, CITY_DOCKS, CRESCENT, GLOBES, HUB, MERCU, MOSQUE, OFFICES, PARK_TREES, PLAY, RIVER_STEPS, SHOPS, SHOP_X, SPANS, STALLS, TENTS, UMBRELLAS, URNS, YAYASAN, cityPalms, onCrescent, spanEnds, spanX, spanY, worldCollision } from './city';
import { STAIR_HALF } from './docks';
import { BENGKEL, SERVICES, onWorkshopWalk } from './harbour';
import { GROWN, HOME, HOUSE, toWorld, type Land, type Walker } from './home';
import { BILLBOARDS, QUAY, boardPosts, upCanal } from './islands';
import { PLACES, PLANS, fromPlace, onPlace, placeBlocked, type Place } from './places';
import { DECK_Y } from './prefabs';
import { VILLAGE_MANIFEST, WALKWAYS, archLift, footprint, inFootprint, type Footprint } from './villageManifest';

// On foot away from home (shared/home.ts): the water villages' walkways, the city, and the stairs
// down to a boat at each. Walked in the world's own axes, so a Walker's u is x and its v is z.
// ponytail: walkways end at each house's landing, and buildings are plain boxes with nobody let
// in; upgrade path is measuring verandah floors into client/models.manifest.json.

const EDGE = 0.25; // from the rail
const SEAM = 0.35; // over the joints between pieces

/** Walkway pieces, by the squares they touch: there are 800 of them and one asks every frame. */
const TILE = 16;
const tiles = new Map<string, Footprint[]>();
for (const { model, x, z, yaw } of VILLAGE_MANIFEST.instances) {
  if (!WALKWAYS.has(model)) continue;
  const f = footprint(model, x, z, yaw);
  f.hx -= EDGE;
  if (model === 'tambing') { // the deck only: its steps are a flight of their own, below
    const [back, front] = [f.hz + SEAM, 1.3];
    f.x -= (f.sin * (back - front)) / 2;
    f.z -= (f.cos * (back - front)) / 2;
    f.hz = (back + front) / 2;
  } else f.hz += SEAM;
  const r = Math.hypot(f.hx, f.hz);
  for (let i = Math.floor((f.x - r) / TILE); i <= Math.floor((f.x + r) / TILE); i++) {
    for (let j = Math.floor((f.z - r) / TILE); j <= Math.floor((f.z + r) / TILE); j++) tiles.set(`${i},${j}`, [...(tiles.get(`${i},${j}`) ?? []), f]);
  }
}

/** Every landing's steps, in the order of worldDocks(): top, foot, and half the width. */
const FIRST_CITY = VILLAGE_MANIFEST.docks.length;
const FLIGHTS = worldCollision().stairs.map((s, i) => s && { ...s, half: (CITY_DOCKS[i - FIRST_CITY]?.half ?? STAIR_HALF) - 0.2 });
/** As far down as one keeps one's feet dry, of the whole flight. */
const DRY = 0.86;

/** The jetty decks, which reach out from the land. */
const JETTIES = CITY_DOCKS.map((d) => ({ x: d.pos[0], z: d.pos[2], sin: Math.sin(d.yaw), cos: Math.cos(d.yaw), half: d.half ?? (d.yaw ? 2.8 : 1.8), out: d.half ? QUAY.x - d.pos[0] : 1.3 }));

/** The ground at (x, z), or null over the water. */
export function townGround(x: number, z: number): number | null {
  for (const f of FLIGHTS) {
    if (!f) continue;
    const [dx, dz] = [f.lo[0] - f.hi[0], f.lo[1] - f.hi[1]];
    const long = Math.hypot(dx, dz);
    const t = ((x - f.hi[0]) * dx + (z - f.hi[1]) * dz) / long ** 2;
    if (t >= 0 && t <= DRY && Math.abs((x - f.hi[0]) * dz - (z - f.hi[1]) * dx) / long < f.half) return f.hiY * (1 - t);
  }
  if (x > QUAY.x + 14) {
    return tiles.get(`${Math.floor(x / TILE)},${Math.floor(z / TILE)}`)?.some((f) => inFootprint(f, x, z)) ? DECK_Y + archLift(x, z) : onWorkshopWalk(x, z, EDGE) || onPlace(x, z, EDGE) ? DECK_Y : null;
  }
  let railed = false; // at the edge of one deck, unless the next one carries on from it
  for (const b of SPANS) {
    const [z0, z1] = spanEnds(b);
    const out = Math.abs(x - spanX(b, z));
    if (out >= b.w / 2 || z <= z0 || z >= z1) continue;
    if (out < b.w / 2 - EDGE || !upCanal(x, z, -1)) return spanY(b, z);
    railed = true;
  }
  if (onCrescent(x, z, EDGE)) return spanY(SPANS[2], CRESCENT.z);
  if (railed) return null;
  if (x < QUAY.x - 0.75 && x > QUAY.back + 20 && z > QUAY.z0 + 2 && z < QUAY.z1 - 2 && !upCanal(x, z, -0.4)) return DECK_Y;
  return JETTIES.some((j) => {
    const [dx, dz] = [x - j.x, z - j.z];
    const out = dx * j.sin + dz * j.cos;
    return out > -13 && out <= j.out && Math.abs(dx * j.cos - dz * j.sin) < j.half;
  }) ? DECK_Y : null;
}

/** What one cannot walk through: middle, size, and how high it stands. */
interface Box { x: number; z: number; w: number; d: number; h: number }
const box = (x: number, z: number, w: number, d: number, h = 9): Box => ({ x, z, w, d, h });
const sides = [-1, 1];
const BOXES: Box[] = [
  ...OFFICES.map(([x, z, w, d]) => box(x, z, w, d)),
  ...SHOPS.map((z) => box(SHOP_X - 6, z, 12, 19)),
  ...sides.flatMap((s) => {
    const { x0, x1, z, gap, wing } = YAYASAN;
    const zc = z + s * (gap + wing / 2);
    return [box(x0 - 14.5, zc, 26, wing - 2), box(x1 + 15, zc, 29, wing), box((x0 + x1) / 2, zc, 12, 9),
      ...URNS.filter(({ i }) => i % 2).map(({ x }) => box(x - 5, z + s * 9.4, 2.6, 2.2)),
      ...[-4.4, -6.2].map((p) => box(QUAY.x + p, z + s * 10.5, 0.5, 5.4, 0.5)),
      ...CITY_DOCKS.filter((d) => d.yaw && !d.half).map((d) => box(d.pos[0] - 2.6, d.pos[2] + s * 2.2, 3.6, 0.5, 0.5))];
  }),
  box(HUB.x, HUB.z, HUB.w * 2, HUB.l * 2),
  box(HUB.x, HUB.z + HUB.l, HUB.round * 1.5, HUB.round * 1.7),
  box(HUB.x + (HUB.hall.out - HUB.hall.back) / 2, HUB.z, HUB.w * 2 + HUB.hall.out + HUB.hall.back, HUB.hall.l * 2),
  box(TENTS.x, TENTS.z, TENTS.w, TENTS.d, 4),
  box(PLAY.x, PLAY.z, 2.4, 2.4, 3),
  box(CAR.x, CAR.z, CAR.w, CAR.d, 1.5),
  box(-306.9, -14, 0.9, 18, 2.5), // the city's name in letters
  ...STALLS.map(({ x, z }) => box(x, z, 3, 1.5, 1.2)),
  ...UMBRELLAS.map(({ x, z }) => box(x, z, 2.4, 1.2, 1)),
  box(MOSQUE.x, MOSQUE.z, 74, 60),
  box(MOSQUE.x + 43, MOSQUE.z - 4, 22, 44),
];
const ROUNDS = [
  ...cityPalms().map(({ x, z }) => ({ x, z, r: 0.2 })),
  ...BILLBOARDS.filter((b) => b.land).flatMap(boardPosts),
  ...URNS.flatMap(({ x }) => sides.map((s) => ({ x, z: YAYASAN.z + s * 8, r: 0.95 }))),
  { x: MERCU.x, z: MERCU.z, r: MERCU.r },
  { x: CRESCENT.x, z: CRESCENT.z, r: 1.5 },
  ...GLOBES.map(({ x, z }) => ({ x, z, r: 0.6 })),
  ...PARK_TREES.map(({ x, z }) => ({ x, z, r: 0.25 })),
];
const WIDE = 0.27;

export const TOWN: Land = {
  groundAt: townGround,
  blocked: (x, z, y) => (x > QUAY.x + 14 ? placeBlocked(x, z, WIDE)
    : BOXES.some((b) => y < DECK_Y + b.h && Math.abs(x - b.x) < b.w / 2 + WIDE && Math.abs(z - b.z) < b.d / 2 + WIDE)
      || ROUNDS.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + WIDE)),
};

/** The way ashore from a boat at dock `i`, `side` metres along its steps (alongStair). */
export interface Landing { hi: [number, number]; lo: [number, number]; /** Just inland of the steps, and the way in. */ start: Walker; yaw: number }
export function landingAt(i: number, side = 0): Landing | null {
  const f = FLIGHTS[i];
  if (!f) return null;
  const long = Math.hypot(f.lo[0] - f.hi[0], f.lo[1] - f.hi[1]);
  const [ox, oz] = [(f.lo[0] - f.hi[0]) / long, (f.lo[1] - f.hi[1]) / long];
  const shift = ([x, z]: [number, number]): [number, number] => [x + oz * side, z - ox * side];
  const [hi, lo] = [shift(f.hi), shift(f.lo)];
  return { hi, lo, start: { u: hi[0] - ox * 2.2, v: hi[1] - oz * 2.2, y: DECK_Y }, yaw: Math.atan2(-ox, -oz) };
}
/** Whether someone on foot is by those steps, close enough to get back aboard. */
export function atLanding({ hi, lo }: Landing, w: Walker): boolean {
  const [dx, dz] = [lo[0] - hi[0], lo[1] - hi[1]];
  const t = Math.max(0, Math.min(1, ((w.u - hi[0]) * dx + (w.v - hi[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(w.u - hi[0] - dx * t, w.v - hi[1] - dz * t) < 1.6;
}

/** The walls of places, as footprints. */
const solidsOf = (places: Place[]): Footprint[] => places.flatMap((p) => PLANS[p.kind].solids.map(([x0, x1, z0, z1]): Footprint => {
  const [x, z] = fromPlace(p, (x0 + x1) / 2, (z0 + z1) / 2);
  return { x, z, cos: Math.cos(p.yaw), sin: Math.sin(p.yaw), hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 };
}));
/** The player's own house and whatever stands in their village. */
export function homeHouses(): Footprint[] {
  const [x, z] = toWorld(0, (HOUSE.v0 + HOUSE.v1) / 2);
  return [{ x, z, cos: Math.cos(HOME.yaw), sin: Math.sin(HOME.yaw), hx: HOUSE.u, hz: (HOUSE.v1 - HOUSE.v0) / 2 }, ...solidsOf(GROWN.places)];
}
/** Houses without their verandahs, which a view passes through. */
const HOUSES = [
  ...VILLAGE_MANIFEST.buildings.map((b) => footprint(b.name, b.x, b.z, b.yaw, -1.1)),
  ...SERVICES.filter((s) => s.house).map(({ x, z }): Footprint => ({ x, z, cos: 1, sin: 0, hx: BENGKEL.x, hz: BENGKEL.z })),
  ...solidsOf(PLACES),
  ...BOXES.filter((b) => b.h > 5).map((b): Footprint => ({ x: b.x, z: b.z, cos: 1, sin: 0, hx: b.w / 2, hz: b.d / 2 })),
].filter((f) => f.hx > 0 && f.hz > 0);
/** How far back from (x, z), up to `far`, a view along `yaw` can stand before it is inside a house. */
export function viewRoom(x: number, z: number, yaw: number, far: number, houses = HOUSES): number {
  const close = houses.filter((f) => Math.hypot(f.x - x, f.z - z) < far + f.hx + f.hz);
  for (let d = 0.6; d < far; d += 0.3) if (close.some((f) => inFootprint(f, x - Math.sin(yaw) * d, z - Math.cos(yaw) * d, 0.3))) return Math.max(1.5, d - 0.3);
  return far;
}
