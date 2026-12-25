import type { Dock } from './docks';

export const MAX_ABOARD = 4;
/** Seconds a passenger takes over the bow and the stair, on or off the boat. */
export const TRANSFER_TIME = 3;
/** Seconds between one passenger setting off and the next: they go in single file. */
export const TRANSFER_GAP = 1;
/** Share of the way off at which a passenger's feet are on the stair (boarding runs it in
 * reverse). The client paces the walk to it, so what is seen and what counts agree. */
export const ON_STAIR = 0.6;
/** Share of the way on by which they are over the bow and in the boat. */
const IN_BOAT = 0.55;
/** Metres per second a customer walks through the village. A brisk pace, so
 * even a building at the far end of a village spine reaches the Tambing in a
 * reasonable time. */
export const WALK_SPEED = 4.5;
/** Seconds a customer waits at the Tambing before giving up and going home. */
export const WAIT_TIMEOUT = 60;
/** Seconds between customers arriving at a dock, randomised in this range. */
export const SPAWN_MIN = 5;
export const SPAWN_MAX = 14;
/** Most customers that will queue at one Tambing. */
export const MAX_WAITING = 3;

/** Where a customer is in its village-to-village journey. */
export type CustomerPhase =
  | 'arriving' // walking from a village building to the Tambing
  | 'waiting' // waiting at the Tambing to be picked up
  | 'boarding' // walking up the stair onto the boat
  | 'aboard' // settled on the boat
  | 'unloading' // walking down the stair to the Tambing
  | 'departing'; // walking from the Tambing back to a building

export interface Customer {
  id: number;
  /** Dock (village) they start in; a random building there is their origin. */
  from: number;
  /** Dock they want to reach; a random building there is their destination. */
  to: number;
  boardedAt: number;
  phase: CustomerPhase;
  /** When the current walk started, and how long it takes. */
  moveAt: number;
  moveDur: number;
  /** Origin building index in the `from` village, and destination in `to`. */
  building: number;
  destBuilding: number;
  /** Which village/building the current departing walk heads back to. */
  legDock: number;
  legBuilding: number;
  /** When the customer reached the Tambing and started waiting. */
  waitSince: number;
  /** Seat on the boat, theirs from the moment they start to board. */
  seat: number;
  /** Shirt hue in [0, 1), randomised at spawn. */
  shirt: number;
}

/** One village building a customer can walk to or from, with its bridge route. */
export interface BuildingPoint {
  /** World [x, z] centre of the building. */
  centre: [number, number];
  /** Bridge waypoints from the building to the spine's Tambing end. */
  path: [number, number][];
}

/** One village's walkable points: the Tambing wait spot and every building. */
export interface DockLayout {
  /** World [x, z] where customers wait at the Tambing (its stair deck end). */
  wait: [number, number];
  /** Each building a customer can walk to or from. */
  buildings: BuildingPoint[];
}

export interface GameState {
  elapsed: number;
  score: number;
  delivered: number;
  /** Customers standing at a Tambing, settled. */
  waiting: Customer[];
  /** Customers walking: arriving, boarding, unloading or departing. */
  moving: Customer[];
  /** Customers settled on the boat. */
  aboard: Customer[];
  nextId: number;
  /** The dock whose stair the bow is on, or null. */
  docked: number | null;
  /** Time the next customer arrives at each dock, parallel to `docks`. */
  spawnAt: number[];
}

export type GameEvent =
  | { type: 'pickup'; customer: Customer }
  | { type: 'delivery'; customer: Customer; fare: number }
  | { type: 'gaveup'; customer: Customer };

const round10 = (n: number) => Math.round(n / 10) * 10;
const tripMetres = (c: Customer, docks: Dock[]) => Math.hypot(docks[c.to].pos[0] - docks[c.from].pos[0], docks[c.to].pos[2] - docks[c.from].pos[2]);

/** The agreed fare in sen: B$1 plus B$0.50 per 100 m between the two Tambings. */
export function quoteFor(c: Customer, docks: Dock[]): number {
  return round10(100 + 5 * tripMetres(c, docks));
}

/** What the trip pays: the quote, plus up to 50% tip for a quick ride (full tip
 * at the expected time, none at twice that). Expected = distance at 7 m/s + 20 s. */
export function fareFor(c: Customer, docks: Dock[], now: number): number {
  const expected = tripMetres(c, docks) / 7 + 20;
  const tip = Math.min(1, Math.max(0, 2 - (now - c.boardedAt) / expected));
  return round10(quoteFor(c, docks) * (1 + 0.5 * tip));
}

