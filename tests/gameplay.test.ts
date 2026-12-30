import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collidePillars, collideWalls, createBoat, horizontalSpeed, rotate, stepBoat } from '../shared/boat';
import { createWake, flatWater, waterAt } from '../shared/waves';
import { DOCKS, approach, backwash, berthPoint, dockedAt, ropeIn, touchOf, type Dock } from '../shared/docks';
import { inBoat, stepBoarding } from '../shared/boarding';
import { setSea } from '../shared/waves';
import { villageCollision, villageDocks } from '../shared/villageManifest';
import {
  MAX_ABOARD,
  MAX_WAITING,
  TRANSFER_GAP,
  TRANSFER_TIME,
  WALK_SPEED,
  WAIT_TIMEOUT,
  board,
  choices,
  createGame,
  fareFor,
  firstFare,
  quoteFor,
  seatsFree,
  stepGame,
  transferProgress,
  type Customer,
  type DockLayout,
  type GameEvent,
  MEET, call, pick, release,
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

/** A boat lying with its bow `gap` m off a dock's stair, `off` radians from straight in. */
function noseIn(dock: Dock, gap = 0, off = 0) {
  const heading = dock.yaw + Math.PI + off;
  const at = (d: number) => {
    // Step back from the stair foot along the dock's axis; the bow end is 3.6 m ahead of centre.
    const [x, z] = [dock.pos[0] + Math.sin(dock.yaw) * d, dock.pos[2] + Math.cos(dock.yaw) * d];
    return createBoat([x - Math.sin(heading) * 3.6, 0, z - Math.cos(heading) * 3.6], heading);
  };
  const zero = approach(at(10), dock).gap;
  return at(10 - zero + gap);
}

/** A boat turned `off` radians from straight in, moved out until her hull is `gap` metres off the stair. */
function lying(dock: Dock, off: number, gap = 0) {
  const at = (d: number) => createBoat([dock.pos[0] + Math.sin(dock.yaw) * d, 0, dock.pos[2] + Math.cos(dock.yaw) * d], dock.yaw + Math.PI + off);
  let d = 12;
  while (touchOf(at(d), dock).gap > gap) d -= 0.01;
  return at(d);
}

test('any part of the hull touching the stair lands, at any angle, slowly', () => {
  for (const [i, d] of DOCKS.entries()) {
    for (const off of [0, 0.4, 1.2, Math.PI / 2, 2.5, Math.PI, -1]) {
      assert.equal(dockedAt(lying(d, off)), i, `${off} rad off lands`);
      assert.equal(dockedAt(lying(d, off, 0.6)), null, `${off} rad off, short of the stair, does not`);
    }
    assert.ok(Math.abs(touchOf(lying(d, 0), d).rail[1]) > 3.9, 'bow on, over the bow');
    assert.ok(touchOf(lying(d, Math.PI), d).rail[1] < -3.9, 'stern on, over the stern');
    assert.ok(Math.abs(touchOf(lying(d, Math.PI / 2), d).rail[0]) > 0.7, 'alongside, over the side');
    const fast = noseIn(d);
    fast.vel = [2, 0, 0];
    assert.equal(dockedAt(fast), null, 'too fast does not');
  }
});

test('once landed, a small slip off the stair does not cast off', () => {
  const slipped = noseIn(DOCKS[1], 0.8);
  assert.equal(dockedAt(slipped, DOCKS, null), null);
  assert.equal(dockedAt(slipped, DOCKS, 1), 1);
  assert.equal(dockedAt(noseIn(DOCKS[1], 1.5), DOCKS, 1), null, 'backing off does');
});

/** `seconds` bow on at a real stair in this sea at this throttle: the widest gap, and what came of four people getting in, one by one. */
function visit(i: number, sea: number, throttle: number, seconds = 20) {
  const docks = villageDocks();
  const { colliders, walls } = villageCollision();
  setSea(sea);
  const boat = lying(docks[i], 0, 0.02);
  const g = createGame(docks, docks.map((d) => ({ wait: [d.pos[0], d.pos[2]], buildings: [] })), 0);
  g.spawnAt = docks.map(() => 1e9);
  g.waiting = Array.from({ length: 4 }, () => ({ ...freshWaiting(g, 0), from: i, to: (i + 1) % docks.length }));
  let [gap, slipped] = [0, 0];
  for (let k = 0; k < seconds * 120; k++) {
    const t = k / 120;
    backwash(boat, docks, 1 / 120, sea);
    stepBoat(boat, 1 / 120, t, { throttle, steer: 0 }, (x, z, at) => waterAt(x, z, at));
    collidePillars(boat, colliders);
    collideWalls(boat, walls);
    gap = Math.max(gap, touchOf(boat, docks[i]).gap);
    const at = dockedAt(boat, docks, g.docked);
    slipped += stepBoarding(g, boat, at === null ? null : docks[at], t, 1 / 120).length;
    stepGame(g, at, docks, [], t, 1 / 120);
    for (const c of choices(g)) board(g, c.id, t);
  }
  setSea(1);
  return { gap, slipped, aboard: g.aboard.length };
}

test('nothing holds her at the stair but her throttle, and the rougher it is the more it takes', () => {
  for (const i of [0, 4, 8]) {
    assert.ok(visit(i, 1, 0).gap > 0.8, 'left alone she works her way off');
    const held = visit(i, 1, 0.35);
    assert.ok(held.gap < 0.3, `held with a third of the throttle: ${held.gap}`);
    assert.deepEqual([held.slipped, held.aboard], [0, 4], 'and everybody gets in dry');
  }
  const [slack, firm] = [0, 1].map((throttle) => [0, 2, 4, 6, 8].map((i) => visit(i, 1.8, throttle)));
  const sum = (v: { slipped: number }[]) => v.reduce((n, q) => n + q.slipped, 0);
  console.log({ slack: sum(slack), firm: sum(firm) });
  assert.ok(sum(slack) + slack.reduce((n, q) => n + 4 - q.aboard - q.slipped, 0) > 8, 'in a storm hardly anyone gets into a boat nobody holds');
  assert.ok(firm.reduce((n, q) => n + q.aboard, 0) >= 16, 'and most do when she is held');
});

test('between boat and stair one falls when she leaves, waits at the edge of a gap, and is wet for it', () => {
  const setUp = (gap: number) => {
    const g = createGame(DOCKS, LAYOUTS, 0);
    const c = freshWaiting(g, 0);
    g.waiting = [c];
    stepGame(g, 0, DOCKS, LAYOUTS, 0, 1 / 120);
    board(g, c.id, 0);
    return { g, c, boat: lying(DOCKS[0], 0, gap) };
  };
  const wide = setUp(0.9);
  for (let k = 0; k < 6 * 120; k++) assert.equal(stepBoarding(wide.g, wide.boat, DOCKS[0], k / 120, 1 / 120).length, 0);
  assert.ok(wide.c.wary && inBoat(wide.c, 6) === 0, 'still on the stair');

  const { g, c, boat } = setUp(0.05);
  let t = 0;
  while (inBoat(c, t) < 0.4) stepBoarding(g, boat, DOCKS[0], (t += 1 / 120), 1 / 120);
  boat.pos[2] += 1; // gone from under them
  const [e] = stepBoarding(g, boat, DOCKS[0], t, 1 / 120);
  assert.equal(e?.type, 'slipped');
  assert.deepEqual([g.moving.length, g.overboard[0].id, c.soaked, c.phase], [0, c.id, true, 'overboard']);
});

test('the helm answers with the throttle shut: well when gliding, very slowly when still', () => {
  const turned = (speed: number, steer: number, seconds: number) => {
    const boat = createBoat([0, 0, 0]);
    boat.vel = [0, 0, speed];
    for (let k = 0; k < seconds * 120; k++) stepBoat(boat, 1 / 120, k / 120, { throttle: 0, steer }, flatWater);
    const f = rotate(boat.q, [0, 0, 1]);
    return { deg: (Math.atan2(f[0], f[2]) * 180) / Math.PI, moved: Math.hypot(boat.pos[0], boat.pos[2]) };
  };
  const [glide, still] = [turned(5, 1, 3), turned(0, 1, 3)];
  // Steering right (+1) turns the bow to -x, as under power.
  assert.ok(glide.deg < -12, `gliding turned ${glide.deg.toFixed(1)}`);
  assert.ok(still.deg < -3 && still.deg > glide.deg / 2, `still turned ${still.deg.toFixed(1)}`);
  assert.ok(still.moved < 0.2, 'turning on the spot stays on the spot');
  near(turned(5, 0, 3).deg, 0, 0.5);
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

test('pickup: nobody boards until chosen, then they walk aboard and settle', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  const c = freshWaiting(g, 0);
  const other = freshWaiting(g, 0);
  g.waiting = [c, other];
  tick(g, 0, 0, 5);
  assert.equal(g.aboard.length + g.moving.filter((m) => m.phase === 'boarding').length, 0, 'nobody boards by themselves');
  assert.deepEqual(choices(g).slice(0, 2).map((w) => w.id), [c.id, other.id]);

  assert.equal(board(g, other.id, 5), true);
  assert.equal(board(g, other.id, 5), false, 'not twice');
  assert.equal(tick(g, 0, 5, 1 / 120).length, 0, 'boarding takes time, no event yet');
  const done = tick(g, 0, 5, TRANSFER_TIME + 0.1);
  assert.equal(done.filter((e) => e.type === 'pickup').length, 1);
  assert.deepEqual(g.aboard.map((a) => a.id), [other.id], 'only the chosen one');
  assert.ok(g.aboard[0].boardedAt >= 5 + TRANSFER_TIME - 0.01, 'the fare clock starts once aboard');
  assert.ok(g.waiting.some((w) => w.id === c.id), 'the other still waits');
});

test('only a customer at this stair can be chosen', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  g.waiting = [freshWaiting(g, 0), freshWaiting(g, 1)];
  assert.equal(board(g, g.waiting[0].id, 0), false, 'not landed');
  stepGame(g, 0, DOCKS, LAYOUTS, 0, 1 / 120);
  assert.equal(board(g, g.waiting[1].id, 0), false, 'waiting elsewhere');
  assert.equal(board(g, 999, 0), false);
});

test('leaving mid-transfer puts everyone back where they were', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  g.waiting = [freshWaiting(g, 0)];
  stepGame(g, 0, DOCKS, LAYOUTS, 0, 1 / 120);
  board(g, g.waiting[0].id, 0);
  stepGame(g, null, DOCKS, LAYOUTS, 1, 1 / 120);
  assert.equal(g.waiting.length, 1, 'back on the Tambing');

  g.aboard = [{ ...freshWaiting(g, 0), to: 2, phase: 'aboard' }];
  stepGame(g, 2, DOCKS, LAYOUTS, 2, 1 / 120);
  assert.equal(g.aboard.length, 0, 'getting off');
  stepGame(g, null, DOCKS, LAYOUTS, 3, 1 / 120);
  assert.equal(g.aboard.length, 1, 'back in the seat');
  assert.equal(g.delivered, 0);
});

