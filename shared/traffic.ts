import { BOAT, HULL_RADIUS, PLANK, applyImpulse, collideBoat, collidePillars, collideWalls, createBoat, rotate, stepBoat, v3, type Body, type BoatInput, type Hit, type V3, type Wall, type WaterFn } from './boat';
import { BOW_OVER, STAIR_FOOT, approach, holdStair, type Dock } from './docks';
import { CLOSED } from './careers';
import { TRANSFER_TIME, quoteFor, startDeparting, transferProgress, type Customer, type DockLayout, type GameState } from './game';
import { alongside, nearestService, serviceAt, type Service } from './harbour';
import { containBoat } from './islands';
import { costAt, findPath, type Water } from './race';
import { HOSE, catches, douse, kindle, stepFire, type Fire } from './fire';
import { HULLS } from './rig';

// The other boats on the river: taxis that compete for the same customers, men fishing, the
// river police, a regatta crew at practice, the fire boat, the assistance launch that tows a boat in, and a small cruise ship. The small
// ones are the same boat as the player's (shared/boat.ts), each with a boatman at the throttle
// and tiller who follows a route found over the water: they carry way, heel, feel the waves and
// a knock, and the rope to a towed boat really pulls. Only the ship runs on rails. Offline only,
// like the races: online the server owns every boat.

export type Point = [number, number];

