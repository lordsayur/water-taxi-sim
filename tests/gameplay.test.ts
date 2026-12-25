import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoat, horizontalSpeed, stepBoat } from '../shared/boat';
import { createWake, waterAt } from '../shared/waves';
import { DOCKS, berthPoint, dockedAt } from '../shared/docks';
import {
  MAX_ABOARD,
  MAX_WAITING,
  TRANSFER_TIME,
  WALK_SPEED,
  WAIT_TIMEOUT,
  createGame,
  fareFor,
  quoteFor,
  stepGame,
  transferProgress,
  type Customer,
  type DockLayout,
  type GameEvent,
} from '../shared/game';

const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

// Fixed layouts so walks are deterministic in tests: the wait spot is the dock
// centre, the spine is the same point, and one building sits 10 m out along a
// straight path (a degenerate bridge, so the walk length is known).
const LAYOUTS: DockLayout[] = DOCKS.map((d) => {
  const wait: [number, number] = [d.pos[0], d.pos[2]];
  const centre: [number, number] = [d.pos[0] + 10, d.pos[2]];
  return { wait, buildings: [{ centre, path: [centre, wait] }] };
});
const ARRIVE_TIME = 10 / WALK_SPEED; // building 10 m out, walk to the tambing

function tick(g: ReturnType<typeof createGame>, docked: number | null, from: number, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  // +2 ticks so a whole phase boundary is cleared despite float rounding.
  const n = Math.round(seconds * 120) + 2;
  for (let i = 0; i < n; i++) events.push(...stepGame(g, docked, DOCKS, LAYOUTS, from + i / 120, 1 / 120));
  return events;
}
const after = (from: number, seconds: number) => from + Math.round(seconds * 120) / 120;

/** Drive customers until one is waiting at `dock`, giving up after 30 s. */
function runUntilWaiting(g: ReturnType<typeof createGame>, from: number, dock = 0): number {
  let t = from;
  for (let i = 0; i < 120 * 30 && !g.waiting.some((w) => w.from === dock); i++) {
    stepGame(g, null, DOCKS, LAYOUTS, t, 1 / 120);
    t += 1 / 120;
  }
  return t;
}

test('berthPoint rotates with yaw', () => {
  const at = (yaw: number) => berthPoint({ name: 't', pos: [10, 0, 20], yaw, size: [1, 1, 1], berth: [0, 3] });
  assert.deepEqual(at(0), [10, 0, 23]);
  const p90 = at(Math.PI / 2);
  near(p90[0], 13, 1e-9);
  near(p90[2], 20, 1e-9);
  const pNeg = at(-Math.PI / 2);
  near(pNeg[0], 7, 1e-9);
  near(pNeg[2], 20, 1e-9);
  const p180 = at(Math.PI);
  near(p180[0], 10, 1e-9);
  near(p180[2], 17, 1e-9);
});

test('berthPoint honours an on-axis offset', () => {
  const b = berthPoint({ name: 't', pos: [5, 0, 6], yaw: 0, size: [1, 1, 1], berth: [2, 0] });
  assert.deepEqual(b, [7, 0, 6]);
});

test('dockedAt gates on distance and speed', () => {
  const atBerth = createBoat(berthPoint(DOCKS[0]));
  assert.equal(dockedAt(atBerth), 0, 'slow at berth docks');

  const berth = berthPoint(DOCKS[0]);
  const fast = createBoat([berth[0], 0, berth[2]]);
  fast.vel = [6, 0, 0];
  assert.equal(dockedAt(fast), null, 'too fast does not dock');

  const far = createBoat([0, 0, 20]);
  assert.equal(dockedAt(far), null, 'far does not dock');
});

test('dockedAt picks the nearer dock when two are in range', () => {
  const docks = [
    { name: 'a', pos: [0, 0, 0], yaw: 0, size: [1, 1, 1], berth: [3, 0] },
    { name: 'b', pos: [0, 0, 0], yaw: 0, size: [1, 1, 1], berth: [0, 0] },
  ];
  const boat = createBoat([1, 0, 0]);
  assert.equal(dockedAt(boat, docks), 1, 'berth at (0,0) is nearer to (1,0)');
});

