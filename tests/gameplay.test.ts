import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoat, horizontalSpeed, stepBoat } from '../shared/boat';
import { createWake, waterAt } from '../shared/waves';
import { DOCKS, berthPoint, dockedAt } from '../shared/docks';
import { MAX_ABOARD, TRANSFER_TIME, createGame, fareFor, stepGame, transferProgress, type GameEvent } from '../shared/game';

const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

// Advance the game in fixed 1/120 s ticks, exactly like client/main.ts, so time
// accumulates the same way and transfer completions land on a real tick.
function tick(g: ReturnType<typeof createGame>, docked: number | null, from: number, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  // +2 ticks so a whole transfer boundary is cleared despite float rounding.
  const n = Math.round(seconds * 120) + 2;
  for (let i = 0; i < n; i++) events.push(...stepGame(g, docked, DOCKS, from + i / 120, 1 / 120));
  return events;
}
const after = (from: number, seconds: number) => from + Math.round(seconds * 120) / 120;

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

test('createGame seeds one waiting customer per dock, none going to its own dock', () => {
  const g = createGame(DOCKS, 0);
  assert.equal(g.waiting.length, DOCKS.length);
  assert.equal(g.aboard.length, 0);
  assert.equal(g.moving.length, 0);
  assert.equal(g.score, 0);
  for (const c of g.waiting) assert.notEqual(c.to, c.from);
});

test('pickup walks the customer aboard, then settles them', () => {
  const g = createGame(DOCKS, 0);
  const arrived = tick(g, 0, 1, 1 / 120);
  assert.equal(arrived.length, 0, 'boarding takes time, no event yet');
  assert.equal(g.moving.length, 1, 'customer is walking the stair');
  assert.equal(g.moving[0].phase, 'boarding');
  assert.equal(g.aboard.length, 0);

  // Halfway, still walking; progress is partial.
  const half = 1 + TRANSFER_TIME / 2;
  stepGame(g, 0, DOCKS, half, 1 / 120);
  near(transferProgress(g.moving[0], half), 0.5, 1e-9);

  // When the walk finishes, the customer is aboard and one pickup fires.
  const done = tick(g, 0, 1, TRANSFER_TIME);
  const pickups = done.filter((e) => e.type === 'pickup');
  assert.equal(pickups.length, 1);
  assert.equal(g.aboard.length, 1);
  assert.equal(g.moving.length, 0);
  assert.equal(g.waiting.filter((c) => c.from === 0).length, 1, 'respawned one at the dock');
});

test('delivery walks the customer off, then scores the fare', () => {
  const g = createGame(DOCKS, 0);
  tick(g, 0, 0, TRANSFER_TIME + 0.5);
  const aboard = g.aboard[0];
  const dest = aboard.to;

  const arrive = tick(g, dest, 10, 1 / 120);
  assert.equal(arrive.length, 0, 'unloading takes time, no event yet');
  assert.equal(g.moving.length, 1, 'customer is walking down the stair');
  assert.equal(g.moving[0].phase, 'unloading');
  assert.ok(!g.aboard.some((c) => c.id === aboard.id), 'already off the boat');

  const done = tick(g, dest, 10, TRANSFER_TIME);
  const delivery = done.find((e) => e.type === 'delivery');
  assert.ok(delivery && delivery.type === 'delivery');
  assert.equal(delivery.customer.id, aboard.id);
  assert.equal(delivery.fare, fareFor(aboard, after(10, TRANSFER_TIME)));
  assert.equal(g.score, delivery.fare);
  assert.equal(g.delivered, 1);
  assert.equal(g.moving.filter((c) => c.phase === 'unloading').length, 0, 'the rider is off the stair');
});

