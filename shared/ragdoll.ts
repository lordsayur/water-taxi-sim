import { conj, rotate, v3, type Q, type V3 } from './boat';

// What a moving boat does to the people in her: `jolt` is the push they feel, `stepSway` a body
// swinging on its seat, `stepGrip` how long they can hold on, and `Doll` a body with nothing left
// to hold: points joined by rods, thrown, tumbling and floating. Pure; client/people.ts bends the
// model to it.

const G = 9.81;
const len = (a: V3): number => Math.hypot(...a);

/** The push felt aboard, m/s² in the boat's own axes (x to port side +, y up, z to the bow), beyond
 * plain weight: from the velocity she changed by in `dt`, and from heeling over. */
export function jolt(q: Q, before: V3, after: V3, dt: number): V3 {
  const a = v3.scale(v3.sub(after, before), 1 / dt);
  const [x, y, z] = rotate(conj(q), [-a[0], -a[1] - G, -a[2]]);
  return [x, y + G, z];
}

// --- holding on ----------------------------------------------------------------------------

export interface Grip {
  /** The push, smoothed as a body does. */
  felt: V3;
  /** 0 seated easy, 1 out of the boat. */
  lost: number;
}
export const newGrip = (): Grip => ({ felt: [0, 0, 0], lost: 0 });
/** m/s² one can sit through all day. */
export const EASY = 5;
/** How hard the boat shakes them: sideways and lengthways, and part of the up and down. */
export const load = ({ felt: [x, y, z] }: Grip): number => Math.hypot(x, z, y * 0.6);
/** One step, `hold` times as firm a hold as on a bare bench; true when a hand slips and someone goes. */
export function stepGrip(g: Grip, push: V3, dt: number, hold = 1): boolean {
  const k = 1 - Math.exp(-dt / 0.1);
  g.felt = g.felt.map((v, i) => v + (push[i] - v) * k) as V3;
  const hard = Math.min(20, load(g)) - EASY;
  g.lost = Math.max(0, g.lost + dt * (hard > 0 ? (0.45 + hard * 0.09) / hold : -0.35));
  if (g.lost < 1) return false;
  g.lost = 0;
  return true;
}

// --- swaying on a seat ---------------------------------------------------------------------

/** Lean of the trunk and swing of the arms, radians and radians a second: about x (nodding forward) and z. */
export interface Sway { trunk: [number, number]; vt: [number, number]; arms: [number, number]; va: [number, number] }
export const newSway = (): Sway => ({ trunk: [0, 0], vt: [0, 0], arms: [0, 0], va: [0, 0] });
/** `push` in the person's own axes, facing +z; `stiff` about 1, a little different for everyone. */
export function stepSway(s: Sway, push: V3, dt: number, stiff = 1): void {
  const aim = [push[2], -push[0]];
  for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 60) {
    const h = Math.min(left, 1 / 60);
    for (const i of [0, 1]) {
      const to = Math.max(-14, Math.min(14, aim[i]));
      // A muscle spring for the back, a slack one for the arms, which the back drags about.
      s.vt[i] += (to * 2.2 - 34 * stiff * s.trunk[i] - 5.2 * s.vt[i]) * h;
      s.trunk[i] = Math.max(-0.75, Math.min(0.75, s.trunk[i] + s.vt[i] * h));
      s.va[i] += (to * 3.6 - 22 * stiff * s.arms[i] - 2.6 * s.va[i]) * h;
      s.arms[i] = Math.max(-1.5, Math.min(1.5, s.arms[i] + s.va[i] * h));
    }
  }
}

// --- standing up in a boat ------------------------------------------------------------------

/** A person on their feet: an upright pendulum on ankles that can only push so hard. World x and z. */
export interface Balance {
  /** How far the hips are off the feet, metres, and how fast they go there. */
  off: [number, number];
  v: [number, number];
  /** How fast what they stand on was moving, or null before the first step. */
  floor: [number, number] | null;
}
export const newBalance = (): Balance => ({ off: [0, 0], v: [0, 0], floor: null });
/** Metres from hips to feet. */
export const LEG = 0.95;
/** The hardest one can lean against the floor moving under them, m/s²: about a bus pulling away gently. */
const FEET = 2;
/** Hips further than this off the feet are not coming back. */
const GONE = 0.5;
/** One step on a floor moving at `floor`, with `firm` of their strength to stay up (0: nothing under a foot). True when they go over. */
export function stepBalance(b: Balance, floor: [number, number], firm: number, dt: number): boolean {
  const was = b.floor ?? floor;
  b.floor = floor;
  const want = b.off.map((o, i) => 34 * o + 9 * b.v[i]);
  const hard = Math.min(1, (FEET * firm) / (Math.hypot(...want) || 1));
  for (const i of [0, 1]) {
    b.v[i] += ((G / LEG) * b.off[i] - want[i] * hard) * dt - (floor[i] - was[i]);
    b.off[i] += b.v[i] * dt;
  }
  return Math.hypot(...b.off) > GONE;
}

// --- thrown --------------------------------------------------------------------------------

