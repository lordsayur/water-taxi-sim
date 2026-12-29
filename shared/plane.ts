import { G } from './waves';
import type { Body } from './boat';
import { SKY } from './bird';
import { QUAY, RIPAS, RIPAS_PIERS, WORLD_CENTER, WORLD_RADIUS, cityReach } from './islands';
import { worldCollision } from './city';
import { COCONUTS, toWorld } from './home';

// The seaplane (HULLS.seaplane) in the air. On the water she is a boat like any other
// (shared/boat.ts); above `AIR.off` she can lift off, and from then until she touches down this
// moves her. Pure; client/main.ts hands her over and back.

/** Metres a second: to lift off, on her way, and coming down. `bank` is her steepest turn, radians. */
export const AIR = { off: 11, cruise: 26, slow: 17, bank: 0.8 };

export interface Flight {
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  speed: number;
  /** Seconds since she left the water. */
  t: number;
  /** Told to come down: she does, wherever the water is open. */
  landing: boolean;
}

/** How high she keeps over what stands at (x, z), metres above the river, 0 over open water where she can come down.
 * `y` is where she is now: under the bridge is as good as over it. */
export type Below = (x: number, z: number, y: number) => number;

/** Over houses, trees and boards; the city's towers; the bridge's road, and the most she can fly under it. */
const [ROOFS, TOWERS, OVER, UNDER] = [17, 58, RIPAS.deckY + 8, RIPAS.deckY - 6];
const CELL = 8;
let built: Set<number> | null = null;
const cell = (i: number, j: number) => i * 65536 + j;
/** Squares of the river with something standing in them, or within a wing's length. */
function standing(): Set<number> {
  if (built) return built;
  const set = (built = new Set<number>());
  const mark = (x: number, z: number, r: number) => {
    const far = r + 8;
    for (let i = Math.floor((x - far) / CELL); i <= (x + far) / CELL; i++) for (let j = Math.floor((z - far) / CELL); j <= (z + far) / CELL; j++) {
      if (Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z) < far) set.add(cell(i, j));
    }
  };
  const { colliders, walls } = worldCollision();
  for (const p of colliders) if (!RIPAS_PIERS.some((q) => q.x === p.x && q.z === p.z)) mark(p.x, p.z, p.r);
  for (const w of walls) {
    const n = Math.ceil(Math.hypot(w.x2 - w.x1, w.z2 - w.z1) / CELL) || 1;
    for (let k = 0; k <= n; k++) mark(w.x1 + ((w.x2 - w.x1) * k) / n, w.z1 + ((w.z2 - w.z1) * k) / n, w.r);
  }
  return set;
}

const atBridge = (x: number, z: number, m: number) => Math.abs(x - RIPAS.x) < m && Math.abs(z - WORLD_CENTER[1]) < RIPAS.half;
/** The one palm taller than the roofs, on the home islet. */
const PALM = COCONUTS.filter((t) => t.h > ROOFS).map((t) => ({ at: toWorld(t.u, t.v), h: t.h + 6 }));
/** What of the world itself is below. Boats and tall ships are for the caller to add. */
export const worldBelow: Below = (x, z, y) => {
  if (x < QUAY.x + 2) return TOWERS;
  if (Math.hypot(x - WORLD_CENTER[0], z - WORLD_CENTER[1]) > WORLD_RADIUS - 8 && !cityReach(x, z, 4)) return ROOFS;
  if (atBridge(x, z, 14)) {
    const main = Math.abs(z - RIPAS.pylonZ);
    // Under the main span, clear of the pylon; the side spans stand on piers too close for her wings.
    return main < RIPAS.span - 10 && main > 18 && y <= UNDER ? 0 : OVER;
  }
  const palm = PALM.find(({ at }) => Math.hypot(at[0] - x, at[1] - z) < 16);
  if (palm) return palm.h;
  return standing().has(cell(Math.floor(x / CELL), Math.floor(z / CELL))) ? ROOFS : 0;
};

/** How steeply she climbs clear of what is ahead, and how far ahead she looks, metres. */
const [SLOPE, STEP, LOOK] = [0.5, 10, 13];
/** The least height she may have here for what is ahead of her. */
function need(f: Pick<Flight, 'x' | 'y' | 'z' | 'yaw'>, below: Below): number {
  const [s, c] = [Math.sin(f.yaw), Math.cos(f.yaw)];
  let most = 0;
  for (let k = 0; k < LOOK; k++) most = Math.max(most, below(f.x + s * k * STEP, f.z + c * k * STEP, f.y) - k * STEP * SLOPE);
  return most;
}

