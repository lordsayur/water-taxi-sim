import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carry, heardAt, lineOf, showTalk, tell, type News } from '../shared/gossip';

test('news starts where it happened, travels with passengers and is forgotten', () => {
  const all: News[] = [];
  tell(all, 'fire', 'Si Buyung', 3, 0);
  assert.equal(heardAt(all, 5, 10).length, 0);
  carry(all, 4, 5); // from somewhere that has not heard
  assert.equal(heardAt(all, 5, 10).length, 0);
  carry(all, 3, 5);
  carry(all, 5, 8);
  assert.equal(heardAt(all, 8, 10)[0].who, 'Si Buyung');
  assert.match(lineOf(all[0], true, 0), /Si Buyung/);
  tell(all, 'fire', 'Si Buyung', 3, 100); // the same again is not a second story
  assert.equal(all.length, 1);
  assert.equal(heardAt(all, 3, 2000).length, 0);
});

test('the shows are talked of before and after, on the right days', () => {
  const on = (m: number, d: number, h = 12) => showTalk(new Date(2026, m, d, h)).map((i) => i.topic).join();
  assert.equal(on(11, 20), '');
  assert.equal(on(11, 30), 'dronesSoon,fireworksSoon');
  assert.equal(on(11, 31), 'dronesTonight,fireworksTonight');
  assert.equal(on(11, 31, 22), 'fireworksTonight');
  assert.equal(on(0, 1), 'dronesPast,fireworksPast');
  assert.equal(on(0, 9), '');
});
