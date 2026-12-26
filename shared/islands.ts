import { HULL_RADIUS, type Body } from './boat';
import type { Collider } from './prefabs';

// Open-water scenery: islands the boat bumps off, and a circular world edge.
// ponytail: hand-placed round islands, no heightmap or authored mesh; upgrade
// path is an `island` atom in assets/blender/atoms and instances in the organisms.

export const ISLANDS: Collider[] = [
  { x: 60, z: -110, r: 16 },
  { x: 100, z: -230, r: 18 },
  { x: -140, z: -40, r: 12 },
  { x: -200, z: 150, r: 14 },
  { x: -60, z: 120, r: 20 },
  { x: 200, z: 100, r: 18 },
  { x: 340, z: -60, r: 14 },
  { x: 500, z: -230, r: 22 },
  { x: 440, z: 330, r: 16 },
];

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

/** The sailable circle: the boat is turned back at its rim. */
export const WORLD_CENTER: [number, number] = [150, 20];
export const WORLD_RADIUS = 480;

/** The city's river wall along x, facing +x, with flat ground behind it (shared/city.ts). */
export const QUAY = { x: -300, z0: -200, z1: 215, back: -520 };
/** Sungai Kianggeh: a canal running inland from the river wall to x1. */
export const CANAL = { z0: -125, z1: -95, x1: -440 };

/** Keep the boat inside the world: pull it onto the rim and cancel outward speed. */
export function containBoat(boat: Body): boolean {
  const dx = boat.pos[0] - WORLD_CENTER[0];
  const dz = boat.pos[2] - WORLD_CENTER[1];
  // Up the Kianggeh the banks do the containing.
  if (boat.pos[0] < QUAY.x + 5 && boat.pos[0] > CANAL.x1 && boat.pos[2] > CANAL.z0 && boat.pos[2] < CANAL.z1) return false;
  const d = Math.hypot(dx, dz);
  const max = WORLD_RADIUS - HULL_RADIUS;
  if (d <= max) return false;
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
