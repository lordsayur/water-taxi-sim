import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoat, horizontalSpeed, rotate, stepBoat } from '../shared/boat';
import { HULLS, type HullKey } from '../shared/rig';
import { WEATHERS, WEATHER_KEYS, airOf, blow, nextWeather, stepAir, type WeatherKey } from '../shared/sky';
import { newBalance, stepBalance } from '../shared/ragdoll';
import { setSea, waterAt } from '../shared/waves';

test('every weather comes round, and none stays for good', () => {
  const seen = new Map<WeatherKey, number>();
  let [now, seed]: [WeatherKey, number] = ['clear', 7];
  for (let i = 0; i < 2000; i++) {
    seed = (seed * 16807) % 2147483647;
    const next = nextWeather(now, i % 24, seed / 2147483647);
    assert.ok(next !== now && next in WEATHERS[now].next);
    seen.set((now = next), (seen.get(next) ?? 0) + 1);
  }
  for (const k of WEATHER_KEYS) assert.ok(seen.get(k)! > 100, `${k}: ${seen.get(k)}`);
  assert.ok([0, 0.999999, 1].every((dice) => nextWeather('mist', 12, dice) in WEATHERS));
});

test('the air turns slowly, and gets there', () => {
  const air = airOf('clear');
  stepAir(air, WEATHERS.storm, 1);
  assert.ok(air.sea < 1 && air.rain < 0.2, 'nothing jumps');
  for (let t = 0; t < 60; t += 0.1) stepAir(air, WEATHERS.storm, 0.1);
  assert.deepEqual(Object.values(air).map((v) => Math.round(v * 100)), Object.values(airOf('storm')).map((v) => Math.round(v * 100)));
});

test('a storm is rough, but no boat goes over in it by herself, at rest or under way', () => {
  setSea(WEATHERS.storm.sea);
  for (const hull of Object.keys(HULLS) as HullKey[]) for (const throttle of [0, 0.6]) {
    const b = createBoat([0, 0, 0], 0.6, HULLS[hull].shape);
    for (let t = 0; t < 25; t += 1 / 120) {
      blow(b, 1, 1 / 120);
      stepBoat(b, 1 / 120, t, { throttle, steer: 0.4 * Math.sin(t * 0.5), power: 1 }, (x, z, at) => waterAt(x, z, at));
      assert.ok(rotate(b.q, [0, 1, 0])[1] > 0.3, `${hull} at ${throttle} heeled over at ${t.toFixed(1)} s`);
    }
    if (!throttle) assert.ok(horizontalSpeed(b) < 3, `${hull} blown along at ${horizontalSpeed(b)}`);
  }
  setSea(1);
});

test('a person on their feet stands a gentle shove, and not a hard one, nor with nothing underfoot', () => {
  const ride = (jerk: number, firm = 1) => {
    const b = newBalance();
    for (let t = 0; t < 3; t += 1 / 120) if (stepBalance(b, [Math.min(t, 0.5) * jerk, 0], firm, 1 / 120)) return true;
    return false;
  };
  assert.deepEqual([ride(0), ride(1), ride(6), ride(1, 0)], [false, false, true, true]);
});
