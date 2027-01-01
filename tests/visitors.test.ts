import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookAt, view, WHOLE, zoomAt } from '../client/chart';
import { TIPS, lineOf } from '../shared/gossip';
import { BOTTLE, newRig, pour, readRig } from '../shared/rig';
import { REPLIES, answerTo, offerText, repliesTo, type Reply } from '../shared/visitors';

const offer = { tour: 'Water Village', dock: 'Yayasan', at: '14:20', party: 1 };

test('a visitor says where and when, and has an answer to every reply', () => {
  for (const roll of [0, 0.5, 0.99]) for (const party of [1, 8]) {
    const text = offerText({ ...offer, party }, roll);
    for (const part of ['Water Village', 'Yayasan', '14:20']) assert.ok(text.includes(part), text);
    for (const r of Object.keys(REPLIES) as Reply[]) assert.ok(answerTo(r, offer, 1.5, roll).length > 5);
  }
});

test('the replies offered are those still worth giving', () => {
  assert.deepEqual(repliesTo(false, []), ['yes', 'later', 'fare', 'no']);
  assert.deepEqual(repliesTo(false, ['fare', 'later']), ['yes', 'no']);
  assert.deepEqual(repliesTo(true, ['fare', 'yes']), ['coming', 'delay']);
  assert.deepEqual(repliesTo(true, ['yes', 'coming', 'delay']), []);
});

test('every tip can be told by a local and by a visitor', () => {
  for (const topic of TIPS) for (const tourist of [true, false]) assert.ok(lineOf({ topic }, tourist, 0.99).length > 5);
});

test('a spare bottle goes in the tank once, and a tampered save cannot carry more than she holds', () => {
  const rig = { ...newRig(), fuel: 0, bottles: 1 };
  assert.ok(pour(rig));
  assert.deepEqual([rig.fuel, rig.bottles], [BOTTLE.litres, 0]);
  assert.ok(!pour(rig));
  assert.ok(!pour({ ...newRig(), bottles: 1 }), 'no room in a full tank');
  assert.equal(readRig({ bottles: 99 }).bottles, BOTTLE.most);
  assert.equal(readRig({ bottles: 'x' }).bottles, 0);
});

test('the map zooms about the finger and never leaves the river', () => {
  lookAt(WHOLE.x, WHOLE.z, 2);
  const [x, z] = [WHOLE.x + 200, WHOLE.z - 100];
  const off = [(x - view.x) * view.zoom, (z - view.z) * view.zoom];
  zoomAt(2, x, z);
  assert.ok(Math.abs((x - view.x) * view.zoom - off[0]) < 1e-6 && Math.abs((z - view.z) * view.zoom - off[1]) < 1e-6);
  lookAt(1e6, -1e6);
  assert.ok(Math.abs(view.x - WHOLE.x) <= WHOLE.reach && Math.abs(view.z - WHOLE.z) <= WHOLE.reach);
  zoomAt(0.001);
  assert.deepEqual({ ...view }, { x: WHOLE.x, z: WHOLE.z, zoom: 1 });
});
