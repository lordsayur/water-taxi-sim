import { rotate, v3, type Body, type V3, type WaterFn } from './boat';

// Jumping ramps on the river. To a hull a ramp is a steep piece of water: `overRamps` raises the
// surface under her to its deck, so buoyancy carries her up it and off the end, and its sides and
// back are walls (`collideRamps`). Pure; client/river.ts draws them from the same numbers.

export interface Ramp {
  /** Middle of the deck. */
  x: number;
  z: number;
  /** The way one rides up it. */
  yaw: number;
}
/** Half the width, half the length, how high the lip stands and how far the foot is under water, metres. */
export const RAMP = { half: 4.5, run: 5.5, lip: 2.3, foot: -0.6 };
/** Both on the jet ski circuit (shared/race.ts), one on each straight. */
export const RAMPS: Ramp[] = [
  { x: 478, z: -352, yaw: Math.PI / 2 },
  { x: 478, z: -418, yaw: -Math.PI / 2 },
];

/** A point in the ramp's own axes: across, and along from foot (-run) to lip (run). */
const onto = (r: Ramp, x: number, z: number): [across: number, along: number] => {
  const [s, c] = [Math.sin(r.yaw), Math.cos(r.yaw)];
  return [(x - r.x) * c - (z - r.z) * s, (x - r.x) * s + (z - r.z) * c];
};
const SLOPE = (RAMP.lip - RAMP.foot) / (2 * RAMP.run);
/** Height of the deck, `along` its middle. */
export const deckAt = (along: number): number => RAMP.foot + SLOPE * (along + RAMP.run);
const near = (x: number, z: number, r: Ramp) => Math.abs(x - r.x) < 14 && Math.abs(z - r.z) < 14;

/** The river, with the ramps' decks where they stand out of it. */
export const overRamps = (water: WaterFn): WaterFn => (x, z, t) => {
  const s = water(x, z, t);
  for (const r of RAMPS) {
    if (!near(x, z, r)) continue;
    const [across, along] = onto(r, x, z);
    const y = deckAt(along);
    if (Math.abs(across) > RAMP.half || Math.abs(along) > RAMP.run || y < s.height) continue;
    const l = Math.hypot(1, SLOPE);
    return { height: y, nx: (-Math.sin(r.yaw) * SLOPE) / l, ny: 1 / l, nz: (-Math.cos(r.yaw) * SLOPE) / l };
  }
  return s;
};

/** Whether (x, z) is on a ramp, or within `room` of one. */
export const onRamp = (x: number, z: number, room = 0): boolean => RAMPS.some((r) => {
  if (!near(x, z, r)) return false;
  const [across, along] = onto(r, x, z);
  return Math.abs(across) < RAMP.half + room && Math.abs(along) < RAMP.run + room;
});

/** Put a hull back out of a ramp's sides and back: whatever of her is well under the deck. True on contact. */
export function collideRamps(body: Body): boolean {
  let hit = false;
  for (const r of RAMPS) {
    if (!near(body.pos[0], body.pos[2], r)) continue;
    const half = 4 * (body.hull?.length ?? 1);
    for (const k of [half, half / 2, 0, -half / 2, -half]) {
      const p: V3 = v3.add(body.pos, rotate(body.q, [0, 0, k]));
      const [across, along] = onto(r, p[0], p[2]);
      if (Math.abs(across) > RAMP.half + 0.4 || along > RAMP.run + 0.3 || along < -RAMP.run || p[1] > deckAt(along) - 0.75) continue;
      // Riding up it but dropped in too deep, off a wave: onto the deck, going the way it goes.
      const [fx, fz] = [Math.sin(r.yaw), Math.cos(r.yaw)];
      const up = body.vel[0] * fx + body.vel[2] * fz;
      if (up > 3 && deckAt(along) - p[1] < 1.3) {
        body.pos = [body.pos[0], body.pos[1] + deckAt(along) - 0.75 - p[1], body.pos[2]];
        body.vel = [body.vel[0], Math.max(body.vel[1], up * SLOPE), body.vel[2]];
        continue;
      }
      // Out by the nearest way: either side, or off the back.
      const [side, back] = [RAMP.half + 0.4 - Math.abs(across), RAMP.run + 0.3 - along];
      const [s, c] = [Math.sin(r.yaw), Math.cos(r.yaw)];
      const e = Math.sign(across) || 1;
      const [nx, nz, d] = side < back ? [c * e, -s * e, side] : [s, c, back];
      body.pos = [body.pos[0] + nx * d, body.pos[1], body.pos[2] + nz * d];
      const vn = body.vel[0] * nx + body.vel[2] * nz;
      if (vn < 0) body.vel = [body.vel[0] - 1.3 * vn * nx, body.vel[1], body.vel[2] - 1.3 * vn * nz];
      hit = true;
    }
  }
  return hit;
}
