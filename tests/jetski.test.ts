import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoat, horizontalSpeed, rotate, stepBoat, type WaterFn } from '../shared/boat';
import { RAMPS, collideRamps, overRamps } from '../shared/ramps';
import { HULLS, boatsFor, powerOf, readRig } from '../shared/rig';
import { PACES, drum, newCrew, offBeat, pull, stepCrew, strike } from '../shared/regatta';
import { waterAt } from '../shared/waves';

const STEP = 1 / 120;
const power = powerOf({ boat: 'jetski', engine: 'outboard60' });
const river: WaterFn = (x, z, t) => waterAt(x, z, t);

test('a jet ski flat out leaps over waves, stays upright and does not run away', () => {
  for (const yaw of [0, 1.33, 2.8, 4.47]) {
    const b = createBoat([0, 0, 0], yaw, HULLS.jetski.shape);
    let [air, up, top] = [0, 1, 0];
    for (let i = 0; i < 40 * 120; i++) {
      stepBoat(b, STEP, i * STEP, { throttle: 1, steer: 0, power }, river);
      air = Math.max(air, b.air!);
      up = Math.min(up, rotate(b.q, [0, 1, 0])[1]);
      top = Math.max(top, horizontalSpeed(b) * 3.6);
    }
    console.log(`jet ski, course ${yaw}: longest jump ${air.toFixed(2)} s, up ${up.toFixed(2)}, top ${top.toFixed(0)} km/h`);
    assert.ok(air > 0.2 && up > 0.3 && top > 65 && top < 125);
  }
});

test('she rights herself when thrown on her back', () => {
  const b = createBoat([0, 0, 0], 0, HULLS.jetski.shape);
  b.q = [0, 0, Math.sin(1.5), Math.cos(1.5)];
  for (let i = 0; i < 4 * 120; i++) stepBoat(b, STEP, i * STEP, { throttle: 0, steer: 0 }, river);
  assert.ok(rotate(b.q, [0, 1, 0])[1] > 0.8);
});

test('a hoverboard rides clear of the river, upright, still or flat out and turning', () => {
  const push = powerOf({ boat: 'hoverboard', engine: 'outboard60' });
  for (const [throttle, steer] of [[0, 0], [1, 0], [1, 1], [1, -0.5]]) {
    const b = createBoat([0, 0, 0], 1.33, HULLS.hoverboard.shape);
    let [low, high, sum, up, top, n] = [9, 0, 0, 1, 0, 0];
    for (let i = 0; i < 40 * 120; i++) {
      stepBoat(b, STEP, i * STEP, { throttle, steer, power: push }, river);
      if (i < 360) continue;
      const over = b.pos[1] - river(b.pos[0], b.pos[2], i * STEP).height;
      [low, high, sum, n] = [Math.min(low, over), Math.max(high, over), sum + over, n + 1];
      up = Math.min(up, rotate(b.q, [0, 1, 0])[1]);
      top = Math.max(top, horizontalSpeed(b) * 3.6);
    }
    console.log(`hoverboard, throttle ${throttle}, helm ${steer}: ${low.toFixed(2)} to ${high.toFixed(2)} m up, mean ${(sum / n).toFixed(2)}, up ${up.toFixed(2)}, top ${top.toFixed(0)} km/h`);
    assert.ok(low > 0 && sum / n > 0.35 && sum / n < 1 && up > 0.6 && (throttle ? top > (steer ? 25 : 40) && top < 80 : top < 8));
  }
});

test('a present is not for sale, and shows only once it is hers', () => {
  assert.ok(!boatsFor({ owned: ['plank'] }).includes('hoverboard') && boatsFor({ owned: ['hoverboard'] }).includes('hoverboard'));
  assert.equal(readRig({ boat: 'hoverboard', owned: ['hoverboard'] }).boat, 'hoverboard');
});

test('a ramp throws a jet ski through the air and boosts her; its back is a wall', () => {
  const [r] = RAMPS;
  const fly = createBoat([r.x - 60, 0, r.z], r.yaw, HULLS.jetski.shape);
  let [air, high, boost] = [0, 0, 0];
  for (let i = 0; i < 8 * 120; i++) {
    const f = rotate(fly.q, [0, 0, 1]);
    const steer = 2 * (Math.atan2(f[0], f[2]) - Math.atan2(20, r.z - fly.pos[2]));
    stepBoat(fly, STEP, i * STEP, { throttle: 1, steer: Math.max(-1, Math.min(1, steer)), power }, overRamps(river));
    collideRamps(fly);
    [air, high, boost] = [Math.max(air, fly.air!), Math.max(high, fly.pos[1]), Math.max(boost, fly.boost!)];
  }
  console.log(`off the ramp: ${air.toFixed(2)} s, ${high.toFixed(1)} m up`);
  assert.ok(air > 0.9 && high > 2 && boost > 0);
  const back = createBoat([r.x + 30, 0, r.z], r.yaw + Math.PI, HULLS.jetski.shape);
  for (let i = 0; i < 5 * 120; i++) {
    stepBoat(back, STEP, i * STEP, { throttle: 0.5, steer: 0, power }, overRamps(river));
    collideRamps(back);
    assert.ok(back.pos[0] > r.x + 4 || Math.abs(back.pos[2] - r.z) > 4, 'went through the back of it');
  }
});

test('a crew paddled on the beat pulls harder than one off it, and a sprint tires them', () => {
  const row = (off: number) => {
    const c = newCrew();
    for (let i = 0; i < 20 * 120; i++) {
      stepCrew(c, STEP);
      if (!c.struck && offBeat(c) >= off) strike(c);
    }
    return c;
  };
  const [on, late, idle] = [row(0), row(0.3), row(9)];
  assert.equal(on.call, 'perfect');
  assert.equal(late.call, 'late');
  assert.equal(idle.call, 'missed');
  assert.ok(pull(on) > 1.5 * pull(late) && idle.unison === 0);
  const c = newCrew();
  c.pace = 2;
  for (let i = 0; i < 20 * 120; i++) stepCrew(c, STEP);
  assert.equal(c.breath, 0);
  assert.ok(pull({ ...on, breath: 0, pace: 2 }) < pull({ ...on, pace: 1 }));
  // Better drummers drive harder.
  const ai = (skill: number) => {
    const a = newCrew();
    let sum = 0;
    for (let i = 0; i < 30 * 120; i++) sum += drum(a, skill, 300, STEP);
    return sum;
  };
  assert.ok(ai(0.97) > ai(0.82));
  assert.ok(PACES[2].beat < PACES[0].beat);
});
