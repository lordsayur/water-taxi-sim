import { PLANK, horizontalSpeed, rotate, type Body, type V3 } from './boat';

export interface Dock {
  name: string;
  pos: V3;
  yaw: number;
  size: [number, number, number];
  /**
   * The berth's local offset from the dock centre, [x, z] metres: the approach
   * to the waterline foot of the Tambing's stair (its stairs are
   * on the dock's local +z side).
   */
  berth: [number, number];
  /** On the city side: most trips run between here and the water villages. */
  land?: boolean;
  /** A broad flight of steps along the bank instead of a Tambing's stair: its half-width, metres.
   * A boat may land anywhere along it. */
  half?: number;
}

export const DOCK_MAX_SPEED = 1.5;
/** How square to the stair the bow must point to land, and to stay, radians. */
const FACING = (35 * Math.PI) / 180;
const FACING_HELD = (50 * Math.PI) / 180;
/** Gap from bow to stair that counts as touching, and that lets go again once alongside, so
 * a wave does not end a landing. Metres. */
const TOUCH = 0.3;
const TOUCH_HELD = 1.2;
/** How far the boatman can reach to hold on to the stair, metres. */
const GRIP = 0.5;

// The Tambing stair's waterline foot, in the dock's local frame: the steps cross
// y=0 about 4.09 m out on local +z (tools/build_kampong.py `tambing`).
// tests/prefabs.test.ts asserts this against the measured stair, so the two
// cannot drift.
export const STAIR_FOOT = 4.09;
/** The stair's half-width, metres. */
export const STAIR_HALF = 1.1;
/** The raked bow rides this far in over the bottom steps before it touches, metres. */
export const BOW_OVER = 0.8;
// The berth marks the approach, on the stair's centreline just out from the foot.
export const BERTH_Z = STAIR_FOOT + 1.9;

export const DOCKS: Dock[] = [
  { name: 'Ferry Terminal', pos: [0, 0, -45], yaw: 0, size: [4, 0.5, 14], berth: [0, BERTH_Z] },
  { name: 'Market Pier', pos: [62, 0, 18], yaw: -Math.PI / 2, size: [4, 0.5, 14], berth: [0, BERTH_Z] },
  { name: 'Marina', pos: [-70, 0, 34], yaw: Math.PI / 2, size: [4, 0.5, 14], berth: [0, BERTH_Z] },
];

export function berthPoint(dock: Dock): V3 {
  const r = rotate([0, Math.sin(dock.yaw / 2), 0, Math.cos(dock.yaw / 2)], [dock.berth[0], 0, dock.berth[1]]);
  return [dock.pos[0] + r[0], dock.pos[1] + r[1], dock.pos[2] + r[2]];
}

/** How a boat lies to a dock's stair: what a landing is judged on. */
export interface Approach {
  /** Bow to stair, metres; about 0 when touching. */
  gap: number;
  /** The bow is in front of the steps, not beside or under them. */
  inFront: boolean;
  /** Angle between the bow and straight in at the stair, radians, 0 .. PI. */
  off: number;
}

export function approach(boat: Body, dock: Dock): Approach {
  // The stair runs out from the dock centre towards the berth.
  const berth = berthPoint(dock);
  const len = Math.hypot(berth[0] - dock.pos[0], berth[2] - dock.pos[2]) || 1;
  const [ox, oz] = [(berth[0] - dock.pos[0]) / len, (berth[2] - dock.pos[2]) / len];
  const bow = rotate(boat.q, (boat.hull ?? PLANK).bow);
  const [dx, dz] = [boat.pos[0] + bow[0] - dock.pos[0], boat.pos[2] + bow[2] - dock.pos[2]];
  const out = dx * ox + dz * oz;
  const across = Math.abs(dx * oz - dz * ox);
  // The nose of the stair's collision wall (villageCollision) is round, centred here.
  const nose = STAIR_FOOT - BOW_OVER;
  const half = dock.half ?? STAIR_HALF;
  const { radius } = boat.hull ?? PLANK;
  const gap = Math.hypot(out - (nose - STAIR_HALF), Math.max(0, across - half + STAIR_HALF)) - STAIR_HALF - radius;
  const facing = -(bow[0] * ox + bow[2] * oz) / (Math.hypot(bow[0], bow[2]) || 1);
  return { gap, inFront: out > nose && across <= half, off: Math.acos(Math.max(-1, Math.min(1, facing))) };
}

/** Near enough that her bow could be at the stair: spares the sums for every other dock on the river. */
const near = ({ pos }: Body, d: Dock): boolean => Math.abs(pos[0] - d.pos[0]) + Math.abs(pos[2] - d.pos[2]) < 50 + (d.half ?? 0) * 2;

/** The dock whose stair the bow is touching, pointing at it and slow; null if none.
 * `held` is the dock it was already at, which takes a bigger slip to lose. */
export function dockedAt(boat: Body, docks: Dock[] = DOCKS, held: number | null = null): number | null {
  if (horizontalSpeed(boat) >= DOCK_MAX_SPEED) return null;
  const i = docks.findIndex((d, k) => {
    if (!near(boat, d)) return false;
    const a = approach(boat, d);
    return a.inFront && a.gap <= (k === held ? TOUCH_HELD : TOUCH) && a.off <= (k === held ? FACING_HELD : FACING);
  });
  return i < 0 ? null : i;
}

/** Where along a stair the bow is, metres from its middle; always 0 on a Tambing's. */
export function alongStair(boat: Body, dock: Dock): number {
  const room = (dock.half ?? STAIR_HALF) - STAIR_HALF;
  if (room <= 0) return 0;
  const bow = rotate(boat.q, (boat.hull ?? PLANK).bow);
  const side = (boat.pos[0] + bow[0] - dock.pos[0]) * Math.cos(dock.yaw) - (boat.pos[2] + bow[2] - dock.pos[2]) * Math.sin(dock.yaw);
  return Math.max(-room, Math.min(room, side));
}

/** With the bow on a stair and the throttle shut, the boatman holds on: waves and current no
 * longer carry her off. Any throttle lets go. Part of the simulation, so the server and the
 * client's prediction both run it. */
export function holdStair(boat: Body, docks: Dock[], throttle: number, dt: number): void {
  if (throttle !== 0) return;
  // Judged as if already landed, so one wave does not break the grip.
  const i = docks.findIndex((d, k) => near(boat, d) && dockedAt(boat, docks, k) === k);
  if (i < 0 || approach(boat, docks[i]).gap > GRIP) return;
  const keep = Math.exp(-3 * dt);
  // Pull the bow towards the middle of the steps, gently: GRIP caps how hard.
  const { bow: end, radius } = boat.hull ?? PLANK;
  const bow = rotate(boat.q, end);
  const { pos, yaw } = docks[i];
  const reach = STAIR_FOOT - BOW_OVER + radius;
  const side = alongStair(boat, docks[i]);
  const dx = pos[0] + Math.sin(yaw) * reach + Math.cos(yaw) * side - boat.pos[0] - bow[0];
  const dz = pos[2] + Math.cos(yaw) * reach - Math.sin(yaw) * side - boat.pos[2] - bow[2];
  const pull = 3 * dt * Math.min(1, GRIP / (Math.hypot(dx, dz) || 1));
  boat.vel = [boat.vel[0] * keep + dx * pull, boat.vel[1], boat.vel[2] * keep + dz * pull];
}