test('a scripted throttle-in approach reaches a berth inside the gate', () => {
  const wake = createWake();
  const water = (x: number, z: number, t: number) => waterAt(x, z, t, wake, 1);
  const berth = berthPoint(DOCKS[0]);
  const boat = createBoat([berth[0], 0, berth[2] - 18]);
  let dockedSteps = 0;
  for (let i = 0; i < 12 * 120; i++) {
    const t = i / 120;
    const d = Math.hypot(boat.pos[0] - berth[0], boat.pos[2] - berth[2]);
    stepBoat(boat, 1 / 120, t, { throttle: d > 6 ? 0.35 : -0.3, steer: 0 }, water);
    if (dockedAt(boat) === 0) dockedSteps++;
  }
  assert.ok(dockedSteps > 0, `never docked; end ${boat.pos.map((n) => n.toFixed(1))} speed ${horizontalSpeed(boat).toFixed(2)}`);
});

test('createGame starts empty with a scheduled arrival per dock', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  assert.equal(g.waiting.length, 0, 'the tambing is not occupied at t=0');
  assert.equal(g.moving.length, 0);
  assert.equal(g.aboard.length, 0);
  assert.equal(g.score, 0);
  assert.equal(g.spawnAt.length, DOCKS.length);
});

test('a customer walks in from a building before it can board', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  // Advance until the first customer is spawned and walking.
  let t = 0;
  for (let i = 0; i < 120 * 20 && g.moving.length === 0; i++) {
    stepGame(g, null, DOCKS, LAYOUTS, t, 1 / 120);
    t += 1 / 120;
  }
  assert.equal(g.moving.length, 1, 'a customer is walking');
  assert.equal(g.moving[0].phase, 'arriving');
  assert.equal(g.waiting.length, 0, 'not at the tambing yet');

  // While arriving, a docked boat cannot board them.
  const beforeArrival = t + ARRIVE_TIME * 0.5;
  tick(g, 0, t, ARRIVE_TIME * 0.5);
  assert.equal(g.waiting.length + g.moving.filter((c) => c.phase === 'waiting').length, 0, 'still walking');
  void beforeArrival;

  // Once the walk finishes, they are waiting at the tambing.
  const t2 = runUntilWaiting(g, t);
  assert.ok(g.waiting.length >= 1, 'arrived and waiting');
  assert.equal(g.waiting[0].phase, 'waiting');
  assert.ok(typeof g.waiting[0].shirt === 'number' && g.waiting[0].shirt >= 0 && g.waiting[0].shirt < 1, 'has a shirt hue');
  void t2;
});

test('pickup walks the waiting customer aboard, then settles them', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  const t = runUntilWaiting(g, 0);
  const c = g.waiting.find((w) => w.from === 0)!;
  assert.ok(c, 'someone waits at dock 0');

  const arrived = tick(g, 0, t, 1 / 120);
  assert.equal(arrived.length, 0, 'boarding takes time, no event yet');
  assert.equal(g.moving.filter((m) => m.phase === 'boarding').length, 1);
  assert.equal(g.aboard.length, 0);

  const done = tick(g, 0, t, TRANSFER_TIME + 0.1);
  assert.equal(done.filter((e) => e.type === 'pickup').length, 1);
  assert.equal(g.aboard.length, 1);
  assert.equal(g.aboard[0].id, c.id, 'the waiting customer boarded');
  assert.ok(g.aboard[0].boardedAt >= t, 'the fare clock starts at boarding, not at the spawn');
});

