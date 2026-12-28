import type { Bird } from './bird';
import { wet } from './home';
import { ISLANDS, SWAMP, WORLD_CENTER, WORLD_RADIUS, cityReach, upCanal } from './islands';

// Si Buaya, the river's one crocodile: lazy, nosy, and after your slippers, never after you. Lying still he
// is a log. He swims to whoever falls in and steals from them, takes a fish off a hook, and knocks a boat that
// lies too long in his water. Noise sends him off. Offline only, like the traffic. Drawn by client/buaya.ts.

export type Spot = [x: number, z: number];
/** Where he may be found; the first is his home. An islet in the middle of one is swum round. */
export const HAUNTS = [
  { name: 'Paya Bakau', ...SWAMP, r: 22 },
  { name: 'the islet by Kampong Ayer', x: -60, z: 120, r: 32 },
  { name: 'the islet by the RIPAS bridge', x: 200, z: 100, r: 30 },
];

/** Water he can be in. Between the house posts there is room for him. */
export const swims = (x: number, z: number): boolean =>
  wet(x, z) && (Math.hypot(x - WORLD_CENTER[0], z - WORLD_CENTER[1]) < WORLD_RADIUS || upCanal(x, z, 1) || cityReach(x, z, 1));

/** log: afloat with his eyes shut. look: eyes open on the boat. under: gone, to come up elsewhere. hunt: after someone
 * in the water. stalk: after a boat that lies still. thief: after a fish on a line. hooked: he has it. flee: away. */
export type CrocMode = 'log' | 'look' | 'under' | 'hunt' | 'stalk' | 'thief' | 'hooked' | 'flee';
export type CrocEvent = 'blink' | 'sank' | 'greets' | 'hunting' | 'stole' | 'stalks' | 'bump' | 'grab' | 'scared' | 'spooked';

export interface Croc {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** 0 afloat, 1 out of sight. */
  depth: number;
  haunt: number;
  mode: CrocMode;
  /** Seconds in this mode. */
  t: number;
  goal: Spot;
  /** Whom he is after. */
  prey: number | null;
  /** How uneasy visitors make him: at 1 he is gone. */
  wary: number;
  /** Seconds left of showing off the slipper in his jaws. */
  loot: number;
  /** Seconds a boat has lain in his water, and until he may bother one, or a line, or say hello, again. */
  linger: number;
  cool: number;
  fishCool: number;
  hello: number;
  /** Seconds until he may move to another haunt. */
  moves: number;
}

/** What is about him this step. */
export interface Around {
  boat: Spot;
  speed: number;
  /** How far the throttle is open, 0 to 1. */
  revs: number;
  /** Lying idle with nothing to excuse it: he may come and see. */
  idle: boolean;
  /** The horn, or an engine opened up. */
  loud: boolean;
  /** Visitors come to look at him, or police to lead him home: he lets them near. */
  guests: boolean;
  /** Tourists are coming to see him: he is to be found at home, and is shy of them. */
  home: boolean;
  /** The bomoh has had a word: he bothers nobody. */
  calm: boolean;
  /** People in the water whom he has not robbed yet. */
  swimmers: { id: number; x: number; z: number }[];
  /** A hooked fish. */
  fish: Spot | null;
}

/** Metres: he hears a splash; a log opens its eyes; guests are too close; a lying boat is in his water; noise reaches him; he swims to a fish. */
export const EARS = { splash: 110, look: 13, crowd: 4.5, water: 26, noise: 24, fish: 48 };
/** Seconds: a boat may lie there, he takes to make up his mind, to come up again, and to leave boats and lines alone after. */
export const PATIENCE = { linger: 18, think: 4, under: 9, cool: 45, fish: 180 };
/** Shy of visitors: metres at which he first minds them and at which they are on top of him; what he takes on a second for each m/s
 * over `quiet`, for an open throttle and for crowding; what he gets over a second; and below what he lies easy for a picture. */
