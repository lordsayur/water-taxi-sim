import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collidePillars, collideWalls, createBoat, rotate, stepBoat } from '../shared/boat';
import { BESIDE, GRABS, grab, newCall, stepSnake } from '../shared/calls';
import { BOOKING, CLOSED, PERMITS, closedAt, holds, lacking, newPapers, readPapers, renew } from '../shared/careers';
import { worldCollision, worldDocks, worldLayouts } from '../shared/city';
import { bookTour, createGame, patience, quoteFor, stepGame, toursNow } from '../shared/game';
import { CREW, GOODS, MEAL, OFFERS, aboardOf, restockGoods, seatsOfGoods, stepPorters, type Load, type Porter } from '../shared/goods';
import { SERVICES, alongside, serviceAt } from '../shared/harbour';
import { costAt, findPath, navGrid } from '../shared/race';
import { AUDIT_KEEP, HULLS, audit, newRig, readRig } from '../shared/rig';
import { TOURS } from '../shared/tours';
import { createTraffic, faultsOf, helpHer, isCapsized, sendOff, stepCasualty, stepTraffic, strand, type Point } from '../shared/traffic';
import { waterAt } from '../shared/waves';

const [docks, layouts] = [worldDocks(), worldLayouts()];
const { colliders, walls } = worldCollision();
const world = { pillars: colliders, walls };
const grid = navGrid(world);
const water = (x: number, z: number, t: number) => waterAt(x, z, t);

test('papers survive a save, run out, and nothing odd gets in', () => {
  const p = newPapers();
  assert.deepEqual(lacking(p, { tourists: true, trade: true }, 1000), ['tourist', 'insurance', 'cargo']);
  renew(p, 'insurance', 1000);
  renew(p, 'insurance', 1000);
  assert.ok(holds(p, 'insurance', 1000 + 13 * 864e5) && !holds(p, 'insurance', 1000 + PERMITS.insurance.days * 2 * 864e5));
  assert.deepEqual(lacking(p, { tourists: true, trade: false }, 1000), ['tourist']);
  Object.assign(p, { certified: ['fire'], job: 'fire' });
  assert.deepEqual(readRig(JSON.parse(JSON.stringify({ ...newRig(), papers: p }))).papers, p);
  assert.deepEqual(readPapers({ job: 'police', certified: ['mayor'], permits: { cargo: 'x' }, done: 3 }), newPapers(), 'no job without its training');
});

test('every station can be reached and served, and the closed waters too', () => {
  for (const kind of ['police', 'fire', 'rescue'] as const) {
    const s = SERVICES.find((v) => v.kind === kind)!;
    assert.ok(findPath(grid, [-28, 8], alongside(s, 2)), s.name);
    assert.equal(serviceAt(...alongside(s), 0), s);
    for (const d of docks) assert.ok(Math.hypot(d.pos[0] - s.x, d.pos[2] - s.z) > 16, `${s.name} by ${d.name}`);
  }
  for (const c of CLOSED) assert.ok(findPath(grid, [-28, 8], c.spot) && closedAt(...c.spot) === c, c.name);
  for (const s of TOURS.flatMap((q) => q.stops)) assert.ok(costAt(grid, [s.x, s.z]) < 6, s.name);
});

test('goods go between land and the villages, and a booked tour is there on time', () => {
  const waiting: Load[] = [];
  restockGoods(waiting, docks);
  assert.equal(waiting.length, OFFERS);
  assert.equal(new Set(waiting.map((l) => l.from)).size, OFFERS);
  for (const l of waiting) assert.ok(!!docks[l.from].land !== !!docks[l.to].land && l.sen > 200 && l.sen < 40000, `${GOODS[l.good].name} ${l.sen}`);
  assert.ok(seatsOfGoods(waiting) >= OFFERS);

  const g = createGame(docks, layouts, 0);
  assert.ok(!toursNow(g).some((i) => TOURS[i].night));
  const from = docks.findIndex((d) => d.land);
  const c = bookTour(g, from, 0, 100, docks, layouts, 0)!;
  assert.ok(Math.abs(quoteFor(c, docks) - quoteFor({ ...c, booked: false }, docks) * BOOKING.pay) <= 10);
  for (let now = 0; now < 99; now += 0.5) stepGame(g, null, docks, layouts, now, 0.5);
  assert.ok(g.waiting.includes(c) && patience(g) > 0);
  for (let now = 99; now < 102; now += 0.5) stepGame(g, null, docks, layouts, now, 0.5);
  assert.ok(!g.waiting.includes(c));
});

