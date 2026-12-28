import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoat, steady, stepBoat, type Q, type V3 } from '../shared/boat';
import { ENGINES, HULLS, holdOf } from '../shared/rig';
import { setSea, waterAt } from '../shared/waves';
import { jolt, newGrip, newSway, poseOf, stepDoll, stepGrip, stepSway, throwDoll } from '../shared/ragdoll';

const S = 1 / 120;
/** Seconds of this helm until somebody goes over the side, or null in a minute. */
function ride(hull: keyof typeof HULLS, helm: (t: number) => [throttle: number, steer: number]): number | null {
  const b = createBoat([0, 0, 0], 0.7, HULLS[hull].shape);
  const g = newGrip();
  for (let t = 0; t < 60; t += S) {
    const before: V3 = [...b.vel];
    const [throttle, steer] = helm(t);
    stepBoat(b, S, t, { throttle, steer, power: 1 }, (x, z, at) => waterAt(x, z, at));
    if (stepGrip(g, jolt(b.q, before, b.vel, S), S)) return t;
  }
  return null;
}

test('they hold on through waves, weaving and an ordinary turn, but not on full lock at full speed', () => {
  for (const hull of ['plank', 'speed', 'racer', 'tourist'] as const) {
    assert.equal(ride(hull, () => [1, 0]), null, `${hull} straight ahead`);
    assert.equal(ride(hull, (t) => [1, 0.6 * Math.sin(t * 1.2)]), null, `${hull} weaving`);
    assert.equal(ride(hull, () => [0.6, 0.5]), null, `${hull} turning`);
  }
  for (const hull of ['plank', 'speed'] as const) {
    const t = ride(hull, () => [1, 1]);
    assert.ok(t !== null && t > 3 && t < 30, `${hull}: ${t}`);
  }
});

test('nobody stays seated in a boat on her side', () => {
  const g = newGrip();
  const over: Q = [0, 0, Math.sin(Math.PI / 4), Math.cos(Math.PI / 4)];
  assert.ok(Array.from({ length: 240 }, () => stepGrip(g, jolt(over, [0, 0, 0], [0, 0, 0], S), S)).includes(true));
});

test('a body swings against the push and comes back to rest', () => {
  const s = newSway();
  for (let i = 0; i < 20; i++) stepSway(s, [0, 0, 6], S * 2);
  assert.ok(s.trunk[0] > 0.1, 'forward as she brakes');
  for (let i = 0; i < 600; i++) stepSway(s, [0, 0, 0], S * 2);
  assert.ok(Math.abs(s.trunk[0]) < 0.01 && Math.abs(s.arms[0]) < 0.01);
  for (let i = 0; i < 100; i++) stepSway(s, [1e4, 0, -1e4], 5);
  assert.ok([...s.trunk, ...s.arms].every((a) => Math.abs(a) < 1.6));
});

test('thrown, a body holds together, falls in the river and floats head up', () => {
  for (const spin of [[4, 0, -6], [-5, 3, 5], [0, 0, 9]] as V3[]) {
    const d = throwDoll([0, 1, 0], 1, [6, 3.1, 2], spin);
    const reach = () => Math.max(...d.p.map((a) => Math.hypot(...a.map((v, i) => v - d.p[0][i]))));
    let far = 0;
    for (let i = 0; i < 120 * 5; i++) {
      stepDoll(d, () => 0);
      far = Math.max(far, reach());
    }
    assert.ok(far < 1.6, `stretched to ${far}`);
    assert.ok(d.wet !== null && d.wet < 1.5, 'in the water');
    const { hips, up } = poseOf(d);
    assert.ok(hips[1] > -1.4 && hips[1] < 0.2, `floats, hips at ${hips[1]}`);
    assert.ok(up[1] > 0.3, `head up: ${up[1]}`);
  }
});

test('handrails and fins keep passengers aboard for longer, and calm water is calmer', () => {
  /** Seconds till one falls in a hard turn at full speed, and how much she rolls and pitches straight ahead. */
  const go = (owned: string[], steer: number) => {
    const b = createBoat([0, 0, 0], 0.7, HULLS.plank.shape);
    const g = newGrip();
    let rock = 0;
    for (let t = 0; t < 30; t += S) {
      const before: V3 = [...b.vel];
      stepBoat(b, S, t, { throttle: 1, steer, power: ENGINES.outboard200.power }, (x, z, at) => waterAt(x, z, at));
      if (owned.includes('fins')) steady(b, S);
      rock += Math.hypot(b.omega[0], b.omega[2]) * S;
      if (stepGrip(g, jolt(b.q, before, b.vel, S), S, holdOf({ owned })) && steer) return { fell: t, rock };
    }
    return { fell: 30, rock };
  };
  const [bare, rails, straight, fins] = [go([], 1), go(['rails'], 1), go([], 0), go(['fins'], 0)];
  console.log({ bare: bare.fell, rails: rails.fell, straight: straight.rock, fins: fins.rock });
  assert.ok(rails.fell > bare.fell * 1.2);
  assert.ok(fins.rock < straight.rock * 0.8);
  const swell = () => Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(waterAt(i, i * 0.7, 3).height)));
  const full = swell();
  setSea(0.45);
  const calm = swell();
  setSea(1);
  assert.ok(calm < full * 0.6 && Math.abs(swell() - full) < 1e-9);
});