export interface Vessel {
  name: string;
  body: Body;
  /** Read off the body after every step. */
  at: Point;
  yaw: number;
  speed: number;
  path: Point[];
  /** Next point of the path. */
  seg: number;
  /** Go round and round. */
  loop: boolean;
  /** Going astern. */
  back: boolean;
  /** How near the end of the path counts as there, metres. */
  near: number;
  /** The levers, which move no faster than a hand, and the engine (see BoatInput). */
  throttle: number;
  steer: number;
  power: number;
  /** Seconds spent held up, stopped by something, left of backing off it, and without getting on. */
  held: number;
  slow: number;
  freeing: number;
  stuck: number;
  /** Seconds not stepped yet: see FAR. */
  owed: number;
  /** Has vests for whoever he takes, and his permits in order: what the police look for (faultsOf). */
  vests: boolean;
  permits: boolean;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function vessel(name: string, at: Point, yaw: number, path: Point[] = [], loop = false, power = 1): Vessel {
  return { name, body: createBoat([at[0], 0, at[1]], yaw), at: [...at], yaw, speed: 0, path, seg: 0, loop, back: false, near: 2, throttle: 0, steer: 0, power, held: 0, slow: 0, freeing: 0, stuck: 0, owed: 0, vests: true, permits: true };
}

/** Points no more than 2 m apart, for a boatman to look along. */
const evenly = (path: Point[]): Point[] => path.flatMap((b, i) => {
  if (!i) return [b];
  const a = path[i - 1];
  const n = Math.max(1, Math.ceil(dist(a, b) / 2));
  return Array.from({ length: n }, (_, k): Point => [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n]);
});

function follow(v: Vessel, path: Point[], { back = false, near = 2 } = {}): void {
  Object.assign(v, { path: evenly([v.at, ...path]), seg: 0, back, near, held: 0, slow: 0, freeing: 0, stuck: 0 });
}

const arrived = (v: Vessel) => !v.loop && v.seg >= v.path.length;

/** Newtons per m/s that hold a boat back going ahead: her points in the water are only partly under. */
const drag = ({ hull }: Body) => (hull ?? PLANK).spec.drag[2] * 8 * 0.6;

/** The boatman's hands: throttle and tiller to follow the path at up to `top` m/s, easing off
 * for bends, among the stilts and for the end of it. `load` is the drag of a boat in tow. */
function helm(v: Vessel, dt: number, top: number, grid: Float32Array, load = 0): BoatInput {
  const { body, path } = v;
  const n = path.length;
  const f = rotate(body.q, [0, 0, 1]);
  const way = (body.vel[0] * f[0] + body.vel[2] * f[2]) * (v.back ? -1 : 1);
  const on = (k: number) => path[v.loop ? k % n : Math.min(n - 1, k)];
  let [want, err] = [0, 0];
  if (!arrived(v)) {
    const from = v.seg;
    for (let k = from; k < from + 8 && (v.loop || k < n); k++) if (dist(on(k), v.at) < dist(on(v.seg), v.at)) v.seg = k;
    if (v.seg === n - 1 && !v.loop) {
      if (dist(on(v.seg), v.at) < v.near) v.seg = n;
    } else if (dist(on(v.seg), v.at) < 2) v.seg++;
    if (v.loop) v.seg %= n;
    v.stuck = v.seg !== from ? 0 : v.stuck + (top > 0 ? dt : 0);
  }
  if (!arrived(v)) {
    let ahead = v.seg;
    const look = (4 + Math.max(0, way) * 1.2) * (body.hull ?? PLANK).length; // a long boat answers slowly
    while (dist(on(ahead), v.at) < look && ahead < v.seg + 14 && (v.loop || ahead < n - 1)) ahead++;
    const aim = on(ahead);
    err = wrap(Math.atan2(aim[0] - v.at[0], aim[1] - v.at[1]) + (v.back ? Math.PI : 0) - v.yaw);
    want = top * Math.max(v.back ? 0.6 : 0.3, 1 - 0.85 * Math.min(1, Math.abs(err) / 1.2)) / (1 + 0.1 * (costAt(grid, v.at) - 1));
    if (!v.loop && n - v.seg < 60) want = Math.min(want, 0.35 + Math.sqrt(0.55 * (dist(on(v.seg), v.at) + (n - 1 - v.seg) * 2)));
  }
  // Wedged against something: back off, then try again.
  v.slow = want > 0.8 && way < 0.35 && v.freeing <= 0 ? v.slow + dt : 0;
  if (v.slow > 2.5) [v.slow, v.freeing] = [0, 2.2];
  const freeing = v.freeing > 0;
  if (freeing) v.freeing -= dt;
  const s = v.back !== freeing ? -1 : 1; // the way the propeller is to push
  const push = freeing ? -BOAT.reverse * v.power : (want * (drag(body) + load) + (want - way) * 900) / BOAT.thrust;
  // Coasting does for a little too fast; for more, or to stop, she is put astern.
  let lever = push < 0 && want > 0 && way - want < 1 ? 0 : (push * s) / v.power;
  // Round in little room: a burst of throttle with the tiller hard over.
  if (want > 0 && Math.abs(err) > 0.9 && !freeing && v.power >= 1 && v.power < 2) lever = s * Math.max(0.32 / v.power, lever * s);
  const turn = clamp(-(err * 1.8 - body.omega[1] * 1.1), 1) * (v.throttle < 0 ? -1 : 1);
  v.throttle += clamp(Math.max(BOAT.reverse, Math.min(1, lever)) - v.throttle, (load ? 0.8 : 1.8) * dt);
  v.steer += clamp(turn - v.steer, 4 * dt);
  return { throttle: v.throttle, steer: v.steer, power: v.power };
}

/** One step on the water, with everything that does not move. */
function sail(v: Vessel, input: BoatInput, dt: number, sea: number, water: WaterFn, { pillars, walls }: Water): void {
  const { body } = v;
  stepBoat(body, dt, sea, input, water);
  collidePillars(body, pillars);
  collideWalls(body, walls);
  containBoat(body);
  if (rotate(body.q, [0, 1, 0])[1] < 0.15) Object.assign(body, createBoat(body.pos, v.yaw, body.hull)); // over she went: right her
  read(v);
}

function read(v: Vessel): void {
  const { pos, vel, q } = v.body;
  const f = rotate(q, [0, 0, 1]);
  v.at = [pos[0], pos[2]];
  v.yaw = Math.atan2(f[0], f[2]);
  v.speed = Math.hypot(vel[0], vel[2]);
}

/** Lying to an anchor: let drift, swing and rock, and brought gently back. */
function anchored(v: Vessel, dt: number): void {
  const [home] = v.path;
  const { body } = v;
  const [dx, dz] = [home[0] - body.pos[0], home[1] - body.pos[2]];
  const k = Math.min(0.12, 0.5 / (Math.hypot(dx, dz) || 1)) * (body.hull ?? PLANK).length ** 3; // the waves shove a long side harder
  body.vel = [body.vel[0] + (dx * k - body.vel[0] * 0.3) * dt, body.vel[1], body.vel[2] + (dz * k - body.vel[2] * 0.3) * dt];
  body.omega = [body.omega[0], body.omega[1] + (0.15 * wrap(v.steer - v.yaw) - 0.4 * body.omega[1]) * dt, body.omega[2]];
}

/** The ship, on rails: along her loop at `top` m/s, turning as slowly as she would. */
function cruise(v: Vessel, dt: number, top: number, turn: number): void {
  const n = v.path.length;
  const near = v.path[(v.seg + 1) % n];
  v.yaw += clamp(wrap(Math.atan2(near[0] - v.at[0], near[1] - v.at[1]) - v.yaw), turn * dt);
  v.speed += clamp(top - v.speed, 1.6 * dt);
  const to = v.path[v.seg];
  const d = dist(v.at, to);
  const go = Math.min(d, v.speed * dt);
  if (d > 0) v.at = [v.at[0] + ((to[0] - v.at[0]) * go) / d, v.at[1] + ((to[1] - v.at[1]) * go) / d];
  if (go === d) v.seg = (v.seg + 1) % n;
  v.body.vel = [Math.sin(v.yaw) * v.speed, 0, Math.cos(v.yaw) * v.speed];
  v.body.pos = [v.at[0], v.body.pos[1], v.at[1]];
  v.body.q = [0, Math.sin(v.yaw / 2), 0, Math.cos(v.yaw / 2)];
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
  state: 'idle' | 'going' | 'landed' | 'leaving' | 'limping' | 'mending';
  /** Metres a second he drives at, and how much he likes to be first where the player is headed, 0 to 1. */
  pace: number;
  /** His engine in open water: at the stairs everyone goes gently (see BoatInput). */
  power: number;
  greed: number;
  /** Burnt, until the workshop has seen to her. */
  charred: boolean;
  goal: number;
  until: number;
  /** When it set out, came in or backed off. */
  since: number;
  /** Sen taken, and trips made. */
  earned: number;
  trips: number;
}

/** Name, pace in m/s, engine (see BoatInput), greed, and the dock each starts the day at. */
const TAXIS: [name: string, pace: number, power: number, greed: number, dock: number][] = [
  ['Pak Tuah', 9.5, 1, 0, 1], ['Awang Leman', 10.5, 1.2, 0.4, 5], ['Dayang Nor', 10, 1, 0.2, 20],
  ['Bang Mail', 12, 1.5, 1, 9], ['Acil Piah', 9.5, 1, 0.1, 17], ['Si Buyung', 12.5, 1.5, 1, 24],
];
export const TAXI_NAMES = TAXIS.map(([name]) => name);
const TAXI_SEATS = 3;
/** Bow on the stair: metres from the dock's centre to the boat's. */
const LANDED = STAIR_FOOT - BOW_OVER + HULL_RADIUS + PLANK.bow[2];
/** And to where it turns in, or has backed off to. */
const OFF = 20;

const off = (d: Dock, t: number): Point => [d.pos[0] + Math.sin(d.yaw) * t, d.pos[2] + Math.cos(d.yaw) * t];

// --- the rest ------------------------------------------------------------------------------

/** Anchored, and which way they face. */
const FISHERS: [number, number, number][] = [[-208, 62, 0.6], [-20, 330, 2.4], [40, -345, -1.2], [246, -276, 1.9], [398, -478, 0.2], [170, 560, -2.6]];
const BEAT: Point[] = [[-255, -20], [-252, 150], [-170, 262], [-20, 345], [85, 375], [-20, 330], [-60, 140], [-28, 8], [-136, -20], [-136, -170], [-40, -310], [190, -270], [345, -300], [60, -340], [-225, -190]];
const CRUISE: Point[] = [[420, -443], [500, -441], [560, -455], [610, -485], [655, -530], [650, -590], [600, -636], [520, -640], [440, -620], [404, -560], [394, -490]];
/** Where the fire boat lies, and which way she faces. */
const FIRE_STATION: { at: Point; yaw: number } = { at: [-258, -170], yaw: 1.2 };
/** The regatta crew's run: from where they rest, down the city front past Yayasan, round and back. */
const PRACTICE: Point[] = [[-212, -180], [-232, -115], [-248, -40], [-250, 40], [-248, 120], [-240, 180], [-215, 232], [-188, 222], [-196, 192], [-238, 150], [-246, 80], [-246, 0], [-240, -80], [-205, -125]];
const REST_YAW = -0.95;
/** Metres a second they paddle at, their push (they train: more than HULLS.regatta.paddled), and seconds they rest between runs. */
const PADDLE = { speed: 6.5, power: 0.8, first: 45, rest: 180 };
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
  phase: 'coming' | 'righting' | 'towing' | 'done';
  /** Called only to turn her upright: no tow after it. */
  right: boolean;
  v: Vessel;
  /** Where it takes the boat. */
  to: Service;
  /** Metres of rope out, hauled in once it is fast. */
  line: number;
  /** Seconds since the call, then since it let go. */
  clock: number;
}

