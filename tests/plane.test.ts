import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoat, horizontalSpeed, rotate, stepBoat } from '../shared/boat';
import { worldDocks, worldLayouts } from '../shared/city';
import { createGame, fareFor, quoteFor, stepTours, type Customer } from '../shared/game';
import { SKY } from '../shared/bird';
import { RIPAS, WORLD_CENTER } from '../shared/islands';
import { AIR, clearAhead, liftOff, poseFlight, stepFlight, worldBelow, type Flight } from '../shared/plane';
import { HULLS, powerOf } from '../shared/rig';
import { ALOFT, PICTURES, TOURS } from '../shared/tours';
import { waterAt } from '../shared/waves';

const STEP = 1 / 120;
const fly = (f: Flight, sec: number, climb: number, turn = 0, each?: () => void): boolean => {
  for (let i = 0; i < sec / STEP; i++) {
    if (stepFlight(f, climb, turn, STEP, 0, worldBelow)) return true;
    each?.();
  }
  return false;
};

test('she reaches flying speed on the water, climbs, and lands softly the right way up', () => {
  const b = createBoat([120, 0, 40], -Math.PI / 2, HULLS.seaplane.shape);
  const power = powerOf({ boat: 'seaplane', engine: 'longtail' });
  let sec = 0;
  for (; sec < 20 && horizontalSpeed(b) < AIR.off; sec += STEP) stepBoat(b, STEP, sec, { throttle: 1, steer: 0, power }, (x, z, t) => waterAt(x, z, t));
  console.log(`off the water after ${sec.toFixed(1)} s`);
  assert.ok(sec < 12);
  const f = liftOff(480, 0, -385, 0.6, horizontalSpeed(b));
  assert.ok(!fly(f, 6, 1) && f.y > 25, `${f.y} m up`);
  Object.assign(f, { x: 400, z: -300, yaw: 2.1, landing: true });
  let sink = 0;
  let last = f.y;
  assert.ok(fly(f, 60, 0, 0, () => { sink = (last - f.y) / STEP; last = f.y; }), 'comes down');
  assert.ok(sink < 1.5, `sinking ${sink}`);
  assert.equal(worldBelow(f.x, f.z, 0), 0, 'on open water');
  poseFlight(f, b);
  for (let i = 0; i < 5 / STEP; i++) stepBoat(b, STEP, i * STEP, { throttle: 0, steer: 0 }, (x, z, t) => waterAt(x, z, t));
  assert.ok(rotate(b.q, [0, 1, 0])[1] > 0.9 && Math.abs(b.pos[1]) < 1);
});

test('held down flying straight at the houses she still clears them, and she cannot lift off into them', () => {
  const f = liftOff(-60, 12, 90, Math.PI, AIR.cruise);
  f.t = 9;
  let over = 0;
  // Through the villages, where she would come down if she were let.
  for (let i = 0; i < 6 / STEP; i++) {
    if (stepFlight(f, -1, 0, STEP, 0, worldBelow)) break;
    if (worldBelow(f.x, f.z, f.y) > 0) { over++; assert.ok(f.y > 9, `${f.y.toFixed(1)} m over a house at ${f.x.toFixed(0)}, ${f.z.toFixed(0)}`); }
  }
  assert.ok(over > 0, 'flew over some');
  assert.ok(!clearAhead(-270, 100, -Math.PI / 2, worldBelow), 'the city is in the way');
});

test('let go of, she comes round at the edge of the river from any side', () => {
  for (let yaw = 0; yaw < 6.2; yaw += 0.7) {
    const f = liftOff(480, 70, -385, yaw, AIR.cruise);
    fly(f, 90, 0, 0, () => assert.ok(Math.hypot(f.x - WORLD_CENTER[0], f.z - WORLD_CENTER[1]) < SKY.reach + 0.01, `${f.x}, ${f.z}`));
  }
});

test('she turns in a true bank, right for right, and passes under the bridge', () => {
  const f = liftOff(150, 60, 60, 0, AIR.cruise);
  fly(f, 3, 0, 1);
  assert.ok(f.yaw < -0.3 && f.roll > 0.5);
  const b = createBoat([0, 0, 0]);
  poseFlight(f, b);
  assert.ok(rotate(b.q, [1, 0, 0])[1] > 0.4, 'her left wing is up');
  const u = liftOff(RIPAS.x - 60, 5, RIPAS.pylonZ - 55, Math.PI / 2, AIR.cruise);
  u.t = 9;
  fly(u, 4, 0.2, 0, () => { if (Math.abs(u.x - RIPAS.x) < 10) assert.ok(u.y < RIPAS.deckY - 4, `${u.y} m under the road`); });
  assert.ok(u.x > RIPAS.x + 10);
});

test('tourists pay for having flown, and take their pictures as she passes; locals pay the same', () => {
  const docks = worldDocks();
  const g = createGame(docks, worldLayouts(), 0);
  const from = docks.findIndex((d) => d.land);
  const c = { id: 1, from, to: from, boardedAt: 0, tourist: true, tour: 0, stop: 0, phase: 'aboard' } as Customer;
  const local = { ...c, id: 2, to: 0, tourist: false, tour: undefined } as Customer;
  g.aboard.push(c, local);
  const [before, plain] = [quoteFor(c, docks), quoteFor(local, docks)];
  const [s] = TOURS[0].stops;
  assert.equal(stepTours(g, s.x + 60, s.z, AIR.cruise, 1).length, 0, 'too fast and too far on the water');
  g.aloft = true;
  let done = 0;
  for (let i = 0; i < PICTURES.count; i++) done += stepTours(g, s.x + 60, s.z, AIR.cruise, ALOFT.each, undefined, () => 0).filter((e) => e.type === 'sight' && !e.portrait).length;
  assert.equal(done, 1);
  assert.equal(quoteFor(c, docks), before * ALOFT.fare);
  assert.ok(fareFor(c, docks, 0) >= before * ALOFT.fare);
  assert.equal(quoteFor(local, docks), plain);
});
