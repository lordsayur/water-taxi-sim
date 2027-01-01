import { test } from 'node:test';
import assert from 'node:assert/strict';
import releases from '../client/releases.json' with { type: 'json' };
import { askMama } from '../client/mama';
import { loadNotices } from '../client/news';
import { BILLBOARDS, BOARD, ISLANDS, boardPosts } from '../shared/islands';
import { worldCollision, worldDocks } from '../shared/city';
import { COURSES } from '../shared/race';
import { HOME_GATE } from '../shared/home';

test('releases are in order, and each is a message of its own', async () => {
  const number = (v: string) => v.split('.').map(Number).reduce((a, n) => a * 1000 + n, 0);
  for (const [i, r] of releases.entries()) {
    assert.match(r.version, /^\d+\.\d+\.\d+$/);
    assert.match(r.date, /^\d{4}-\d\d-\d\d$/);
    assert.ok(r.title && r.notes.length);
    if (i) assert.ok(number(releases[i - 1].version) > number(r.version), 'newest first');
  }
  const notices = await loadNotices();
  assert.equal(new Set(notices.map((n) => n.id)).size, notices.length);
});

test('billboards stand clear of docks, races, islands and everything built', () => {
  const { colliders } = worldCollision();
  for (const b of BILLBOARDS) {
    const posts = boardPosts(b);
    const off = (x: number, z: number) => Math.hypot(x - b.x, z - b.z);
    for (const c of colliders) if (!posts.some((p) => p.x === c.x && p.z === c.z)) assert.ok(off(c.x, c.z) > c.r + BOARD.width / 2 + (b.land ? 0 : 8), `board at ${b.x}, ${b.z} is by ${c.x.toFixed(0)}, ${c.z.toFixed(0)}`);
    for (const i of ISLANDS) assert.ok(off(i.x, i.z) > i.r + 14);
    for (const d of worldDocks()) assert.ok(off(d.pos[0], d.pos[2]) > 25, d.name);
    for (const c of COURSES) for (const g of [c.start, ...c.gates]) assert.ok(off(g.x, g.z) > 28, c.name);
    assert.ok(off(HOME_GATE.x, HOME_GATE.z) > 40);
  }
});

test('mama gives what is asked for, up to ten dollars', () => {
  const sen = (text: string) => askMama(text).sen;
  assert.deepEqual(askMama('ma mintaku 10'), { reply: 'ok lai', sen: 1000 });
  assert.deepEqual(askMama('ma mintaku 100'), { reply: 'im broke, i can only give 10bnd', sen: 1000 });
  assert.deepEqual([sen('MINTA duit 1,500 ma'), sen('5.75 minta ma'), sen('minta 0'), sen('minta duit'), sen('ma 100')], [1000, 575, 0, 0, 0]);
  assert.deepEqual([sen('10'), sen('B$ 5'), sen('bagi duit 2 ma')], [1000, 500, 200], 'and a bare number answers her question');
  const said = Array.from({ length: 12 }, (_, i) => askMama('ma', i).reply);
  assert.ok(said.every((r, i) => r !== said[i - 1]), 'never the same twice running');
  assert.equal(askMama('sudah kali').reply, askMama('sudah', 5).reply);
  assert.equal(sen(`minta ${'9'.repeat(100)}`), 1000);
});