export interface Brigade {
  v: Vessel;
  phase: 'home' | 'out' | 'back';
  /** What she is going to, or playing her hoses on. */
  target: Fire | null;
  spraying: boolean;
  /** The player is the fire brigade: she stays in and leaves it to them. */
  off: boolean;
}

export type Trouble = 'flipped' | 'holed' | 'dry';
export interface Casualty {
  v: Vessel;
  trouble: Trouble;
  /** Where she is to be towed. */
  to: Service | null;
  /** Metres of rope out, or null with none on her. */
  line: number | null;
  /** Seconds she has been rolled upright for, 0 before that. */
  righting: number;
  /** Seen to, and how long ago, seconds. */
  done: number | null;
  /** Where the rope was made fast. */
  from: Point;
}

export interface Traffic {
  taxis: Taxi[];
  fishers: Vessel[];
  /** The one of them who now and then fishes where it is closed: in which of CLOSED, or null; whether he is on his way
   * home, sent off; and when he next thinks of going. */
  poacher: { v: Vessel; zone: number | null; leaving: boolean; until: number };
  /** Carrying goods round the river. */
  cargo: Vessel[];
  /** The boat in trouble that a player of the river assistance is called to. */
  casualty: Casualty | null;
  police: Vessel[];
  /** The racing perahu with a child dancing on her bow: resting, and now and then `out` at practice. */
  regatta: { v: Vessel; out: boolean; until: number };
  ship: Vessel;
  tow: Tow | null;
  /** Every boat alight just now, and the boat that puts them out. */
  fires: Fire[];
  brigade: Brigade;
  /** The water, for finding ways. */
  grid: Float32Array;
  world: Water;
}

/** Look round corners less than a race does: quick enough to do between two frames. */
const GREED = 2.2;
const way = (grid: Float32Array, a: Point, b: Point): Point[] | null => findPath(grid, a, b, GREED);

export function createTraffic(docks: Dock[], grid: Float32Array, world: Water): Traffic {
  const beat = BEAT.flatMap((a, i) => way(grid, a, BEAT[(i + 1) % BEAT.length]) ?? []);
  const patrol = (share: number, name = 'Polis Marin') => {
    const k = Math.floor(beat.length * share);
    const v = vessel(name, beat[k], Math.atan2(beat[k + 2][0] - beat[k][0], beat[k + 2][1] - beat[k][1]), beat, true);
    v.seg = k + 1;
    return v;
  };
  const police = [patrol(0), patrol(0.5)];
  for (const v of police) v.body = createBoat(v.body.pos, v.yaw, HULLS.speed.shape); // as client/patrol.ts draws her
  // Round the same way at the same pace, so that they never have to pass each other.
  const cargo = [patrol(0.25, 'Pak Karim, cargo'), patrol(0.75, 'Haji Din, cargo')];
  cargo[1].permits = false;
  const fishers = FISHERS.map(([x, z, yaw]) => ({ ...vessel('', [x, z], yaw, [[x, z]]), steer: yaw }));
  const regatta = vessel('Regatta crew', PRACTICE[0], REST_YAW, [PRACTICE[0]], false, PADDLE.power);
  regatta.body = createBoat([PRACTICE[0][0], 0, PRACTICE[0][1]], REST_YAW, HULLS.regatta.shape);
  regatta.steer = REST_YAW;
  const engineBoat = vessel('Bomba', FIRE_STATION.at, FIRE_STATION.yaw, [FIRE_STATION.at], false, TWIN.power);
  engineBoat.body = createBoat(engineBoat.body.pos, FIRE_STATION.yaw, HULLS.speed.shape);
  engineBoat.steer = FIRE_STATION.yaw;
  return {
    taxis: TAXIS.map(([name, pace, power, greed, dock], i): Taxi => {
      const d = docks[dock % docks.length];
      return { v: vessel(name, off(d, OFF), d.yaw), pace, power, greed, charred: false, crew: [], state: 'idle', goal: -1, until: i * 2, since: 0, earned: 0, trips: 0 };
    }),
    fishers,
    poacher: { v: fishers[fishers.length - 1], zone: null, leaving: false, until: 20 },
    police,
    cargo,
    casualty: null,
    regatta: { v: regatta, out: false, until: PADDLE.first },
    ship: vessel('Seri Brunei', CRUISE[0], 1.2, loopThrough(CRUISE), true),
    tow: null,
    fires: [],
    brigade: { v: engineBoat, phase: 'home', target: null, spraying: false, off: false },
    grid,
    world,
  };
}

