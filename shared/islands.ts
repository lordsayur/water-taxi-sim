import { HULL_RADIUS, type Body, type Wall } from './boat';
import type { Collider } from './prefabs';
import { collideRamps } from './ramps';

// Open-water scenery: islands the boat bumps off, and a circular world edge.
// ponytail: hand-placed round islands, no heightmap or authored mesh; upgrade
// path is an `island` atom in assets/blender/atoms and instances in the organisms.

export const ISLANDS: Collider[] = [
  { x: 60, z: -110, r: 16 },
  { x: 100, z: -230, r: 20 },
  { x: -140, z: -40, r: 12 },
  { x: -200, z: 150, r: 14 },
  { x: -60, z: 120, r: 20 },
  { x: 200, z: 100, r: 18 },
  { x: 340, z: -60, r: 14 },
  { x: 500, z: -230, r: 22 },
  { x: 440, z: 330, r: 16 },
  // Paya Bakau, the mangrove swamp where the crocodile lives (shared/croc.ts): thickets round a pool, open to the west.
  { x: 179, z: -154, r: 10 },
  { x: 213, z: -150, r: 11 },
  { x: 235, z: -174, r: 10 },
  { x: 230, z: -207, r: 11 },
  { x: 200, z: -222, r: 10 },
  { x: 173, z: -212, r: 9 },
];
/** The middle of its pool. */
export const SWAMP = { x: 200, z: -186 };

/** Jong Batu, the rock like a sinking ship: 20 m by 15 m in life. Its photographed side (+z before
 * `yaw`) looks north-east, to the city and the Kampong. `light` is the river light beside it.
 * ponytail: the real rock is further upriver than this map goes; it moves if the map grows. */
export const JONG_BATU = { x: -184, z: 278, yaw: 2.5, rx: 10, rz: 7, light: [-13, 7.5] as [number, number] };
/** A point given in the rock's own axes, in the world. */
const byJongBatu = (x: number, z: number) => {
  const [s, c] = [Math.sin(JONG_BATU.yaw), Math.cos(JONG_BATU.yaw)];
  return { x: JONG_BATU.x + x * c + z * s, z: JONG_BATU.z - x * s + z * c };
};
/** Off its good side, where visitors look from. */
export const JONG_BATU_VIEW = byJongBatu(-2, 27);
export const JONG_BATU_ROCKS: Collider[] = [
  { ...byJongBatu(-4.5, 0), r: 7.8 },
  { ...byJongBatu(4.5, 0), r: 7.8 },
  { ...byJongBatu(...JONG_BATU.light), r: 2.9 },
];

/** A royal jong of Sultan Bolkiah's day at anchor, as far from the city as the river goes: middle, heading, and her
 * length and beam at the water, metres. No drawing of his own ship is known; hers follow what is written of jongs,
 * which ran to some 70 or 80 m. Drawn by client/jong.ts. */
export const JONG = { x: 408, z: -292, yaw: 0.87, length: 72, beam: 17 };
/** Her side, for collideWalls. */
export const jongWall = (): Wall => {
  const h = (JONG.length - JONG.beam) / 2;
  const [s, c] = [Math.sin(JONG.yaw) * h, Math.cos(JONG.yaw) * h];
  return { x1: JONG.x - s, z1: JONG.z - c, x2: JONG.x + s, z2: JONG.z + c, r: JONG.beam / 2 };
};

/** Jambatan Raja Isteri Pengiran Anak Hajah Saleha (RIPAS), the cable-stayed bridge over
 * the Brunei River, at 0.6 scale so its 157 m pylon and 300 m main span fit this map. It
 * runs north-south (along z) at `x`; the client builds it from the same numbers. */
export const RIPAS = { x: 292, pylonZ: 20, pylonHeight: 94, deckY: 15, half: 520, span: 180, pierStep: 45 };

