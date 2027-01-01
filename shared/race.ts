import { newCrew, drum, type Crew } from './regatta';
import { RAMP, RAMPS, overRamps } from './ramps';
import { HULLS, powerOf } from './rig';
import { BOAT, HULL_RADIUS, collideBoat, collidePillars, collideWalls, createBoat, horizontalSpeed, rotate, stepBoat, type Body, type BoatInput, type Pillar, type Wall, type WaterFn } from './boat';
import { CANAL, containBoat, onRiver, upCanal } from './islands';
import { ENDS } from './shore';

// Boat racing against AI boatmen. Pure, like the rest of shared/: a course is a list of gates
// to pass in order; rivals find their own way between them on a grid of the real collision
// world and drive the same boat, with the same controls, as the player.

export interface Course {
  name: string;
  about: string;
  /** Start line, and the way the boats face there. */
  start: { x: number; z: number; yaw: number };
  gates: { x: number; z: number; r: number }[];
  /** Everyone races in one of these, lent to those who have none; any boat when left out. */
  craft?: 'jetski' | 'regatta';
  /** Straight down a lane each, over the lines the gates stand on. */
  lanes?: boolean;
  /** Times the usual prizes: the longer, the more. */
  purse?: number;
}

const PI = Math.PI;
/** Once round the jet ski circuit from the start: over a ramp on each straight, wide bends between. */
const LAP = [[478, -352, 16], [538, -352, 16], [571, -385, 16], [538, -418, 16], [478, -418, 16], [418, -418, 16], [385, -385, 16], [418, -352, 16]];
export const COURSES: Course[] = [
  {
    name: 'Waterfront Run',
    about: 'Along the city front, round the point, and home behind Kg Saba Darat and through Kg Peramu',
    purse: 1.5,
    start: { x: -268, z: 190, yaw: PI },
    gates: [[-266, 110, 16], [-266, 10, 16], [-262, -100, 16], [-228, -190, 16], [-130, -290, 16], [20, -325, 16], [72, -268, 12], [26, -238, 9], [-14, -165, 10], [-14, -75, 10], [-14, 2, 12], [-110, 8, 9], [-215, 30, 16], [-266, 130, 18]].map(([x, z, r]) => ({ x, z, r })),
  },
  {
    name: 'Canal to the Bridge',
    about: 'Through the canal of Kg Bolkiah and back between the rows, then past Kg Setia to the RIPAS bridge',
    purse: 1.3,
    start: { x: 690, z: -520, yaw: 1.52 },
    gates: [[755, -517, 14], [851, -580, 9], [947, -642, 12], [890, -677, 10], [775, -625, 12], [690, -520, 16], [590, -425, 16], [500, -325, 16], [425, -312, 16], [215, -262, 18]].map(([x, z, r]) => ({ x, z, r })),
  },
  {
    name: 'Round Jong Batu',
    about: 'Through the canal of Kg Burong Pingai, up river round the rock of the legend, and home',
    purse: 1.3,
    start: { x: 10, z: 352, yaw: 1.8 },
    gates: [[115, 330, 14], [180, 399, 9], [240, 465, 12], [205, 510, 16], [215, 555, 14], [275, 640, 13], [320, 684, 14], [368, 655, 14], [330, 615, 12], [265, 590, 12], [212, 545, 14], [110, 455, 16], [10, 352, 14]].map(([x, z, r]) => ({ x, z, r })),
  },
  {
    name: 'Jet Ski Jump',
    about: 'Three laps with two ramps. Land a long jump upright for a boost',
    start: { x: 418, z: -352, yaw: PI / 2 },
    gates: [...LAP, ...LAP, ...LAP].map(([x, z, r]) => ({ x, z, r })),
    craft: 'jetski',
  },
  {
    name: 'Regatta Kampong Ayer',
    about: 'A 290 m sprint in lanes along the city front. Paddle on the beat of the drum',
    start: { x: -236, z: 165, yaw: PI },
    gates: [[-236, 20, 30], [-236, -125, 30]].map(([x, z, r]) => ({ x, z, r })),
    craft: 'regatta',
    lanes: true,
  },
  {
    name: 'Kampong Slalom',
    about: 'In and out between the houses: Kg Lurong Sikuna, Kg Peramu, Kg Ujong Kelinik and Kg Saba',
    purse: 1.5,
    start: { x: -215, z: 25, yaw: PI / 2 },
    gates: [[-136, 2, 11], [-136, -80, 10], [-136, -155, 10], [-105, -188, 12], [-78, -160, 9], [-78, -80, 8], [-78, -2, 9], [-16, 2, 12], [-14, -80, 10], [-14, -170, 12], [26, -238, 9], [25, -300, 16], [-65, -292, 16], [-97, -226, 9], [-130, -186, 9], [-215, -140, 16], [-225, -20, 18]].map(([x, z, r]) => ({ x, z, r })),
  },
  {
    name: 'Brunei River Marathon',
    about: 'The whole river, past every village: from Kg Burong Pingai down to Kg Bolkiah',
    purse: 2.5,
    start: { x: 205, z: 510, yaw: -2.1 },
    gates: [[110, 455, 16], [10, 352, 16], [-60, 265, 16], [-50, 140, 16], [-16, 8, 12], [-14, -80, 10], [-10, -180, 14], [26, -238, 9], [60, -290, 16], [215, -262, 18], [425, -312, 16], [560, -380, 16], [690, -520, 16], [775, -625, 12], [890, -677, 12], [960, -690, 16]].map(([x, z, r]) => ({ x, z, r })),
  },
];
/** Crews go all out in a regatta race: more than on the way to it, as a share of the standard engine. */
export const RACE_PUSH = 0.95;
/** The push everyone gets on a course that lends the boats; undefined where they bring their own. */
export const racePower = ({ craft }: Course): number | undefined => craft && (craft === 'regatta' ? RACE_PUSH : powerOf({ boat: craft, engine: 'outboard60' }));

