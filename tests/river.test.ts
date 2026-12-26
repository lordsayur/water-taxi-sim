import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoat, horizontalSpeed, rotate, stepBoat } from '../shared/boat';
import { worldCollision, worldDocks, worldLayouts } from '../shared/city';
import { board, createGame, fareFor, quoteFor, spill, stepGame, stepOverboard, stepTours, touring, SWIM_TIME, type Customer } from '../shared/game';
import { SERVICES, alongside, serviceAt } from '../shared/harbour';
import { COURSES, findPath, navGrid } from '../shared/race';
import { ENGINES, HOLED, MAX_VESTS, TANK, burn, fillUp, handOutVests, inspect, knock, mend, newRig, readRig, soundness } from '../shared/rig';
import { TOURS } from '../shared/tours';
import { SHIP, callTow, createTraffic, smallBoats, stepTow, stepTraffic, type Point } from '../shared/traffic';
import { createWake, waterAt } from '../shared/waves';

const docks = worldDocks();
const layouts = worldLayouts();
const { colliders, walls } = worldCollision();
const grid = navGrid({ pillars: colliders, walls });
/** Metres of open water round a point. */
const clear = (x: number, z: number) => Math.min(
  ...colliders.map((p) => Math.hypot(p.x - x, p.z - z) - p.r),
  ...walls.map((w) => {
    const [vx, vz] = [w.x2 - w.x1, w.z2 - w.z1];
    const u = Math.max(0, Math.min(1, ((x - w.x1) * vx + (z - w.z1) * vz) / (vx * vx + vz * vz || 1)));
    return Math.hypot(x - w.x1 - vx * u, z - w.z1 - vz * u) - w.r;
  }),
);
const person = (over: Partial<Customer> = {}): Customer => ({
  id: 1, from: 11, to: 0, boardedAt: 0, phase: 'aboard', moveAt: 0, moveDur: 0, building: 0, destBuilding: 0, legDock: 0, legBuilding: 0, waitSince: 0, seat: 0, shirt: 0, ...over,
});

test('every service and sight can be sailed to', () => {
  const home: Point = [0, 0];
  for (const s of SERVICES) {
    const [x, z] = alongside(s);
    assert.ok(findPath(grid, home, [x, z]), s.name);
    assert.equal(serviceAt(x, z, 0)?.name, s.name);
    assert.equal(serviceAt(x, z, 4), null, 'not at speed');
  }
  for (const t of TOURS) for (const s of t.stops) assert.ok(findPath(grid, home, [s.x, s.z]), s.name);
});

test('taxis pick up, deliver and earn, and never run into anything', () => {
  const g = createGame(docks, layouts, 0);
  const t = createTraffic(docks, grid);
  const me = createBoat([-230, 0, -300]);
  const dt = 1 / 30;
  let tight = Infinity;
  for (let now = 0, k = 0; now < 900; now += dt, k++) {
    stepGame(g, null, docks, layouts, now, dt);
    stepTraffic(t, g, docks, layouts, me, now, dt);
    if (k % 15) continue;
    for (const x of t.taxis) if (x.state === 'going' && x.v.path.length - x.v.seg > 4) tight = Math.min(tight, clear(...x.v.at));
    for (const p of t.police) tight = Math.min(tight, clear(...p.at));
    assert.ok(clear(...t.ship.at) > SHIP.length / 2, `ship at ${t.ship.at.map(Math.round)}`);
  }
  console.log(t.taxis.map((x) => `${x.v.name} ${x.trips} trips B$${x.earned / 100}`).join(', '), `closest ${tight.toFixed(2)} m`);
  assert.ok(tight > 0.6, `within ${tight.toFixed(2)} m of something`);
  for (const x of t.taxis) assert.ok(x.trips >= 5, `${x.v.name} made ${x.trips} trips, now ${x.state} at ${x.v.at.map(Math.round)}`);
});

test('nothing moored is in the way of anything', () => {
  const t = createTraffic(docks, grid);
  for (const f of t.fishers) assert.ok(clear(...f.at) > 6, `fisher at ${f.at}: ${clear(...f.at).toFixed(1)}`);
  for (const c of COURSES) assert.ok(clear(c.start.x, c.start.z) > 14, c.name);
  assert.equal(smallBoats(t).length, 11);
});

test('out of fuel: the launch comes and tows to a station, from anywhere', () => {
  for (const at of [[0, 0], [428, 0], [-335, -110], [172, 400], [190, -290]] as Point[]) {
    const t = createTraffic(docks, grid);
    const me = createBoat([at[0], 0, at[1]]);
    assert.ok(callTow(t, at), `no way to ${at}`);
    let s = 0;
    for (; t.tow && t.tow.phase !== 'done' && s < 400; s += 1 / 60) {
      const to = stepTow(t, me, 1 / 60);
      if (to) [me.pos[0], me.pos[2]] = to;
    }
    assert.equal(serviceAt(me.pos[0], me.pos[2], 0)?.kind, 'fuel', `from ${at}: left at ${me.pos.map(Math.round)} after ${s.toFixed(0)} s`);
  }
});