export const SHY = { from: 40, crowd: 6, speed: 0.3, revs: 0.5, near: 0.7, calms: 0.08, easy: 0.6 };
/** Metres a second he does not mind at `d` metres: a walk far off, a drift beside him. */
export const quiet = (d: number): number => 1 + Math.max(0, Math.min(1, (d - 9) / 25)) * 2.5;
/** Metres from anyone at which he can go elsewhere without its being seen. */
const UNSEEN = 90;

/** Somewhere in a haunt, `apart` metres from `from` if there is such a place. */
export function spotIn(haunt: number, from: Spot = [Infinity, 0], apart = 0, random = Math.random): Spot {
  const h = HAUNTS[haunt];
  let best: Spot = [h.x, h.z];
  let far = -1;
  for (let i = 0; i < 40; i++) {
    const [a, r] = [random() * Math.PI * 2, Math.sqrt(random()) * h.r];
    const s: Spot = [h.x + Math.cos(a) * r, h.z + Math.sin(a) * r];
    // Room to lie in: nose and tail in the water too.
    if (![[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([u, v]) => swims(s[0] + u, s[1] + v))) continue;
    const d = Math.hypot(s[0] - from[0], s[1] - from[1]);
    if (d >= apart) return s;
    if (d > far) [best, far] = [s, d];
  }
  return best;
}

export function newCroc(random = Math.random): Croc {
  const [x, z] = spotIn(0, undefined, 0, random);
  return { x, z, yaw: random() * 6, speed: 0, depth: 0, haunt: 0, mode: 'log', t: 0, goal: [x, z], prey: null, wary: 0, loot: 0, linger: 0, cool: 0, fishCool: 0, hello: 0, moves: 200 };
}

const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-dt * rate));
/** Swim for (x, z) at up to `top` m/s, round whatever is in the way. */
function swimTo(c: Croc, [x, z]: Spot, top: number, dt: number): void {
  const d = Math.hypot(x - c.x, z - c.z);
  let want = Math.atan2(x - c.x, z - c.z);
  // Round an islet by the nearer side.
  const isles = ISLANDS.map((i) => ({ i, off: Math.hypot(i.x - c.x, i.z - c.z) })).filter(({ i, off }) => off < Math.min(d, i.r + 20)).sort((a, b) => a.off - b.off);
  for (const { i, off } of isles) {
    const mid = Math.atan2(i.x - c.x, i.z - c.z);
    const half = Math.asin(Math.min(1, (i.r + 3) / off));
    const by = turned(want - mid);
    if (Math.abs(by) >= half) continue;
    want = mid + (by < 0 ? -half : half);
    break;
  }
  const way = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1].map((a) => want + a).find((a) => [1.5, 4].every((m) => m > d || swims(c.x + Math.sin(a) * m, c.z + Math.cos(a) * m))) ?? want;
  const off = turned(way - c.yaw);
  c.speed = ease(c.speed, d < 0.6 ? 0 : top * Math.max(0.25, Math.cos(off)), 2, dt);
  if (d > 0.6) c.yaw += Math.max(-1.7 * dt, Math.min(1.7 * dt, off));
  const [nx, nz] = [c.x + Math.sin(c.yaw) * c.speed * dt, c.z + Math.cos(c.yaw) * c.speed * dt];
  if (swims(nx, nz)) [c.x, c.z] = [nx, nz];
  else c.speed = 0;
}

/** Off he goes, and comes up in another place. */
export function flee(c: Croc, random = Math.random): void {
  const from: Spot = [c.x, c.z];
  Object.assign(c, { mode: 'flee', t: 0, prey: null, linger: 0, cool: PATIENCE.cool, goal: spotIn(c.haunt, from, HAUNTS[c.haunt].r, random) });
}
/** The police see him home. */
export function sendHome(c: Croc): void {
  c.haunt = 0;
  flee(c);
}
/** Whether he can be seen. */
export const isUp = (c: Croc): boolean => c.depth < 0.5;

