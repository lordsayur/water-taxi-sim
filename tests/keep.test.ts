import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, stepsFor, deviceOf, packSave, readSave } from '../client/keep';
import { newRig, takeOut } from '../shared/rig';

test('progress survives the trip as a code, and nothing else gets in', () => {
  const rig = newRig();
  rig.owned.push('tourist');
  rig.fuel = 7;
  takeOut(rig, 'tourist');
  const save = { name: 'Awang 🛶', money: -1250, rig, best: { 'Long Canal': 61.5 } };
  const code = packSave(save);
  assert.deepEqual(readSave(code), save);
  assert.deepEqual(readSave(`  ${code.slice(0, 40)}\n${code.slice(40)} `), save, 'as a chat app may wrap it');
  for (const bad of ['', 'hello', 'WT1.', code.slice(0, -30), code.slice(5), `WT1.${btoa('null')}`, `WT1.${btoa('{"money":"9"}')}`]) assert.equal(readSave(bad), null, bad.slice(0, 20));
  const odd = readSave(`WT1.${btoa(JSON.stringify({ money: 5, rig: { boat: 'racer', fuel: 1e9 }, best: { a: 'x' }, name: 4 }))}`)!;
  assert.deepEqual([odd.rig.boat, odd.rig.fuel, odd.best, odd.name], ['plank', 40, {}, '']);
});

test('each device is told its own way to install', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1';
  assert.equal(deviceOf(iphone, 5, false), 'apple');
  assert.equal(deviceOf(iphone, 5, true), 'app');
  assert.equal(deviceOf(`${iphone} Instagram 300.0`, 5, false), 'inside');
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
  assert.deepEqual([deviceOf(mac, 5, false), deviceOf(mac, 0, false)], ['apple', 'desktop']);
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 15; K) Chrome/140 Mobile Safari/537.36', 5, false), 'android');
  // Where storage is not shared, the first step must be to take the progress along.
  for (const d of ['apple', 'inside'] as const) assert.equal(STEPS[d][0].act, 'copy');
  // And someone new, with nothing to take along, is not asked to.
  assert.ok(stepsFor('apple', false).length >= 3 && stepsFor('apple', false).every((s) => !s.carry && !s.act));
});
