import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeFlag, stepFlag, type Flag } from '../shared/flag';

const [M, N, LONG, DEEP] = [14, 8, 1.5, 1];
/** Flying along +x from a pole at the origin, a little out of true. */
const cloth = () => makeFlag(M, N, Array.from({ length: (M + 1) * (N + 1) }, (_, k) => {
  const [i, j] = [Math.floor(k / (N + 1)), k % (N + 1)];
  return [(i / M) * LONG, 3 - (j / N) * DEEP, 0.02 * Math.sin(i)];
}).flat());
const hoist = (x = 0) => Array.from({ length: N + 1 }, (_, j) => [x, 3 - (j / N) * DEEP, 0]).flat();
const fly = (f: Flag, wind: number, seconds: number, each?: (t: number) => void, sail = 0) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    stepFlag(f, hoist(sail * t), [wind, 0, 0], 1 / 60);
    each?.(t);
  }
};
const end = (f: Flag, j = 0) => Array.from(f.pos.slice((M * (N + 1) + j) * 3, (M * (N + 1) + j) * 3 + 3));

test('a flag hangs down in still air and flies out in a wind', () => {
  const [calm, storm] = [cloth(), cloth()];
  fly(calm, 0, 8);
  fly(storm, 14, 8);
  assert.ok(end(calm)[1] < 2.2 && Math.abs(end(calm)[0]) < 0.6, `hangs: ${end(calm)}`);
  assert.ok(end(storm)[0] > LONG * 0.75, `flies: ${end(storm)}`);
});

test('it waves, and goes on waving', () => {
  const f = cloth();
  fly(f, 9, 10);
  const seen: number[] = [];
  fly(f, 9, 6, () => seen.push(end(f, 4)[2]));
  const turns = seen.filter((z, i) => i > 1 && (z - seen[i - 1]) * (seen[i - 1] - seen[i - 2]) < 0).length;
  assert.ok(Math.max(...seen) - Math.min(...seen) > 0.1, 'from side to side');
  assert.ok(turns > 12, `${turns} turns in 6 s`);
});

test('nothing stretches or flies apart, in a storm on a fast boat or after a jolt', () => {
  const f = cloth();
  const check = () => {
    for (let k = f.weave; k < f.long.length; k++) {
      const [a, b] = [f.ends[k * 2], f.ends[k * 2 + 1]];
      const d = Math.hypot(f.pos[a] - f.pos[b], f.pos[a + 1] - f.pos[b + 1], f.pos[a + 2] - f.pos[b + 2]);
      assert.ok(d < f.long[k] * 1.25, `${d} for ${f.long[k]}`);
    }
  };
  fly(f, 14, 5, check, -20);
  assert.ok(end(f)[0] - f.pos[0] > LONG * 0.8, 'streams astern');
  fly(f, 0, 5, undefined);
  assert.ok(f.pos.every(Number.isFinite));
});

test('eight flags cost a small part of a frame', () => {
  const all = Array.from({ length: 8 }, cloth);
  for (const f of all) fly(f, 9, 2); // warm
  const t0 = performance.now();
  for (const f of all) fly(f, 9, 5);
  const each = (performance.now() - t0) / 300;
  console.log(`# flags: ${each.toFixed(2)} ms a frame for 8`);
  assert.ok(each < 4, `${each} ms`);
});
