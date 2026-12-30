import { v3, type V3 } from './boat';
import { COCONUTS, HOME, groundAt, toHome, type Coconut } from './home';
import type { Pose } from './ragdoll';
import { WIND } from './waves';

// Climbing the coconut palms at home, hand over hand: the player moves one hand or foot at a time,
// and the body goes along with the four of them. Whoever lets go with two at once starts to slip.
// The palm is a spring that the climber's weight bends, the higher up the more. Pure, in the home's
// axes; client/palms.ts draws the palms and client/main.ts the climber.

// --- the palm -----------------------------------------------------------------------------

/** How far its top has moved from where it grew, metres, and how fast that changes; and when each nut picked grows back. */
export interface Palm { bend: [number, number]; vel: [number, number]; picked: number[] }
export const [NUTS, REGROWS] = [5, 240];
export const newPalm = (): Palm => ({ bend: [0, 0], vel: [0, 0], picked: Array(NUTS).fill(0) });
/** Where the middle of the trunk is `h` metres up. It bends as a rod held at its foot, near enough. */
export function trunkAt(t: Coconut, h: number, [bu, bv]: Palm['bend']): V3 {
  const k = (h / t.h) ** 2;
  return [t.u + (Math.cos(t.r) * t.lean + bu) * k, groundAt(t.u, t.v)! + h, t.v + (Math.sin(t.r) * t.lean + bv) * k];
}
/** Swings freely once in this many seconds, and takes a few swings to come to rest. */
const [SWINGS, DAMPING] = [2.3, 0.13];
/** The way the wind blows, in the home's axes. */
const LEE = toHome(HOME.x + WIND.x, HOME.z + WIND.z);
/** `load` is where a climber's weight pulls the top, `blow` the wind as in Air, and `aloft` 0 to 1 how high up it hangs. */
const big = (t: Coconut) => Math.sqrt(t.h / 6.4); // a taller one swings slower and further
export function stepPalm(p: Palm, i: number, time: number, load: [number, number], aloft: number, dt: number, blow = 0.25): void {
  const size = big(COCONUTS[i]);
  const w = (Math.PI * 2) / (SWINGS * size);
  const gust = size * (0.07 + 0.16 * aloft ** 2) * (0.6 + 0.4 * Math.sin(time * 0.23 + i)) * (0.5 + 2 * blow);
  const lean = size * 0.6 * Math.max(0, blow - 0.25); // held over by more than a breath of it
  const wind = [Math.sin(time * 1.1 + i * 2.1) + 0.6 * Math.sin(time * 2.3 + i), Math.sin(time * 0.9 + i * 1.3 + 2) + 0.6 * Math.sin(time * 2.7 + i * 2)];
  for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 60) {
    const h = Math.min(left, 1 / 60);
    for (const e of [0, 1]) {
      p.vel[e] += (w * w * (load[e] + LEE[e] * lean + wind[e] * gust - p.bend[e]) - 2 * DAMPING * w * p.vel[e]) * h;
      p.bend[e] = Math.max(-1.6 * size, Math.min(1.6 * size, p.bend[e] + p.vel[e] * h));
    }
  }
}
export const nutsOn = (p: Palm, time: number): number => p.picked.filter((back) => back <= time).length;
/** Takes one down; false if there is none. */
export function pickNut(p: Palm, time: number): boolean {
  const i = p.picked.findIndex((back) => back <= time);
  if (i < 0) return false;
  p.picked[i] = time + REGROWS;
  return true;
}

// --- the climber --------------------------------------------------------------------------

