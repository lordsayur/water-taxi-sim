import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collideBoat, collidePillars, collideWalls, createBoat, horizontalSpeed, rotate, stepBoat, type Body } from '../shared/boat';
import { worldCollision, worldDocks, worldLayouts } from '../shared/city';
import { board, createGame, fareFor, quoteFor, spill, stepGame, stepOverboard, stepTours, touring, SWIM_TIME, type Customer } from '../shared/game';
import { BENGKEL, SERVICES, alongside, faceOf, garage, serviceAt, walksOf } from '../shared/harbour';
import { COURSES, findPath, navGrid } from '../shared/race';
import { ENGINES, HOLED, HULLS, MAX_VESTS, STICKERS, TANK, burn, fillUp, fixed, handOutVests, inspect, knock, mend, newRig, powerOf, readLook, readRig, soundness, stickerNeeds, type HullKey, type StickerKey } from '../shared/rig';
import { TOURS } from '../shared/tours';
import { townGround } from '../shared/town';
import { SHIP, callTow, isCapsized, createTraffic, smallBoats, stepTow, stepTraffic, type Point } from '../shared/traffic';
import { createWake, waterAt } from '../shared/waves';

const docks = worldDocks();
const layouts = worldLayouts();
const { colliders, walls } = worldCollision();
const world = { pillars: colliders, walls };
const grid = navGrid(world);
const water = (x: number, z: number, t: number) => waterAt(x, z, t);
/** Call the launch and be towed; seconds it took, and how far she ever heeled (1 upright). */
function towedFrom(at: Point, kind: 'fuel' | 'workshop', hull: HullKey = 'plank'): { me: Body; s: number; up: number } {
  const t = createTraffic(docks, grid, world);
  const me = createBoat([at[0], 0, at[1]], 0, HULLS[hull].shape);
  assert.ok(callTow(t, at, kind), `no way to ${at}`);
  const dt = 1 / 120;
  let [s, up] = [0, 1];
  for (; t.tow && t.tow.phase !== 'done' && s < 300; s += dt) {
    assert.ok(stepTow(t, me, dt, s, water), `gave up from ${at}`);
    stepBoat(me, dt, s, { throttle: 0, steer: 0 }, water);
    collidePillars(me, colliders);
    collideWalls(me, walls);
    up = Math.min(up, rotate(me.q, [0, 1, 0])[1]);
  }
  return { me, s, up };
}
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

test('a village workshop has a garage: a boat sails in, is served there, and the back wall stops her', () => {
  for (const s of SERVICES.filter((v) => v.house)) for (const hull of ['plank', 'tourist'] as HullKey[]) {
    const [x, z] = garage(s);
    const me = createBoat([x + faceOf(s) * 22, 0, z], (-faceOf(s) * Math.PI) / 2, HULLS[hull].shape);
    let served = false;
    for (let now = 0; now < 40; now += 1 / 60) {
      const [fx, , fz] = rotate(me.q, [0, 0, 1]);
      const off = Math.atan2(-8 * faceOf(s), z - me.pos[2]) - Math.atan2(fx, fz); // to a point ahead on the middle line
      stepBoat(me, 1 / 60, now, { throttle: 0.3, steer: Math.max(-1, Math.min(1, -3 * Math.atan2(Math.sin(off), Math.cos(off)))) }, water);
      collideWalls(me, world.walls);
      served ||= Math.abs(me.pos[0] - x) < 3 && serviceAt(me.pos[0], me.pos[2], 0) === s;
    }
    assert.ok(served && Math.abs(me.pos[2] - z) < 2 && Math.abs(me.pos[0] - s.x) < BENGKEL.x, `${hull} at ${s.name}: ${me.pos.map((v) => v.toFixed(1))}`);
  }
});

test('a village workshop is walked to from the village, and closes no way through', () => {
  for (const s of SERVICES) {
    const w = walksOf(s);
    if (!w) continue;
    const [f, end] = [faceOf(s), s.house!.end];
    const at = (u: number, v: number) => townGround(s.x + f * u, s.z + f * v);
    for (let u = w.bridge[0] - 3; u < -BENGKEL.x - 0.5; u += 0.1) assert.ok(at(u, (end[1] - s.z) * f) !== null, `${s.name}: a gap at ${u.toFixed(1)}`);
    for (const v of [BENGKEL.door, (end[1] - s.z) * f]) assert.ok(at(-BENGKEL.x - 0.9, v) !== null, s.name);
    assert.equal(at(-BENGKEL.x - 0.9, BENGKEL.z + 1), null, 'water past the gallery');
    // Open water before it, and it keeps off the stairs.
    const [x, z] = alongside(s, 12);
    assert.ok(clear(x, z) > 8, `${s.name}: ${clear(x, z).toFixed(1)} m of water before it`);
    for (const d of docks) assert.ok(Math.hypot(d.pos[0] - s.x, d.pos[2] - s.z) > 45, `${s.name} by ${d.name}`);
  }
});

