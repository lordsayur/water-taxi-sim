import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_DRAWING, MAX_FILLS, MAX_PICTURE, SOLID, TOOLS, packDrawing, packPicture, readDrawing, readPicture, strokesOf, type Stroke } from '../shared/drawing';
import { MARKS, PROPS, newRig, lookOf, readLook, readRig } from '../shared/rig';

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
  // With the biggest picture beside it.
  rig.style.drawing += `.AgAAA___${'A'.repeat(MAX_PICTURE)}`;
  Object.assign(rig.style, { props: Object.keys(PROPS), marks: Object.keys(MARKS) });
  assert.ok(JSON.stringify(lookOf(rig)).length < 15000, 'maxHttpBufferSize of server/multiplayer.ts, and the 16 kB of PeerJS');
});

test('every shape, open or filled in, is saved and read, and colour is poured only so often', () => {
  const pts: Stroke['pts'] = [[0, 0], [1, 1]];
  const all: Stroke[] = TOOLS.filter((t) => t !== 'pen' && t !== 'fill' && t !== 'picture').flatMap((tool) => [{ ink: 3, nib: 2, pts, tool }, ...(SOLID.includes(tool) ? [{ ink: 4, nib: 3, pts, tool, solid: true }] : [])]);
  assert.equal(all.length, 11);
  assert.deepEqual(strokesOf(packDrawing(all)), all);
  const pour: Stroke = { ink: 5, nib: 0, pts: [[1, 0]], tool: 'fill' };
  assert.deepEqual(strokesOf(packDrawing([pour])), [pour]);
  assert.equal(strokesOf(packDrawing(Array(99).fill(pour))).length, MAX_FILLS);
  assert.deepEqual(strokesOf('CI' + 'AAA'.repeat(3)), [], 'a box has two corners');
});

test('a picture comes back in much the same colours, holes and all, and a broken one not at all', () => {
  const [w, h] = [90, 60];
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (Math.hypot(x - 45, y - 30) > 25) continue; // clear round the edge
    rgba.set(x < 45 ? [200, 30, 40, 255] : [20, 90 + y, 200, 255], i);
  }
  const text = packPicture({ w, h, rgba });
  assert.ok(text.length < 2000, `${text.length} characters`);
  const back = readPicture(text)!;
  assert.deepEqual([back.w, back.h], [w, h]);
  for (let i = 0; i < rgba.length; i += 4) {
    assert.equal(back.rgba[i + 3], rgba[i + 3]);
    if (rgba[i + 3]) assert.ok(Math.abs(back.rgba[i] - rgba[i]) + Math.abs(back.rgba[i + 1] - rgba[i + 1]) + Math.abs(back.rgba[i + 2] - rgba[i + 2]) < 24);
  }
  for (const bad of ['', text.slice(0, -1), `${text}A`, `__${text.slice(2)}`, `${text.slice(0, 46)}_${text.slice(47)}`]) assert.equal(readPicture(bad), null);
  const put: Stroke = { ink: 0, nib: 0, tool: 'picture', picture: text, pts: [[0, 0], [1, 1]] };
  assert.equal(readDrawing(packDrawing([put, line(4)])), packDrawing([put, line(4)]));
  assert.equal(strokesOf(packDrawing([put, put])).length, 1, 'one to a sheet');
});