test('leaving once they are across counts: on the stair is off, over the bow is on', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  g.aboard = [0, 1].map((seat) => ({ ...freshWaiting(g, 1), to: 0, phase: 'aboard' as const, seat }));
  tick(g, 0, 0, TRANSFER_TIME * 0.65); // the first is on the stair, the second still in the boat
  const events = tick(g, null, TRANSFER_TIME * 0.65, TRANSFER_TIME);
  assert.equal(events.filter((e) => e.type === 'delivery').length, 1, 'the first is delivered and pays');
  assert.deepEqual(g.aboard.map((c) => c.seat), [1], 'the second stays aboard');

  const h = createGame(DOCKS, LAYOUTS, 0);
  const c = freshWaiting(h, 0);
  h.waiting = [c];
  stepGame(h, 0, DOCKS, LAYOUTS, 0, 1 / 120);
  board(h, c.id, 0);
  tick(h, 0, 0, TRANSFER_TIME * 0.7);
  tick(h, null, TRANSFER_TIME * 0.7, TRANSFER_TIME);
  assert.deepEqual(h.aboard.map((a) => a.id), [c.id], 'in the boat already: comes along');
});

test('patience holds while a boat is at the stair', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  const c = freshWaiting(g, 0);
  g.waiting = [c];
  tick(g, 0, 0, WAIT_TIMEOUT + 5);
  assert.ok(g.waiting.includes(c), 'does not walk off mid-choice');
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
  const rider: Customer = { ...freshWaiting(g, 0), phase: 'aboard' };
  g.aboard = [rider];
  const arrive = tick(g, rider.to, 0, 1 / 120);
  assert.equal(arrive.length, 0, 'no fare yet');
  assert.equal(g.moving.filter((m) => m.phase === 'unloading').length, 1);

  const done = tick(g, rider.to, 0, TRANSFER_TIME + 0.1);
  const delivery = done.find((e) => e.type === 'delivery');
  assert.ok(delivery && delivery.type === 'delivery');
  assert.equal(delivery.customer.id, rider.id);
  assert.equal(g.score, delivery.fare);
  assert.equal(g.delivered, 1);
  assert.ok(g.moving.some((m) => m.id === rider.id && m.phase === 'departing'), 'walking to a building');
});