test('taxis pick up, deliver and earn, sailing like boats', () => {
  const g = createGame(docks, layouts, 0);
  const t = createTraffic(docks, grid, world);
  const me = createBoat([-230, 0, -300]);
  const dt = 1 / 60;
  let [worst, spin, bangs] = [0, 0, 0];
  const was = t.taxis.map(() => [0, 0]);
  for (let now = 0; now < 900; now += dt) {
    stepGame(g, null, docks, layouts, now, dt);
    stepTraffic(t, g, docks, layouts, me, now, dt, now, water);
    t.taxis.forEach(({ v }, i) => {
      const dv = Math.hypot(v.body.vel[0] - was[i][0], v.body.vel[2] - was[i][1]);
      worst = Math.max(worst, dv);
      if (dv > 2.5) bangs++;
      // A knock from another boat spins one too: that is not the boatman's doing.
      if (!smallBoats(t).some((o) => o !== v && Math.hypot(o.at[0] - v.at[0], o.at[1] - v.at[1]) < 10)) spin = Math.max(spin, Math.abs(v.body.omega[1]));
      was[i] = [v.body.vel[0], v.body.vel[2]];
    });
  }
  console.log(t.taxis.map((x) => `${x.v.name} ${x.trips} trips B$${x.earned / 100}`).join(', '), `hardest knock ${worst.toFixed(1)} m/s, ${bangs} over 2.5, quickest turn ${spin.toFixed(2)} rad/s`);
  for (const x of t.taxis) assert.ok(x.trips >= 3, `${x.v.name} made ${x.trips} trips, now ${x.state} at ${x.v.at.map(Math.round)}`);
  // Now and then two of the fast ones do meet head on, and that is what sets them alight.
  assert.ok(bangs < 40 && worst < 16, 'they do not ram things');
  // Her own turning, not her heading's: a wave that rolls and pitches her swings that about twice as fast.
  // Customers are random: over 60 seeds the tightest was 0.7 to 1.35 rad/s.
  assert.ok(spin < 1.7, 'no twitching');
});

test('a stair clipped in passing does not spin a boat round', () => {
  const turned = (speed: number) => {
    const b = createBoat([0, 0, 0]);
    b.vel = [0.8, 0, speed]; // sliding past, pressed a little against a stair by her bow
    collideWalls(b, [{ x1: 1.2, z1: 2.5, x2: 1.2, z2: 3, r: 0.6 }]);
    return b.omega[1];
  };
  // At speed the stair only pushes her bow off, just as it does with no way on her along it.
  assert.ok(Math.abs(turned(6) - turned(0)) < 0.02, `${turned(6)} rad/s against ${turned(0)}`);
  // Slowly she is held a little: that is what keeps her there to land.
  assert.ok(Math.abs(turned(1) - turned(0)) > 0.02, 'fenders hold a slow boat');
});

test('nothing moored is in the way of anything', () => {
  const t = createTraffic(docks, grid, world);
  for (const f of t.fishers) assert.ok(clear(...f.at) > 6, `fisher at ${f.at}: ${clear(...f.at).toFixed(1)}`);
  for (const c of COURSES) assert.ok(clear(c.start.x, c.start.z) > 14, c.name);
  assert.equal(smallBoats(t).length, 18);
  assert.ok(clear(...t.brigade.v.at) > 12, 'nor the fire boat');
});

test('the regatta crew rests, practises down the city front and comes back', () => {
  const g = createGame(docks, layouts, 0);
  const t = createTraffic(docks, grid, world);
  const { regatta: r } = t;
  const [home, dt] = [[...r.v.at], 1 / 60];
  const me = createBoat([400, 0, -350]);
  let [south, fast, close, up, lap] = [-Infinity, 0, Infinity, 1, 0];
  for (let now = 0; now < 480; now += dt) {
    stepTraffic(t, g, docks, layouts, me, now, dt, now, water);
    if (r.out && !lap) lap = -now;
    if (!r.out && lap < 0) {
      lap += now;
      break;
    }
    [south, fast] = [Math.max(south, r.v.at[1]), Math.max(fast, r.v.speed)];
    [close, up] = [Math.min(close, clear(...r.v.at)), Math.min(up, rotate(r.v.body.q, [0, 1, 0])[1])];
  }
  console.log(`regatta run ${lap.toFixed(0)} s, ${(fast * 3.6).toFixed(0)} km/h, nearest anything ${close.toFixed(1)} m, up ${up.toFixed(2)}`);
  assert.ok(lap > 60 && lap < 240, `run took ${lap.toFixed(0)} s, now at ${r.v.at.map(Math.round)}`);
  assert.ok(south > 200 && fast > 4.5 && close > 9 && up > 0.8);
  assert.ok(Math.hypot(r.v.at[0] - home[0], r.v.at[1] - home[1]) < 8, 'home again');
});