/** Every small boat that can be bumped. */
export const smallBoats = (t: Traffic): Vessel[] => [...t.taxis.map((x) => x.v), ...t.fishers, ...t.police, ...t.cargo, t.regatta.v, t.brigade.v, ...(t.tow ? [t.tow.v] : []), ...(t.casualty ? [t.casualty.v] : [])];

/** The ship's side, for collideWalls. */
export function shipWall({ ship }: Traffic): Wall {
  const h = (SHIP.length - SHIP.beam) / 2;
  const [s, c] = [Math.sin(ship.yaw) * h, Math.cos(ship.yaw) * h];
  return { x1: ship.at[0] - s, z1: ship.at[1] - c, x2: ship.at[0] + s, z2: ship.at[1] + c, r: SHIP.beam / 2 };
}

/** Boats further than this from the player take coarser steps, seconds: nobody is close enough to see. */
const FAR = { from: 150, step: 1 / 45 };
/** The same on a slow device, where those nearby take coarser steps too. */
const FAR_LIGHT = { from: 80, step: 1 / 30, near: 1 / 60 };

/** Everyone else on the water for one step. `water` is the river they float on; `light` spares a slow device. */
export function stepTraffic(t: Traffic, g: GameState, docks: Dock[], layouts: DockLayout[], player: Body, now: number, step: number, sea: number, water: WaterFn, light = false): void {
  cruise(t.ship, step, 2.6, 0.12);
  const world = { pillars: t.world.pillars, walls: [...t.world.walls, shipWall(t)] };
  const ship = { pos: t.ship.body.pos, reach: SHIP.length * 0.75 };
  const me = { pos: player.pos, reach: 13 };
  const crew = { pos: t.regatta.v.body.pos, reach: 16 };
  const lame = t.casualty ? [{ pos: t.casualty.v.body.pos, reach: 14 }] : [];
  /** How long to step this one for now: 0 is not yet. */
  const due = (v: Vessel): number => {
    v.owed += step;
    const far = light ? FAR_LIGHT : FAR;
    if (v.owed < far.step && dist(v.at, [player.pos[0], player.pos[2]]) > far.from) return 0;
    if (light && v.owed < FAR_LIGHT.near - 1e-9) return 0;
    const s = v.owed;
    v.owed = 0;
    return s;
  };
  /** Hold for what is ahead, but not for ever. */
  const move = (v: Vessel, dt: number, top: number, ahead: { pos: Body['pos']; reach: number }[]) => {
    const wait = blocked(v, ahead);
    v.held = wait ? v.held + dt : Math.max(0, v.held - dt * 2);
    sail(v, helm(v, dt, wait && v.held < 7 ? 0 : top, t.grid), dt, sea, water, world);
    if (v.held > 10) v.held = 0;
    // ponytail: hopelessly wedged and out of sight, it is lifted back onto its way; upgrade path is planning round what it hit.
    if (v.stuck > 40 && !arrived(v) && dist(v.at, [player.pos[0], player.pos[2]]) > 120) {
      const [x, z] = v.path[v.seg];
      Object.assign(v.body, createBoat([x, 0, z], v.yaw, v.body.hull));
      v.stuck = 0;
      read(v);
    }
  };
  poach(t, player, now);
  for (const f of t.fishers) {
    const dt = due(f);
    if (!dt) continue;
    if (f === t.poacher.v && t.poacher.leaving) {
      move(f, dt, 6, [me, ship, crew, ...lame]);
      continue;
    }
    anchored(f, dt);
    sail(f, { throttle: 0, steer: 0 }, dt, sea, water, world);
  }
  for (const p of [...t.police, ...t.cargo]) {
    const dt = due(p);
    if (dt) move(p, dt, 5.5, [me, ship, crew, ...lame]);
  }
  if (t.casualty) {
    const dt = due(t.casualty.v);
    if (dt) adrift(t.casualty.v, dt, sea, water, world);
  }
  practise(t, now, due(t.regatta.v), (v, dt) => move(v, dt, PADDLE.speed, [{ ...me, reach: 18 }, ship, ...[...t.taxis.map((x) => x.v), ...t.police].map((o) => ({ pos: o.body.pos, reach: 18 }))]), (v, dt) => sail(v, { throttle: 0, steer: 0 }, dt, sea, water, world));
  stepFires(t, player, step);
  runBrigade(t, player, now, due(t.brigade.v), (v, dt, top) => {
    const input = helm(v, dt, top, t.grid);
    v.body.omega = [v.body.omega[0], v.body.omega[1] - (input.steer * (input.throttle < 0 ? -1 : 1) * TWIN.turn * dt) / BOAT.inertia[1], v.body.omega[2]];
    sail(v, input, dt, sea, water, world);
  }, (v, dt) => sail(v, { throttle: 0, steer: 0 }, dt, sea, water, world));
  t.taxis.forEach((x, i) => {
    const dt = due(x.v);
    if (!dt) return;
    if (fireOn(t, x.v.body)) { // nobody at the helm: they are all at the other end of her
      x.charred = true;
      x.state = 'limping';
      for (const c of x.crew) c.phase = 'aboard';
      follow(x.v, []);
      sail(x.v, { throttle: 0, steer: 0 }, dt, sea, water, world);
      return;
    }
    if (x.state === 'landed') {
      Object.assign(x.v, { throttle: 0, steer: 0 });
      holdStair(x.v.body, docks, dt);
      sail(x.v, { throttle: 0, steer: 0 }, dt, sea, water, world);
    } else {
      x.v.power = x.goal >= 0 && dist(x.v.at, off(docks[x.goal], OFF)) < 45 ? 1 : x.power;
      // The first gives way to nobody, the second to the first, and so on: no standoffs.
      move(x.v, dt, x.v.back ? 3 : x.charred ? 4.5 : x.pace, [me, ship, crew, ...lame, ...t.taxis.slice(0, i).map((o) => ({ pos: o.v.body.pos, reach: 13 + x.v.speed }))]);
    }
    ply(t, x, g, docks, layouts, player, now);
  });
  const all = smallBoats(t);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    if (dist(all[i].at, all[j].at) >= 13 || !collideBoat(all[i].body, all[j].body, bump)) continue;
    for (const v of [all[i], all[j]]) if (t.taxis.some((x) => x.v === v) && catches(bump.impact)) ignite(t, v.body);
  }
}
const bump: Hit = { x: 0, z: 0, impact: 0 };

