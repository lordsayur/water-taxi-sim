import { COOP, YARD, blocked, groundAt, isletY, type Walker } from './home';
import { poseOf, stepDoll, throwDoll, type Doll } from './ragdoll';
import type { V3 } from './boat';

// The chickens that run loose on the player's islet, and the only way to get one: jump, and have a
// hand touch her. All in home axes, [u, y, v]. Every hen carries her own dice, so a jump played
// ahead on a copy comes out exactly as it will: that is how the slow motion knows (`stepLeap`).

export const BREEDS = {
  kampung: { name: 'Ayam kampung', size: 1, tint: '#b5622c' },
  putih: { name: 'White hen', size: 1.05, tint: '#f3ecdc' },
  hitam: { name: 'Black hen', size: 0.95, tint: '#38343c' },
  jago: { name: 'Ayam jago', size: 1.3, tint: '#c8371f' },
} as const;
export type Breed = keyof typeof BREEDS;
/** How many run loose, and how many the cage holds. */
export const [FLOCK, COOP_HOLDS] = [7, 12];

/** What was saved, or pasted from another phone, made safe to use. */
export const readCoop = (raw: unknown): Breed[] =>
  (Array.isArray(raw) ? raw : []).filter((k): k is Breed => typeof k === 'string' && Object.hasOwn(BREEDS, k)).slice(0, COOP_HOLDS);

export interface Hen {
  breed: Breed;
  u: number;
  v: number;
  /** Height of her feet, how high off the ground that is, and how fast she rises. */
  y: number;
  up: number;
  vy: number;
  yaw: number;
  mood: 'peck' | 'walk' | 'flee' | 'held';
  /** Seconds left of it. */
  left: number;
  /** Where she means to go, and how fast she goes. */
  aim: number;
  speed: number;
  /** 1 fresh, 0 run off her feet. */
  breath: number;
  /** Metres run, for the legs. */
  gone: number;
  /** Has made up her mind about the jump that is coming. */
  saw: boolean;
  dice: number;
}

const roll = (h: Hen): number => {
  h.dice = (Math.imul(h.dice, 1664525) + 1013904223) >>> 0;
  return h.dice / 2 ** 32;
};
/** Where a hen can be: on the grass, clear of things. */
export const roams = (u: number, v: number): boolean => v < -3.6 && Math.hypot(u, v - YARD.v) < YARD.r * 0.86 && !blocked(u, v, 0.14);
const ground = (u: number, v: number) => isletY(Math.hypot(u, v - YARD.v) / YARD.r);

export function newHen(breed: Breed, u: number, v: number, seed: number): Hen {
  const h: Hen = { breed, u, v, y: ground(u, v), up: 0, vy: 0, yaw: 0, mood: 'peck', left: 1, aim: 0, speed: 0, breath: 1, gone: 0, saw: false, dice: seed >>> 0 };
  h.yaw = h.aim = roll(h) * Math.PI * 2;
  return h;
}
/** Make the flock up to its number again, away from (u, v). */
export function restock(hens: Hen[], away: { u: number; v: number }, random: () => number = Math.random): void {
  const kinds: Breed[] = ['kampung', 'kampung', 'kampung', 'putih', 'putih', 'hitam', 'jago'];
  for (let tries = 0; hens.length < FLOCK && tries < 500; tries++) {
    const [a, d] = [random() * Math.PI * 2, Math.sqrt(random()) * YARD.r * 0.8];
    const [u, v] = [Math.cos(a) * d, YARD.v + Math.sin(a) * d];
    if (roams(u, v) && Math.hypot(u - away.u, v - away.v) > 6) hens.push(newHen(kinds[Math.floor(random() * kinds.length)], u, v, random() * 2 ** 32));
  }
}

const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Who they have to look out for: creeping up frightens them less than running. */
export interface Threat { u: number; v: number; speed: number; jumping?: boolean }