test('out of fuel: the launch comes and tows to a station, from anywhere', () => {
  for (const at of [[-28, 8], [851, -580], [-335, -110], [180, 399], [400, -480]] as Point[]) {
    const { me, s, up } = towedFrom(at, 'fuel');
    assert.equal(serviceAt(me.pos[0], me.pos[2], 0)?.kind, 'fuel', `from ${at}: left at ${me.pos.map(Math.round)} after ${s.toFixed(0)} s`);
    assert.ok(s < 120 && up > 0.7, `from ${at}: ${s.toFixed(0)} s, up ${up.toFixed(2)}`);
  }
});

test('damaged: any boat is towed to a workshop, upright and quickly', () => {
  assert.equal(soundness(HOLED), 1);
  for (const [at, hull] of [[[-28, 8], 'temuai'], [[-135, -95], 'racer'], [[60, -330], 'plank'], [[-335, -110], 'temuai'], [[180, 399], 'racer']] as [Point, HullKey][]) {
    const { me, s, up } = towedFrom(at, 'workshop', hull);
    assert.equal(serviceAt(me.pos[0], me.pos[2], 0)?.kind, 'workshop', `from ${at}`);
    assert.ok(s < 120 && up > 0.6, `${hull} from ${at}: ${s.toFixed(0)} s, up ${up.toFixed(2)}`);
  }
});