test('the brigade is only called where a boat can lie by the house', () => {
  let found = 0;
  for (const from of [[-28, 8], [-250, -170], [500, -400], [700, -600]] as Point[]) for (const kind of ['house', 'kitten', 'snake'] as const) {
    const c = newCall(kind, from, grid, () => 'Kg', (at) => !!findPath(grid, from, at, 2.2));
    if (!c) continue;
    found++;
    assert.ok(Math.hypot(c.at[0] - c.x, c.at[1] - c.z) < 18 && c.top > 4 && c.top < 25, `${c.top}`);
    assert.equal(!!c.fire, kind === 'house');
  }
  assert.ok(found >= 10 && BESIDE.within > 0, `${found} of 12`);
  const s = { got: 0, mood: 'hides' as const, until: 0 } as Parameters<typeof grab>[0];
  assert.equal(grab(s, 0), 'bit');
  let now = 0;
  for (let n = 0; n < GRABS; ) {
    stepSnake(s, (now += 0.1));
    if (s.mood === 'turns') assert.equal(grab(s, now), ++n === GRABS ? 'caught' : 'got');
    assert.ok(now < 200);
  }
});

test('a poacher turns up in closed water, and leaves when sent; cargo boats keep moving', () => {
  const g = createGame(docks, layouts, 0);
  const t = createTraffic(docks, grid, world);
  const me = createBoat([-230, 0, -20]);
  const [dt, went] = [1 / 40, t.cargo.map((v) => [...v.at] as Point)];
  let [now, sailed, bare, tourists] = [0, 0, 0, 0];
  for (; now < 200; now += dt) {
    stepGame(g, null, docks, layouts, now, dt);
    stepTraffic(t, g, docks, layouts, me, now, dt, now, water);
    sailed += t.cargo[0].speed * dt;
    for (const x of t.taxis) bare += faultsOf(t, x.v).bare ? 1 : 0, tourists += faultsOf(t, x.v).permits ? 1 : 0;
  }
  assert.ok(sailed > 600 && t.cargo.every((v, i) => Math.hypot(v.at[0] - went[i][0], v.at[1] - went[i][1]) > 30), `${sailed.toFixed(0)} m`);
  assert.ok(bare > 0, 'some carry people without vests');
  assert.ok(faultsOf(t, t.cargo[1]).permits && !faultsOf(t, t.cargo[0]).permits);
  assert.ok(t.poacher.zone !== null && closedAt(...t.poacher.v.at) === CLOSED[t.poacher.zone], 'where it is closed');
  const was = [...t.poacher.v.at] as Point;
  sendOff(t, now);
  for (const end = now + 60; now < end; now += dt) stepTraffic(t, g, docks, layouts, me, now, dt, now, water);
  assert.ok(!closedAt(...t.poacher.v.at) && Math.hypot(t.poacher.v.at[0] - was[0], t.poacher.v.at[1] - was[1]) > 40);
});