test('the choice opens only when everyone for this stop is off, in single file', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  g.aboard = [0, 1].map((seat) => ({ ...freshWaiting(g, 1), to: 0, phase: 'aboard' as const, seat }));
  const c = freshWaiting(g, 0);
  g.waiting = [c];
  tick(g, 0, 0, TRANSFER_TIME + 0.1);
  assert.equal(g.delivered, 1, 'the first is off, the second still on the stair');
  assert.deepEqual(choices(g), []);
  assert.equal(board(g, c.id, TRANSFER_TIME), false);
  tick(g, 0, TRANSFER_TIME + 0.1, TRANSFER_GAP);
  assert.equal(g.delivered, 2);
  assert.ok(choices(g).includes(c));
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

test('boarding respects MAX_ABOARD, a seat each', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  g.waiting = Array.from({ length: 6 }, () => freshWaiting(g, 0));
  stepGame(g, 0, DOCKS, LAYOUTS, 0, 1 / 120);
  const took = [...g.waiting].filter((c) => board(g, c.id, 0));
  assert.equal(took.length, MAX_ABOARD);
  assert.equal(seatsFree(g), 0);
  assert.deepEqual(took.map((c) => c.seat), [0, 1, 2, 3]);
  assert.equal(g.waiting.length, 2, 'the rest stay waiting');
});