/** One step of his day, and what he has just done. */
export function stepCroc(c: Croc, w: Around, dt: number, random = Math.random): CrocEvent | null {
  const to = (mode: CrocMode, e: CrocEvent | null = null) => {
    c.mode = mode;
    c.t = 0;
    return e;
  };
  const dive = (e: CrocEvent | null) => {
    c.goal = spotIn(c.haunt, w.boat, HAUNTS[c.haunt].r, random);
    return to('under', e);
  };
  c.t += dt;
  for (const k of ['loot', 'cool', 'fishCool', 'hello', 'moves'] as const) c[k] = Math.max(0, c[k] - dt);
  const d = Math.hypot(w.boat[0] - c.x, w.boat[1] - c.z);
  const heard = w.loud && d < EARS.noise;
  const minds = w.home && !w.calm && c.mode === 'look' && d < SHY.from;
  const fright = minds ? Math.max(0, w.speed - quiet(d)) * SHY.speed + (d < 30 ? Math.max(0, w.revs - 0.5) * SHY.revs : 0) + (d < SHY.crowd ? SHY.near : 0) : 0;
  c.wary = Math.max(0, Math.min(1, c.wary + (fright || -SHY.calms) * dt));

  // Another haunt, or back to his own from wherever he was driven, when nobody is there to see him go.
  const lost = Math.hypot(c.x - HAUNTS[c.haunt].x, c.z - HAUNTS[c.haunt].z) > HAUNTS[c.haunt].r + 60;
  if (d > UNSEEN && c.mode !== 'hunt' && c.mode !== 'thief' && c.mode !== 'hooked' && (lost || (w.home ? c.haunt !== 0 : c.moves <= 0))) {
    if (w.home || !lost) c.haunt = w.home || random() < 0.55 ? 0 : 1 + Math.floor(random() * (HAUNTS.length - 1));
    [c.x, c.z] = c.goal = spotIn(c.haunt, undefined, 0, random);
    Object.assign(c, { moves: 150 + random() * 100, depth: 1, linger: 0 });
    return to('under');
  }

  if (!w.calm && c.mode !== 'hunt' && c.mode !== 'flee' && c.mode !== 'hooked') {
    const near = w.swimmers.map((s) => ({ s, d: Math.hypot(s.x - c.x, s.z - c.z) })).filter((q) => q.d < EARS.splash).sort((a, b) => a.d - b.d)[0];
    if (near) {
      c.prey = near.s.id;
      return to('hunt', 'hunting');
    }
    if (w.fish && c.mode !== 'thief' && !c.fishCool && Math.hypot(w.fish[0] - c.x, w.fish[1] - c.z) < EARS.fish) {
      c.fishCool = PATIENCE.fish;
      return to('thief');
    }
  }

  let deep = 0;
  let e: CrocEvent | null = null;
  switch (c.mode) {
    case 'log': {
      deep = 0.09; // only his back and brows
      c.speed = ease(c.speed, 0, 1, dt);
      const [nx, nz] = [c.x + 0.07 * dt, c.z + 0.03 * dt]; // the river carries him, as it does a log
      if (swims(nx, nz)) [c.x, c.z] = [nx, nz];
      if (heard) e = dive('sank');
      else if (d < (w.guests || w.calm ? SHY.from - 4 : EARS.look)) e = to('look', w.calm ? null : 'blink');
      break;
    }
    case 'look':
      if (w.guests || w.calm) {
        if (!w.calm && (heard || c.wary >= 1 || (!w.home && d < EARS.crowd))) {
          c.wary = 0.5; // he remembers
          e = dive('spooked');
        }
        else if (d > 45) e = to('log');
        else if (w.calm && d > 9) swimTo(c, w.boat, 1.6, dt); // an old friend
        else {
          c.speed = ease(c.speed, 0, 2, dt);
          c.yaw += Math.max(-0.35 * dt, Math.min(0.35 * dt, turned(Math.atan2(w.boat[0] - c.x, w.boat[1] - c.z) + 1.1 - c.yaw))); // side on, one eye on them
        }
        if (w.calm && d < 13 && !c.hello) {
          c.hello = 60;
          e = 'greets';
        }
      } else if (heard || c.t > 1.7) e = dive('sank');
      break;
    case 'under':
      deep = 1;
      swimTo(c, c.goal, 2.2, dt);
      if (c.t > PATIENCE.under && (Math.hypot(c.goal[0] - c.x, c.goal[1] - c.z) < 2 || (c.t > 25 && !lost))) e = to('log');
      break;
    case 'hunt': {
      const s = w.swimmers.find((q) => q.id === c.prey);
      if (!s || w.calm) flee(c, random);
      else if (heard && c.t > 1) {
        flee(c, random);
        e = 'scared';
      } else if (c.t > PATIENCE.think) {
        const near = Math.hypot(s.x - c.x, s.z - c.z);
        swimTo(c, [s.x, s.z], near < 15 ? 1 : 1.5, dt);
        if (near < 1.8) {
          flee(c, random);
          c.prey = s.id;
          c.loot = 14;
          e = 'stole';
        }
      }
      break;
    }
    case 'stalk':
      deep = 0.22;
      swimTo(c, w.boat, 1.4, dt);
      if (heard || w.speed > 3) {
        flee(c, random);
        e = 'scared';
      } else if (d < 2.6) {
        flee(c, random);
        e = 'bump';
      } else if (w.calm || !w.idle || d > 45) e = dive(null);
      break;
    case 'thief':
      deep = 0.3;
      if (!w.fish) e = dive(null);
      else {
        swimTo(c, w.fish, 4.5, dt);
        if (Math.hypot(w.fish[0] - c.x, w.fish[1] - c.z) < 2) e = to('hooked', 'grab');
      }
      break;
    case 'hooked': // the line leads him; client/main.ts lets him off it
      if (!w.fish) flee(c, random);
      else {
        c.yaw += turned(Math.atan2(w.fish[0] - w.boat[0], w.fish[1] - w.boat[1]) - c.yaw) * Math.min(1, dt * 3);
        [c.x, c.z] = [ease(c.x, w.fish[0], 5, dt), ease(c.z, w.fish[1], 5, dt)];
        c.speed = 3; // thrashing
      }
      break;
    case 'flee':
      // With something to show off he stays up a while.
      deep = c.loot > 6 ? 0 : 1;
      swimTo(c, c.goal, deep ? 3 : 1.8, dt);
      if (c.t > 14) e = dive(null);
  }

  const bored = w.idle && !w.calm && !w.guests && !c.cool && d < EARS.water;
  c.linger = bored ? c.linger + dt : Math.max(0, c.linger - dt);
  if (!e && c.linger > PATIENCE.linger && (c.mode === 'log' || c.mode === 'look' || c.mode === 'under')) {
    c.linger = 0;
    e = to('stalk', 'stalks');
  }
  c.depth = ease(c.depth, deep, 1.8, dt);
  return e;
}