test('capsized: the launch comes and turns her upright where she lies', () => {
  for (const help of ['right', 'fuel'] as const) {
    const t = createTraffic(docks, grid, world);
    const me = createBoat([-60, 0, 20], 0.7);
    const [x, y, z, w] = me.q;
    me.q = [y, -x, w, -z]; // half a turn about her length
    assert.ok(isCapsized(me) && callTow(t, [-28, 8], help));
    const dt = 1 / 120;
    let [s, seen] = [0, false];
    for (; t.tow && t.tow.phase !== 'done' && s < 200; s += dt) {
      assert.ok(stepTow(t, me, dt, s, water), 'gave up');
      seen ||= t.tow.phase === 'righting';
      stepBoat(me, dt, s, { throttle: 0, steer: 0 }, water);
    }
    assert.ok(seen && rotate(me.q, [0, 1, 0])[1] > 0.7, `${help}: upright after ${s.toFixed(0)} s`);
    if (help === 'right') assert.ok(s < 40 && Math.hypot(me.pos[0] + 60, me.pos[2] - 20) < 30, `${s.toFixed(0)} s, at ${me.pos.map(Math.round)}`);
    else assert.equal(serviceAt(me.pos[0], me.pos[2], 0)?.kind, 'fuel', 'and then the tow she was called for');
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
    for (const s of TOURS[tour].stops) {
      assert.equal(stepTours(g, s.x, s.z, 5, 60).length, 0, 'not from a moving boat');
      let [sec, seen] = [0, false];
      for (; !seen && sec < 60; sec++) seen = stepTours(g, s.x, s.z, 0, 1).some((e) => e.type === 'sight');
      assert.ok(sec >= 15 && sec <= 25, `${s.name}: ${sec} s`);
    }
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
  assert.equal(stepOverboard(g, 5, 5, 1, 12).length, 0, 'not before they have come up');
  assert.equal(stepOverboard(g, 5, 5, 1, 14)[0].type, 'rescued');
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
  assert.equal(fillUp(rig, -500).litres, 0, 'nothing without money');
  assert.ok(fillUp(rig, -500, true).litres > 20, 'unless on a loan');
  assert.ok(Math.abs(fillUp(rig, -1e7, true).litres - TANK) < 1e-6, 'whatever is owed already');
  assert.ok(Math.abs(fillUp(rig, 1e6).litres - TANK) < 1e-6);
  // A bigger tank fills, and is still full after a reload; without it a save cannot claim more.
  rig.owned.push('tank100');
  rig.fuel += fillUp(rig, 1e6).litres;
  assert.ok(Math.abs(rig.fuel - 100) < 1e-6 && readRig(rig).fuel === rig.fuel);
  assert.equal(readRig({ ...rig, owned: [] }).fuel, TANK);
  assert.equal(knock(rig, 1.4), 0, 'landing is not a crash');
  assert.ok(knock(rig, 7) > 8);
  let crashes = 1;
  for (; rig.hull >= HOLED; crashes++) knock(rig, 7);
  assert.ok(crashes >= 5, `holed after ${crashes} hard crashes`);
  assert.ok(mend(rig, 100).cost <= 100);
  rig.hull = 0;
  assert.ok(mend(rig, 0, true).points > 99 && mend(rig, 0).points === 0);
  assert.equal(mend(rig, -1e7, true).points, 100);
  assert.deepEqual(readRig(null), newRig());
  assert.deepEqual(readRig({ engine: 'warp', roof: 'toString', vests: 99, fuel: 'x', hull: -5, owned: 3 }), { ...newRig(), vests: MAX_VESTS, hull: 0, audited: false });
});

test('bigger engines are faster and still stable in a hard turn', () => {
  for (const hull of Object.keys(HULLS) as HullKey[]) {
  let last = 0;
  // A racing crew, a water jet or an engine over the wing is all the engine she has.
  for (const [key, e] of fixed(hull) ? [['her own', { power: powerOf({ boat: hull, engine: 'outboard60' }) }] as const] : Object.entries(ENGINES).sort((a, b) => a[1].power - b[1].power)) {
    const boat = createBoat([0, 0, 0], 0, HULLS[hull].shape);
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
    console.log(`${hull} ${key}: ${(v * 3.6).toFixed(0)} km/h, turning up ${turn.up.toFixed(2)} pull ${turn.pull.toFixed(1)}`);
    assert.ok(v > last && turn.up > 0.6, `${hull} ${key}`);
    last = v;
  }
  }
});

test('a rammed fisher slides, swings and heels, then comes back to her anchor', () => {
  const g = createGame(docks, layouts, 0);
  const t = createTraffic(docks, grid, world);
  const v = t.fishers[0];
  const [home, yaw] = [[...v.at], v.yaw];
  const far = createBoat([v.at[0] + 100, 0, v.at[1]]);
  const [fx, fz] = [Math.sin(v.yaw), Math.cos(v.yaw)];
  // Square into her side, forward of the middle.
  const me = createBoat([v.at[0] - fz * 4.6 + fx * 2, 0, v.at[1] + fx * 4.6 + fz * 2], v.yaw + Math.PI / 2);
  me.vel = [fz * 6, 0, -fx * 6];
  assert.ok(collideBoat(me, v.body));
  let [slid, swung, up] = [0, 0, 1];
  const adrift = () => Math.hypot(v.at[0] - home[0], v.at[1] - home[1]);
  const swing = () => Math.abs(Math.atan2(Math.sin(v.yaw - yaw), Math.cos(v.yaw - yaw)));
  for (let s = 0; s < 120 * 45; s++) {
    stepTraffic(t, g, docks, layouts, far, s / 120, 1 / 120, s / 120, water);
    [slid, swung, up] = [Math.max(slid, adrift()), Math.max(swung, swing()), Math.min(up, rotate(v.body.q, [0, 1, 0])[1])];
  }
  assert.ok(slid > 0.5 && swung > 0.1 && up < 0.99, `slid ${slid.toFixed(2)}, swung ${swung.toFixed(2)}, up ${up.toFixed(2)}`);
  assert.ok(adrift() < 1.5 && swing() < 0.3, `still ${adrift().toFixed(2)} m off and ${swing().toFixed(2)} round`);
});

test('stickers are earned; a look from the wire is only ever parts we know', () => {
  const rig = newRig();
  const open = () => (Object.keys(STICKERS) as StickerKey[]).filter((k) => !stickerNeeds(k, rig)).length;
  const before = open();
  assert.equal(readRig({ style: { sticker: 'juara' } }).style.sticker, '', 'not without a win');
  assert.equal(readRig({ style: { sticker: 'juara' }, wins: 1 }).style.sticker, 'juara');
  rig.wins = 3;
  rig.tours = 3;
  assert.ok(open() > before && open() === Object.keys(STICKERS).length);
  assert.equal(readRig({ boat: 'racer' }).boat, 'plank', 'never paid for');
  assert.equal(readRig({ boat: 'racer', owned: ['racer'] }).boat, 'racer');
  for (const junk of [null, 7, 'x', [], { boat: 'constructor', engine: 'warp', roof: 5, wear: 99, style: { sticker: '__proto__', words: 'a\n\u0000b', paint: 3 } }]) {
    const l = readLook(junk);
    assert.deepEqual([l.boat, l.engine, l.roof, l.wear, l.style.sticker], ['plank', 'outboard60', 'none', 0, '']);
    assert.ok(!/\p{C}/u.test(l.style.words));
  }
});
