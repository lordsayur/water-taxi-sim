import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askMama } from '../client/mama';
import { SKY, stepBird, takeOff } from '../shared/bird';
import { WORLD_CENTER } from '../shared/islands';

test('mama makes one a bird or a boatman again, and sends whoever wants to be police to train', () => {
  const become = (text: string) => askMama(text).become;
  assert.deepEqual(['ma mau jadi pulis', 'MAU BOMBA', 'mau menambang', 'mau jadi burung ma'].map(become), [undefined, undefined, 'taxi', 'bird']);
  assert.deepEqual(['pulis', 'burung', 'mau makan', 'menambang', 'mau minta 5'].map(become), Array(5).fill(undefined));
  assert.match(askMama('mau jadi pulis').reply, /headquarters/);
  assert.equal(askMama('mau minta 5').sen, 500);
});

test('a bird climbs, turns right, and never leaves the sky it has', () => {
  const fly = (climb: number, turn: number, sec: number, b = takeOff(0, 10, 0, 0)) => {
    for (let i = 0; i < sec * 60; i++) stepBird(b, climb, turn, 1 / 60, () => 2);
    return b;
  };
  assert.ok(fly(1, 0, 2).y > 15);
  assert.ok(fly(0, 0, 3).z > 25, 'onward by itself');
  assert.ok(fly(0, 1, 0.8).x < 0, 'facing +z, right is -x');
  assert.equal(fly(-1, 0, 10).y, 2 + SKY.clear);
  assert.equal(fly(1, 0, 60).y, SKY.top);
  const b = fly(0, 0, 90);
  assert.ok(Math.hypot(b.x - WORLD_CENTER[0], b.z - WORLD_CENTER[1]) < SKY.reach + 0.01);
});