export function stepHen(h: Hen, threat: Threat | null, dt: number): void {
  if (h.mood === 'held') return;
  h.left -= dt;
  const far = threat ? Math.hypot(h.u - threat.u, h.v - threat.v) : Infinity;
  if (threat && far < (threat.jumping ? 2.6 : 1.4 + 0.9 * threat.speed)) {
    const from = Math.atan2(h.u - threat.u, h.v - threat.v);
    if (h.mood !== 'flee') h.aim = from + (roll(h) - 0.5) * 0.8;
    else if (h.left < 0.3) h.aim = from + (roll(h) - 0.5) * 1.7; // a zigzag
    if (h.mood !== 'flee' || h.left < 0.3) h.left = 0.7 + roll(h) * 0.5;
    h.mood = 'flee';
    if (threat.jumping && !h.saw) {
      h.saw = true;
      // Some see it coming, and are off sideways with a great flapping.
      if (roll(h) < 0.3) {
        h.aim = from + (roll(h) < 0.5 ? -1.3 : 1.3);
        h.vy = 2.4;
      }
    }
  }
  if (!threat?.jumping) h.saw = false;
  if (h.left <= 0) {
    h.mood = h.mood === 'peck' ? 'walk' : 'peck';
    h.left = 1 + roll(h) * 2.5;
    if (h.mood === 'walk') h.aim = h.yaw + (roll(h) - 0.5) * 3;
  }
  const flees = h.mood === 'flee';
  h.breath = Math.max(0, Math.min(1, h.breath + dt * (flees ? -0.22 : 0.16)));
  const pace = flees ? 1.5 + 1.7 * h.breath : h.mood === 'walk' ? 0.5 : 0;
  h.speed += (pace - h.speed) * (1 - Math.exp(-dt * 9));
  if (h.speed > 0.05) {
    // The way she wants, or the nearest to it that is open, on the side she is already turned to.
    const side = angle(h.yaw - h.aim) < 0 ? -1 : 1;
    const open = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7, Math.PI].map((a) => h.aim + a * side)
      .find((a) => [0.35, 0.75].every((d) => roams(h.u + Math.sin(a) * d, h.v + Math.cos(a) * d)));
    if (open !== undefined) h.yaw += Math.max(-9 * dt, Math.min(9 * dt, angle(open - h.yaw)));
    const [u, v] = [h.u + Math.sin(h.yaw) * h.speed * dt, h.v + Math.cos(h.yaw) * h.speed * dt];
    if (roams(u, v)) {
      [h.u, h.v] = [u, v];
      h.gone += h.speed * dt;
    } else if (open !== undefined) h.yaw = open;
  }
  h.vy -= 7 * dt; // the wings bear some of it
  h.up = Math.max(0, h.up + h.vy * dt);
  if (!h.up) h.vy = 0;
  h.y = ground(h.u, h.v) + h.up;
}

// --- the jump -----------------------------------------------------------------------------

export const STEP = 1 / 120;
/** Metres from the hand to the middle of a hen that touches her. */
const TOUCH = 0.16;
const [HANDS, FEET] = [[6, 7], [10, 11]];
/** From shoulder to hand, as the ragdoll has it. */
const ARM = 0.479;
export const middleOf = (h: Hen): V3 => [h.u, h.y + 0.22 * BREEDS[h.breed].size, h.v];

export interface Leap {
  doll: Doll;
  yaw: number;
  /** When the body first hit the ground, or null. */
  landed: number | null;
  /** The hen in hand, and which hand; and when a hand will touch one, once that is foreseen. */
  got: { hen: number; hand: number } | null;
  touch: number | null;
  over: boolean;
  /** The same jump, played on ahead. */
  ahead: { l: Leap; hens: Hen[] } | null;
  /** The last firm ground passed over, to get up on. */
  spot: Walker;
}

/** Off the ground and forward, arms out: far, or low and short at a hen close in front. `twist` -1 to 1 is how badly it goes,
 * `run` how fast he was going, which takes him further. */
export function leap(w: Walker, yaw: number, hens: Hen[], twist: number, run = 0): Leap {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const far = Math.min(4, ...hens.map((h) => {
    const [du, dv] = [h.u - w.u, h.v - w.v];
    const d = Math.hypot(du, dv);
    return (du * s + dv * c) / d > 0.85 ? d : 4;
  }));
  const up = Math.max(0.3, Math.min(2.5, far * 1.1 - 1));
  const air = (up + Math.sqrt(up * up + 4 * 9.81 * 0.3)) / 9.81; // until the hands are down at a hen
  const on = Math.max(2.4, Math.min(5.2, (far - 0.35) / air + 0.6)) + (far < 4 ? 0 : run * 0.5); // at a hen it is measured
  const doll = throwDoll([w.u, w.y + 0.86, w.v], yaw, [s * on, up, c * on], [c * 2.7 + s * twist * 1.6, twist * 1.2, -s * 2.7 + c * twist * 1.6]);
  const l: Leap = { doll, yaw, landed: null, got: null, touch: null, over: false, spot: { ...w }, ahead: null };
  l.ahead = { l: structuredClone(l), hens: structuredClone(hens) };
  return l;
}
/** One step of STEP seconds, for the one who jumps and for the hens; and a few of the copy that runs ahead to
 * see how it ends, spread out like this so that no frame has to work it all out. */
export function stepLeap(l: Leap, hens: Hen[], river: number): void {
  for (let i = 0; i < 4 && l.ahead; i++) {
    const { l: then, hens: flock } = l.ahead;
    stepOnce(then, flock, river);
    if (then.got) l.touch = then.doll.t;
    if (then.got || then.over || (then.landed !== null && then.doll.t > then.landed + REACHES)) l.ahead = null;
  }
  stepOnce(l, hens, river);
}
/** Seconds after landing in which the hands still grab, and before getting up. */
const [REACHES, LIES] = [0.3, 1.3];