test('unload completes before anyone boards', () => {
  const g = createGame(DOCKS, 0);
  // Load one customer bound for dock 1, then bring them home.
  g.waiting = [{ id: g.nextId++, from: 0, to: 1, boardedAt: 0, phase: 'waiting', moveAt: 0 }];
  tick(g, 0, 0, TRANSFER_TIME + 0.5);
  assert.equal(g.aboard.length, 1);
  g.aboard[0].to = 0; // make the boat's own dock the destination
  // A fresh passenger waits at dock 0 too.
  g.waiting = [{ id: g.nextId++, from: 0, to: 1, boardedAt: 0, phase: 'waiting', moveAt: 0 }];

  // Arriving: the rider starts unloading, the waiter must NOT start boarding.
  tick(g, null, 5, 0.5); // leave first so arrival is an edge
  tick(g, 0, 6, 1 / 120);
  assert.equal(g.moving.filter((c) => c.phase === 'unloading').length, 1, 'rider unloading');
  assert.equal(g.moving.filter((c) => c.phase === 'boarding').length, 0, 'boarding held while unloading');
  assert.equal(g.waiting.length, 1, 'waiter still on the dock');

  // After the unload finishes, boarding may begin.
  tick(g, 0, 6, TRANSFER_TIME);
  assert.equal(g.moving.filter((c) => c.phase === 'boarding').length, 1, 'boarding starts once the stair clears');
});

test('fare decays with trip time and bottoms out at the floor', () => {
  const c = { id: 1, from: 0, to: 1, boardedAt: 0, phase: 'aboard' as const, moveAt: 0 };
  assert.equal(fareFor(c, 0), 100);
  assert.equal(fareFor(c, 30), 70);
  assert.equal(fareFor(c, 120), 25);
  assert.equal(fareFor(c, 999), 25);
});

test('sitting parked at a dock loads exactly once', () => {
  const g = createGame(DOCKS, 0);
  const events = [];
  for (let i = 0; i <= 120 * 2; i++) events.push(...stepGame(g, 0, DOCKS, i / 120, 1 / 120));
  assert.equal(events.filter((e) => e.type === 'pickup').length, 1, 'one pickup while parked');

  // leave, come back: only a new load, and no phantom delivery
  for (let i = 0; i < 120; i++) stepGame(g, null, DOCKS, 3 + i / 120, 1 / 120);
  const back = [];
  for (let i = 0; i <= 120 * 2; i++) back.push(...stepGame(g, 0, DOCKS, 4 + i / 120, 1 / 120));
  assert.equal(back.filter((e) => e.type === 'pickup').length, 1, 're-entry loads again');
  assert.equal(back.filter((e) => e.type === 'delivery').length, 0, 'no delivery at the wrong dock');
});

test('boarding respects MAX_ABOARD', () => {
  const g = createGame(DOCKS, 0);
  g.waiting = [];
  for (let i = 0; i < 6; i++) g.waiting.push({ id: g.nextId++, from: 0, to: 1, boardedAt: 0, phase: 'waiting', moveAt: 0 });
  stepGame(g, 0, DOCKS, 0, 1 / 120);
  stepGame(g, 0, DOCKS, TRANSFER_TIME, 1 / 120);
  assert.equal(g.aboard.length, MAX_ABOARD);
  assert.equal(g.waiting.filter((c) => c.from === 0).length, 2, 'the rest stay waiting');
});

test('integrated loop order scores a full trip exactly once', () => {
  // Mirrors client/main.ts: docked = dockedAt(boat); events = stepGame(...).
  const wake = createWake();
  const water = (x: number, z: number, t: number) => waterAt(x, z, t, wake, 1);
  const g = createGame(DOCKS, 0);

  const atRestAt = (dockIndex: number) => {
    const b = berthPoint(DOCKS[dockIndex]);
    return createBoat([b[0], 0, b[2]]);
  };

  const run = (boat: ReturnType<typeof createBoat>, seconds: number, from: number) => {
    for (let i = 0; i < seconds * 120; i++) {
      const t = from + i / 120;
      stepBoat(boat, 1 / 120, t, { throttle: 0, steer: 0 }, water);
      stepGame(g, dockedAt(boat), DOCKS, t, 1 / 120);
    }
    return from + seconds;
  };

  let t = run(atRestAt(0), 3, 0);
  assert.equal(g.aboard.length, 1, 'picked up at dock 0');
  const dest = g.aboard[0].to;

  t = run(atRestAt(dest), 3, t);
  assert.equal(g.delivered, 1, 'delivered at the destination');
  assert.ok(g.score > 0);

  // parked longer at the destination: no extra deliveries
  run(atRestAt(dest), 3, t);
  assert.equal(g.delivered, 1, 'no double delivery while parked');
});