/** The joints of a standing person, metres from between the hips: hips, shoulders, breastbone, head, hands, knees, feet. */
const AT: V3[] = [
  [-0.086, 0, 0], [0.086, 0, 0], [-0.182, 0.405, 0], [0.182, 0.405, 0], [0, 0.22, 0.14], [0, 0.68, 0],
  [-0.23, -0.07, 0.04], [0.23, -0.07, 0.04], [-0.086, -0.39, 0], [0.086, -0.39, 0], [-0.086, -0.8, 0], [0.086, -0.8, 0],
];
const [HIP, SHOULDER, HAND, KNEE, FOOT] = [0, 2, 6, 8, 10];
const HEAD = 5;
const long = (a: number, b: number) => len(v3.sub(AT[a], AT[b]));
/** Rods: the trunk and head are one stiff frame, each limb hangs from it. */
const RODS: [a: number, b: number, long: number][] = [
  ...[0, 1, 2, 3, 4, 5].flatMap((a) => [0, 1, 2, 3, 4, 5].filter((b) => b > a).map((b): [number, number] => [a, b])),
  ...[0, 1].flatMap((s): [number, number][] => [[SHOULDER + s, HAND + s], [HIP + s, KNEE + s], [KNEE + s, FOOT + s]]),
].map(([a, b]) => [a, b, long(a, b)]);
/** Not nearer than this: a knee does not fold flat, limbs do not pass through each other or the head. */
const APART: [a: number, b: number, least: number][] = [[0, 10, 0.4], [1, 11, 0.4], [10, 11, 0.14], [8, 9, 0.13], [6, 5, 0.24], [7, 5, 0.24], [6, 7, 0.16], [6, 4, 0.15], [7, 4, 0.15], [10, 4, 0.35], [11, 4, 0.35]];

export interface Doll {
  p: V3[];
  /** Where each was a step ago: the difference is its speed. */
  was: V3[];
  t: number;
  /** When it first went under, or null. */
  wet: number | null;
}
const STEP = 1 / 120;
/** Let go at `at` (between the hips), turned `yaw`, moving at `vel` and tumbling at `spin` rad/s. */
export function throwDoll(at: V3, yaw: number, vel: V3, spin: V3): Doll {
  const turn: Q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  const p = AT.map((a) => v3.add(at, rotate(turn, a)));
  return { p, was: p.map((a) => v3.sub(a, v3.scale(v3.add(vel, v3.cross(spin, v3.sub(a, at))), STEP))), t: 0, wet: null };
}
/** One step of 1/120 s. `water` is the river's height; `shove` moves a point out of whatever it is in; true if that is
 * something hard that stops it, rather than something it slips past with the speed it has. */
export function stepDoll(d: Doll, water: (x: number, z: number) => number, shove?: (p: V3) => boolean | void): void {
  d.t += STEP;
  d.p.forEach((p, i) => {
    const v = v3.scale(v3.sub(p, d.was[i]), 1 / STEP);
    const under = Math.min(1, Math.max(0, (water(p[0], p[2]) - p[1]) / 0.2));
    if (under && d.wet === null) d.wet = d.t;
    // Water holds a body back and bears it up, the chest more than the feet, so it comes up head first.
    const lift = i <= HEAD ? 1.75 : i < KNEE ? 1 : 0.55;
    const slow = Math.exp(-STEP * (0.1 + 4.5 * under));
    v[1] += (G * lift * under - G) * STEP;
    d.was[i] = p;
    d.p[i] = v3.add(p, v3.scale([v[0] * slow, v[1] * slow, v[2] * slow], STEP));
  });
  const pull = (a: number, b: number, far: number, least: boolean) => {
    const along = v3.sub(d.p[b], d.p[a]);
    const now = len(along) || 1e-6;
    if (least && now >= far) return;
    const half = v3.scale(along, (now - far) / now / 2);
    d.p[a] = v3.add(d.p[a], half);
    d.p[b] = v3.sub(d.p[b], half);
  };
  for (let n = 0; n < 6; n++) {
    for (const [a, b, far] of APART) pull(a, b, far, true);
    for (const [a, b, far] of RODS) pull(a, b, far, false);
  }
  if (shove) d.p.forEach((p, i) => {
    const from: V3 = [...p];
    if (!shove(p)) d.was[i] = v3.add(d.was[i], v3.sub(p, from));
  });
}

export interface Pose {
  /** Between the hips; the trunk's axes: its left-to-right, and up. */
  hips: V3;
  across: V3;
  up: V3;
  /** Which way each limb points: arms, thighs, shins, left (-x) then right. */
  arms: [V3, V3];
  thighs: [V3, V3];
  shins: [V3, V3];
}
export function poseOf({ p }: Doll): Pose {
  const mid = (a: number) => v3.scale(v3.add(p[a], p[a + 1]), 0.5);
  const way = (a: number, b: number): V3 => {
    const d = v3.sub(p[b], p[a]);
    return v3.scale(d, 1 / (len(d) || 1));
  };
  const both = (a: number, b: number): [V3, V3] => [way(a, b), way(a + 1, b + 1)];
  const [hips, neck] = [mid(HIP), mid(SHOULDER)];
  const up = v3.sub(neck, hips);
  return { hips, across: way(SHOULDER, SHOULDER + 1), up: v3.scale(up, 1 / (len(up) || 1)), arms: both(SHOULDER, HAND), thighs: both(HIP, KNEE), shins: both(KNEE, FOOT) };
}