test('transferProgress is partial for a customer mid-walk', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  const c = freshWaiting(g, 0);
  g.waiting = [c];
  stepGame(g, 0, DOCKS, LAYOUTS, 1, 1 / 120);
  board(g, c.id, 1);
  near(transferProgress(c, 1 + TRANSFER_TIME / 2), 0.5, 1e-9);
});

test('integrated loop order scores a full trip exactly once', () => {
  // Mirrors client/main.ts: docked = dockedAt(boat); events = stepGame(...).
  const wake = createWake();
  const water = (x: number, z: number, t: number) => waterAt(x, z, t, wake, 1);
  const g = createGame(DOCKS, LAYOUTS, 0);
  // Seed a waiting customer so the test does not depend on random arrival
  // timing; the loop itself is what is under test.
  const seeded = freshWaiting(g, 0);
  g.waiting = [seeded];

  const atRestAt = (dockIndex: number) => noseIn(DOCKS[dockIndex]);
  const run = (boat: ReturnType<typeof createBoat>, seconds: number, from: number) => {
    for (let i = 0; i < seconds * 120; i++) {
      const t = from + i / 120;
      stepBoat(boat, 1 / 120, t, { throttle: 0, steer: 0 }, water);
      stepGame(g, dockedAt(boat, DOCKS, g.docked), DOCKS, LAYOUTS, t, 1 / 120);
      if (g.aboard.length + g.delivered === 0) for (const c of choices(g)) if (c.id === seeded.id) board(g, c.id, t);
    }
    return from + seconds;
  };

  let t = run(atRestAt(0), 5, 0); // board the seeded customer
  assert.equal(g.aboard.length, 1, 'picked up at dock 0');
  const dest = g.aboard[0].to;

  t = run(atRestAt(dest), 5, t);
  assert.equal(g.delivered, 1, 'delivered at the destination');
  assert.ok(g.score > 0);

  run(atRestAt(dest), 5, t);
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
    seat: 0,
    shirt: 0.5,
  };
}
test("a new player's first fare waits at the stairs for as long as it takes", () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  firstFare(g, 0, 1, DOCKS, LAYOUTS, 0);
  const [c] = g.waiting;
  assert.deepEqual([c.from, c.to, c.phase, c.first, !!c.cashless, c.tour], [0, 1, 'waiting', true, false, undefined]);
  assert.equal(g.moving.length, 0);
  stepGame(g, null, DOCKS, LAYOUTS, WAIT_TIMEOUT * 10, 1 / 60);
  assert.ok(g.waiting.includes(c));
  stepGame(g, 0, DOCKS, LAYOUTS, WAIT_TIMEOUT * 10, 1 / 60);
  assert.ok(board(g, c.id, WAIT_TIMEOUT * 10));
});