export const RIVALS = [
  { name: 'Awang Mamat', skill: 1 },
  { name: 'Dayang Siti', skill: 0.96 },
  { name: 'Pg Damit', skill: 0.91 },
  { name: 'Kapten Zul', skill: 0.98 },
  { name: 'Mak Cik Ros', skill: 0.93 },
];
/** Who turns up: fewer where the boats are lent. */
export const rivalsOf = (c: Course) => (c.craft ? RIVALS.slice(0, 3) : RIVALS);
/** Prize money in sen, by finishing place. */
const PRIZES = [5000, 2500, 1000];
export const prizesOf = ({ purse = 1 }: Course): number[] => PRIZES.map((p) => p * purse);
export const COUNTDOWN = 4;

export interface Racer {
  /** In a friends' room, which player. */
  id?: number;
  name: string;
  boat: Body;
  /** Next gate to pass. */
  gate: number;
  /** Race time at the finish, or null. */
  finished: number | null;
  /** AI only. */
  ai: { skill: number; power: number; path: [number, number][]; at: number; slow: number; back: number; tries?: number; crew?: Crew } | null;
}

export interface Race {
  course: Course;
  /** The player is the first. */
  racers: Racer[];
  /** Seconds since the start signal; negative while counting down. */
  t: number;
}

export interface Water { pillars: Pillar[]; walls: Wall[] }

// --- finding a way ---------------------------------------------------------------------

const CELL = 2;
// From the end of the Kianggeh to past Kg Bolkiah, and from one end of the river to the other: N cells by ROWS.
const X0 = CANAL.x1 - 4;
const N = Math.ceil((1110 - X0) / CELL);
const Z0 = ENDS.z0 - 2;
const ROWS = Math.ceil((ENDS.z1 + 2 - Z0) / CELL);
/** Metres of clear water within which a route is discouraged from passing. */
const ROOM = 6;

