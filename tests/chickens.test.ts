import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COOP_HOLDS, FLOCK, STEP, leap, middleOf, newHen, pace, readCoop, restock, roams, roost, stepHen, stepLeap, type Hen, type Leap } from '../shared/chickens';
import { poseOf } from '../shared/ragdoll';
import { COOP, FLOORS, blocked, groundAt, isletY, type Walker } from '../shared/home';

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const at = (u: number, v: number): Walker => ({ u, v, y: groundAt(u, v)! });
/** Jump until it is over; says how fast time went at its slowest. */
function play(l: Leap, hens: Hen[]): number {
  let slowest = 1;
  for (let i = 0; i < 1000 && !l.over; i++) {
    stepLeap(l, hens, 0);
    slowest = Math.min(slowest, pace(l));
    for (const p of l.doll.p) assert.ok(p.every(Number.isFinite));
  }
  assert.ok(l.over);
  return slowest;
}

test('the flock fills up, keeps to the grass, and cannot be walked down when fresh', () => {
  const hens: Hen[] = [];
  restock(hens, { u: 0, v: -19 }, dice(5));
  assert.equal(hens.length, FLOCK);
  for (let i = 0; i < 60 * 60; i++) for (const h of hens) {
    stepHen(h, { u: Math.sin(i / 300) * 15, v: -32 + Math.cos(i / 300) * 15, speed: 2.3 }, 1 / 60);
    assert.ok(roams(h.u, h.v), `${h.u}, ${h.v}`);
  }
  assert.ok(hens.every((h) => h.gone > 10));
  const h = newHen('putih', 0, -28, 3);
  const w = { u: 0, v: -26 };
  for (let i = 0; i < 120; i++) {
    const d = Math.hypot(h.u - w.u, h.v - w.v);
    assert.ok(d > 0.8);
    w.u += ((h.u - w.u) / d) * 2.3 / 60;
    w.v += ((h.v - w.v) / d) * 2.3 / 60;
    stepHen(h, { ...w, speed: 2.3 }, 1 / 60);
  }
});

test('a jump at a hen catches her by the hand, in slow motion that was foreseen', () => {
  let caught = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const hens = [newHen('kampung', 0.2 * Math.sin(seed), -30 - (seed % 4) * 0.4, seed * 7919)];
    const l = leap(at(0, -28), Math.PI, hens, Math.sin(seed * 3));
    const slowest = play(l, hens);
    assert.equal(!!l.got, l.touch !== null, 'it comes out as foreseen');
    assert.equal(slowest < 0.2, !!l.got, 'slow only for a catch');
    if (l.got) caught++;
    assert.equal(hens[0].mood === 'held', !!l.got);
    assert.ok(groundAt(l.spot.u, l.spot.v) !== null && !blocked(l.spot.u, l.spot.v));
    assert.ok(Math.hypot(l.spot.u, l.spot.v + 28) > 2, 'it gets somewhere');
  }
  assert.ok(caught > 25 && caught < 58, `${caught} of 60`);
});

test('both arms point ahead all through the jump, however badly it goes', () => {
  for (const twist of [-1, 0, 0.6]) {
    const l = leap(at(0, -28), Math.PI, [], twist);
    while (l.landed === null) {
      stepLeap(l, [], 0);
      const { arms } = poseOf(l.doll);
      if (l.doll.t > 0.15) for (const [, , w] of arms) assert.ok(-w > 0.95, `${w} at ${l.doll.t}`);
    }
    assert.ok(poseOf(l.doll).up[2] < -0.6, 'and he lands on his front');
  }
});

test('no hen in the way: no slow motion; off the jetty it ends in the river and back on the planks', () => {
  const far = [newHen('jago', 0, -50, 1)];
  const l = leap(at(0, -28), 0, far, 0.3);
  assert.equal(play(l, far), 1);
  assert.equal(l.got, null);
  const wet = leap({ u: 0, v: 30, y: FLOORS.jetty.y0 }, Math.PI / 2, [], 0);
  play(wet, []);
  assert.ok(wet.doll.wet !== null);
  assert.ok(groundAt(wet.spot.u, wet.spot.v) !== null);
});

test('the player bounces off the cage and never ends inside it', () => {
  for (let i = 0; i < 12; i++) {
    const l = leap(at(COOP.u + (i - 6) * 0.2, COOP.v + 2.4), Math.PI, [], i / 6 - 1);
    play(l, []);
    assert.ok(!blocked(l.spot.u, l.spot.v));
    assert.ok(l.spot.v > COOP.v);
  }
  for (let i = 0; i < COOP_HOLDS; i++) {
    const { u, v } = roost(i);
    assert.ok(Math.abs(u - COOP.u) < COOP.w / 2 - 0.2 && Math.abs(v - COOP.v) < COOP.d / 2 - 0.2);
  }
  assert.ok(isletY(0) > 0.9 && middleOf(newHen('hitam', 0, -32, 1))[1] > 1);
  assert.ok(STEP < 0.01);
});

test('a cage read back from storage has only chickens in it', () => {
  assert.deepEqual(readCoop(['jago', 'naga', 4, '__proto__', 'putih']), ['jago', 'putih']);
  assert.equal(readCoop(Array(99).fill('putih')).length, COOP_HOLDS);
  assert.deepEqual(readCoop('jago'), []);
});
