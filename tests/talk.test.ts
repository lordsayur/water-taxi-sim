import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUAYA, FISHER, GRIPES, MAYDAY, SHOUTS, inEnglish } from '../shared/talk';
import { LINES, REPLIES, lineOf } from '../shared/gossip';

test('every line a local says has its English', () => {
  const locals = [
    SHOUTS.local, SHOUTS.late[0], SHOUTS.wet[0], SHOUTS.bomoh, SHOUTS.cashless[0], BUAYA, FISHER,
    ...Object.values(MAYDAY), ...Object.values(GRIPES).map((g) => g[0]), ...Object.values(LINES).map((l) => l[0]), REPLIES[0],
  ].flat();
  for (const line of locals) assert.notEqual(inEnglish(line), line, line);
  for (const [local] of Object.values(LINES)) for (const line of local) assert.equal(inEnglish(line).includes('@'), line.includes('@'), line);
});

test('the name goes into the English line', () => {
  assert.match(lineOf({ topic: 'fire', who: 'Si Buyung' }, false, 0, inEnglish), /^I hear Si Buyung's boat/);
});
