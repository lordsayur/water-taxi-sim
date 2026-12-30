import { rotate, type Body } from './boat';
import { speedAt, touchOf, type Dock, type Touch } from './docks';
import { IN_BOAT, ON_STAIR, soak, transferProgress, type Customer, type GameEvent, type GameState } from './game';
import { newBalance, stepBalance } from './ragdoll';

// Getting on and off. Nothing holds the boat to the stair but her engine, so whoever is between seat and
// stair stands on a floor that moves: they keep their balance as a body can (stepBalance), wait at the edge
// while she is too far off, and go in the river when she leaves them.

/** The widest step anyone will start, metres. */
const STRIDE = 0.75;
/** With a foot on each: the gap from which it gets harder, and the one with nothing left to stand on. */
const EASY = 0.25;
const SPLIT = 0.85;
/** Share of the way before the step at which they stop to look. */
const LOOK = 0.05;

/** 0 with both feet on the stair, 1 with both in the boat. */
export function inBoat(c: Customer, now: number): number {
  const p = transferProgress(c, now);
  const [on, off] = [1 - ON_STAIR, 1 - IN_BOAT];
  const k = c.phase === 'boarding' ? (p - on) / (IN_BOAT - on) : (ON_STAIR - p) / (ON_STAIR - off);
  return Math.max(0, Math.min(1, k));
}

/** One step for everyone on their way over the rail at `dock`. `hold` as in stepGrip. */
export function stepBoarding(g: GameState, boat: Body, dock: Dock | null, now: number, dt: number, hold = 1): GameEvent[] {
  const events: GameEvent[] = [];
  if (g.arcade) return events; // sure-footed, all of them
  let touch: Touch | null = null;
  for (const c of g.moving.filter((m) => m.phase === 'boarding' || m.phase === 'unloading')) {
    const p = transferProgress(c, now);
    if (now < c.moveAt) continue; // their turn has not come
    const k = inBoat(c, now);
    if (k === 0 && (p > 0.5 || !dock)) continue; // on the stair for good, or about to turn back
    touch ??= dock && touchOf(boat, dock);
    const gap = touch?.gap ?? Infinity;
    const [x, z] = touch?.rail ?? [0, 0];
    const rail = speedAt(boat, rotate(boat.q, [x, 0.4, z]));
    // At the edge, not yet over: wait for a better moment.
    const edge = c.phase === 'boarding' ? 1 - ON_STAIR : 1 - IN_BOAT;
    c.wary = p >= edge - LOOK && p < edge && gap > STRIDE;
    if (c.wary) c.moveAt += dt;
    const across = k > 0 && k < 1;
    const firm = across ? Math.max(0, Math.min(1, (SPLIT - gap) / (SPLIT - EASY))) : k ? hold : 1;
    c.balance ??= newBalance();
    if (!stepBalance(c.balance, [rail[0] * k, rail[2] * k], firm, dt) && !(across && gap > SPLIT)) continue;
    g.moving.splice(g.moving.indexOf(c), 1);
    if (c.phase === 'boarding') c.boardedAt = now;
    const at = rotate(boat.q, [x, 0, z]);
    soak(g, c, boat.pos[0] + at[0], boat.pos[2] + at[2], now);
    events.push({ type: 'slipped', customer: c });
  }
  return events;
}