// --- what the police look for ------------------------------------------------------------------

/** What is wrong aboard: passengers without a vest, and permits missing for tourists or for goods. */
export function faultsOf(t: Traffic, v: Vessel): { bare: number; permits: boolean } {
  const crew = t.taxis.find((x) => x.v === v)?.crew.filter((c) => c.phase === 'aboard') ?? [];
  return { bare: crew.filter((c) => !c.vest).length, permits: !v.permits && (t.cargo.includes(v) || crew.some((c) => c.tourist)) };
}
/** Where he lies when he keeps the law, and how long until he is tempted again, seconds. */
const LAWFUL = FISHERS[FISHERS.length - 1];
const TEMPTED = 150;
/** He goes to closed water and back unseen; sent off, he sails. */
function poach({ poacher: p, grid }: Traffic, player: Body, now: number): void {
  const { v } = p;
  const lie = ([x, z]: Point, yaw: number) => {
    Object.assign(v, { path: [[x, z]], seg: 0, throttle: 0, steer: yaw });
    p.leaving = false;
  };
  if (p.leaving) {
    if (arrived(v) || v.stuck > 40) lie(v.at, v.yaw);
    return;
  }
  if (p.zone !== null || now < p.until) return;
  p.until = now + 10;
  const unseen = ([x, z]: Point) => Math.hypot(x - player.pos[0], z - player.pos[2]) > 200;
  const zone = Math.floor(Math.random() * CLOSED.length);
  const { spot } = CLOSED[zone];
  if (!unseen(v.at) || !unseen(spot) || costAt(grid, spot) > 5) return;
  const yaw = Math.random() * 6;
  Object.assign(v.body, createBoat([spot[0], 0, spot[1]], yaw));
  read(v);
  lie(spot, yaw);
  p.zone = zone;
}
/** Fined, he packs up and goes. */
export function sendOff(t: Traffic, now: number): void {
  const { poacher: p, grid } = t;
  Object.assign(p, { zone: null, leaving: true, until: now + TEMPTED });
  follow(p.v, way(grid, p.v.at, [LAWFUL[0], LAWFUL[1]]) ?? [], { near: 6 });
}

// --- boats in trouble, for a player of the river assistance --------------------------------------

/** Metres off at which one can be helped, and at which a towed one has arrived; and seconds and metres after which she is gone. */
export const HELP = { reach: 15, berth: 17, stays: 60, gone: 80 };
/** A boat in trouble somewhere on the river, not too near to `me` nor too far. False if no place was found. */
export function strand(t: Traffic, me: Point, trouble: Trouble, random = Math.random): boolean {
  const { path } = t.police[0]; // open water all the way
  for (let tries = 0; tries < 40; tries++) {
    const [x, z] = path[Math.floor(random() * path.length)];
    const [a, r] = [random() * 2 * Math.PI, 12 + random() * 14];
    const at: Point = [x + Math.cos(a) * r, z + Math.sin(a) * r];
    const d = dist(at, me);
    if (d < 110 || d > (tries < 20 ? 380 : 700) || costAt(t.grid, at) > 1.01 || [...smallBoats(t), t.ship].some((v) => dist(v.at, at) < 25) || !way(t.grid, me, at)) continue;
    const v = vessel(['Si Amit', 'Kak Ros', 'Pak Long'][Math.floor(random() * 3)], at, random() * 6);
    if (trouble === 'flipped') {
      const [s, c, i, j] = [Math.sin(v.yaw / 2), Math.cos(v.yaw / 2), Math.sin(1.4), Math.cos(1.4)];
      v.body.q = [s * i, s * j, c * i, c * j];
    }
    t.casualty = { v, trouble, to: trouble === 'flipped' ? null : nearestService(trouble === 'dry' ? 'fuel' : 'workshop', ...at), line: null, righting: 0, done: null, from: at };
    return true;
  }
  return false;
}
/** Nobody at her helm; and she may well be upside down. */
function adrift(v: Vessel, dt: number, sea: number, water: WaterFn, { pillars, walls }: Water): void {
  stepBoat(v.body, dt, sea, { throttle: 0, steer: 0 }, water);
  collidePillars(v.body, pillars);
  collideWalls(v.body, walls);
  containBoat(v.body);
  read(v);
}
/** Start on her, from close by: roll her upright, or make the rope fast. */
export function helpHer(t: Traffic, player: Body): void {
  const c = t.casualty;
  if (!c || c.done !== null || dist(c.v.at, [player.pos[0], player.pos[2]]) > HELP.reach) return;
  if (c.trouble === 'flipped') return void (c.righting ||= 1e-6);
  const [ra, rb] = ropeEnds(player, c.v.body);
  c.line = Math.hypot(...v3.sub(v3.add(player.pos, ra), v3.add(c.v.body.pos, rb)));
  c.from = [...c.v.at];
}
/** One step of the help. 'upright' or 'delivered' once, when it is done. */
export function stepCasualty(t: Traffic, player: Body, dt: number): 'upright' | 'delivered' | null {
  const c = t.casualty;
  if (!c) return null;
  const { body } = c.v;
  if (c.done !== null) {
    c.done += dt;
    body.vel = [body.vel[0] * (1 - dt), body.vel[1], body.vel[2] * (1 - dt)];
    if (c.done > HELP.stays || dist(c.v.at, [player.pos[0], player.pos[2]]) > HELP.gone) t.casualty = null;
    return null;
  }
  if (c.righting) {
    c.righting += dt;
    if (!rollUp(body)) {
      if (c.righting < RIGHTING.patience) return null;
      Object.assign(body, createBoat(body.pos, c.v.yaw, body.hull)); // she would not come: set her right
    }
    c.done = 0;
    return 'upright';
  }
  if (c.line === null || !c.to) return null;
  const rope = { line: c.line };
  pull(rope, player, body, dt);
  c.line = rope.line;
  steadied(body, dt);
  if (dist(c.v.at, alongside(c.to)) > HELP.berth) return null;
  Object.assign(c, { line: null, done: 0 });
  return 'delivered';
}

