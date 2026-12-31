import { HULL_RADIUS, PLANK, rotate, type Body, type V3, type Wall } from './boat';
import { DECK_Y, type Collider } from './prefabs';
import { collideRamps } from './ramps';
import { hillAt, outward, roomAt } from './shore';

// What stands in the river, and what holds boats on it. The banks themselves are shared/shore.ts.
// ponytail: hand-placed round islands, no heightmap or authored mesh; upgrade
// path is an `island` atom in assets/blender/atoms and instances in the organisms.

/** Paya Bakau, the mangrove swamp down river where the crocodile lives (shared/croc.ts): the middle of its pool. */
export const SWAMP = { x: 440, z: -715 };
export const ISLANDS: Collider[] = [
  { x: 384, z: -768, r: 15 }, // the monkeys', down river of the swamp
  { x: 296, z: -356, r: 34 }, // home (shared/home.ts): the one place here that is not on any map
  { x: 236, z: 604, r: 16 }, // up river, off Burong Pingai
  { x: 212, z: -300, r: 13 }, // by the bridge
  // Its thickets, round the pool and open to the west.
  ...[[-21, 32, 10], [13, 36, 11], [35, 12, 10], [30, -21, 11], [0, -36, 10], [-27, -26, 9]].map(([x, z, r]) => ({ x: SWAMP.x + x, z: SWAMP.z + z, r })),
];

/** Jong Batu, the rock like a sinking ship: 20 m by 15 m in life. Its photographed side (+z before
 * `yaw`) looks north-east, to the city and the Kampong. `light` is the river light beside it.
 * Up river of Kampong Ayer, as in life. */
export const JONG_BATU = { x: 322, z: 655, yaw: 2.5, rx: 10, rz: 7, light: [-13, 7.5] as [number, number] };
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
export const JONG = { x: 352, z: -598, yaw: 0.2, length: 72, beam: 17 };
/** Her side, for collideWalls. */
export const jongWall = (): Wall => {
  const h = (JONG.length - JONG.beam) / 2;
  const [s, c] = [Math.sin(JONG.yaw) * h, Math.cos(JONG.yaw) * h];
  return { x1: JONG.x - s, z1: JONG.z - c, x2: JONG.x + s, z2: JONG.z + c, r: JONG.beam / 2 };
};

/** Jambatan Raja Isteri Pengiran Anak Hajah Saleha (RIPAS), the cable-stayed bridge over
 * the Brunei River from Sungai Kebun to the city's side, at about the scale of the river. It
 * runs along z at `x`, bank to bank between its first piers; the client builds it from the same numbers. */
export const RIPAS = { x: 163, pylonZ: -290, pylonHeight: 74, deckY: 15, half: 200, span: 96, pierStep: 34 };

/** Everything of the bridge that stands in the water: the pylon's cap, then the piers. */
export const RIPAS_PIERS: Collider[] = [
  { x: RIPAS.x, z: RIPAS.pylonZ, r: 9 },
  ...[-1, 1].flatMap((s) =>
    Array.from({ length: 4 }, (_, k) => RIPAS.pylonZ + s * (RIPAS.span + k * RIPAS.pierStep)).flatMap((z) => [
      { x: RIPAS.x - 4, z, r: 1.6 },
      { x: RIPAS.x + 4, z, r: 1.6 },
    ]),
  ),
];

/** Billboards: `yaw` is the way one face looks, the other looks back. `land` ones stand on the promenade. */
export interface Billboard { x: number; z: number; yaw: number; land?: boolean }
export const BILLBOARDS: Billboard[] = [
  { x: -307, z: 289, yaw: 1.2, land: true },
  { x: -175, z: 140, yaw: -0.75 },
  { x: 392, z: -286, yaw: 0.35 },
];
/** The picture, and how high its lower edge stands, metres. */
export const BOARD = { width: 18, height: 9, foot: 5 };
/** The two posts of a board, as a hull meets them. */
export const boardPosts = ({ x, z, yaw }: Billboard): Collider[] =>
  [-0.32, 0.32].map((k) => ({ x: x + Math.cos(yaw) * BOARD.width * k, z: z - Math.sin(yaw) * BOARD.width * k, r: 0.8 }));

/** The middle of the map, and how far from it there is anything: for whoever flies, and to draw it by. What holds a boat
 * on the river is its banks. */
export const WORLD_CENTER: [number, number] = [405, -30];
export const WORLD_RADIUS = 900;

