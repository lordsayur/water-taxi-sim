import { HULL_B, HULL_RADIUS, createBody, type Body, type Wall } from './boat';
import { BOW_OVER, STAIR_FOOT, type Dock } from './docks';
import { TRANSFER_TIME, quoteFor, startDeparting, transferProgress, type Customer, type DockLayout, type GameState } from './game';
import { alongside, nearestService, type Service } from './harbour';
import { findPath } from './race';

// The other boats on the river: taxis that compete for the same customers, men fishing, the
// river police, the assistance launch that tows a boat out of fuel, and a small cruise ship.
// They run on rails: a route found over the water, followed with a boat's manners, so they never
// get stuck and cost next to nothing. A knock pushes one off its line for a moment. Offline
// only, like the races: online the server owns every boat.
// ponytail: kinematic, they do not feel waves or each other's wash; upgrade path is stepBoat + drive().

export type Point = [number, number];

export interface Vessel {
  name: string;
  body: Body;
  /** Where it is on its line, before any push. */
  at: Point;
  yaw: number;
  path: Point[];
  /** Next point of the path. */
  seg: number;
  /** Go round and round. */
  loop: boolean;
  /** Going astern. */
  back: boolean;
  speed: number;
  /** Knocked off its line by this much, metres; it comes back. */
  push: Point;
  /** Seconds spent held up. */
  held: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function vessel(name: string, at: Point, yaw: number, path: Point[] = [], loop = false): Vessel {
  return { name, body: createBody([at[0], 0, at[1]], yaw), at: [...at], yaw, path, seg: 0, loop, back: false, speed: 0, push: [0, 0], held: 0 };
}

function follow(v: Vessel, path: Point[], back = false): void {
  Object.assign(v, { path, seg: 0, back, held: 0 });
}

const arrived = (v: Vessel) => !v.loop && v.seg >= v.path.length;

/** Move along the path for `dt`, up to `top` m/s, slowing for bends and for the end of it. */
function sail(v: Vessel, dt: number, top: number, turn = 1.4, punch = 1): void {
  const n = v.path.length;
  let want = arrived(v) ? 0 : top;
  if (!arrived(v)) {
    const near = v.path[v.loop ? (v.seg + 1) % n : Math.min(n - 1, v.seg + 1)];
    if (dist(near, v.at) > 0.2) {
      const course = Math.atan2(near[0] - v.at[0], near[1] - v.at[1]) + (v.back ? Math.PI : 0);
      const err = wrap(course - v.yaw);
      v.yaw += clamp(err, turn * dt);
      want *= Math.max(0.12, 1 - Math.abs(err) / 1.1);
    }
    // Close to the end: ease in.
    if (!v.loop && n - v.seg < 12) {
      let left = dist(v.at, v.path[v.seg]);
      for (let i = v.seg + 1; i < n; i++) left += dist(v.path[i], v.path[i - 1]);
      want = Math.min(want, 0.4 + left * 0.4 * punch);
    }
  }
  v.speed += clamp(want - v.speed, (want < v.speed ? 4 : 1.6) * punch * dt);
  let go = v.speed * dt;
  const [fx, fz] = v.at;
  while (go > 0 && !arrived(v)) {
    const to = v.path[v.seg];
    const d = dist(v.at, to);
    if (d > go) {
      v.at = [v.at[0] + ((to[0] - v.at[0]) * go) / d, v.at[1] + ((to[1] - v.at[1]) * go) / d];
      break;
    }
    v.at = [...to];
    go -= d;
    v.seg = v.loop ? (v.seg + 1) % n : v.seg + 1;
  }
  const back = Math.exp(-0.7 * dt);
  v.push = [v.push[0] * back, v.push[1] * back];
  v.body.pos = [v.at[0] + v.push[0], v.body.pos[1], v.at[1] + v.push[1]];
  v.body.vel = [(v.at[0] - fx) / dt, 0, (v.at[1] - fz) / dt];
  v.body.omega = [0, 0, 0];
  v.body.q = [0, Math.sin(v.yaw / 2), 0, Math.cos(v.yaw / 2)];
}

/** After a collision has moved the body: remember it as a push off the line. */
export function shoved(v: Vessel): void {
  v.push = [clamp(v.body.pos[0] - v.at[0], 4), clamp(v.body.pos[2] - v.at[1], 4)];
  v.speed *= 0.6;
}

/** Whether something in `others` is close in front. */
function blocked(v: Vessel, others: { pos: Body['pos']; reach: number }[]): boolean {
  const s = v.back ? -1 : 1;
  const [fx, fz] = [Math.sin(v.yaw) * s, Math.cos(v.yaw) * s];
  return others.some(({ pos, reach }) => {
    const [dx, dz] = [pos[0] - v.at[0], pos[2] - v.at[1]];
    const d = Math.hypot(dx, dz);
    return d < reach && dx * fx + dz * fz > d * 0.7;
  });
}

// --- taxis ------------------------------------------------------------------------------

export interface Taxi {
  v: Vessel;
  /** Their passengers: boarding, aboard or getting off. */
  crew: Customer[];
  state: 'idle' | 'going' | 'landed' | 'leaving';
  goal: number;
  until: number;
  /** Sen taken, and trips made. */
  earned: number;
  trips: number;
}

export const TAXI_NAMES = ['Pak Tuah', 'Awang Leman', 'Dayang Nor'];
const TAXI_SPEED = 8.5;
const TAXI_SEATS = 3;
/** Bow on the stair: metres from the dock's centre to the boat's. */
const LANDED = STAIR_FOOT - BOW_OVER + HULL_RADIUS + HULL_B[2];
/** And to where it turns in, or has backed off to. */
const OFF = 17;

const off = (d: Dock, t: number): Point => [d.pos[0] + Math.sin(d.yaw) * t, d.pos[2] + Math.cos(d.yaw) * t];

// --- the rest ------------------------------------------------------------------------------

/** Anchored, and which way they face. */
const FISHERS: [number, number, number][] = [[-150, -72, 0.6], [36, -134, 2.4], [-90, 124, -1.2], [231, 112, 1.9], [74, -212, 0.2], [-186, 174, -2.6]];
const BEAT: Point[] = [[-255, -20], [-252, 150], [-150, 230], [40, 328], [250, 322], [252, 110], [165, -45], [0, 5], [-110, -95]];
const CRUISE: Point[] = [[-215, -185], [-140, -165], [-60, -255], [20, -300], [120, -312], [190, -290], [200, -350], [100, -385], [-20, -365], [-120, -300], [-190, -240]];
/** The cruise ship, metres. */
export const SHIP = { length: 32, beam: 7.6 };

/** A closed curve through the points. */
export function loopThrough(p: Point[], step = 6): Point[] {
  const at = (i: number) => p[(i + p.length) % p.length];
  return p.flatMap((b, i) => {
    const [a, c, d] = [at(i - 1), at(i + 1), at(i + 2)];
    const n = Math.ceil(dist(b, c) / step);
    return Array.from({ length: n }, (_, k): Point => {
      const t = k / n;
      const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      return [f(0), f(1)];
    });
  });
}

export interface Tow {
  phase: 'coming' | 'towing' | 'done';
  v: Vessel;
  /** Where it takes the boat. */
  to: Service;
}

export interface Traffic {
  taxis: Taxi[];
  fishers: Vessel[];
  police: Vessel[];
  ship: Vessel;
  tow: Tow | null;
  /** The water, for finding ways. */
  grid: Float32Array;
  ways: Map<string, Point[]>;
}

/** Look round corners less than a race does: quick enough to do between two frames. */
const GREED = 2.2;
const way = (grid: Float32Array, a: Point, b: Point): Point[] | null => findPath(grid, a, b, GREED);

export function createTraffic(docks: Dock[], grid: Float32Array): Traffic {
  const beat = BEAT.flatMap((a, i) => way(grid, a, BEAT[(i + 1) % BEAT.length]) ?? []);
  const patrol = (share: number) => {
    const k = Math.floor(beat.length * share);
    const v = vessel('Polis Marin', beat[k], 0, beat, true);
    v.seg = k + 1;
    return v;
  };
  return {
    taxis: TAXI_NAMES.map((name, i): Taxi => {
      const d = docks[[1, 5, 12][i] % docks.length];
      return { v: vessel(name, off(d, OFF), d.yaw), crew: [], state: 'idle', goal: -1, until: i * 2, earned: 0, trips: 0 };
    }),
    fishers: FISHERS.map(([x, z, yaw]) => vessel('', [x, z], yaw)),
    police: [patrol(0), patrol(0.5)],
    ship: vessel('Seri Brunei', CRUISE[0], 1.2, loopThrough(CRUISE), true),
    tow: null,
    grid,
    ways: new Map(),
  };
}

/** Every small boat that can be bumped. */
export const smallBoats = (t: Traffic): Vessel[] => [...t.taxis.map((x) => x.v), ...t.fishers, ...t.police, ...(t.tow ? [t.tow.v] : [])];

/** The ship's side, for collideWalls. */
export function shipWall({ ship }: Traffic): Wall {
  const h = (SHIP.length - SHIP.beam) / 2;
  const [s, c] = [Math.sin(ship.yaw) * h, Math.cos(ship.yaw) * h];
  return { x1: ship.at[0] - s, z1: ship.at[1] - c, x2: ship.at[0] + s, z2: ship.at[1] + c, r: SHIP.beam / 2 };
}

export function stepTraffic(t: Traffic, g: GameState, docks: Dock[], layouts: DockLayout[], player: Body, now: number, dt: number): void {
  sail(t.ship, dt, 2.6, 0.12);
  const ship = { pos: t.ship.body.pos, reach: SHIP.length * 0.75 };
  const me = { pos: player.pos, reach: 13 };
  /** Hold for what is ahead, but not for ever. */
  const move = (v: Vessel, top: number, ahead: { pos: Body['pos']; reach: number }[]) => {
    const wait = blocked(v, ahead);
    v.held = wait ? v.held + dt : Math.max(0, v.held - dt * 2);
    sail(v, dt, wait && v.held < 7 ? 0 : top);
    if (v.held > 10) v.held = 0;
  };
  for (const f of t.fishers) sail(f, dt, 0);
  for (const p of t.police) move(p, 5.5, [me, ship]);
  t.taxis.forEach((x, i) => {
    // The first gives way to nobody, the second to the first, and so on: no standoffs.
    move(x.v, TAXI_SPEED, [me, ship, ...t.taxis.slice(0, i).map((o) => ({ pos: o.v.body.pos, reach: 13 }))]);
    ply(t, x, g, docks, layouts, player, now);
  });
}

/** A taxi's day: find customers, land, let off, take on, back out. */
function ply(t: Traffic, x: Taxi, g: GameState, docks: Dock[], layouts: DockLayout[], player: Body, now: number): void {
  const { v } = x;
  const here = docks[x.goal];
  if (x.state === 'idle' && now >= x.until) {
    x.goal = choose(t, x, g, docks);
    if (x.goal < 0) {
      x.until = now + 2;
      return;
    }
    const d = docks[x.goal];
    const path = way(t.grid, v.at, off(d, OFF));
    if (!path) {
      x.until = now + 2;
      return;
    }
    follow(v, [...path, off(d, OFF), off(d, LANDED + 4), off(d, LANDED)]);
    x.state = 'going';
  } else if (x.state === 'going') {
    if (arrived(v)) {
      x.state = 'landed';
      x.until = now + 1;
    } else if (v.held > 6 && Math.hypot(player.pos[0] - here.pos[0], player.pos[2] - here.pos[2]) < 14) {
      x.state = 'idle'; // the player has the stair: try somewhere else
      x.until = now;
      v.path = [];
      v.seg = 0;
    }
  } else if (x.state === 'landed') {
    for (const c of x.crew.filter((m) => m.phase !== 'aboard' && transferProgress(m, now) >= 1)) {
      if (c.phase === 'boarding') {
        c.phase = 'aboard';
        continue;
      }
      x.crew.splice(x.crew.indexOf(c), 1);
      x.earned += quoteFor(c, docks);
      x.trips++;
      startDeparting(c, c.to, c.destBuilding, layouts, now);
      g.moving.push(c);
    }
    if (now < x.until || x.crew.some((c) => c.phase !== 'aboard')) return;
    const off1 = x.crew.find((c) => c.to === x.goal);
    const on = x.crew.length < TAXI_SEATS && g.docked !== x.goal ? g.waiting.find((c) => c.from === x.goal && c.tour === undefined) : undefined;
    const c = off1 ?? on;
    if (!c) {
      follow(v, [off(here, OFF)], true);
      x.state = 'leaving';
      return;
    }
    if (!off1) {
      g.waiting.splice(g.waiting.indexOf(c), 1);
      const taken = new Set(x.crew.map((m) => m.seat));
      c.seat = [0, 1, 2].find((s) => !taken.has(s)) ?? 0;
      x.crew.push(c);
    }
    Object.assign(c, { phase: off1 ? 'unloading' : 'boarding', legDock: x.goal, moveAt: now, moveDur: TRANSFER_TIME });
    x.until = now + 0.5;
  } else if (x.state === 'leaving' && arrived(v)) {
    x.state = 'idle';
    x.until = now;
    v.back = false;
  }
}

function choose(t: Traffic, x: Taxi, g: GameState, docks: Dock[]): number {
  const away = (i: number) => dist(x.v.at, off(docks[i], OFF));
  const taken = new Set(t.taxis.filter((o) => o !== x).map((o) => o.goal));
  const free = docks.map((_, i) => i).filter((i) => !taken.has(i) && i !== g.docked && i !== x.goal);
  const drops = free.filter((i) => x.crew.some((c) => c.to === i));
  if (drops.length) return drops.reduce((a, b) => (away(b) < away(a) ? b : a));
  const queue = (i: number) => g.waiting.filter((c) => c.from === i && c.tour === undefined).length;
  const worth = (i: number) => queue(i) / (away(i) + 120);
  const calls = free.filter((i) => queue(i) > 0);
  return calls.length ? calls.reduce((a, b) => (worth(b) > worth(a) ? b : a)) : -1;
}

// --- river assistance -------------------------------------------------------------------------

/** Metres a second it comes at and tows at, and the furthest off it is when called: about half a
 * minute for fuel. `punch` is how hard it speeds up, slows and turns. A holed boat gets the fast launch, so waiting beats limping to the workshop. */
const LAUNCH = {
  fuel: { come: 9, tow: 7, callOut: 230, punch: 1 },
  workshop: { come: 16, tow: 20, callOut: 80, punch: 2.5 },
};
/** Rope, metres between the two boats' middles. */
const ROPE = 11;

/** Send for the launch. False if there is no way for it to come or go. */
export function callTow(t: Traffic, at: Point, kind: keyof typeof LAUNCH = 'fuel'): boolean {
  const s = nearestService(kind, at[0], at[1]);
  const path = way(t.grid, alongside(s), at);
  if (!path || path.length < 2) return false;
  // It lies off the player, and starts from no more than its call-out away.
  while (path.length > 2 && dist(path[path.length - 1], at) < ROPE) path.pop();
  let [from, len] = [path.length - 1, 0];
  while (from > 0 && len < LAUNCH[kind].callOut) len += dist(path[from], path[--from]);
  const v = vessel('River Assistance', path[from], 0);
  const next = path[Math.min(path.length - 1, from + 2)];
  v.yaw = Math.atan2(next[0] - v.at[0], next[1] - v.at[1]);
  follow(v, path.slice(from));
  t.tow = { phase: 'coming', v, to: s };
  return true;
}

/** Run the rescue. While towing, returns where the player's boat should be heading. */
export function stepTow(t: Traffic, player: Body, dt: number): Point | null {
  const { tow } = t;
  if (!tow) return null;
  const { v, to } = tow;
  const pace = LAUNCH[to.kind === 'workshop' ? 'workshop' : 'fuel'];
  const at: Point = [player.pos[0], player.pos[2]];
  sail(v, dt, tow.phase === 'coming' ? pace.come : tow.phase === 'towing' ? pace.tow : 4, 1.4 * pace.punch, pace.punch);
  if (tow.phase === 'coming' && arrived(v)) {
    const berth = alongside(to);
    // On past the berth by the length of the rope, so the boat behind ends up at it.
    const below: Point = [berth[0], berth[1] - 12];
    follow(v, [...(way(t.grid, v.at, below) ?? []), below, [berth[0], berth[1] + ROPE]]);
    tow.phase = 'towing';
  }
  if (tow.phase === 'done') {
    if (arrived(v)) t.tow = null;
    return null;
  }
  if (tow.phase !== 'towing') return null;
  if (arrived(v)) {
    tow.phase = 'done';
    const [x, z] = v.at;
    follow(v, [[x + 6, z + 14], [x + 22, z + 40]]);
    return null;
  }
  const d = dist(v.at, at);
  return d > ROPE ? [v.at[0] + ((at[0] - v.at[0]) / d) * ROPE, v.at[1] + ((at[1] - v.at[1]) / d) * ROPE] : at;
}