// --- fire ------------------------------------------------------------------------------------

export const fireOn = (t: Traffic, body: Body): Fire | undefined => t.fires.find((f) => f.body === body);
/** Set a boat alight, unless she is already, or is still black from the last time. */
export function ignite(t: Traffic, body: Body): void {
  if (!fireOn(t, body) && !t.taxis.some((x) => x.v.body === body && x.charred)) t.fires.push(kindle(body));
}
function stepFires(t: Traffic, player: Body, dt: number): void {
  // The player's own is out only when main has seen it: it reads `heat`.
  t.fires = t.fires.filter((f) => stepFire(f, dt) || f.body === player);
}

/** Metres a second she comes at; how far off she stands to spray; and the furthest off she sets out from, unseen. */
const BRIGADE = { come: 13, stand: 15, callOut: 260 };
/** The fire boat's work: out to the nearest fire, the player's first, both guns on it, and home again. */
function runBrigade(t: Traffic, player: Body, now: number, dt: number, drive: (v: Vessel, dt: number, top: number) => void, lie: (v: Vessel, dt: number) => void): void {
  if (!dt) return;
  const { brigade: b } = t;
  const { v } = b;
  const me: Point = [player.pos[0], player.pos[2]];
  const place = (f: Fire): Point => [f.body.pos[0], f.body.pos[2]];
  /** Set course for the fire. */
  const course = (f: Fire): void => {
    const path = way(t.grid, v.at, place(f));
    if (!path) return void (v.slow = 0);
    while (path.length > 2 && dist(path[path.length - 1], place(f)) < BRIGADE.stand) path.pop();
    if (b.phase === 'home' && dist(v.at, me) > FAR.from) {
      // ponytail: she sets out from no further than this, as the launch does; upgrade path is more than one station.
      let [from, len] = [path.length - 1, 0];
      while (from > 0 && len < BRIGADE.callOut) len += dist(path[from], path[--from]);
      if (from > 0 && dist(path[from], me) > FAR.from) {
        const next = path[Math.min(path.length - 1, from + 2)];
        Object.assign(v.body, createBoat([path[from][0], 0, path[from][1]], Math.atan2(next[0] - path[from][0], next[1] - path[from][1]), v.body.hull));
        read(v);
        path.splice(0, from);
      }
    }
    follow(v, path, { near: 6 });
    b.phase = 'out';
  };
  if (b.target && !t.fires.includes(b.target)) b.target = null;
  if (!b.target && !b.off && t.fires.length) {
    b.target = fireOn(t, player) ?? t.fires.reduce((p, q) => (dist(place(q), v.at) < dist(place(p), v.at) ? q : p));
    course(b.target);
  }
  b.spraying = false;
  if (b.target) {
    const d = dist(place(b.target), v.at);
    b.spraying = d < BRIGADE.stand + 7;
    if (b.spraying) douse(b.target, HOSE.douse * dt);
    if (d < BRIGADE.stand + 3 && !arrived(v)) v.path = [];
    if ((arrived(v) && d > BRIGADE.stand + 7) || v.stuck > 12) course(b.target);
    drive(v, dt, BRIGADE.come);
  } else if (b.phase === 'out') {
    b.phase = 'back';
    follow(v, [...(way(t.grid, v.at, FIRE_STATION.at) ?? []), FIRE_STATION.at], { near: 8 });
  } else if (b.phase === 'back') {
    drive(v, dt, 7);
    if (!arrived(v)) return;
    b.phase = 'home';
    Object.assign(v, { path: [FIRE_STATION.at], steer: FIRE_STATION.yaw, throttle: 0 });
  } else {
    anchored(v, dt);
    lie(v, dt);
  }
}

/** The regatta crew: rest at anchor, then a run down the city front and back. */
function practise({ regatta: r }: Traffic, now: number, dt: number, paddle: (v: Vessel, dt: number) => void, lie: (v: Vessel, dt: number) => void): void {
  if (!dt) return;
  const { v } = r;
  if (r.out) {
    paddle(v, dt);
    if (!arrived(v)) return;
    Object.assign(r, { out: false, until: now + PADDLE.rest * (1 + Math.random()) });
    Object.assign(v, { path: [PRACTICE[0]], throttle: 0, steer: REST_YAW });
  } else if (now >= r.until) {
    r.out = true;
    v.steer = 0;
    follow(v, [...loopThrough(PRACTICE), PRACTICE[0]], { near: 14 });
  } else {
    anchored(v, dt);
    lie(v, dt);
  }
}

