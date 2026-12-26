import { BOAT, HULL_RADIUS, collideBoat, collidePillars, collideWalls, createBoat, horizontalSpeed, rotate, stepBoat, type Body, type BoatInput, type Pillar, type Wall, type WaterFn } from './boat';
import { CANAL, QUAY, WORLD_CENTER, WORLD_RADIUS, containBoat } from './islands';

// Boat racing against AI boatmen. Pure, like the rest of shared/: a course is a list of gates
// to pass in order; rivals find their own way between them on a grid of the real collision
// world and drive the same boat, with the same controls, as the player.

export interface Course {
  name: string;
  about: string;
  /** Start line, and the way the boats face there. */
  start: { x: number; z: number; yaw: number };
  gates: { x: number; z: number; r: number }[];
}

const PI = Math.PI;
export const COURSES: Course[] = [
  {
    name: 'Waterfront Sprint',
    about: 'Past Yayasan and the Waterfront to the Kampong',
    start: { x: -268, z: 190, yaw: PI },
    gates: [[-266, 110, 16], [-266, 10, 16], [-262, -100, 16], [-170, -120, 16], [-60, -60, 16], [0, 0, 16]].map(([x, z, r]) => ({ x, z, r })),
  },
  {
    name: 'Long Canal',
    about: 'Through the canal of Kg Saba, under three flyovers, and back',
    start: { x: 335, z: 150, yaw: 0 },
    gates: [[380, 195, 18], [428, 165, 12], [428, 0, 9], [428, -165, 12], [360, -190, 18], [335, 0, 14], [335, 150, 16]].map(([x, z, r]) => ({ x, z, r })),
  },
  {
    name: 'South Canal',
    about: 'The longest canal: four flyovers, then home by the open channel',
    start: { x: -20, z: 330, yaw: -PI / 2 },
    gates: [[-85, 340, 18], [-80, 400, 14], [44, 400, 9], [172, 400, 9], [278, 400, 14], [265, 335, 16], [120, 330, 12], [-20, 330, 14]].map(([x, z, r]) => ({ x, z, r })),
  },
];

export const RIVALS = [
  { name: 'Awang Mamat', skill: 0.97 },
  { name: 'Dayang Siti', skill: 0.9 },
  { name: 'Pg Damit', skill: 0.82 },
];
/** Prize money in sen, by finishing place. */
export const PRIZES = [2000, 1000, 500];
export const COUNTDOWN = 4;