// --- being him (Mama's "mau buaya") -----------------------------------------------------------

/** Under water, how deep, and seconds of breath left. Where he is and which way he goes is kept as a Bird is. */
export interface Swim { down: boolean; depth: number; breath: number; /** Since he last came up. */ up: number }
export const BREATH = 20;
export const newSwim = (): Swim => ({ down: false, depth: 0, breath: BREATH, up: 9 });
/** `throttle` -1 to 1, `turn` 1 is right. */
export function stepSwim(b: Bird, s: Swim, throttle: number, turn: number, dt: number): void {
  s.breath = s.down ? s.breath - dt : Math.min(BREATH, s.breath + dt * 3);
  if (s.breath <= 0) s.down = false;
  s.depth = ease(s.depth, s.down ? 1 : 0, 3, dt);
  s.up = s.down ? 0 : s.up + dt;
  b.speed = ease(b.speed, throttle > 0 ? throttle * (s.down ? 4 : 5.5) : throttle * 1.5, 1.6, dt);
  b.roll = ease(b.roll, turn * 0.25, 4, dt);
  b.yaw -= turn * 1.5 * dt;
  const [dx, dz] = [Math.sin(b.yaw) * b.speed * dt, Math.cos(b.yaw) * b.speed * dt];
  // Along the bank rather than into it.
  if (swims(b.x + dx, b.z + dz)) [b.x, b.z] = [b.x + dx, b.z + dz];
  else if (swims(b.x + dx, b.z)) b.x += dx;
  else if (swims(b.x, b.z + dz)) b.z += dz;
  else b.speed = 0;
}