/** The city's river wall along x, facing +x, with flat ground behind it (shared/city.ts). */
export const QUAY = { x: -300, z0: -200, z1: 300, back: -520 };
/** Sungai Kianggeh: a canal running inland from the river wall to x1. */
export const CANAL = { z0: -125, z1: -95, x1: -440 };
/** Sungai Kedayan at the other end of town, with the eco corridor on its near bank. */
export const KEDAYAN = { z0: 236, z1: 268, x1: -440 };
export const CANALS = [CANAL, KEDAYAN];
/** Whether (x, z) is up one of them, `m` metres clear of the banks. */
export const upCanal = (x: number, z: number, m = 0): boolean => CANALS.some((c) => x < QUAY.x + 5 && x > c.x1 + m && z > c.z0 + m && z < c.z1 - m);
/** Along the city's front the river wall does the holding, up its canals their banks: shared/city.ts has both. */
const walled = (x: number, z: number): boolean => upCanal(x, z) || (x < QUAY.x + 12 && x > QUAY.x - 3 && z > QUAY.z0 + 4 && z < QUAY.z1 - 4);
/** Whether (x, z) is water a boat can be on, `m` metres off the bank. */
export const onRiver = (x: number, z: number, m = 0): boolean => upCanal(x, z, m) || roomAt(x, z) > m;

/** Whether the city's flat ground (client/city.ts) covers a point, `inset` metres in from its sides. */
export const inCity = (x: number, z: number, inset = 0): boolean => x < QUAY.x && x > QUAY.back + inset * 2 && z > QUAY.z0 + inset && z < QUAY.z1 - inset;
/** How high the land stands, 0 or less over the river. */
export function landHeight(x: number, z: number): number {
  if (inCity(x, z)) return upCanal(x, z) ? 0 : DECK_Y;
  const h = hillAt(x, z);
  if (h <= 0) return h;
  // Lower round the town, so that it is seen against them; and up to the bridge's road where that comes ashore.
  const town = Math.hypot(Math.max(0, QUAY.back - x, x - QUAY.x), Math.max(0, QUAY.z0 - z, z - QUAY.z1));
  const y = h * (0.3 + 0.7 * Math.min(1, town / 220));
  const [off, end] = [Math.max(0, Math.abs(x - RIPAS.x) - 8), RIPAS.half - Math.abs(z - RIPAS.pylonZ)];
  if (off > 40 || end < -90) return y;
  const k = Math.max(0, 1 - off / 40);
  const road = end > 0 ? Math.min(y, Math.max(1, RIPAS.deckY - 1.2 - end * 0.35)) : RIPAS.deckY - 1.2;
  return y + (road - y) * k * k * (3 - 2 * k);
}

/** Keep the boat out of the ramps and on the river: whichever part of her is over the bank is pushed off it, and loses its way towards it. */
export function containBoat(boat: Body): boolean {
  collideRamps(boat);
  let hit = false;
  // Put down off the map or far inland (a pose can come from anywhere): to the river first, a stretch at a time.
  const far = Math.hypot(boat.pos[0] - WORLD_CENTER[0], boat.pos[2] - WORLD_CENTER[1]) / WORLD_RADIUS;
  if (far > 1) boat.pos = [WORLD_CENTER[0] + (boat.pos[0] - WORLD_CENTER[0]) / far, boat.pos[1], WORLD_CENTER[1] + (boat.pos[2] - WORLD_CENTER[1]) / far];
  for (let k = 0; k < 40 && roomAt(boat.pos[0], boat.pos[2]) < -5 && !upCanal(boat.pos[0], boat.pos[2]); k++) {
    const [[nx, nz], by] = [outward(boat.pos[0], boat.pos[2]), Math.max(2, -0.8 * roomAt(boat.pos[0], boat.pos[2]))];
    boat.pos = [boat.pos[0] + nx * by, boat.pos[1], boat.pos[2] + nz * by];
    hit = true;
  }
  const { bow, stern } = boat.hull ?? PLANK;
  if (roomAt(boat.pos[0], boat.pos[2]) > 1 + Math.max(bow[2], -stern[2]) + HULL_RADIUS) return false;
  for (const end of [ZERO, bow, stern]) {
    const r = rotate(boat.q, end);
    const [x, z] = [boat.pos[0] + r[0], boat.pos[2] + r[2]];
    const over = HULL_RADIUS - roomAt(x, z);
    if (over <= 0 || walled(x, z)) continue;
    const [nx, nz] = outward(x, z);
    boat.pos = [boat.pos[0] + nx * over, boat.pos[1], boat.pos[2] + nz * over];
    const vn = boat.vel[0] * nx + boat.vel[2] * nz;
    if (vn < 0) boat.vel = [boat.vel[0] - 1.3 * vn * nx, boat.vel[1], boat.vel[2] - 1.3 * vn * nz];
    hit = true;
  }
  return hit;
}
const ZERO: V3 = [0, 0, 0];