export interface Racer {
  name: string;
  boat: Body;
  /** Next gate to pass. */
  gate: number;
  /** Race time at the finish, or null. */
  finished: number | null;
  /** AI only. */
  ai: { skill: number; power: number; path: [number, number][]; at: number; slow: number; back: number } | null;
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
// Square, and wide enough to take in the Kianggeh, which runs out past the world's rim.
const X0 = CANAL.x1 - 4;
const N = Math.ceil((WORLD_CENTER[0] + WORLD_RADIUS - X0) / CELL);
const Z0 = WORLD_CENTER[1] - WORLD_RADIUS;
/** Metres of clear water within which a route is discouraged from passing. */
const ROOM = 6;

/** What it costs to sail through each cell: 0 = blocked, 1 = open, more near something. */
export function navGrid({ pillars, walls }: Water): Float32Array {
  const grid = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const [x, z] = [X0 + i * CELL, Z0 + j * CELL];
    const up = x < QUAY.x + 5 && z > CANAL.z0 && z < CANAL.z1;
    if (up || Math.hypot(x - WORLD_CENTER[0], z - WORLD_CENTER[1]) < WORLD_RADIUS - 3) grid[j * N + i] = 1;
  }
  const mark = (x: number, z: number, r: number) => {
    const hard = r + HULL_RADIUS + 0.35;
    const reach = hard + ROOM;
    const [i0, i1] = [Math.max(0, Math.floor((x - reach - X0) / CELL)), Math.min(N - 1, Math.ceil((x + reach - X0) / CELL))];
    const [j0, j1] = [Math.max(0, Math.floor((z - reach - Z0) / CELL)), Math.min(N - 1, Math.ceil((z + reach - Z0) / CELL))];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * N + i;
      if (!grid[k]) continue;
      const d = Math.hypot(X0 + i * CELL - x, Z0 + j * CELL - z);
      if (d < hard) grid[k] = 0;
      else if (d < reach) grid[k] = Math.max(grid[k], 1 + 5 * (1 - (d - hard) / ROOM));
    }
  };
  for (const p of pillars) mark(p.x, p.z, p.r);
  for (const w of walls) {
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
  const [ti, tj] = [to % N, Math.floor(to / N)];
  const cost = new Float32Array(N * N).fill(Infinity);
  const came = new Int32Array(N * N).fill(-1);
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
      if ((!di && !dj) || i < 0 || j < 0 || i >= N || j >= N || !grid[k]) continue;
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

/** The way round a whole course, gate to gate. */
export function courseRoute(course: Course, grid: Float32Array): [number, number][] {
  const stops: [number, number][] = [[course.start.x, course.start.z], ...course.gates.map((g): [number, number] => [g.x, g.z])];
  return stops.slice(1).flatMap((b, i) => findPath(grid, stops[i], b) ?? [b]);
}

// --- racing ------------------------------------------------------------------------------

/** Where racer `i` lines up: side by side, 5 m apart. */
export function gridSlot(course: Course, i: number): { x: number; z: number; yaw: number } {
  const { x, z, yaw } = course.start;
  const side = [-0.5, 0.5, 1.5, -1.5][i] * 5;
  return { x: x + Math.cos(yaw) * side, z: z - Math.sin(yaw) * side, yaw };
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
      ...RIVALS.map((r, i) => {
        const s = gridSlot(course, i + 1);
        return racer(r.name, createBoat([s.x, 0, s.z], s.yaw), { skill: r.skill, power, path, at: 0, slow: 0, back: 0 });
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
export function drive(r: Racer, dt: number): BoatInput {
  const { ai, boat } = r;
  if (!ai) return { throttle: 0, steer: 0 };
  const [x, z] = [boat.pos[0], boat.pos[2]];
  const speed = horizontalSpeed(boat);
  const off = (i: number) => Math.hypot(ai.path[i][0] - x, ai.path[i][1] - z);
  for (let i = ai.at; i < Math.min(ai.path.length, ai.at + 12); i++) if (off(i) < off(ai.at)) ai.at = i;
  let look = ai.at;
  while (look < ai.path.length - 1 && off(look) < 5 + speed * 1.1) look++;
  const err = wrap(Math.atan2(ai.path[look][0] - x, ai.path[look][1] - z) - headingOf(boat));
  // Wedged against something: back off, then try again.
  ai.slow = speed < 0.7 ? ai.slow + dt : 0;
  if (ai.slow > 2.5) [ai.slow, ai.back] = [0, 2];
  if (ai.back > 0) {
    ai.back -= dt;
    return { throttle: BOAT.reverse, steer: Math.max(-1, Math.min(1, err * 2)) };
  }
  const bend = Math.min(1, Math.abs(err) / 0.9);
  return { throttle: ai.skill * (1 - 0.55 * bend), power: ai.power, steer: Math.max(-1, Math.min(1, -err * 2.2)) };
}

/** Whether racer `r` should ease off: touching or about to touch a boat whose middle is ahead of
 * hers. Two that both held on would lean on each other and go round in circles. */
const givesWay = (r: Racer, all: Racer[]): boolean => {
  const h = headingOf(r.boat);
  return all.some(({ boat: o }) => {
    const [dx, dz] = [o.pos[0] - r.boat.pos[0], o.pos[2] - r.boat.pos[2]];
    const [ahead, beside] = [dx * Math.sin(h) + dz * Math.cos(h), Math.abs(dx * Math.cos(h) - dz * Math.sin(h))];
    return o !== r.boat && ahead > 0 && ahead < 9.5 && beside < 2.2;
  });
};

/** Advance the race by one step: the rivals' boats, contact, gates. The caller steps the
 * player's own boat. Returns the racers who finished on this step. */
export function stepRace(race: Race, dt: number, sea: number, water: (i: number) => WaterFn, world: Water): Racer[] {
  race.t += dt;
  const go = race.t >= 0;
  race.racers.forEach((r, i) => {
    if (!r.ai) return;
    const input = go && r.finished === null ? drive(r, dt) : { throttle: 0, steer: 0 };
    if (input.throttle > 0 && givesWay(r, race.racers)) input.throttle *= 0.45;
    stepBoat(r.boat, dt, sea, input, water(i));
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
    const g = race.course.gates[r.gate];
    if (Math.hypot(r.boat.pos[0] - g.x, r.boat.pos[2] - g.z) > g.r) return false;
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