/** Progress of a customer's current walk, 0 at the start, 1 at the end. */
export function transferProgress(customer: Customer, now: number): number {
  if (customer.moveDur <= 0) return 1;
  return Math.max(0, Math.min(1, (now - customer.moveAt) / customer.moveDur));
}

function walkSeconds(a: [number, number], b: [number, number]): number {
  return Math.max(0.8, Math.hypot(a[0] - b[0], a[1] - b[1]) / WALK_SPEED);
}

/** Total length of a polyline. */
function polylineLength(nodes: [number, number][]): number {
  let d = 0;
  for (let i = 1; i < nodes.length; i++) d += Math.hypot(nodes[i][0] - nodes[i - 1][0], nodes[i][1] - nodes[i - 1][1]);
  return d;
}

/**
 * The bridge waypoints a customer walks between a village building and the
 * Tambing wait spot: the building's bridge path (building -> its receiver ->
 * spine -> spine end), with the wait spot appended so the walk ends on the
 * Tambing deck. Reversed when walking out of the village. Walking this keeps the
 * customer on the bridges, never over the water.
 */
export function villageWalk(layout: DockLayout, building: number, toWait: boolean): [number, number][] {
  const b = layout.buildings[building];
  const path = b?.path ?? [layout.wait];
  return toWait ? [...path, layout.wait] : [layout.wait, ...[...path].reverse()];
}

function randomOther(from: number, docks: Dock[]): number {
  const choices = docks.map((_, i) => i).filter((i) => i !== from);
  return choices[Math.floor(Math.random() * choices.length)] ?? from;
}

function pickIndex(length: number): number {
  return Math.max(0, Math.floor(Math.random() * length));
}

/**
 * Spawn a customer into the village at `from`: they appear at a random building
 * and walk to the Tambing, then wait for a boat. Their destination is another
 * village, with a random building to head to once unloaded.
 */
function spawnCustomer(g: GameState, from: number, docks: Dock[], layouts: DockLayout[], now: number): Customer | null {
  const layout = layouts[from];
  if (!layout || layout.buildings.length === 0) return null;
  const to = randomOther(from, docks);
  const building = pickIndex(layout.buildings.length);
  const destLayout = layouts[to] ?? layout;
  const destBuilding = pickIndex(destLayout.buildings.length);
  const c: Customer = {
    id: g.nextId++,
    from,
    to,
    boardedAt: now,
    phase: 'arriving',
    moveAt: now,
    moveDur: Math.max(0.8, polylineLength(villageWalk(layout, building, true)) / WALK_SPEED),
    building,
    destBuilding,
    legDock: from,
    legBuilding: building,
    waitSince: now,
    seat: 0,
    shirt: Math.random(),
  };
  g.moving.push(c);
  return c;
}

/** Schedule the next arrival at each dock, staggered so they do not sync up. */
function scheduleSpawn(g: GameState, dock: number, now: number): void {
  g.spawnAt[dock] = now + SPAWN_MIN + Math.random() * (SPAWN_MAX - SPAWN_MIN);
}

export function createGame(docks: Dock[], layouts: DockLayout[], now = 0): GameState {
  const g: GameState = {
    elapsed: now,
    score: 0,
    delivered: 0,
    waiting: [],
    moving: [],
    aboard: [],
    nextId: 1,
    docked: null,
    spawnAt: [],
  };
  for (let i = 0; i < docks.length; i++) scheduleSpawn(g, i, now + i * 1.5);
  return g;
}

/** Customers with a seat: settled, or walking on or off. */
const seated = (g: GameState): Customer[] => [...g.aboard, ...g.moving.filter((c) => c.phase === 'boarding' || c.phase === 'unloading')];

export const seatsFree = (g: GameState): number => MAX_ABOARD - seated(g).length;

/** Who the player may take aboard now: those waiting at this stair, once it is clear of
 * passengers getting off. */
export function choices(g: GameState): Customer[] {
  if (g.docked === null || g.moving.some((c) => c.phase === 'unloading') || g.aboard.some((c) => c.to === g.docked)) return [];
  return g.waiting.filter((c) => c.from === g.docked);
}

/** Set a customer walking over the stair, behind anyone already on it. */
function transfer(g: GameState, c: Customer, phase: 'boarding' | 'unloading', dock: number, now: number): void {
  const ahead = g.moving.filter((m) => m.phase === phase).map((m) => m.moveAt + TRANSFER_GAP);
  c.phase = phase;
  c.legDock = dock;
  c.moveAt = Math.max(now, ...ahead);
  c.moveDur = TRANSFER_TIME;
  g.moving.push(c);
}

