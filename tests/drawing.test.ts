import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_DRAWING, packDrawing, readDrawing, strokesOf, type Stroke } from '../shared/drawing';
import { newRig, lookOf, readLook, readRig } from '../shared/rig';

const line = (n: number, ink = 2): Stroke => ({ ink, nib: 1, pts: Array.from({ length: n }, (_, i) => [i / n, 0.5 + 0.4 * Math.sin(i)]) });

test('a drawing comes back as it was drawn', () => {
  const strokes = [line(1), line(40, 12), { ink: 0, nib: 3, pts: [[0, 0], [1, 1], [-3, 9]] as [number, number][] }];
  const back = strokesOf(packDrawing(strokes));
  assert.deepEqual(back.map((s) => [s.ink, s.nib, s.pts.length]), [[2, 1, 1], [12, 1, 40], [0, 3, 3]]);
  back[1].pts.forEach(([x, y], i) => assert.ok(Math.hypot(x - strokes[1].pts[i][0], y - strokes[1].pts[i][1]) < 0.002));
  assert.deepEqual(back[2].pts[2], [0, 1], 'kept on the sheet');
});

test('only strokes are read, from storage or from another player, and a look still fits in one message', () => {
  const good = packDrawing([line(5)]);
  assert.equal(readDrawing(`${good}.<img src=x>.zz.CB.CBab`), good);
  for (const junk of [null, 7, {}, '....', 'x'.repeat(MAX_DRAWING + 1)]) assert.equal(readDrawing(junk), '');
  const full = packDrawing([line(1499)]);
  assert.equal(readDrawing(full), full);
  const rig = newRig();
  rig.style.drawing = full;
  assert.equal(readRig(JSON.parse(JSON.stringify(rig))).style.drawing, full);
  assert.equal(readLook(lookOf(rig)).style.drawing, full);
  assert.ok(JSON.stringify(lookOf(rig)).length < 9000, 'maxHttpBufferSize of server/multiplayer.ts');
});
