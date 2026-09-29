import type { Dock } from './docks';

export const MAX_ABOARD = 4;
export const FARE_BASE = 100;
export const FARE_FLOOR = 25;

export interface Customer {
  id: number;
  from: number;
  to: number;
  boardedAt: number;
}

export interface GameState {
  elapsed: number;
  score: number;
  delivered: number;
  waiting: Customer[];
  aboard: Customer[];
  nextId: number;
  lastDocked: number | null;
}

export type GameEvent =
  | { type: 'pickup'; customer: Customer }
  | { type: 'delivery'; customer: Customer; fare: number };

export function fareFor(customer: Customer, now: number): number {
  return Math.max(FARE_FLOOR, Math.round(FARE_BASE - (now - customer.boardedAt)));
}

function spawnCustomer(g: GameState, from: number, docks: Dock[], now: number): Customer {
  const choices = docks.map((_, i) => i).filter((i) => i !== from);
  const to = choices[Math.floor(Math.random() * choices.length)] ?? from;
  return { id: g.nextId++, from, to, boardedAt: now };
}

export function createGame(docks: Dock[], now = 0): GameState {
  const g: GameState = { elapsed: now, score: 0, delivered: 0, waiting: [], aboard: [], nextId: 1, lastDocked: null };
  for (let i = 0; i < docks.length; i++) g.waiting.push(spawnCustomer(g, i, docks, now));
  return g;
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
  if (docked === null || docked === g.lastDocked) {
    g.lastDocked = docked;
    return events;
  }
  g.lastDocked = docked;

  for (let i = g.aboard.length - 1; i >= 0; i--) {
    const c = g.aboard[i];
    if (c.to !== docked) continue;
    g.aboard.splice(i, 1);
    const fare = fareFor(c, now);
    g.score += fare;
    g.delivered++;
    events.push({ type: 'delivery', customer: c, fare });
  }

  for (let i = g.waiting.length - 1; i >= 0 && g.aboard.length < MAX_ABOARD; i--) {
    const c = g.waiting[i];
    if (c.from !== docked) continue;
    g.waiting.splice(i, 1);
    c.boardedAt = now;
    g.aboard.push(c);
    events.push({ type: 'pickup', customer: c });
  }

  if (!g.waiting.some((c) => c.from === docked)) g.waiting.push(spawnCustomer(g, docked, docks, now));

  return events;
}
