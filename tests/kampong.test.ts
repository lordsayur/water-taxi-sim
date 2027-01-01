import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoat } from '../shared/boat';
import { worldCollision, worldDocks, worldLayouts } from '../shared/city';
import { createGame, stepGame } from '../shared/game';
import { blocked, groundAt, walk } from '../shared/home';
import { BUILDING_KEYS, COLUMNS, CUT, SIGNING, TILL_HOURS, collect, construct, cutOf, hire, hourly, newCompany, plotAt, priceOf, readCompany, reserved, roomFor, settleIn, takeDown, takings, worthOf } from '../shared/kampong';
import { PLANS, fromPlace } from '../shared/places';
import { COURSES, navGrid } from '../shared/race';
import { shoreAt } from '../shared/shore';
import { waterAt } from '../shared/waves';
import { TAXI_NAMES, createTraffic, stepTraffic } from '../shared/traffic';

const HOUR = 3600e3;

test('a boatman needs a house, and his boss gets a share of his fares', () => {
  const c = newCompany();
  assert.equal(SIGNING.length, TAXI_NAMES.length);
  assert.ok(!hire(c, 0), 'nowhere to live');
  assert.ok(construct(c, 0, 'house', 0) && !construct(c, 0, 'shop', 0), 'one thing to a plot');
  assert.ok(hire(c, 0) && !hire(c, 0) && !hire(c, 1) && roomFor(c) === 0);
  assert.equal(takeDown(c, 0, 0), 0, 'he lives there');
  assert.equal(cutOf(c, 2000), 2000 * CUT);
  assert.equal(collect(c, HOUR), 2000 * CUT);
  assert.equal(takings(c, HOUR * 2), 0);
});

test('buildings earn by the clock until the till is full, more with a mosque, and never by selling', () => {
  const c = newCompany();
  construct(c, 1, 'shop', 0);
  assert.equal(takings(c, HOUR), hourly(c));
  assert.equal(takings(c, HOUR * 100), hourly(c) * TILL_HOURS);
  const before = hourly(c);
  construct(c, 2, 'mosque', HOUR);
  assert.equal(takings(c, HOUR), before, 'what was earned stays');
  assert.equal(hourly(c), before * 1.25);
  assert.ok(!construct(c, 3, 'mosque', HOUR));
  for (const k of BUILDING_KEYS) {
    const d = newCompany();
    for (let i = 0; i < 3; i++) {
      const paid = priceOf(d, k);
      if (construct(d, i, k, 0)) assert.ok(worthOf(d, i) <= paid / 2 + 1000, k);
    }
  }
  assert.equal(takings(c, 0), takings(c, HOUR), 'a clock put back earns nothing');
});

test('odd saves are put right', () => {
  assert.deepEqual(readCompany(null), newCompany());
  const c = readCompany({ plots: ['house', 'castle', 'mosque', 'mosque'], staff: [0, 0, 3, 99, 'x'], till: NaN, since: -5, wall: 'red', marks: ['flag', 'moon'], drawing: 7 });
  assert.deepEqual([c.plots.slice(0, 4), c.staff, c.till, c.since, c.marks, c.drawing], [['house', null, 'mosque', null], [0], 0, 0, ['flag'], '']);
  assert.deepEqual(readCompany(JSON.parse(JSON.stringify(c))), c);
});

test('every plot can be walked to from the house, and lies in open water clear of the races', () => {
  const c = newCompany();
  const kinds = BUILDING_KEYS.filter((k) => k !== 'mosque');
  c.plots = c.plots.map((_, i) => kinds[i % kinds.length]);
  c.plots[4] = 'mosque';
  const walls = settleIn(c);
  assert.ok(walls.length > 40);
  assert.equal(c.plots.length, COLUMNS * 2);
  c.plots.forEach((k, i) => {
    const p = { kind: k!, name: '', ...plotAt(i) };
    for (const [x0, x1, z0, z1] of PLANS[k!].decks.slice(1)) for (const u of [x0, x1]) for (const v of [z0, z1]) {
      const [x, z] = fromPlace(p, u, v);
      assert.ok(shoreAt(x, z) > 3, `plot ${i} is ashore`);
      for (const q of COURSES) for (const g of q.gates) assert.ok(Math.hypot(g.x - x, g.z - z) > 10, `plot ${i} by a gate of ${q.name}`);
    }
  });
  // Along the walkway, then up on to each floor.
  const w = { u: 6, v: 12, y: groundAt(6, 12)! };
  assert.ok(!blocked(6, 12));
  for (let i = 0; i < 1100; i++) walk(w, 0.1, 0);
  assert.ok(w.u > 100, `stopped at ${w.u}`);
  for (let i = 0; i < COLUMNS * 2; i++) {
    const s = { u: 32 + 18 * (i >> 1), v: 12, y: w.y };
    for (let n = 0; n < 60; n++) walk(s, 0, i % 2 ? 0.1 : -0.1);
    assert.ok(Math.abs(s.v - 12) > 5.5, `plot ${i} cannot be reached`);
  }
  settleIn(null);
  assert.equal(groundAt(60, 12), null);
  assert.ok(groundAt(12, 12) !== null, 'the start of the walkway is always there');
});

test('what boatmen take makes them worth their fee, and none sails where the village may stand', () => {
  const [docks, layouts, built] = [worldDocks(), worldLayouts(), worldCollision()];
  const world = { pillars: built.colliders, walls: built.walls };
  const g = createGame(docks, layouts, 0);
  const t = createTraffic(docks, navGrid({ ...world, walls: [...built.walls, ...reserved()] }), world);
  const me = createBoat([-230, 0, -20]);
  const dt = 1 / 30;
  for (let now = 0; now < 600; now += dt) {
    stepGame(g, null, docks, layouts, now, dt);
    stepTraffic(t, g, docks, layouts, me, now, dt, now, (x, z, at) => waterAt(x, z, at));
  }
  const hour = t.taxis.map((x) => Math.round((x.earned * CUT * 6) / 100));
  console.log('B$ an hour each', hour.join(' '));
  assert.ok(hour.reduce((a, b) => a + b, 0) / hour.length > 20);
});
