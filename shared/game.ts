import type { Dock } from './docks';

export const MAX_ABOARD = 4;
export const FARE_BASE = 100;
export const FARE_FLOOR = 25;
/** Seconds a passenger takes to walk the stair on or off the boat. */
export const TRANSFER_TIME = 1.2;

/** Where a customer is in the load/unload cycle. */
export type CustomerPhase = 'waiting' | 'unloading' | 'boarding' | 'aboard';

export interface Customer {
  id: number;
  from: number;
  to: number;
  boardedAt: number;
  phase: CustomerPhase;
  /** When the current walk (unloading or boarding) began; for the animation. */
  moveAt: number;
}

export interface GameState {
  elapsed: number;
  score: number;
  delivered: number;
  /** Customers standing on a dock, settled. */
  waiting: Customer[];
  /** Customers walking down or up the stair, mid-transfer. */
  moving: Customer[];
  /** Customers settled on the boat. */
  aboard: Customer[];
  nextId: number;
  lastDocked: number | null;
  /** True once this visit's boarding has run, so a parked boat does not reboard. */
  boardingDone: boolean;
}

export type GameEvent =
  | { type: 'pickup'; customer: Customer }
  | { type: 'delivery'; customer: Customer; fare: number };

export function fareFor(customer: Customer, now: number): number {
  return Math.max(FARE_FLOOR, Math.round(FARE_BASE - (now - customer.boardedAt)));
}

/** Progress of a customer's walk, 0 at the start of the transfer, 1 at the end. */
export function transferProgress(customer: Customer, now: number): number {
  if (customer.phase !== 'unloading' && customer.phase !== 'boarding') return 1;
  return Math.max(0, Math.min(1, (now - customer.moveAt) / TRANSFER_TIME));
}

function spawnCustomer(g: GameState, from: number, docks: Dock[], now: number): Customer {
  const choices = docks.map((_, i) => i).filter((i) => i !== from);
  const to = choices[Math.floor(Math.random() * choices.length)] ?? from;
  return { id: g.nextId++, from, to, boardedAt: now, phase: 'waiting', moveAt: now };
}

export function createGame(docks: Dock[], now = 0): GameState {
  const g: GameState = {
    elapsed: now,
    score: 0,
    delivered: 0,
    waiting: [],
    moving: [],
    aboard: [],
    nextId: 1,
    lastDocked: null,
    boardingDone: false,
  };
  for (let i = 0; i < docks.length; i++) g.waiting.push(spawnCustomer(g, i, docks, now));
  return g;
}

/** Customers committed to the boat: settled plus those still walking on. */
function load(g: GameState): number {
  return g.aboard.length + g.moving.filter((c) => c.phase === 'boarding').length;
}

export function stepGame(
  g: GameState,
  docked: number | null,
  docks: Dock[],
  now: number,
  dt: number,
): GameEvent[] {
  g.elapsed += dt;
  const events: GameEvent[] = [];

  // Finish any walk that is due, whichever dock we are at. Unloading completes
  // before boarding starts, so a berth always clears before it fills.
  for (let i = g.moving.length - 1; i >= 0; i--) {
    const c = g.moving[i];
    if (now - c.moveAt < TRANSFER_TIME) continue;
    g.moving.splice(i, 1);
    if (c.phase === 'unloading') {
      const fare = fareFor(c, now);
      g.score += fare;
      g.delivered++;
      events.push({ type: 'delivery', customer: c, fare });
    } else {
      c.phase = 'aboard';
      g.aboard.push(c);
      events.push({ type: 'pickup', customer: c });
    }
  }

  // A berth only changes when the boat arrives or leaves; act on the edge.
  if (docked !== g.lastDocked) {
    g.lastDocked = docked;
    g.boardingDone = false;

    // Start unloading everyone bound for this dock, in one walk.
    if (docked !== null) {
      for (let i = g.aboard.length - 1; i >= 0; i--) {
        const c = g.aboard[i];
        if (c.to !== docked) continue;
        g.aboard.splice(i, 1);
        c.phase = 'unloading';
        c.moveAt = now;
        g.moving.push(c);
      }
    }
  } else {
    g.lastDocked = docked;
  }

  // Boarding waits until the stair is clear (unload first), runs once per visit,
  // and respects capacity. It is checked every tick, not only on arrival, so it
  // starts as soon as the last unloader finishes.
  const unloading = g.moving.some((c) => c.phase === 'unloading');
  if (docked !== null && !g.boardingDone && !unloading) {
    g.boardingDone = true;
    for (let i = g.waiting.length - 1; i >= 0 && load(g) < MAX_ABOARD; i--) {
      const c = g.waiting[i];
      if (c.from !== docked) continue;
      g.waiting.splice(i, 1);
      c.phase = 'boarding';
      c.moveAt = now;
      g.moving.push(c);
    }
  }

  if (docked !== null && !g.waiting.some((c) => c.from === docked)) {
    g.waiting.push(spawnCustomer(g, docked, docks, now));
  }

  return events;
}