test('picked from the water: nobody moves until called, then part of the way down, and aboard once she touches', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  const [a, b, c] = [freshWaiting(g, 0), freshWaiting(g, 0), freshWaiting(g, 0)];
  g.waiting = [a, b, c];
  assert.ok(pick(g, a.id) && pick(g, b.id));
  tick(g, null, 0, 3);
  assert.deepEqual([a.down ?? 0, b.down ?? 0], [0, 0], 'picked, not yet called');
  tick(g, 0, 3, 1);
  assert.ok(g.waiting.includes(a), 'nor does landing move them');
  call(g, 0, 4);
  tick(g, null, 4, 200);
  assert.equal(a.down, MEET, 'waits part of the way down, with no end to their patience');
  assert.ok(b.down! < MEET && g.waiting.includes(b), 'the next one behind');
  assert.ok(!g.waiting.includes(c), 'the one not picked went home');
  stepGame(g, 0, DOCKS, LAYOUTS, 204, 1 / 120);
  assert.equal(a.phase, 'boarding');
  near(transferProgress(a, 204), MEET / TRANSFER_TIME, 0.01); // on from where they stood
  tick(g, 0, 204, TRANSFER_TIME + 1);
  assert.deepEqual(g.aboard.map((p) => p.id).sort(), [a.id, b.id]);
});

test('picking: seats count those getting off here, a second tap lets go, and leaving lets go of all', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  g.aboard = [0, 1, 2, 3].map((seat) => ({ ...freshWaiting(g, 1), to: seat ? 2 : 0, phase: 'aboard' as const, seat }));
  const [a, b] = [freshWaiting(g, 0), freshWaiting(g, 0)];
  g.waiting = [a, b];
  assert.ok(pick(g, a.id), 'for the seat that comes free');
  assert.equal(pick(g, b.id), false);
  call(g, 0, 0);
  tick(g, null, 0, 3);
  assert.equal(a.down ?? 0, 0, 'lets the passenger off first');
  tick(g, 0, 3, TRANSFER_TIME * 2 + 1);
  assert.equal(g.delivered, 1);
  assert.ok(g.aboard.includes(a));
  g.aboard = [];
  pick(g, b.id);
  call(g, 0, 20);
  tick(g, null, 20, 3);
  assert.equal(b.down, MEET);
  release(g, null);
  tick(g, null, 23, 3);
  assert.deepEqual([b.picked, b.called, b.down], [undefined, undefined, 0], 'back up the steps');
  pick(g, b.id);
  pick(g, b.id);
  assert.equal(b.picked, undefined);
});

test('arcade: whoever fits gets in by themselves, whatever the rain or how they pay, but tours are asked first', () => {
  const g = createGame(DOCKS, LAYOUTS, 0);
  Object.assign(g, { arcade: true, rain: true, seats: 2 });
  const [a, tour, b, c] = [freshWaiting(g, 0), freshWaiting(g, 0), freshWaiting(g, 0), freshWaiting(g, 0)];
  a.cashless = true;
  tour.tour = 0;
  g.waiting = [a, tour, b, c];
  tick(g, 0, 0, TRANSFER_TIME * 2 + 1);
  assert.deepEqual(g.aboard.map((p) => p.id).sort(), [a.id, b.id]);
  assert.ok(g.waiting.includes(tour) && g.waiting.includes(c));
  g.arcade = false;
  g.seats = 4;
  tick(g, 0, 20, 8);
  assert.equal(g.aboard.length, 2, 'in the simulation nobody comes uninvited');
});

test('arcade: with the throttle shut she is drawn to the stair whichever way she lies, and stays', () => {
  const d = DOCKS[0];
  for (const turn of [0, Math.PI / 2, 2.5]) {
    const b = createBoat([d.pos[0], 0, d.pos[2]], d.yaw + Math.PI + turn);
    for (let k = 14; k > 0 && (k === 14 || touchOf(b, d).gap > 1.8); k -= 0.05) b.pos = [d.pos[0] + Math.sin(d.yaw) * k, 0, d.pos[2] + Math.cos(d.yaw) * k];
    let held: number | null = null;
    for (let i = 0; i < 60 * 40; i++) {
      stepBoat(b, 1 / 60, i / 60, { throttle: 0, steer: 0 }, (x, z, t) => waterAt(x, z, t, createWake(), 0));
      collideWalls(b, villageCollision().walls);
      ropeIn(b, DOCKS, 1 / 60);
      held = dockedAt(b, DOCKS, held);
      if (i > 60 * 12) assert.equal(held, 0, `turned ${turn}, at ${(i / 60).toFixed(1)} s: ${touchOf(b, d).gap.toFixed(2)} m off`);
    }
  }
});