/** 0 and 1 are the hands, 2 and 3 the feet; the even ones on his -x side, which is on the right seen from behind. */
export interface Limb { h: number; off: boolean; /** Where it was when it was lifted. */ from: number }
export interface Climb {
  tree: number;
  /** Which way from the trunk he hangs. */
  side: number;
  limbs: Limb[];
  /** Height of the hips, as shown: a little behind the limbs. */
  body: number;
  /** 0 firm, 1 the hold is gone. */
  slip: number;
  /** `slide` is a slip of `left` metres, `down` all the way by choice, `off` stepping away from the foot of it. */
  phase: 'climb' | 'slide' | 'down' | 'sit' | 'off';
  left: number;
  speed: number;
  /** Metres he still has to haul himself up, all four together. */
  haul: number;
  /** 0 standing by the trunk, 1 on it; and 0 hanging on, 1 sitting on the crown. */
  on: number;
  sat: number;
  t: number;
}
/** Where a hand or foot is from the hips at ease, and how far it goes down and up from there. */
const [HAND, FOOT] = [{ rest: 0.42, down: 0.42, up: 0.42 }, { rest: -0.42, down: 0.34, up: 0.34 }];
export const reachOf = (i: number) => (i < 2 ? HAND : FOOT);
const LOWEST = 0.5;
/** On a very tall palm every move takes him this many times as far, or he would be at it all day. */
const strideOn = (tree: number) => (COCONUTS[tree].h > 10 ? 3.5 : 1);
/** The hips when the hands are just under the nuts. */
export const topOf = (tree: number): number => COCONUTS[tree].h - 1.05;
/** The palm within a hand's reach, or -1. */
export const palmBy = (u: number, v: number): number => COCONUTS.findIndex((t) => Math.hypot(t.u - u, t.v - v) < 1.15);

export function startClimb(tree: number, u: number, v: number): Climb {
  const t = COCONUTS[tree];
  return { tree, side: Math.atan2(u - t.u, v - t.v), limbs: [0, 1, 2, 3].map((i) => ({ h: 0.85 + reachOf(i).rest, off: false, from: 0 })), body: 0.85, slip: 0, phase: 'climb', left: 0, speed: 0, haul: 0, on: 0, sat: 0, t: 0 };
}
/** The hips, by where the four of them are. */
const middle = ({ limbs }: Climb): number => limbs.reduce((n, l, i) => n + l.h - reachOf(i).rest, 0) / 4;
/** How far up its reach each limb is, 0 to 1. */
const stretch = (c: Climb): number[] => {
  const m = middle(c);
  return c.limbs.map((l, i) => (l.h - reachOf(i).rest - m + reachOf(i).down) / (reachOf(i).down + reachOf(i).up));
};
/** The one to move next: the lowest in its reach, which keeps the others from going on. */
export function nextLimb(c: Climb): number {
  const s = stretch(c);
  return s.indexOf(Math.min(...s));
}
export const atTop = (c: Climb): boolean => c.phase === 'sit' || (c.phase === 'climb' && middle(c) > topOf(c.tree) - 0.04);
/** Take a hand or foot off the trunk, or put it back. False when he is not in a state to. */
export function lift(c: Climb, i: number, off: boolean, p: Palm): boolean {
  if (off && (c.phase !== 'climb' || atTop(c))) return false;
  if (c.limbs[i].off === off) return true;
  c.limbs[i].off = off;
  if (off) c.limbs[i].from = c.limbs[i].h;
  else c.haul += (Math.max(0, c.limbs[i].h - c.limbs[i].from) / 4) * (strideOn(c.tree) - 1);
  // Every hold taken or left gives the palm a push to that side.
  const push = (i % 2 ? 1 : -1) * (off ? 0.35 : -0.55) * (c.body / COCONUTS[c.tree].h) ** 2;
  p.vel[0] -= Math.cos(c.side) * push;
  p.vel[1] += Math.sin(c.side) * push;
  return true;
}
/** Move a limb that is off the trunk by up to `dh`; returns how far it went. The body follows by a quarter of it. */
export function drag(c: Climb, i: number, dh: number): number {
  if (!c.limbs[i].off || c.phase !== 'climb') return 0;
  const m = middle(c);
  const at = c.limbs.map((l, j) => l.h - reachOf(j).rest - m);
  const others = [0, 1, 2, 3].filter((j) => j !== i);
  if (dh > 0) dh = Math.max(0, Math.min(dh, (reachOf(i).up - at[i]) / 0.75, (topOf(c.tree) - m) * 4, ...others.map((j) => (at[j] + reachOf(j).down) * 4)));
  else dh = Math.min(0, Math.max(dh, (-reachOf(i).down - at[i]) / 0.75, (LOWEST - m) * 4, ...others.map((j) => (at[j] - reachOf(j).up) * 4)));
  c.limbs[i].h += dh;
  return dh;
}
const letGo = (c: Climb) => c.limbs.forEach((l) => { l.off = false; });
export function slideDown(c: Climb): void {
  letGo(c);
  Object.assign(c, { phase: 'down', left: Infinity, speed: 0.3, haul: 0 });
}
/** One frame. `fall` when he comes off altogether, `slip` as he starts to slide, `held` when he has caught hold again,
 * `ground` when he is down by himself, `done` when he stands there. */