/** Everything of the bridge that stands in the water: the pylon's cap, then the piers. */
export const RIPAS_PIERS: Collider[] = [
  { x: RIPAS.x, z: RIPAS.pylonZ, r: 9 },
  ...[-1, 1].flatMap((s) =>
    Array.from({ length: 8 }, (_, k) => RIPAS.pylonZ + s * (RIPAS.span + k * RIPAS.pierStep)).flatMap((z) => [
      { x: RIPAS.x - 4, z, r: 1.6 },
      { x: RIPAS.x + 4, z, r: 1.6 },
    ]),
  ),
];

/** Billboards: `yaw` is the way one face looks, the other looks back. `land` ones stand on the promenade. */
export interface Billboard { x: number; z: number; yaw: number; land?: boolean }
export const BILLBOARDS: Billboard[] = [
  { x: -307, z: 289, yaw: 1.2, land: true },
  { x: -58, z: -168, yaw: -0.75 },
  { x: 246, z: 44, yaw: -1.1 },
];
/** The picture, and how high its lower edge stands, metres. */
export const BOARD = { width: 18, height: 9, foot: 5 };
/** The two posts of a board, as a hull meets them. */
export const boardPosts = ({ x, z, yaw }: Billboard): Collider[] =>
  [-0.32, 0.32].map((k) => ({ x: x + Math.cos(yaw) * BOARD.width * k, z: z - Math.sin(yaw) * BOARD.width * k, r: 0.8 }));

/** The sailable circle: the boat is turned back at its rim. */
export const WORLD_CENTER: [number, number] = [150, 20];
export const WORLD_RADIUS = 480;

/** The city's river wall along x, facing +x, with flat ground behind it (shared/city.ts). */
export const QUAY = { x: -300, z0: -200, z1: 300, back: -520 };
/** Sungai Kianggeh: a canal running inland from the river wall to x1. */
export const CANAL = { z0: -125, z1: -95, x1: -440 };
/** Sungai Kedayan at the other end of town, with the eco corridor on its near bank. */
export const KEDAYAN = { z0: 236, z1: 268, x1: -440 };
export const CANALS = [CANAL, KEDAYAN];
/** Whether (x, z) is up one of them, `m` metres clear of the banks. */
export const upCanal = (x: number, z: number, m = 0): boolean => CANALS.some((c) => x < QUAY.x + 5 && x > c.x1 + m && z > c.z0 + m && z < c.z1 - m);
/** The river before the city's upstream end lies past the world's rim, but boats need it to reach the
 * Kedayan: open from the river wall out to the rim, as far as this z. */
const REACH = 276;
export const cityReach = (x: number, z: number, m = 0): boolean => x > QUAY.x + m && x < WORLD_CENTER[0] - 300 && z > WORLD_CENTER[1] && z < REACH - m;

/** Keep the boat out of the ramps and inside the world: pull it onto the rim and cancel outward speed. */
export function containBoat(boat: Body): boolean {
  collideRamps(boat);
  const dx = boat.pos[0] - WORLD_CENTER[0];
  const dz = boat.pos[2] - WORLD_CENTER[1];
  // Up the canals and along the wall the banks do the containing.
  if (upCanal(boat.pos[0], boat.pos[2]) || cityReach(boat.pos[0], boat.pos[2])) return false;
  const d = Math.hypot(dx, dz);
  const max = WORLD_RADIUS - HULL_RADIUS;
  if (d <= max) return false;
  if (boat.pos[2] >= REACH && boat.pos[2] < REACH + 6 && cityReach(boat.pos[0], REACH - 1)) {
    boat.pos[2] = REACH - 0.01;
    boat.vel[2] = Math.min(0, boat.vel[2]) - 0.3 * Math.max(0, boat.vel[2]);
    return true;
  }
  const nx = dx / d;
  const nz = dz / d;
  boat.pos[0] = WORLD_CENTER[0] + nx * max;
  boat.pos[2] = WORLD_CENTER[1] + nz * max;
  const out = boat.vel[0] * nx + boat.vel[2] * nz;
  if (out > 0) {
    boat.vel[0] -= nx * out * 1.3;
    boat.vel[2] -= nz * out * 1.3;
  }
  return true;
}