/** A taxi's day: find customers, land, let off, take on, back out. */
function ply(t: Traffic, x: Taxi, g: GameState, docks: Dock[], layouts: DockLayout[], player: Body, now: number): void {
  const { v } = x;
  const here = docks[x.goal];
  if (x.state === 'limping') { // burnt: to the workshop, on what is left of her engine
    if (!v.path.length) {
      const s = nearestService('workshop', ...v.at);
      follow(v, way(t.grid, v.at, alongside(s, 3)) ?? [], { near: 8 });
    }
    if (arrived(v) || v.stuck > 40) {
      x.state = 'mending';
      x.until = now + 15;
      follow(v, []);
    }
  } else if (x.state === 'mending' && now >= x.until) {
    x.charred = false;
    x.state = 'idle';
    x.goal = -1;
  }
  if (x.state === 'idle' && now >= x.until) {
    x.goal = choose(t, x, g, docks, player);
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
    follow(v, [...path, off(d, OFF), off(d, LANDED)], { near: 0.15 });
    x.state = 'going';
    x.since = now;
  } else if (x.state === 'going') {
    const a = approach(v.body, here);
    if (a.inFront && a.gap < 0.5 && a.off < 0.6 && v.speed < 1.2) {
      x.state = 'landed';
      x.until = now + 1;
    } else if (v.back) { // backed off far enough to line up with the stair
      if (arrived(v) || v.stuck > 5) follow(v, [off(here, LANDED)], { near: 0.15 });
    } else if (arrived(v) || (a.gap < 2.5 && !(a.inFront && a.off < 0.6)) || (a.gap < 14 && v.stuck > 5)) { // coming in crooked
      follow(v, [off(here, OFF)], { back: true });
    } else if (v.stuck > 20) { // cannot get there: somewhere else, then
      x.state = 'idle';
      x.until = now;
    } else if (v.held > 6 && Math.hypot(player.pos[0] - here.pos[0], player.pos[2] - here.pos[2]) < 14) {
      x.state = 'idle'; // the player has the stair: try somewhere else
      x.until = now;
      follow(v, []);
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
    const on = x.crew.length < TAXI_SEATS && g.docked !== x.goal ? g.waiting.find((c) => c.from === x.goal && c.tour === undefined && !c.party && !c.first && !c.picked) : undefined;
    const c = off1 ?? on;
    if (!c) {
      follow(v, [off(here, OFF)], { back: true });
      x.state = 'leaving';
      x.since = now;
      return;
    }
    if (!off1) {
      g.waiting.splice(g.waiting.indexOf(c), 1);
      if (!x.crew.length) [v.vests, v.permits] = [Math.random() < 0.55, Math.random() < 0.6]; // what he has with him this trip
      c.vest = v.vests;
      const taken = new Set(x.crew.map((m) => m.seat));
      c.seat = [0, 1, 2].find((s) => !taken.has(s)) ?? 0;
      x.crew.push(c);
    }
    Object.assign(c, { phase: off1 ? 'unloading' : 'boarding', legDock: x.goal, moveAt: now, moveDur: TRANSFER_TIME });
    x.until = now + 0.5;
  } else if (x.state === 'leaving' && (arrived(v) || now - x.since > 14)) {
    x.state = 'idle';
    x.until = now;
    v.back = false;
  }
}

/** The dock to make for: to let someone off, or for the longest queue closest by. A greedy one goes for
 * those the player is nearer to, or heading for, to be there first. */
function choose(t: Traffic, x: Taxi, g: GameState, docks: Dock[], player: Body): number {
  const away = (i: number) => dist(x.v.at, off(docks[i], OFF));
  const taken = new Set(t.taxis.filter((o) => o !== x).map((o) => o.goal));
  const free = docks.map((_, i) => i).filter((i) => !taken.has(i) && i !== g.docked && i !== x.goal);
  const drops = free.filter((i) => x.crew.some((c) => c.to === i));
  if (drops.length) return drops.reduce((a, b) => (away(b) < away(a) ? b : a));
  const queue = (i: number) => g.waiting.filter((c) => c.from === i && c.tour === undefined && !c.party && !c.first && !c.picked).length;
  const eyed = (i: number) => 1 / (1 + dist([player.pos[0] + player.vel[0] * 10, player.pos[2] + player.vel[2] * 10], off(docks[i], OFF)) / 80);
  const worth = (i: number) => (queue(i) / (away(i) + 120)) * (1 + 3 * x.greed * eyed(i));
  const calls = free.filter((i) => queue(i) > 0);
  return calls.length ? calls.reduce((a, b) => (worth(b) > worth(a) ? b : a)) : -1;
}

// --- river assistance -------------------------------------------------------------------------

/** Metres a second it comes at and tows at, and the furthest off it is when called: about half a
 * minute for fuel. A holed boat gets it from close by and in a hurry, so waiting beats limping to the workshop. */
const LAUNCH = {
  fuel: { come: 10, tow: 9, callOut: 230 },
  workshop: { come: 13, tow: 10, callOut: 60 },
};
/** What the river rescue is called for. */
export type Help = keyof typeof LAUNCH | 'right';
/** On her side or upside down: she will not come back up by herself. */
export const isCapsized = (b: Body): boolean => rotate(b.q, [0, 1, 0])[1] < 0.2;
/** Radians a second the launch rolls her over at, and how long it tries, seconds. */
const RIGHTING = { rate: 1.2, patience: 10 };
/** Two big engines on her: their push, and what turning one against the other gives, newton metres. */
const TWIN = { power: 3, turn: 15000 };
/** The rope: metres when hauled in, how stiff and how damped; and between the two boats' middles with it out. */
const LINE = { length: 5, k: 8000, c: 3800 };
const ROPE = LINE.length + 7.8;
/** Roll a second taken off her for each radian of heel, while on the rope. */
const STEADY = 12;

/** Send for the launch. False if there is no way for it to come or go. */
export function callTow(t: Traffic, at: Point, help: Help = 'fuel'): boolean {
  const right = help === 'right';
  const kind = right ? 'workshop' : help;
  const s = nearestService(kind, at[0], at[1]);
  const path = way(t.grid, alongside(s), at);
  if (!path || path.length < 2) return false;
  // It lies off the player, and starts from no more than its call-out away.
  while (path.length > 2 && dist(path[path.length - 1], at) < ROPE) path.pop();
  let [from, len] = [path.length - 1, 0];
  while (from > 0 && len < LAUNCH[kind].callOut) len += dist(path[from], path[--from]);
  const next = path[Math.min(path.length - 1, from + 2)];
  const v = vessel('River Assistance', path[from], Math.atan2(next[0] - path[from][0], next[1] - path[from][1]), [], false, TWIN.power);
  follow(v, path.slice(from));
  t.tow = { phase: 'coming', right, v, to: s, line: 0, clock: 0 };
  return true;
}

/** Where the rope is made fast: the launch's stern and the other boat's bow. */
export const ropeEnds = (launch: Body, boat: Body): [V3, V3] => [rotate(launch.q, [0, 0, -4]), rotate(boat.q, [0, 0, (boat.hull ?? PLANK).bow[2] + 0.2])];

/** The rope from `a` to `player` behind her: it only pulls, and hauls in to its length. */
function pull(tow: { line: number }, a: Body, player: Body, dt: number): void {
  const [ra, rb] = ropeEnds(a, player);
  const d = v3.sub(v3.add(a.pos, ra), v3.add(player.pos, rb));
  const len = Math.hypot(...d) || 1;
  tow.line = Math.max(LINE.length, Math.min(tow.line, len + 0.5) - 1.5 * dt);
  if (len <= tow.line) return;
  const n = v3.scale(d, 1 / len);
  const parting = v3.dot(v3.sub(v3.add(a.vel, v3.cross(a.omega, ra)), v3.add(player.vel, v3.cross(player.omega, rb))), n);
  const J = v3.scale(n, Math.max(0, Math.min(9000, LINE.k * (len - tow.line) + LINE.c * parting)) * dt);
  applyImpulse(player, rb, J, 1);
  applyImpulse(a, ra, J, -1);
}

/** Someone from the launch sits against her heel, or a sharp turn on the rope rolls her over. */
const steadied = (b: Body, dt: number): void => { b.omega = v3.add(b.omega, v3.scale(rotate(b.q, [0, 0, 1]), -STEADY * rotate(b.q, [1, 0, 0])[1] * dt)); };
/** Rolled about her own length, the short way round, until the water takes over. True once she is up. */
function rollUp(b: Body): boolean {
  const [side, up] = [rotate(b.q, [1, 0, 0])[1], rotate(b.q, [0, 1, 0])[1]];
  b.omega = v3.scale(rotate(b.q, [0, 0, 1]), up > 0.85 ? 0 : side > 0 ? -RIGHTING.rate : RIGHTING.rate);
  return up > 0.85;
}

/** Upright again and nothing to tow: the launch goes home. */
function letGo(t: Traffic, tow: Tow): true {
  tow.phase = 'done';
  tow.clock = 0;
  follow(tow.v, way(t.grid, tow.v.at, alongside(tow.to)) ?? []);
  return true;
}

/** Run the rescue, for a player's boat stepped by the caller. False when the launch cannot get
 * through after all: the caller sees to the boat some other way. */
export function stepTow(t: Traffic, player: Body, dt: number, sea: number, water: WaterFn): boolean {
  const { tow } = t;
  if (!tow) return true;
  const { v, to } = tow;
  const pace = LAUNCH[to.kind as keyof typeof LAUNCH];
  const at: Point = [player.pos[0], player.pos[2]];
  tow.clock += dt;
  const towing = tow.phase === 'towing';
  const input = helm(v, dt, tow.phase === 'coming' ? pace.come : towing ? pace.tow : 4, t.grid, towing ? drag(player) : 0);
  v.body.omega = [v.body.omega[0], v.body.omega[1] - (input.steer * (input.throttle < 0 ? -1 : 1) * TWIN.turn * dt) / BOAT.inertia[1], v.body.omega[2]];
  sail(v, input, dt, sea, water, t.world);
  if (tow.phase === 'done') {
    if (arrived(v) || tow.clock > 25) t.tow = null;
    return true;
  }
  if (v.stuck > 30 || tow.clock > 300) {
    t.tow = null;
    return false;
  }
  if (tow.phase !== 'righting' && isCapsized(player) && (towing || (arrived(v) && dist(v.at, at) <= 30))) {
    tow.phase = 'righting';
    tow.clock = 0;
    return true;
  }
  if (tow.phase === 'coming') {
    if (!arrived(v)) return true;
    if (dist(v.at, at) > 30) { // drifted off meanwhile: after her
      const path = way(t.grid, v.at, at);
      if (path) follow(v, path, { near: ROPE });
      return true;
    }
    if (tow.right) return letGo(t, tow);
    const berth = alongside(to);
    // On past the berth by the length of the rope, so the boat behind ends up at it.
    const below: Point = [berth[0], berth[1] - 12];
    follow(v, [...(way(t.grid, v.at, below) ?? []), below, [berth[0], berth[1] + ROPE]]);
    tow.phase = 'towing';
    const [ra, rb] = ropeEnds(v.body, player);
    tow.line = Math.hypot(...v3.sub(v3.add(v.body.pos, ra), v3.add(player.pos, rb)));
    return true;
  }
  if (tow.phase === 'righting') {
    if (rollUp(player)) {
      if (tow.right) return letGo(t, tow);
      tow.phase = 'coming'; // now for the tow
    } else if (tow.clock > RIGHTING.patience) {
      t.tow = null;
      return false;
    }
    return true;
  }
  pull(tow, v.body, player, dt);
  steadied(player, dt);
  if (serviceAt(...at, Math.hypot(player.vel[0], player.vel[2]))?.name === to.name && (arrived(v) || dist(at, alongside(to)) < 3)) {
    tow.phase = 'done';
    tow.clock = 0;
    const [x, z] = v.at;
    follow(v, [[x + 6, z + 14], [x + 22, z + 40]]);
  }
  return true;
}
