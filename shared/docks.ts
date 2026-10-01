import { horizontalSpeed, rotate, type Body, type V3 } from './boat';

export interface Dock {
  name: string;
  pos: V3;
  yaw: number;
  size: [number, number, number];
  /**
   * The berth's local offset from the dock centre, [x, z] metres. The boat ties
   * up here, which is the waterline foot of the Tambing's stair (its stairs are
   * on the dock's local +z side).
   */
  berth: [number, number];
}

export const DOCK_RADIUS = 4.5;
export const DOCK_MAX_SPEED = 1.5;

// The Tambing stair's waterline foot, in the dock's local frame. The stair run
// climbs from model z ≈ 8.0 (below water once levelled) to the deck, crossing
// y=0 at model z ≈ 4.8, times PREFAB_SCALE (0.85) = ~4.09 m out on local +z.
// tests/prefabs.test.ts asserts this against the measured stair, so the two
// cannot drift.
export const STAIR_FOOT = 4.09;
// The berth is on the stair's centreline (local x = 0), just out from the foot,
// so the boat ties up AT the stair and passengers board there. The standoff
// clears the stair's collision wall (hull radius 0.75 + stair half-width
// ~0.56), so the docked hull rests against the stair's edge, not on it.
export const BERTH_Z = STAIR_FOOT + 1.35;

export const DOCKS: Dock[] = [
  { name: 'Ferry Terminal', pos: [0, 0, -45], yaw: 0, size: [4, 0.5, 14], berth: [0, BERTH_Z] },
  { name: 'Market Pier', pos: [62, 0, 18], yaw: -Math.PI / 2, size: [4, 0.5, 14], berth: [0, BERTH_Z] },
  { name: 'Marina', pos: [-70, 0, 34], yaw: Math.PI / 2, size: [4, 0.5, 14], berth: [0, BERTH_Z] },
];

export function berthPoint(dock: Dock): V3 {
  const r = rotate([0, Math.sin(dock.yaw / 2), 0, Math.cos(dock.yaw / 2)], [dock.berth[0], 0, dock.berth[1]]);
  return [dock.pos[0] + r[0], dock.pos[1] + r[1], dock.pos[2] + r[2]];
}

export function dockedAt(
  boat: Body,
  docks: Dock[] = DOCKS,
  radius = DOCK_RADIUS,
  maxSpeed = DOCK_MAX_SPEED,
): number | null {
  if (horizontalSpeed(boat) >= maxSpeed) return null;
  let best: number | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < docks.length; i++) {
    const b = berthPoint(docks[i]);
    const d = Math.hypot(boat.pos[0] - b[0], boat.pos[2] - b[2]);
    if (d >= radius || d >= bestDist) continue;
    bestDist = d;
    best = i;
  }
  return best;
}
