import type { Swim } from './croc';
import { WORLD_CENTER } from './islands';

// Flying as a bird (Mama's "mau burung"): always onward, up and down, and banking into turns.

export interface Bird { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; /** Not a bird at all, but the crocodile (stepSwim in shared/croc.ts). */ swim?: Swim }
/** Metres: how high, how far from the world's middle, and how close to what is below. */
export const SKY = { top: 120, reach: 610, clear: 1.2 };

export const takeOff = (x: number, y: number, z: number, yaw: number): Bird => ({ x, y, z, yaw, pitch: 0.35, roll: 0, speed: 9 });

/** `climb` -1 dives, 1 climbs; `turn` 1 is right. `ground` is how high the land or water stands.
 * ponytail: only land and water stop a bird, so one can fly through walls; upgrade path is the colliders of shared/city.ts with heights. */
export function stepBird(b: Bird, climb: number, turn: number, dt: number, ground: (x: number, z: number) => number): void {
  const ease = 1 - Math.exp(-dt * 3);
  b.pitch += (climb * 0.75 - b.pitch) * ease;
  b.roll += (turn * 0.7 - b.roll) * ease;
  b.speed += (14 - b.pitch * 9 - b.speed) * (1 - Math.exp(-dt)); // slower up, faster down
  b.yaw -= b.roll * 1.9 * dt;
  const on = Math.cos(b.pitch) * b.speed * dt;
  b.x += Math.sin(b.yaw) * on;
  b.z += Math.cos(b.yaw) * on;
  const [dx, dz] = [b.x - WORLD_CENTER[0], b.z - WORLD_CENTER[1]];
  const far = Math.hypot(dx, dz);
  if (far > SKY.reach) [b.x, b.z] = [WORLD_CENTER[0] + (dx / far) * SKY.reach, WORLD_CENTER[1] + (dz / far) * SKY.reach];
  b.y = Math.min(SKY.top, Math.max(ground(b.x, b.z) + SKY.clear, b.y + Math.sin(b.pitch) * b.speed * dt));
}