/** Take the chosen waiting customer aboard. False if they cannot come (gone, or no seat). */
export function board(g: GameState, id: number, now: number): boolean {
  const c = choices(g).find((w) => w.id === id);
  if (!c || g.docked === null || seatsFree(g) <= 0) return false;
  const taken = new Set(seated(g).map((s) => s.seat));
  c.seat = 0;
  while (taken.has(c.seat)) c.seat++;
  g.waiting.splice(g.waiting.indexOf(c), 1);
  transfer(g, c, 'boarding', g.docked, now);
  return true;
}

/** Begin a departing walk from the Tambing back into a village building. */
function startDeparting(c: Customer, legDock: number, legBuilding: number, layouts: DockLayout[], now: number): void {
  const layout = layouts[legDock];
  c.phase = 'departing';
  c.legDock = legDock;
  c.legBuilding = legBuilding;
  c.moveAt = now;
  c.moveDur = layout ? Math.max(0.8, polylineLength(villageWalk(layout, legBuilding, false)) / WALK_SPEED) : 1;
}

export function stepGame(
  g: GameState,
  docked: number | null,
  docks: Dock[],
  layouts: DockLayout[],
  now: number,
  dt: number,
): GameEvent[] {
  g.elapsed += dt;
  const events: GameEvent[] = [];
  g.docked = docked;

  // The boat left the stair mid-transfer. Whoever is already across, on the stair getting off
  // or in the boat getting on, carries on; the rest step back to where they were.
  for (let i = g.moving.length - 1; i >= 0; i--) {
    const c = g.moving[i];
    if ((c.phase !== 'boarding' && c.phase !== 'unloading') || c.legDock === docked) continue;
    if (transferProgress(c, now) >= (c.phase === 'unloading' ? ON_STAIR : IN_BOAT)) continue;
    g.moving.splice(i, 1);
    if (c.phase === 'boarding') {
      c.phase = 'waiting';
      g.waiting.push(c);
    } else {
      c.phase = 'aboard';
      g.aboard.push(c);
    }
  }

  // Finish any walk that is due. Boarding settles the customer aboard; unloading
  // scores the fare and sends them walking back into the village.
  for (let i = g.moving.length - 1; i >= 0; i--) {
    const c = g.moving[i];
    if (now - c.moveAt < c.moveDur) continue;
    if (c.phase === 'arriving') {
      g.moving.splice(i, 1);
      if (g.waiting.filter((w) => w.from === c.from).length >= MAX_WAITING) continue; // queue full: turn away
      c.phase = 'waiting';
      c.waitSince = now;
      g.waiting.push(c);
    } else if (c.phase === 'boarding') {
      g.moving.splice(i, 1);
      c.phase = 'aboard';
      c.boardedAt = now; // the fare clock runs from here, not from the spawn
      g.aboard.push(c);
      events.push({ type: 'pickup', customer: c });
    } else if (c.phase === 'unloading') {
      const fare = fareFor(c, docks, now);
      g.score += fare;
      g.delivered++;
      events.push({ type: 'delivery', customer: c, fare });
      // Walk on to a random building in the destination village.
      g.moving.splice(i, 1);
      startDeparting(c, c.to, c.destBuilding, layouts, now);
      g.moving.push(c);
    } else if (c.phase === 'departing') {
      g.moving.splice(i, 1); // gone for good
    }
  }

  // A waiting customer who has stood too long gives up and heads home. Their patience
  // holds while a boat is at the stair.
  for (let i = g.waiting.length - 1; i >= 0; i--) {
    const c = g.waiting[i];
    if (c.from === docked) c.waitSince += dt;
    if (now - c.waitSince < WAIT_TIMEOUT) continue;
    g.waiting.splice(i, 1);
    events.push({ type: 'gaveup', customer: c });
    startDeparting(c, c.from, c.building, layouts, now);
    g.moving.push(c);
  }

  // New customers trickle out of the village toward the Tambing.
  for (let i = 0; i < docks.length; i++) {
    if (now < g.spawnAt[i]) continue;
    // Count those still walking in too, or they arrive to a full queue and vanish.
    const queued = g.waiting.filter((c) => c.from === i).length + g.moving.filter((c) => c.phase === 'arriving' && c.from === i).length;
    if (queued >= MAX_WAITING) {
      scheduleSpawn(g, i, now); // full; check again later
      continue;
    }
    spawnCustomer(g, i, docks, layouts, now);
    scheduleSpawn(g, i, now);
  }

  // At their stop, passengers get off by themselves. Getting on is the player's call: board().
  if (docked !== null) {
    for (const c of g.aboard.filter((a) => a.to === docked)) {
      g.aboard.splice(g.aboard.indexOf(c), 1);
      transfer(g, c, 'unloading', docked, now);
    }
  }

  return events;
}