test('boarding takes the longest-waiting customer first', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  const first = freshWaiting(g, 0);
  const second = freshWaiting(g, 0);
  g.waiting = [first, second];
  for (let i = 0; i < MAX_ABOARD - 1; i++) g.aboard.push(freshWaiting(g, 1)); // one seat left
  stepGame(g, 0, DOCKS, LAYOUTS, 0, 1 / 120);
  assert.deepEqual(g.moving.filter((m) => m.phase === 'boarding').map((m) => m.id), [first.id]);
  assert.deepEqual(g.waiting.map((w) => w.id), [second.id]);
});

test('a full queue counts customers still walking in', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  for (let i = 0; i < MAX_WAITING; i++) g.moving.push({ ...freshWaiting(g, 0), phase: 'arriving', moveDur: 1e9 });
  g.spawnAt[0] = 0;
  stepGame(g, null, DOCKS, LAYOUTS, 0, 1 / 120);
  assert.equal(g.moving.filter((c) => c.from === 0).length, MAX_WAITING, 'no extra arrival is spawned');
});

test('delivery scores the fare then the customer walks into the village', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  let t = runUntilWaiting(g, 0);
  tick(g, 0, t, TRANSFER_TIME + 0.1);
  assert.equal(g.aboard.length, 1);
  const rider = g.aboard[0];
  const dest = rider.to;

  // Arriving at the destination starts the unload walk; no fare yet.
  stepGame(g, null, DOCKS, LAYOUTS, t, 1 / 120); // leave so arrival is an edge
  const arrive = tick(g, dest, t, 1 / 120);
  assert.equal(arrive.length, 0);
  assert.equal(g.moving.filter((m) => m.phase === 'unloading').length, 1);

  // The fare lands when the unload walk finishes, and the customer then heads
  // for a building (departing).
  const done = tick(g, dest, t, TRANSFER_TIME + 0.1);
  const delivery = done.find((e) => e.type === 'delivery');
  assert.ok(delivery && delivery.type === 'delivery');
  assert.equal(delivery.customer.id, rider.id);
  assert.equal(g.score, delivery.fare);
  assert.equal(g.delivered, 1);
  assert.equal(g.moving.filter((m) => m.phase === 'departing').length, 1, 'walking to a building');
});

test('unload completes before anyone boards', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  let t = runUntilWaiting(g, 0);
  tick(g, 0, t, TRANSFER_TIME + 0.1);
  assert.equal(g.aboard.length, 1);
  g.aboard[0].to = 0; // make the boat's own dock the destination
  // Keep a waiter at dock 0 too.
  const c = g.waiting.find((w) => w.from === 0);
  if (!c) g.waiting.push(freshWaiting(g, 0));

  stepGame(g, null, DOCKS, LAYOUTS, t, 1 / 120);
  tick(g, 0, t, 1 / 120);
  assert.equal(g.moving.filter((m) => m.phase === 'unloading').length, 1, 'rider unloading');
  assert.equal(g.moving.filter((m) => m.phase === 'boarding').length, 0, 'boarding held while unloading');

  tick(g, 0, t, TRANSFER_TIME + 0.2);
  assert.ok(g.moving.some((m) => m.phase === 'boarding'), 'boarding starts once the stair clears');
});

test('a customer who waits too long gives up and leaves', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  const t = runUntilWaiting(g, 0);
  const c = g.waiting.find((w) => w.from === 0)!;
  // No boat ever docks. After WAIT_TIMEOUT the customer departs.
  const events = tick(g, null, t, WAIT_TIMEOUT + 0.5);
  assert.ok(events.some((e) => e.type === 'gaveup' && e.customer.id === c.id), 'gave up');
  assert.ok(!events.some((e) => e.type !== 'gaveup'), 'no pickup or delivery');
  assert.ok(!g.waiting.some((w) => w.id === c.id), 'no longer waiting');
  assert.ok(g.moving.some((m) => m.id === c.id && m.phase === 'departing'), 'walking home');
});