export function stepClimb(c: Climb, dt: number): 'fall' | 'slip' | 'held' | 'ground' | 'done' | null {
  c.t += dt;
  const ease = (from: number, to: number, long: number) => from + Math.max(-dt / long, Math.min(dt / long, to - from));
  c.on = ease(c.on, c.phase === 'off' ? 0 : 1, 0.35);
  c.sat = ease(c.sat, c.phase === 'sit' ? 1 : 0, 0.6);
  if (c.phase === 'off') return c.on ? null : 'done';
  const loose = c.limbs.filter((l) => l.off).length;
  // Harder to hold on up where it sways.
  c.slip = c.phase !== 'climb' ? c.slip : Math.max(0, Math.min(1, c.slip + dt * (loose > 1 ? (loose - 1) * (0.5 + 0.35 * (c.body / COCONUTS[c.tree].h)) : -0.8)));
  if (c.slip >= 1 && c.phase === 'climb') {
    letGo(c);
    if (loose > 2) return 'fall';
    Object.assign(c, { phase: 'slide', left: 1.3 * Math.sqrt(strideOn(c.tree)), speed: 0.6, haul: 0 });
    return 'slip';
  }
  if (c.phase === 'slide' || c.phase === 'down') {
    if (c.sat) return null; // off the crown first
    c.speed = Math.min(c.phase === 'down' ? 2.4 * strideOn(c.tree) ** 0.8 : 3.2, c.speed + dt * 5);
    const by = Math.min(c.speed * dt, c.left, middle(c) - LOWEST);
    for (const l of c.limbs) l.h -= by;
    c.left -= by;
    c.body = middle(c);
    if (c.body < LOWEST + 0.01) {
      c.phase = 'off';
      return 'ground';
    }
    if (c.left < 0.01) {
      Object.assign(c, { phase: 'climb', slip: 0.3, speed: 0 });
      return 'held';
    }
    return null;
  }
  if (c.haul > 0) {
    const by = Math.min(c.haul, 2.6 * dt, Math.max(0, topOf(c.tree) - middle(c)));
    for (const l of c.limbs) {
      l.h += by;
      l.from += by;
    }
    c.haul = by ? c.haul - by : 0;
  }
  c.body += (middle(c) - c.body) * (1 - Math.exp(-dt * 9));
  return null;
}
/** Where his weight pulls the top of the palm to, and how high up he is, for `stepPalm`. */
export function weight(c: Climb): { load: [number, number]; aloft: number } {
  const aloft = Math.min(1, c.body / COCONUTS[c.tree].h);
  const pull = 0.7 * big(COCONUTS[c.tree]) * aloft ** 2 * (1 - c.sat);
  return { load: [Math.sin(c.side) * pull, Math.cos(c.side) * pull], aloft };
}

// --- how he looks -------------------------------------------------------------------------