/** What it costs to sail through each cell: 0 = blocked, 1 = open, more near something. */
export function navGrid({ pillars, walls }: Water): Float32Array {
  const grid = new Float32Array(N * ROWS);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < N; i++) {
    const [x, z] = [X0 + i * CELL, Z0 + j * CELL];
    if (upCanal(x, z) || onRiver(x, z, 3)) grid[j * N + i] = 1;
  }
  const mark = (x: number, z: number, r: number) => {
    const hard = r + HULL_RADIUS + 0.35;
    const reach = hard + ROOM;
    const [i0, i1] = [Math.max(0, Math.floor((x - reach - X0) / CELL)), Math.min(N - 1, Math.ceil((x + reach - X0) / CELL))];
    const [j0, j1] = [Math.max(0, Math.floor((z - reach - Z0) / CELL)), Math.min(ROWS - 1, Math.ceil((z + reach - Z0) / CELL))];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * N + i;
      if (!grid[k]) continue;
      const d = Math.hypot(X0 + i * CELL - x, Z0 + j * CELL - z);
      if (d < hard) grid[k] = 0;
      else if (d < reach) grid[k] = Math.max(grid[k], 1 + 5 * (1 - (d - hard) / ROOM));
    }
  };
  for (const p of pillars) mark(p.x, p.z, p.r);
  // A ramp is no place to sail through: a row of posts down its middle.
  const long = RAMPS.map(({ x, z, yaw }): Wall => ({ x1: x - Math.sin(yaw) * RAMP.run, z1: z - Math.cos(yaw) * RAMP.run, x2: x + Math.sin(yaw) * RAMP.run, z2: z + Math.cos(yaw) * RAMP.run, r: RAMP.half }));
  for (const w of [...walls, ...long]) {
    const n = Math.max(1, Math.ceil(Math.hypot(w.x2 - w.x1, w.z2 - w.z1) / CELL));
    for (let k = 0; k <= n; k++) mark(w.x1 + ((w.x2 - w.x1) * k) / n, w.z1 + ((w.z2 - w.z1) * k) / n, w.r);
  }
  return grid;
}

/** What it costs to be at a point: see navGrid. */
export const costAt = (grid: Float32Array, [x, z]: [number, number]): number => grid[Math.round((z - Z0) / CELL) * N + Math.round((x - X0) / CELL)] || 6;

/** The cheapest way from a to b over the grid (A*), smoothed; null if there is none. `greed`
 * over 1 looks less far round for it: several times quicker, a little less direct. */
export function findPath(grid: Float32Array, a: [number, number], b: [number, number], greed = 1): [number, number][] | null {
  const cell = ([x, z]: [number, number]) => Math.round((z - Z0) / CELL) * N + Math.round((x - X0) / CELL);
  const [from, to] = [cell(a), cell(b)];
  if (!grid[to]) return null; // or the whole river is searched for a way there
  const [ti, tj] = [to % N, Math.floor(to / N)];
  const cost = new Float32Array(N * ROWS).fill(Infinity);
  const came = new Int32Array(N * ROWS).fill(-1);
  // A binary heap of [priority, cell].
  const heap: [number, number][] = [[0, from]];
  const push = (e: [number, number]) => {
    let i = heap.push(e) - 1;
    for (let p = (i - 1) >> 1; i > 0 && heap[p][0] > heap[i][0]; i = p, p = (i - 1) >> 1) [heap[p], heap[i]] = [heap[i], heap[p]];
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  cost[from] = 0;
  while (heap.length) {
    const [, c] = pop();
    if (c === to) break;
    const [ci, cj] = [c % N, Math.floor(c / N)];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const [i, j] = [ci + di, cj + dj];
      const k = j * N + i;
      if ((!di && !dj) || i < 0 || j < 0 || i >= N || j >= ROWS || !grid[k]) continue;
      // Rounded as `cost` stores it: a hair less would look like a better way, for ever.
      const g = Math.fround(cost[c] + Math.hypot(di, dj) * grid[k]);
      if (g >= cost[k]) continue;
      cost[k] = g;
      came[k] = c;
      push([g + greed * Math.hypot(i - ti, j - tj), k]);
    }
  }
  if (from !== to && came[to] < 0) return null;
  const cells = [to];
  while (cells[cells.length - 1] !== from) cells.push(came[cells[cells.length - 1]]);
  const raw = cells.reverse().map((c): [number, number] => [X0 + (c % N) * CELL, Z0 + Math.floor(c / N) * CELL]);
  // A running mean takes the stair-steps out of the grid.
  return raw.map((_, i) => {
    const near = raw.slice(Math.max(0, i - 3), i + 4);
    return [near.reduce((s, p) => s + p[0], 0) / near.length, near.reduce((s, p) => s + p[1], 0) / near.length];
  });
}

