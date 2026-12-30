import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NUTS, REGROWS, atTop, clingPose, drag, lift, newPalm, nextLimb, nutsOn, palmBy, pickNut, slideDown, startClimb, stepClimb, stepPalm, topOf, weight, type Climb, type Palm } from '../shared/climb';
import { COCONUTS, blocked, groundAt } from '../shared/home';

const DT = 1 / 60;
const on = (tree = 0): [Climb, Palm] => [startClimb(tree, COCONUTS[tree].u, COCONUTS[tree].v + 0.6), newPalm()];
/** Some seconds of it; returns what happened. */
function wait(c: Climb, p: Palm, sec: number) {
  const seen: string[] = [];
  for (let t = 0; t < sec; t += DT) {
    const { load, aloft } = weight(c);
    stepPalm(p, 0, c.t, load, aloft, DT);
    const e = stepClimb(c, DT);
    if (e) seen.push(e);
    if (e === 'fall' || e === 'done') break;
  }
  return seen;
}
/** One hand or foot at a time, as far as it goes. */
function climbTo(c: Climb, p: Palm, height: number): number {
  let n = 0;
  while (c.body < height && !atTop(c) && n < 200) {
    const i = nextLimb(c);
    lift(c, i, true, p);
    for (let k = 0; k < 24; k++) {
      drag(c, i, 0.06);
      assert.deepEqual(wait(c, p, DT), []);
    }
    lift(c, i, false, p);
    n++;
  }
  return n;
}

test('there is firm grass to stand on round every coconut palm, and it can be reached', () => {
  COCONUTS.forEach((t, i) => {
    assert.ok(groundAt(t.u, t.v)! > 0.3 && blocked(t.u, t.v));
    const round = Array.from({ length: 8 }, (_, k) => [t.u + Math.cos(k * 0.785) * 0.7, t.v + Math.sin(k * 0.785) * 0.7]);
    assert.ok(round.every(([u, v]) => !blocked(u, v) && palmBy(u, v) === i));
  });
  assert.equal(palmBy(0, -30), -1);
});

test('one limb at a time gets to the top of any of them, in a fair number of moves, without a slip', () => {
  COCONUTS.forEach((_, i) => {
    const [c, p] = on(i);
    const moves = climbTo(c, p, Infinity);
    assert.ok(atTop(c) && moves >= 12 && moves <= 46, `${moves} moves`);
    assert.equal(c.slip, 0);
  });
});

test('one hand or foot alone goes nowhere, and none out of reach of the body', () => {
  const [c, p] = on();
  wait(c, p, 1);
  lift(c, 0, true, p);
  let went = 0;
  for (let k = 0; k < 100; k++) went += drag(c, 0, 0.1);
  assert.ok(went > 0.3 && went < 1.2);
  assert.equal(drag(c, 1, 0.1), 0, 'not without lifting it');
});

test('two off at once wobbles, then slips a way and catches hold again', () => {
  const [c, p] = on();
  climbTo(c, p, 3);
  const from = c.body;
  lift(c, 0, true, p);
  lift(c, 3, true, p);
  assert.deepEqual(wait(c, p, 0.7), [], 'there is time to put one back');
  assert.ok(c.slip > 0.3);
  assert.deepEqual(wait(c, p, 3), ['slip', 'held']);
  assert.ok(c.body < from - 0.8 && c.body > 0.5 && c.phase === 'climb');
  assert.ok(c.limbs.every((l) => !l.off));
});

test('the lookout palm is far the tallest, and hauling up it stops at the top', () => {
  const i = COCONUTS.findIndex((t) => t.h > 20);
  const [c, p] = on(i);
  climbTo(c, p, Infinity);
  wait(c, p, 3);
  assert.ok(c.body > 20 && c.body <= topOf(i) + 1e-6, `${c.body}`);
});

test('put back in time, nothing happens; three off and he falls', () => {
  const [c, p] = on();
  climbTo(c, p, 3);
  lift(c, 0, true, p);
  lift(c, 1, true, p);
  wait(c, p, 0.7);
  lift(c, 1, false, p);
  assert.deepEqual(wait(c, p, 3), []);
  assert.equal(c.slip, 0);
  for (const i of [1, 2]) lift(c, i, true, p);
  assert.deepEqual(wait(c, p, 3), ['fall']);
});

test('sliding down ends on the ground, from the crown as well', () => {
  const [c, p] = on(2);
  climbTo(c, p, Infinity);
  c.phase = 'sit';
  wait(c, p, 1);
  assert.equal(c.sat, 1);
  slideDown(c);
  assert.deepEqual(wait(c, p, 8), ['ground', 'done']);
});

test('the palm bends and sways more the higher he is', () => {
  const swing = (height: number) => {
    const [c, p] = on();
    climbTo(c, p, height);
    let [low, high] = [Infinity, -Infinity];
    for (let k = 0; k < 600; k++) {
      wait(c, p, DT);
      low = Math.min(low, p.bend[1]);
      high = Math.max(high, p.bend[1]);
    }
    return { sway: high - low, bend: (high + low) / 2 };
  };
  const [foot, half, top] = [swing(1), swing(3), swing(9)];
  assert.ok(half.sway > foot.sway && top.sway > half.sway * 1.3, `${foot.sway} ${half.sway} ${top.sway}`);
  assert.ok(top.bend > 0.25 && foot.bend < 0.1);
});

test('hands and feet are on the trunk within the length of the limbs, all the way up', () => {
  const [c, p] = on(3);
  while (!atTop(c)) {
    climbTo(c, p, c.body + 0.2);
    const { pose, hands } = clingPose(c, p);
    for (const [i, h] of hands.entries()) {
      const x = i ? 0.182 : -0.182;
      const shoulder = pose.hips.map((q, e) => q + pose.across[e] * x + pose.up[e] * 0.405);
      assert.ok(Math.hypot(...h.map((q, e) => q - shoulder[e])) < 0.62, 'arm');
    }
    for (const d of [...pose.thighs, ...pose.shins, pose.up]) assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-6);
  }
  assert.ok(c.body > topOf(3) - 0.3);
});

test('nuts are picked one by one and grow back', () => {
  const p = newPalm();
  for (let i = 0; i < NUTS; i++) assert.ok(pickNut(p, 10));
  assert.ok(!pickNut(p, 10) && nutsOn(p, 10) === 0);
  assert.equal(nutsOn(p, 10 + REGROWS), NUTS);
});

test('a storm holds the palms over downwind and swings them further than a breath of air', () => {
  const ride = (blow: number) => {
    const p = newPalm();
    let [far, sum, n] = [0, 0, 0];
    for (let t = 0; t < 60; t += DT) {
      stepPalm(p, 0, t, [0, 0], 0, DT, blow);
      far = Math.max(far, Math.hypot(...p.bend));
      if (t > 10) [sum, n] = [sum + p.bend[1], n + 1]; // the home's v runs along +x, where the wind goes
    }
    return { far, lean: sum / n };
  };
  const [calm, storm] = [ride(0.25), ride(1)];
  assert.ok(storm.far > calm.far * 2, `${storm.far} against ${calm.far}`);
  assert.ok(storm.lean > 0.3 && Math.abs(calm.lean) < 0.05, `${storm.lean}, ${calm.lean}`);
});