function stepOnce(l: Leap, hens: Hen[], river: number): void {
  const { doll: d } = l;
  const before = d.p;
  d.p = [...before];
  const reaching = (l.landed === null || d.t < l.landed + REACHES) && d.wet === null;
  HANDS.forEach((i, e) => {
    if (!reaching && l.got?.hand !== e) return; // the hand with a hen in it holds on to her
    const [sh, was] = [d.p[2 + e], d.was[2 + e]];
    // Both arms straight out ahead, or at the hen if one is about within reach.
    let to: V3 = [Math.sin(l.yaw), -0.08, Math.cos(l.yaw)];
    if (!l.got) for (const h of hens) {
      const m = middleOf(h);
      const way: V3 = [m[0] - sh[0], m[1] - sh[1], m[2] - sh[2]];
      if (Math.hypot(...way) < 1.1 && way[0] * Math.sin(l.yaw) + way[2] * Math.cos(l.yaw) > 0) to = way;
    }
    // Swung there at its full length, or it would push the body over backwards; and stiff: the hand goes
    // along with its shoulder, whichever way the body tumbles.
    const k = 1 / Math.hypot(...to);
    const pull = 1 - Math.exp(-STEP / 0.035);
    const way = d.p[i].map((x, j) => (x - sh[j]) * (1 - pull) + to[j] * k * ARM * pull);
    const full = ARM / (Math.hypot(...way) || 1);
    const at = way.map((x, j) => sh[j] + x * full) as V3;
    d.p[i] = at;
    d.was[i] = at.map((x, j) => x - (sh[j] - was[j])) as V3;
  });
  if (reaching) {
    // The legs run on in the air.
    if (l.landed === null) FEET.forEach((i, e) => { d.was[i] = [d.was[i][0], d.was[i][1] - Math.sin(d.t * 24 + e * Math.PI) * 0.0022, d.was[i][2]]; });
  }
  stepDoll(d, () => river);
  d.p.forEach((p, i) => {
    const [u, , v] = p;
    const y = groundAt(u, v);
    if (y === null) return;
    const [bu, , bv] = before[i];
    if (blocked(u, v, 0.05) && !blocked(bu, bv, 0.05)) { // bounces off it
      d.p[i] = [bu, p[1], bv];
      d.was[i] = [bu + (u - bu) * 0.35, d.was[i][1], bv + (v - bv) * 0.35];
      return;
    }
    const lies = y + (i < 6 ? 0.1 : 0.04);
    if (p[1] >= lies || p[1] < y - 0.5) return;
    const fall = p[1] - d.was[i][1];
    const slide = Math.exp(-STEP * 7);
    d.p[i] = [u, lies, v];
    d.was[i] = [u - (u - d.was[i][0]) * slide, lies + Math.min(0, fall) * 0.42, v - (v - d.was[i][2]) * slide];
    if (i < 6 && l.landed === null) l.landed = d.t;
  });
  const { hips } = poseOf(d);
  const y = groundAt(hips[0], hips[2]);
  if (y !== null && Math.abs(hips[1] - y) < 1.5 && !blocked(hips[0], hips[2])) l.spot = { u: hips[0], v: hips[2], y };
  // It takes them a moment to see what is coming.
  const threat = d.t > 0.22 ? { u: hips[0], v: hips[2], speed: 0, jumping: true } : null;
  for (const h of hens) stepHen(h, threat, STEP);
  if (reaching && !l.got) {
    for (const [hen, h] of hens.entries()) {
      const m = middleOf(h);
      const hand = HANDS.findIndex((i) => Math.hypot(d.p[i][0] - m[0], d.p[i][1] - m[1], d.p[i][2] - m[2]) < TOUCH);
      if (hand < 0 || h.mood === 'held') continue;
      l.got = { hen, hand };
      h.mood = 'held';
      break;
    }
  }
  l.over = d.t > (d.wet ?? l.landed ?? 3) + LIES;
}

/** How fast time goes, 1 as ever: it all but stops as a hand is about to touch a hen. */
export function pace(l: Leap): number {
  if (l.touch === null) return 1;
  const to = l.touch - l.doll.t;
  const near = Math.max(0, Math.min(1, to > 0 ? (0.4 - to) / 0.14 : (0.25 + to) / 0.17));
  return 1 - 0.85 * near;
}

/** Where the i-th one stands in the cage. */
export const roost = (i: number): { u: number; v: number } => ({ u: COOP.u + ((i % 4) - 1.5) * 0.78, v: COOP.v + (Math.floor(i / 4) - 1) * 0.66 });