test('fares are quoted by distance, with a tip for a quick ride', () => {
  const c = freshWaiting({ nextId: 1 } as never, 0);
  c.boardedAt = 0;
  const [a, b] = DOCKS.map((d) => d.pos);
  const near = { ...c, from: 0, to: 1 };
  const far = { ...c, from: 0, to: 2 };
  const m = Math.hypot(b[0] - a[0], b[2] - a[2]);
  assert.ok(quoteFor(far, DOCKS) > quoteFor(near, DOCKS) || m === 0, 'quote rises with distance');
  const q = quoteFor(near, DOCKS);
  const expected = m / 7 + 20;
  assert.equal(fareFor(near, DOCKS, 0), Math.round((q * 1.5) / 10) * 10, 'on time: quote + 50%');
  assert.equal(fareFor(near, DOCKS, expected * 2), q, 'twice as slow: just the quote');
  assert.equal(fareFor(near, DOCKS, 9999), q);
});

test('boarding respects MAX_ABOARD', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  g.waiting = [];
  for (let i = 0; i < 6; i++) g.waiting.push(freshWaiting(g, 0));
  stepGame(g, 0, DOCKS, LAYOUTS, 0, 1 / 120);
  stepGame(g, 0, DOCKS, LAYOUTS, TRANSFER_TIME, 1 / 120);
  assert.equal(g.aboard.length, MAX_ABOARD);
  assert.equal(g.waiting.filter((w) => w.from === 0).length, 2, 'the rest stay waiting');
});

test('transferProgress is partial for a customer mid-walk', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  g.waiting = [freshWaiting(g, 0)];
  stepGame(g, 0, DOCKS, LAYOUTS, 1, 1 / 120);
  const b = g.moving.find((m) => m.phase === 'boarding')!;
  const half = 1 + TRANSFER_TIME / 2;
  stepGame(g, 0, DOCKS, LAYOUTS, half, 1 / 120);
  near(transferProgress(b, half), 0.5, 1e-9);
});

test('integrated loop order scores a full trip exactly once', () => {
  // Mirrors client/main.ts: docked = dockedAt(boat); events = stepGame(...).
  const wake = createWake();
  const water = (x: number, z: number, t: number) => waterAt(x, z, t, wake, 1);
  const g = createGame(DOCKS, LAYOUTS, 0);
  // Seed a waiting customer so the test does not depend on random arrival
  // timing; the loop itself is what is under test.
  g.waiting = [freshWaiting(g, 0)];

  const atRestAt = (dockIndex: number) => {
    const b = berthPoint(DOCKS[dockIndex]);
    return createBoat([b[0], 0, b[2]]);
  };
  const run = (boat: ReturnType<typeof createBoat>, seconds: number, from: number) => {
    for (let i = 0; i < seconds * 120; i++) {
      const t = from + i / 120;
      stepBoat(boat, 1 / 120, t, { throttle: 0, steer: 0 }, water);
      stepGame(g, dockedAt(boat), DOCKS, LAYOUTS, t, 1 / 120);
    }
    return from + seconds;
  };

  let t = run(atRestAt(0), 3, 0); // board the seeded customer
  assert.equal(g.aboard.length, 1, 'picked up at dock 0');
  const dest = g.aboard[0].to;

  t = run(atRestAt(dest), 3, t);
  assert.equal(g.delivered, 1, 'delivered at the destination');
  assert.ok(g.score > 0);

  run(atRestAt(dest), 3, t);
  assert.equal(g.delivered, 1, 'no double delivery while parked');
});

/** A waiting customer at `dock` with a fixed destination, for seeding tests. */
function freshWaiting(g: { nextId: number }, dock: number): Customer {
  const to = (dock + 1) % DOCKS.length;
  return {
    id: g.nextId++,
    from: dock,
    to,
    boardedAt: 0,
    phase: 'waiting',
    moveAt: 0,
    moveDur: 0,
    building: 0,
    destBuilding: 0,
    legDock: dock,
    legBuilding: 0,
    waitSince: 0,
    shirt: 0.5,
  };
}