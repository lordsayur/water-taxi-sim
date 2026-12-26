import type { Wall } from './boat';
import { STAIR_FOOT, STAIR_HALF, BERTH_Z, BOW_OVER, type Dock } from './docks';
import type { BuildingPoint, DockLayout } from './game';
import { serviceWalls } from './harbour';
import { homeWalls } from './home';
import { CANAL, QUAY } from './islands';
import { DECK_Y, type Collider, type WorldStair } from './prefabs';
import { villageCollision, villageDocks, villageLayouts } from './villageManifest';

// Bandar Seri Begawan's waterfront, the land side of most trips. Seen from the river, as in
// life: Yayasan on the left with the mosque behind it, the Waterfront in the middle, and
// Sungai Kianggeh with its Tamu on the right. Pulled together and squared up to fit the map.
// This is the plan (jetties, walks, what a hull hits); client/city.ts draws it.

/** The river's compass here: the city faces +x, and downstream is -z. */
export const YAYASAN = { x0: -314, x1: -380, z: 110, gap: 13, wing: 20 };
export const TAMU = { x0: -330, x1: -428, z: -131, depth: 15 };
/** Shops and offices along the Waterfront: centre z of each frontage, at x = SHOP_X. */
export const SHOP_X = -326;
export const SHOPS = [-62, -38, -14, 34, 58];

/** Stair top and foot from a jetty's centre, metres: the same steps as a Tambing's, so the
 * landing rules (shared/docks.ts) hold for both. */
export const STAIR = { hi: 1.24, lo: 4.03, hiY: 2.4 };
const HALF_PI = Math.PI / 2;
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
];

const along = (d: Dock, t: number, side = 0): [number, number] => [d.pos[0] + Math.sin(d.yaw) * t + Math.cos(d.yaw) * side, d.pos[2] + Math.cos(d.yaw) * t - Math.sin(d.yaw) * side];
/** Top of a city landing's steps, from its centre: the river steps start at the wall itself. */
const topOf = (d: Dock): number => (d.half ? QUAY.x - d.pos[0] : STAIR.hi);

function cityLayouts(): DockLayout[] {
  const at = (centre: [number, number], ...path: [number, number][]): BuildingPoint => ({ centre, path: [centre, ...path] });
  const { x0, z, gap } = YAYASAN;
  const wings = [-1, 1].flatMap((s) => [10, 32, 54].map((d) => at([x0 - d, z + s * (gap + 2)], [x0 - d, z + s * 4], [x0, z])));
  const shops = SHOPS.map((sz) => at([SHOP_X, sz], [-308, sz], [-308, 10]));
  const stalls = [-338, -350, -380, -395, -412].map((x) => at([x, TAMU.z - 6], [x, TAMU.z + 3], [-365, TAMU.z + 3]));
  return [
    [...wings, at([-398, z], [x0, z])],
    shops,
    stalls,
  ].map((buildings, i) => ({ wait: along(CITY_DOCKS[i], topOf(CITY_DOCKS[i]) - (CITY_DOCKS[i].half ? 0.8 : 0)), buildings }));
}

function cityCollision(): { colliders: Collider[]; walls: Wall[]; stairs: WorldStair[] } {
  const stairs = CITY_DOCKS.map((d): WorldStair => ({ lo: along(d, STAIR.lo), hi: along(d, topOf(d)), loY: 0, hiY: STAIR.hiY }));
  const steps = CITY_DOCKS.flatMap((d): Wall[] => {
    if (d.half) {
      // A front as long as the steps, and a side wall at each end.
      const [out, w] = [STAIR.lo - STAIR_HALF - BOW_OVER, d.half - STAIR_HALF];
      const line = (a: [number, number], b: [number, number], r: number): Wall => ({ x1: a[0], z1: a[1], x2: b[0], z2: b[1], r });
      return [line(along(d, out, -w), along(d, out, w), STAIR_HALF), ...[-1, 1].map((s) => line(along(d, topOf(d), s * (d.half! + 0.2)), along(d, STAIR.lo - 0.6, s * (d.half! + 0.2)), 0.4))];
    }
    const [[x1, z1], [x2, z2]] = [along(d, STAIR.lo - STAIR_HALF - BOW_OVER), along(d, STAIR.hi)];
    return [{ x1, z1, x2, z2, r: STAIR_HALF }];
  });
  const bank = (x1: number, z1: number, x2: number, z2: number): Wall => ({ x1, z1, x2, z2, r: 0.5 });
  const [x, end, z0, z1] = [QUAY.x, CANAL.x1, CANAL.z0, CANAL.z1];
  const banks = [bank(x, QUAY.z0, x, z0), bank(x, z0, end, z0), bank(end, z0, end, z1), bank(end, z1, x, z1), bank(x, z1, x, QUAY.z1)];
  return { colliders: jettyPiles(), walls: [...steps, ...banks], stairs };
}

/** The piles a jetty over the water stands on. */
export function jettyPiles(): Collider[] {
  return CITY_DOCKS.filter((d) => d.yaw && !d.half).flatMap((d) =>
    [1, -3, -7].flatMap((t) => [-2.6, 2.6].map((side) => ({ x: d.pos[0] + t, z: d.pos[2] + side, r: 0.3 }))).filter((p) => p.x > QUAY.x + 0.5));
}

// --- the whole world: villages first, so their dock numbers never move ---------------

export const worldDocks = (): Dock[] => [...villageDocks(), ...CITY_DOCKS];
export const worldLayouts = (): DockLayout[] => [...villageLayouts(), ...cityLayouts()];
export function worldCollision(): { colliders: Collider[]; walls: Wall[]; stairs: (WorldStair | null)[] } {
  const [v, c] = [villageCollision(), cityCollision()];
  return { colliders: [...v.colliders, ...c.colliders], walls: [...v.walls, ...c.walls, ...serviceWalls(), ...homeWalls()], stairs: [...v.stairs, ...c.stairs] };
}
export { DECK_Y };