test('a flipped boat comes upright, and a damaged one can be towed in by the assistance boat', () => {
  const g = createGame(docks, layouts, 0);
  const t = createTraffic(docks, grid, world);
  const me = createBoat([-28, 0, 8], 0, HULLS.speed.shape);
  assert.ok(strand(t, [-28, 8], 'flipped'));
  const c = t.casualty!;
  const dt = 1 / 120;
  let now = 0;
  for (; now < 10; now += dt) stepTraffic(t, g, docks, layouts, me, now, dt, now, water);
  assert.ok(isCapsized(c.v.body), 'she stays over until someone comes');
  helpHer(t, me);
  assert.equal(c.righting, 0, 'not from there');
  me.pos = [c.v.at[0] + 8, 0, c.v.at[1]];
  helpHer(t, me);
  let done: string | null = null;
  for (; now < 25 && !done; now += dt) {
    stepTraffic(t, g, docks, layouts, me, now, dt, now, water);
    done = stepCasualty(t, me, dt);
  }
  assert.ok(done === 'upright' && rotate(c.v.body.q, [0, 1, 0])[1] > 0.8);

  t.casualty = null;
  assert.ok(strand(t, [-28, 8], 'dry'));
  const d = t.casualty! as NonNullable<typeof t.casualty>;
  // Straight ahead over open water, to feel what she pulls like.
  Object.assign(d.v.body, createBoat([-20, 0, 330], 0));
  Object.assign(me, createBoat([-20, 0, 340], 0, HULLS.speed.shape));
  d.v.at = [-20, 330];
  helpHer(t, me);
  assert.ok(d.line !== null);
  const from = d.v.body.pos[2];
  for (const end = now + 15; now < end; now += dt) {
    stepCasualty(t, me, dt);
    stepTraffic(t, g, docks, layouts, me, now, dt, now, water);
    stepBoat(me, dt, now, { throttle: 1, steer: 0, power: 1.3 }, water);
    collidePillars(me, colliders);
    collideWalls(me, walls);
  }
  const gone = d.v.body.pos[2] - from;
  console.log(`towed ${gone.toFixed(0)} m in 15 s`);
  assert.ok(gone > 45 && !isCapsized(d.v.body) && !isCapsized(me), `${gone.toFixed(1)} m`);
  const [x, z] = alongside(d.to!);
  d.v.body.pos = [x, 0, z + 10];
  d.v.at = [x, z + 10];
  assert.equal(stepCasualty(t, me, dt), 'delivered');
});

test('goods are carried aboard and ashore piece by piece, and only while she lies there', () => {
  const load: Load = { id: 7, good: 14, from: 2, to: 5, sen: 100, left: GOODS[14].seats };
  const [hold, crew]: [Load[], Porter[]] = [[load], []];
  const run = (dock: number | null, secs: number) => {
    const got = { loaded: 0, landed: 0 };
    for (let i = 0; i < secs * 60; i++) {
      const d = stepPorters(crew, hold, dock, false, 1 / 60);
      got.loaded += d.loaded.length;
      got.landed += d.landed.length;
      assert.ok(crew.length <= CREW.most && new Set(crew.map((q) => q.who)).size === crew.length);
      assert.ok(aboardOf(load) >= 0 && aboardOf(load) <= GOODS[14].seats);
    }
    return got;
  };
  run(2, 6);
  const some = aboardOf(load);
  assert.ok(some > 0 && some < GOODS[14].seats);
  run(null, 1); // whatever is being passed over just then
  const then = aboardOf(load);
  run(null, 20);
  assert.equal(aboardOf(load), then, 'nothing flies across the water');
  assert.deepEqual(run(2, 40), { loaded: 1, landed: 0 });
  assert.equal(aboardOf(load), GOODS[14].seats);
  assert.deepEqual(run(5, 45), { loaded: 0, landed: 1 });
  assert.equal(aboardOf(load), 0);
  assert.ok(!crew.length && MEAL < 0);
});

test('the police look into a big balance once: old saves only, and down to what they may keep', () => {
  const old = readRig({ vests: 2 });
  assert.equal(audit(old, AUDIT_KEEP + 500), 500);
  assert.equal(audit(old, AUDIT_KEEP * 9), 0, 'only once');
  assert.equal(audit(readRig(JSON.parse(JSON.stringify(old))), AUDIT_KEEP * 9), 0, 'and it is remembered');
  assert.equal(audit(readRig({}), 100), 0, 'nothing to take');
  assert.equal(audit(newRig(), AUDIT_KEEP * 9), 0, 'a new player is never looked into');
});