const unit = (a: V3): V3 => v3.scale(a, 1 / (Math.hypot(...a) || 1));
const mix = (a: V3, b: V3, k: number): V3 => v3.add(v3.scale(a, 1 - k), v3.scale(b, k));
const [THIGH, SHIN] = [0.39, 0.4];
/** Knee between a hip and a foot, bent towards `out`. */
function knee(hip: V3, foot: V3, out: V3): V3 {
  const d = v3.sub(foot, hip);
  const l = Math.max(0.1, Math.min(THIGH + SHIN - 0.005, Math.hypot(...d)));
  const way = unit(d);
  const along = (THIGH ** 2 + l * l - SHIN ** 2) / (2 * l);
  const off = unit(v3.sub(out, v3.scale(way, out[0] * way[0] + out[1] * way[1] + out[2] * way[2])));
  return v3.add(hip, v3.add(v3.scale(way, along), v3.scale(off, Math.sqrt(Math.max(0, THIGH ** 2 - along ** 2)))));
}
/** His pose on the palm for `Person.limp`, the way he faces, and where his wrists are. */
export function clingPose(c: Climb, p: Palm): { pose: Pose; yaw: number; hands: [V3, V3] } {
  const t = COCONUTS[c.tree];
  const at = (h: number) => trunkAt(t, h, p.bend);
  const out: V3 = [Math.sin(c.side), 0, Math.cos(c.side)];
  const across: V3 = [-out[2], 0, out[0]];
  // Losing his hold, he swings about it and leans out.
  const shake = c.phase === 'slide' ? 0.5 : c.slip;
  const roll = shake * 0.3 * Math.sin(c.t * 11);
  const trunk = unit(v3.sub(at(c.body + 0.3), at(c.body)));
  const cling = {
    hips: v3.add(at(c.body), v3.add(v3.scale(out, 0.33 + 0.08 * shake), v3.scale(across, roll * 0.25))),
    up: unit(v3.add(trunk, v3.add(v3.scale(out, 0.06 + 0.35 * shake), v3.scale(across, roll)))),
  };
  const top = at(t.h);
  const hips = mix(cling.hips, v3.add(top, v3.add([0, 0.3 + 0.35 * Math.sin(c.sat * Math.PI), 0], v3.scale(out, 0.05))), c.sat);
  const up = unit(mix(cling.up, unit(mix([0, 1, 0], trunk, 0.5)), c.sat));
  const point = (x: number, y: number, z: number): V3 => v3.add(hips, v3.add(v3.scale(across, x), v3.add(v3.scale(up, y), v3.scale(out, -z))));
  const limbs = c.limbs.map((l, i): V3 => {
    const x = i % 2 ? 1 : -1;
    const [far, wide] = l.off ? [0.24, 0.2] : i < 2 ? [0.05, 0.1] : [0.1, 0.09];
    const wave = c.phase === 'slide' ? 0.05 * Math.sin(c.t * 23 + i * 2) : 0;
    const held = v3.add(at(l.h), v3.add(v3.scale(out, far), v3.scale(across, x * wide + wave)));
    return mix(held, i < 2 ? point(x * 0.3, -0.02, 0.16) : point(x * 0.13, -0.33, 0.45), c.sat);
  });
  const leg = (i: 0 | 1): [V3, V3] => {
    const x = i ? 1 : -1;
    const hip = point(x * 0.086, 0, 0);
    const k = knee(hip, limbs[2 + i], v3.add(v3.scale(across, x * (1 - 0.9 * c.sat)), v3.add(v3.scale(out, 0.35 - 1.2 * c.sat), [0, 0.5, 0])));
    return [unit(v3.sub(k, hip)), unit(v3.sub(limbs[2 + i], k))];
  };
  const legs = [leg(0), leg(1)];
  const arm = (i: 0 | 1): V3 => unit(v3.sub(limbs[i], point((i ? 1 : -1) * 0.182, 0.405, 0)));
  return {
    pose: { hips, across, up, arms: [arm(0), arm(1)], thighs: [legs[0][0], legs[1][0]], shins: [legs[0][1], legs[1][1]] },
    yaw: c.side + Math.PI,
    hands: [limbs[0], limbs[1]],
  };
}
