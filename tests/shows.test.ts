import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOW_FOR, dots, figures, newYear, pictureAt, showAt } from '../shared/shows';
import { askMama } from '../client/mama';
import releases from '../client/releases.json' with { type: 'json' };

test('drones at nine on New Year\'s Eve, fireworks for ten minutes from midnight, nothing otherwise', () => {
  assert.equal(showAt(new Date(2026, 11, 31, 20, 59, 59)), null);
  assert.deepEqual(showAt(new Date(2026, 11, 31, 21, 0, 5)), { kind: 'drones', at: 5 });
  assert.equal(showAt(new Date(2026, 11, 31, 21, 10)), null);
  assert.equal(showAt(new Date(2026, 11, 31, 23, 59, 59)), null);
  assert.deepEqual(showAt(new Date(2027, 0, 1)), { kind: 'fireworks', at: 0 });
  assert.equal(showAt(new Date(2027, 0, 1, 0, 9, 59))?.kind, 'fireworks');
  assert.equal(showAt(new Date(2027, 0, 1, 0, 10)), null);
  assert.equal(newYear(new Date(2026, 11, 31)), 2027);
  assert.equal(newYear(new Date(2027, 0, 1)), 2027);
});

test('every picture uses every drone and keeps to its frame; the show ends on the ground', () => {
  const all = figures(2027);
  for (const f of all) {
    const d = dots(f, 640);
    assert.equal(d.length, 640);
    for (const p of d) assert.ok(Math.abs(p.x) <= 51 && p.y >= 0 && p.y <= 72 && Math.abs(p.z) <= 28, `${f.name}: ${p.x}, ${p.y}, ${p.z}`);
    assert.ok(Math.max(...d.map((p) => p.z)) - Math.min(...d.map((p) => p.z)) > 8, `${f.name} is flat`);
  }
  assert.equal(pictureAt(0, all.length).i, -1);
  assert.equal(pictureAt(7, all.length).i, 0);
  assert.equal(pictureAt(SHOW_FOR - 1, all.length).i, -1);
  assert.match(all[pictureAt(SHOW_FOR - 10, all.length).i].name, /berangan/); // the last thing they draw
});

test('mama puts on either show, and no message to players says how', () => {
  assert.equal(askMama('ma, mau tengok Drone Show').show, 'drones');
  assert.equal(askMama('mau bunga api').show, 'fireworks');
  assert.equal(askMama('bunga api').show, undefined);
  assert.equal(askMama('mau burung').become, 'bird');
  assert.doesNotMatch(JSON.stringify(releases), /bunga\s*api|drone\s*show/i);
});