/** A smooth line through every point (Catmull-Rom), a couple of metres a step. */
function through(p: [number, number][], step = 2): [number, number][] {
  const at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))];
  return p.slice(1).flatMap((c, i) => {
    const [a, b, d] = [at(i - 1), at(i), at(i + 2)];
    const n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step);
    return Array.from({ length: n }, (_, k): [number, number] => {
      const t = (k + 1) / n;
      const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      return [f(0), f(1)];
    });
  });
}

/** The way round a whole course, gate to gate. */
export function courseRoute(course: Course, grid: Float32Array): [number, number][] {
  const stops: [number, number][] = [[course.start.x, course.start.z], ...course.gates.map((g): [number, number] => [g.x, g.z])];
  if (course.craft) return through(stops); // laid out on open water, over the ramps
  return stops.slice(1).flatMap((b, i) => findPath(grid, stops[i], b) ?? [b]);
}

// --- racing ------------------------------------------------------------------------------

/** Boats that fit on a grid: a full friends' room. */
export const GRID = 8;
/** Metres between lanes. */
export const LANE = 7;
/** Where racer `i` lines up: four side by side, 5 m apart, and four behind; or a lane each. */
export function gridSlot(course: Course, i: number): { x: number; z: number; yaw: number } {
  const { x, z, yaw } = course.start;
  const side = [-0.5, 0.5, 1.5, -1.5, 2.5, -2.5, 3.5, -3.5][course.lanes ? i : i % 4] * (course.lanes ? LANE : 5);
  const back = course.lanes ? 0 : Math.floor(i / 4) * 12;
  return { x: x + Math.cos(yaw) * side - Math.sin(yaw) * back, z: z - Math.sin(yaw) * side - Math.cos(yaw) * back, yaw };
}