/** Whether there is open water enough ahead to lift off. */
export const clearAhead = (x: number, z: number, yaw: number, below: Below): boolean => need({ x, y: 0, z, yaw }, below) <= 0;

export const liftOff = (x: number, y: number, z: number, yaw: number, speed: number): Flight => ({ x, y, z, yaw, pitch: 0.05, roll: 0, speed, t: 0, landing: false });

/** One step in the air. `climb` -1 dives, 1 climbs; `turn` 1 is right; `river` is the water's height below her.
 * True when she has touched down: always softly, for she rounds out by herself, and only on open water.
 * ponytail: she looks straight ahead only and flies through the bridge's cables, so a hard turn can clip a roof;
 * upgrade path is the colliders of shared/city.ts with heights. */
export function stepFlight(f: Flight, climb: number, turn: number, dt: number, river: number, below: Below): boolean {
  f.t += dt;
  // Past the edge of the river she comes round by herself, whichever way is shorter.
  const [ox, oz] = [f.x - WORLD_CENTER[0], f.z - WORLD_CENTER[1]];
  const home = Math.atan2(-ox, -oz) - f.yaw;
  if (Math.hypot(ox, oz) > WORLD_RADIUS - 25 && Math.cos(home) < 0.5) turn = Math.sin(home) > 0 ? -1 : 1;
  const ease = 1 - Math.exp(-dt * 2.5);
  const up = f.landing ? -0.35 : f.t < 1.5 ? Math.max(0.5, climb) : climb;
  f.pitch += (up * (up > 0 ? 0.42 : 0.5) - f.pitch) * ease;
  f.roll += (turn * AIR.bank - f.roll) * ease;
  f.speed += ((f.landing ? AIR.slow : AIR.cruise - f.pitch * 8) - f.speed) * (1 - Math.exp(-dt * 0.7));
  f.yaw -= ((G * Math.tan(f.roll)) / f.speed) * dt; // a true banked turn: nobody aboard slides
  const height = f.y - river;
  let rise = Math.max(Math.sin(f.pitch) * f.speed, -(0.9 + height * 0.6));
  const short = need(f, below) - f.y;
  if (short > 0) rise = Math.max(rise, Math.min(short * 3, f.speed * 0.6));
  f.pitch = Math.asin(Math.max(-0.7, Math.min(0.7, rise / f.speed)));
  const on = Math.cos(f.pitch) * f.speed * dt;
  const under = f.y <= UNDER;
  f.x += Math.sin(f.yaw) * on;
  f.z += Math.cos(f.yaw) * on;
  f.y = Math.min(SKY.top, f.y + rise * dt);
  if (under && atBridge(f.x, f.z, 14) && below(f.x, f.z, UNDER) === 0) f.y = Math.min(f.y, UNDER); // the road is just overhead
  const [px, pz] = [f.x - RIPAS.x, f.z - RIPAS.pylonZ];
  const d = Math.hypot(px, pz);
  if (d < 16 && f.y < RIPAS.pylonHeight + 4) [f.x, f.z] = [RIPAS.x + (px / (d || 1)) * 16, RIPAS.pylonZ + (pz / (d || 1)) * 16]; // slides round the pylon
  const [dx, dz] = [f.x - WORLD_CENTER[0], f.z - WORLD_CENTER[1]];
  const far = Math.hypot(dx, dz);
  if (far > SKY.reach) [f.x, f.z] = [WORLD_CENTER[0] + (dx / far) * SKY.reach, WORLD_CENTER[1] + (dz / far) * SKY.reach];
  return f.t > 2 && f.y - river < 0.12 && below(f.x, f.z, f.y) === 0;
}

/** Put her body where the flight has her, moving as it does: the boat's own physics takes over from there. */
export function poseFlight(f: Flight, body: Body): void {
  const on = Math.cos(f.pitch) * f.speed;
  body.pos = [f.x, f.y, f.z];
  body.vel = [Math.sin(f.yaw) * on, Math.sin(f.pitch) * f.speed, Math.cos(f.yaw) * on];
  body.omega = [0, 0, 0];
  // Yaw, then nose up, then the roll.
  const [sy, cy, sp, cp, sr, cr] = [f.yaw, -f.pitch, f.roll].flatMap((a) => [Math.sin(a / 2), Math.cos(a / 2)]);
  body.q = [cy * sp * cr + sy * cp * sr, sy * cp * cr - cy * sp * sr, cy * cp * sr - sy * sp * cr, cy * cp * cr + sy * sp * sr];
}
