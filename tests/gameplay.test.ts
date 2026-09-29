import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoat, horizontalSpeed, stepBoat } from '../shared/boat';
import { createWake, waterAt } from '../shared/waves';
import { DOCKS, berthPoint, dockedAt } from '../shared/docks';
import { MAX_ABOARD, createGame, fareFor, stepGame } from '../shared/game';

const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

test('berthPoint rotates with yaw', () => {
  const at = (yaw: number) => berthPoint({ name: 't', pos: [10, 0, 20], yaw, size: [1, 1, 1], berthOffset: 3 });
  assert.deepEqual(at(0), [13, 0, 20]);
  const p90 = at(Math.PI / 2);
  near(p90[0], 10, 1e-9);
  near(p90[2], 17, 1e-9);
  const pNeg = at(-Math.PI / 2);
  near(pNeg[0], 10, 1e-9);
  near(pNeg[2], 23, 1e-9);
  const p180 = at(Math.PI);
  near(p180[0], 7, 1e-9);
  near(p180[2], 20, 1e-9);
});

test('dockedAt gates on distance and speed', () => {
  const atBerth = createBoat([2.5, 0, -45]);
  assert.equal(dockedAt(atBerth), 0, 'slow at berth docks');

  const fast = createBoat([2.5, 0, -45]);
  fast.vel = [6, 0, 0];
  assert.equal(dockedAt(fast), null, 'too fast does not dock');

  const far = createBoat([0, 0, 20]);
  assert.equal(dockedAt(far), null, 'far does not dock');
});

test('dockedAt picks the nearer dock when two are in range', () => {
  const docks = [
    { name: 'a', pos: [0, 0, 0], yaw: 0, size: [1, 1, 1], berthOffset: 3 },
    { name: 'b', pos: [0, 0, 0], yaw: 0, size: [1, 1, 1], berthOffset: 0 },
  ];
  const boat = createBoat([1, 0, 0]);
  assert.equal(dockedAt(boat, docks), 1, 'berth at (0,0) is nearer to (1,0)');
});

test('a scripted throttle-in approach reaches a berth inside the gate', () => {
  const wake = createWake();
  const water = (x: number, z: number, t: number) => waterAt(x, z, t, wake, 1);
  const boat = createBoat([0, 0, -60]);
  const berth = berthPoint(DOCKS[0]);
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
  assert.equal(g.score, 0);
  for (const c of g.waiting) assert.notEqual(c.to, c.from);
});

test('pickup moves a customer aboard and respawns at the dock', () => {
  const g = createGame(DOCKS, 0);
  const waitingBefore = g.waiting.filter((c) => c.from === 0);
  assert.equal(waitingBefore.length, 1);
  const events = stepGame(g, 0, DOCKS, 1, 1 / 120);
  const pickups = events.filter((e) => e.type === 'pickup');
  assert.equal(pickups.length, 1);
  assert.equal(g.aboard.length, 1);
  assert.equal(g.waiting.filter((c) => c.from === 0).length, 1, 'respawned one at the dock');
  assert.equal(g.aboard[0].boardedAt, 1, 'boardedAt set at pickup time');
});

test('delivery scores the fare and clears the customer', () => {
  const g = createGame(DOCKS, 0);
  stepGame(g, 0, DOCKS, 0, 1 / 120);
  const aboard = g.aboard[0];
  const dest = aboard.to;
  const events = stepGame(g, dest, DOCKS, 10, 1 / 120);
  const delivery = events.find((e) => e.type === 'delivery');
  assert.ok(delivery && delivery.type === 'delivery');
  assert.equal(delivery.customer.id, aboard.id);
  assert.equal(delivery.fare, fareFor(aboard, 10));
  assert.equal(g.score, delivery.fare);
  assert.equal(g.delivered, 1);
  assert.ok(!g.aboard.some((c) => c.id === aboard.id), 'delivered customer left the boat');
});

test('fare decays with trip time and bottoms out at the floor', () => {
  const c = { id: 1, from: 0, to: 1, boardedAt: 0 };
  assert.equal(fareFor(c, 0), 100);
  assert.equal(fareFor(c, 30), 70);
  assert.equal(fareFor(c, 120), 25);
  assert.equal(fareFor(c, 999), 25);
});

test('sitting parked at a dock scores exactly once', () => {
  const g = createGame(DOCKS, 0);
  const events = [];
  for (let i = 0; i < 120; i++) events.push(...stepGame(g, 0, DOCKS, i / 120, 1 / 120));
  assert.equal(events.filter((e) => e.type === 'pickup').length, 1, 'one pickup while parked');

  // leave, come back: only a new pickup, and no phantom delivery
  for (let i = 0; i < 120; i++) stepGame(g, null, DOCKS, 1 + i / 120, 1 / 120);
  const back = stepGame(g, 0, DOCKS, 2, 1 / 120);
  assert.equal(back.filter((e) => e.type === 'pickup').length, 1, 're-entry picks up again');
  assert.equal(back.filter((e) => e.type === 'delivery').length, 0, 'no delivery at the wrong dock');
});

test('boarding respects MAX_ABOARD', () => {
  const g = createGame(DOCKS, 0);
  // stock four customers all waiting at dock 0, none destined there
  g.waiting = [];
  for (let i = 0; i < 6; i++) g.waiting.push({ id: g.nextId++, from: 0, to: 1, boardedAt: 0 });
  stepGame(g, 0, DOCKS, 0, 1 / 120);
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

  let t = run(atRestAt(0), 2, 0);
  assert.equal(g.aboard.length, 1, 'picked up at dock 0');
  const dest = g.aboard[0].to;

  t = run(atRestAt(dest), 2, t);
  assert.equal(g.delivered, 1, 'delivered at the destination');
  assert.ok(!g.aboard.some((c) => c.to === dest && c.boardedAt < 2), 'delivered trip left the boat');
  assert.ok(g.score > 0);

  // parked longer at the destination: no extra deliveries
  run(atRestAt(dest), 3, t);
  assert.equal(g.delivered, 1, 'no double delivery while parked');
});