/** Line up for a race. `power` is the engine the rivals bring (see BoatInput). */
export function createRace(course: Course, player: Body, name: string, grid: Float32Array, power = 1): Race {
  const path = courseRoute(course, grid);
  const racer = (n: string, boat: Body, ai: Racer['ai']): Racer => ({ name: n, boat, gate: 0, finished: null, ai });
  return {
    course,
    t: -COUNTDOWN,
    racers: [
      racer(name, player, null),
      ...rivalsOf(course).map((r, i) => {
        const s = gridSlot(course, i + 1);
        // Each keeps to a line of their own where there is one: their lane, or their part of the ramp.
        const [ox, oz] = course.lanes ? [s.x - course.start.x, s.z - course.start.z] : [0, course.craft ? (i - 1) * 2.4 : 0];
        const own = path.map(([x, z]): [number, number] => [x + ox, z + oz]);
        return racer(r.name, createBoat([s.x, 0, s.z], s.yaw, course.craft && HULLS[course.craft].shape), { skill: r.skill, power: racePower(course) ?? power, path: own, at: 0, slow: 0, back: 0, crew: course.craft === 'regatta' ? newCrew() : undefined });
      }),
    ],
  };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const headingOf = (b: Body) => {
  const f = rotate(b.q, [0, 0, 1]);
  return Math.atan2(f[0], f[2]);
};

/** An AI boatman's hands: look ahead along the route, turn to it, ease off for the bends. */
export function drive(r: Racer, dt: number, gate?: Course['gates'][number]): BoatInput {
  const { ai, boat } = r;
  if (!ai) return { throttle: 0, steer: 0 };
  const [x, z] = [boat.pos[0], boat.pos[2]];
  const speed = horizontalSpeed(boat);
  const off = (i: number) => Math.hypot(ai.path[i][0] - x, ai.path[i][1] - z);
  // Never past the next gate before it is passed: whoever misses it turns back for it.
  const held = (i: number) => !!gate && Math.hypot(ai.path[i][0] - gate.x, ai.path[i][1] - gate.z) < gate.r * 0.5;
  for (let i = ai.at; i < Math.min(ai.path.length, ai.at + 12) && !held(Math.max(0, i - 1)); i++) if (off(i) < off(ai.at)) ai.at = i;
  let look = ai.at;
  while (look < ai.path.length - 1 && off(look) < 5 + speed * 1.1 && !held(Math.max(ai.at, look - 2))) look++;
  const err = wrap(Math.atan2(ai.path[look][0] - x, ai.path[look][1] - z) - headingOf(boat));
  // Wedged against something: back off, then try again.
  const over = rotate(boat.q, [0, 1, 0])[1] < 0.3;
  ai.slow = speed < 0.7 || over ? ai.slow + dt : 0;
  if (speed > 3) ai.tries = 0;
  if (ai.slow > 2.5) {
    [ai.slow, ai.back, ai.tries] = [0, 2, (ai.tries ?? 0) + 1];
    // Three times is enough, and once if she has turned over: the marshals set them back on the course.
    if (over || ai.tries > 3) {
      const [[px, pz], [nx, nz]] = [ai.path[ai.at], ai.path[Math.min(ai.at + 3, ai.path.length - 1)]];
      Object.assign(boat, createBoat([px, 0, pz], Math.atan2(nx - px, nz - pz), boat.hull));
      [ai.back, ai.tries] = [0, 0];
    }
  }
  if (ai.back > 0) {
    ai.back -= dt;
    return { throttle: BOAT.reverse, steer: Math.max(-1, Math.min(1, err * 2)) };
  }
  const steer = Math.max(-1, Math.min(1, -err * 2.2));
  if (ai.crew) return { throttle: drum(ai.crew, ai.skill, off(ai.path.length - 1), dt), power: ai.power, steer };
  const bend = Math.min(1, Math.abs(err) / 0.9);
  return { throttle: ai.skill * (1 - 0.45 * bend), power: ai.power, steer };
}

/** Whether racer `r` should ease off: touching or about to touch a boat whose middle is ahead of
 * hers. Two that both held on would lean on each other and go round in circles. */
const givesWay = (r: Racer, all: Racer[]): boolean => {
  const h = headingOf(r.boat);
  return all.some(({ boat: o }) => {
    if (o.hull?.ridden) return false; // nimble enough to go round each other
    const [dx, dz] = [o.pos[0] - r.boat.pos[0], o.pos[2] - r.boat.pos[2]];
    const [ahead, beside] = [dx * Math.sin(h) + dz * Math.cos(h), Math.abs(dx * Math.cos(h) - dz * Math.sin(h))];
    return o !== r.boat && ahead > 0 && ahead < 9.5 && beside < 2.2;
  });
};

/** What sailing in the smooth water close behind another gives. */
export const TOW = 1.1;
/** Whether `r` is in somebody's slipstream: astern of them, and going the same way. */
export function inTow(r: Racer, all: Racer[]): boolean {
  const h = headingOf(r.boat);
  if (horizontalSpeed(r.boat) < 5) return false;
  return all.some(({ boat: o }) => {
    const [dx, dz] = [o.pos[0] - r.boat.pos[0], o.pos[2] - r.boat.pos[2]];
    const [ahead, beside] = [dx * Math.sin(h) + dz * Math.cos(h), Math.abs(dx * Math.cos(h) - dz * Math.sin(h))];
    return o !== r.boat && ahead > 7 && ahead < 24 && beside < 2.8 && horizontalSpeed(o) > 4 && Math.cos(headingOf(o) - h) > 0.8;
  });
}
/** Metres still to go, gate to gate. */
function toGo({ course }: Race, r: Racer): number {
  if (r.finished !== null) return 0;
  let [x, z, sum] = [r.boat.pos[0], r.boat.pos[2], 0];
  for (const g of course.gates.slice(r.gate)) [sum, x, z] = [sum + Math.hypot(g.x - x, g.z - z), g.x, g.z];
  return sum;
}
/** They race the player, not the clock: a little more from whoever is behind, a little less from whoever is well clear. */
const KEEN = { more: 0.1, less: 0.07, over: 70 };
const keenness = (race: Race, r: Racer): number => {
  const gap = Math.max(-1, Math.min(1, (toGo(race, r) - toGo(race, race.racers[0])) / KEEN.over));
  return 1 + gap * (gap > 0 ? KEEN.more : KEEN.less);
};

/** Whether a boat at (x, z) is through the course's gate `i`: near enough, or over its line in a lane. */
export function passed(course: Course, i: number, x: number, z: number): boolean {
  const g = course.gates[i];
  if (course.lanes) return (x - g.x) * Math.sin(course.start.yaw) + (z - g.z) * Math.cos(course.start.yaw) >= 0;
  return Math.hypot(x - g.x, z - g.z) <= g.r;
}

/** Advance the race by one step: the rivals' boats, contact, gates. The caller steps the
 * player's own boat. Returns the racers who finished on this step. */
export function stepRace(race: Race, dt: number, sea: number, water: (i: number) => WaterFn, world: Water): Racer[] {
  race.t += dt;
  const go = race.t >= 0;
  race.racers.forEach((r, i) => {
    if (!r.ai) return;
    const input = go && r.finished === null ? drive(r, dt, race.course.gates[r.gate]) : { throttle: 0, steer: 0 };
    if (input.power && !race.course.craft) input.power *= keenness(race, r) * (inTow(r, race.racers) ? TOW : 1);
    if (input.throttle > 0 && givesWay(r, race.racers)) input.throttle *= 0.45;
    stepBoat(r.boat, dt, sea, input, overRamps(water(i)));
    collidePillars(r.boat, world.pillars);
    collideWalls(r.boat, world.walls);
    containBoat(r.boat);
  });
  for (let i = 0; i < race.racers.length; i++) for (let j = i + 1; j < race.racers.length; j++) {
    const [a, b] = [race.racers[i].boat, race.racers[j].boat];
    if (Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]) < 12) collideBoat(a, b);
  }
  if (!go) return [];
  return race.racers.filter((r) => {
    if (r.finished !== null) return false;
    if (!passed(race.course, r.gate, r.boat.pos[0], r.boat.pos[2])) return false;
    if (++r.gate < race.course.gates.length) return false;
    r.finished = race.t;
    return true;
  });
}

/** The racers in order: finishers by time, then by gates passed and distance to the next. */
export function standings(race: Race): Racer[] {
  const left = (r: Racer) => {
    const g = race.course.gates[Math.min(r.gate, race.course.gates.length - 1)];
    return -r.gate * 1e4 + Math.hypot(r.boat.pos[0] - g.x, r.boat.pos[2] - g.z);
  };
  return [...race.racers].sort((a, b) => (a.finished ?? Infinity) - (b.finished ?? Infinity) || left(a) - left(b));
}