test('damaged: the tow to the workshop beats limping there', () => {
  assert.equal(soundness(HOLED), 1);
  for (const at of [[0, 0], [-110, -95], [300, -100], [-335, -110], [172, 400]] as Point[]) {
    const t = createTraffic(docks, grid);
    const me = createBoat([at[0], 0, at[1]]);
    assert.ok(callTow(t, at, 'workshop'), `no way to ${at}`);
    let s = 0;
    for (; t.tow && t.tow.phase !== 'done' && s < 400; s += 1 / 60) {
      const to = stepTow(t, me, 1 / 60);
      if (to) [me.pos[0], me.pos[2]] = to;
    }
    assert.equal(serviceAt(me.pos[0], me.pos[2], 0)?.kind, 'workshop', `from ${at}`);
    const path = findPath(grid, at, alongside(SERVICES.find((v) => v.kind === 'workshop')!))!;
    const metres = path.slice(1).reduce((d, p, i) => d + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);
    const own = metres / 8;
    console.log(`${at}: ${metres.toFixed(0)} m, tow ${s.toFixed(0)} s, own ${own.toFixed(0)} s`);
    assert.ok(s < own, `from ${at}: tow ${s.toFixed(0)} s, alone ${own.toFixed(0)} s`);
  }
});

test('a tour pays more than a ride, and only ends once the sights are seen', () => {
  for (let tour = 0; tour < TOURS.length; tour++) {
    const c = person({ to: 11, tour, stop: 0, tourist: true });
    const rides = docks.map((_, to) => quoteFor(person({ to }), docks));
    assert.ok(quoteFor(c, docks) > Math.max(...rides), TOURS[tour].name);
    const g = createGame(docks, layouts, 0);
    g.aboard.push(c);
    stepGame(g, 11, docks, layouts, 1, 1 / 120);
    assert.equal(g.aboard.length, 1, 'stays aboard at the jetty they came from');
    for (const s of TOURS[tour].stops) assert.equal(stepTours(g, s.x, s.z).length, 1);
    assert.equal(touring(c), false);
    stepGame(g, 11, docks, layouts, 2, 1 / 120);
    assert.equal(c.phase, 'unloading');
  }
});

test('overboard: pulled back in slowly and close, or lost; the fare suffers', () => {
  const g = createGame(docks, layouts, 0);
  const c = person();
  g.aboard.push(c);
  const dry = fareFor(c, docks, 10);
  assert.equal(spill(g, 5, 5, 10), c);
  assert.equal(stepOverboard(g, 5, 5, 6, 11).length, 0, 'not at speed');
  assert.equal(stepOverboard(g, 5, 5, 1, 12)[0].type, 'rescued');
  assert.equal(g.aboard[0], c);
  assert.ok(fareFor(c, docks, 10) < dry);
  spill(g, 5, 5, 20);
  assert.equal(stepOverboard(g, 90, 5, 0, 21 + SWIM_TIME)[0].type, 'lost');
  assert.equal(g.aboard.length + g.overboard.length, 0);
});

test('nobody boards an open boat in the rain', () => {
  const g = createGame(docks, layouts, 0);
  g.waiting.push(person({ phase: 'waiting' }));
  g.docked = 11;
  g.rain = true;
  assert.equal(board(g, 1, 0), false);
  g.roof = true;
  assert.equal(board(g, 1, 0), true);
});

test('vests: handed out as far as they go; the police ticket the rest once', () => {
  const rig = newRig();
  const aboard = [person({ id: 1 }), person({ id: 2 }), person({ id: 3 })];
  handOutVests(rig, aboard);
  assert.equal(aboard.filter((c) => c.vest).length, rig.vests);
  assert.ok(inspect(aboard) > 0);
  assert.equal(inspect(aboard), 0);
});

test('fuel, repairs and storage never strand or cheat the boatman', () => {
  const rig = newRig();
  let s = 0;
  for (; rig.fuel > 0; s++) burn(rig, 1, 1);
  assert.ok(s > 300 && s < 900, `a tank lasts ${s} s flat out`);
  const broke = fillUp(rig, -500);
  assert.ok(broke.litres > 0, 'a penniless boatman gets enough to work');
  assert.ok(Math.abs(fillUp(rig, 1e6).litres - TANK) < 1e-6);
  assert.equal(knock(rig, 1.4), 0, 'landing is not a crash');
  assert.ok(knock(rig, 7) > 15);
  assert.ok(mend(rig, 100).cost <= 100);
  assert.deepEqual(readRig(null), newRig());
  assert.deepEqual(readRig({ engine: 'warp', roof: 'toString', vests: 99, fuel: 'x', hull: -5, owned: 3 }), { ...newRig(), vests: MAX_VESTS, hull: 0 });
});

test('bigger engines are faster and still stable in a hard turn', () => {
  let last = 0;
  for (const [key, e] of Object.entries(ENGINES).sort((a, b) => a[1].power - b[1].power)) {
    const boat = createBoat([0, 0, 0]);
    const wake = createWake();
    const run = (from: number, sec: number, steer: number) => {
      let up = 1;
      let pull = 0;
      for (let k = 0; k < sec * 120; k++) {
        stepBoat(boat, 1 / 120, from + k / 120, { throttle: 1, steer, power: e.power }, (x, z, t) => waterAt(x, z, t, wake, 1));
        up = Math.min(up, rotate(boat.q, [0, 1, 0])[1]);
        pull = Math.max(pull, Math.abs(boat.omega[1]) * horizontalSpeed(boat));
      }
      return { up, pull };
    };
    run(0, 25, 0);
    const v = horizontalSpeed(boat);
    const turn = run(25, 8, 1);
    console.log(`${key}: ${(v * 3.6).toFixed(0)} km/h, turning up ${turn.up.toFixed(2)} pull ${turn.pull.toFixed(1)}`);
    assert.ok(v > last && turn.up > 0.6, key);
    last = v;
  }
});
