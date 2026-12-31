import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, CATCHES, CATCH_KEYS, areaAt, bite, cast, enter, newHoard, readHoard, stepLine, strike, worth, type Area, type CatchKey, type CatchKind, type Line, type LineEvent } from '../shared/fishing';
import { CABINET, FURNITURE, niche, restAt, toWorld, wet } from '../shared/home';
import { ISLANDS, JONG_BATU, RIPAS } from '../shared/islands';
import { worldDocks } from '../shared/city';
import { readRig } from '../shared/rig';

/** Dice that always fall the same way. */
const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
/** Fish one of these to the end, holding the rod as `hand` says. */
function fight(k: CatchKey, hand: (l: Line) => { lean: number; reel: boolean }, seed: number, rod = 1): { end: LineEvent; t: number } {
  const random = dice(seed);
  const l = cast(18, { k, cm: CATCHES[k].cm }, rod, random);
  for (let t = 0; t < 200; t += 1 / 60) {
    if (l.phase === 'bite') strike(l);
    const e = stepLine(l, hand(l), 1 / 60, random);
    if (e && ['landed', 'snapped', 'slipped', 'missed'].includes(e)) return { end: e, t };
  }
  assert.fail(`${k} never ends`);
}
const wins = (k: CatchKey, hand: Parameters<typeof fight>[1], rod = 1) => Array.from({ length: 20 }, (_, i) => fight(k, hand, i + 1, rod)).filter((r) => r.end === 'landed').length;
/** Leans against the run and lets go when the line is tight. */
const good = (l: Line) => ({ lean: -l.runs, reel: l.tension < 0.8 });
const winch = () => ({ lean: 0, reel: true });

test('a patient hand lands anything, a winch only the small fry and the junk', () => {
  for (const k of CATCH_KEYS) assert.ok(wins(k, good) >= 18, `${k}: ${wins(k, good)}/20`);
  for (const k of ['tilapia', 'belanak', 'tyre', 'meriam'] as const) assert.equal(wins(k, winch), 20, k);
  for (const k of ['siakap', 'kerapu', 'alu'] as const) assert.ok(wins(k, winch) <= 4, `${k}: ${wins(k, winch)}/20`);
  assert.ok(wins('ungah', winch, 1.3) > wins('ungah', winch), 'a stronger rod helps');
  assert.equal(wins('siakap', () => ({ lean: 0, reel: false })), 0, 'left alone it gets off');
});

test('a fight is over in good time', () => {
  for (const k of CATCH_KEYS) {
    const { t } = fight(k, good, 5);
    assert.ok(t > 6 && t < 75, `${k} took ${t.toFixed(0)} s`);
  }
});

test('striking too late, or before the bite, catches nothing', () => {
  const l = cast(10, { k: 'duri', cm: 30 }, 1, dice(3));
  assert.equal(strike(l), false);
  const seen: LineEvent[] = [];
  for (let i = 0; i < 60 * 20 && !seen.includes('missed'); i++) {
    const e = stepLine(l, { lean: 0, reel: false }, 1 / 60, dice(3));
    if (e) seen.push(e);
  }
  assert.deepEqual(seen, ['plop', 'nibble', 'nibble', 'bite', 'missed']);
});

test('each place has its own fish, and now and then something old', () => {
  const river = worldDocks();
  assert.equal(areaAt(river[0].pos[0], river[0].pos[2]), 'village');
  const tamu = river.find((d) => d.name === 'Tamu Kianggeh')!;
  assert.equal(areaAt(tamu.pos[0], tamu.pos[2] + 6), 'city');
  assert.equal(areaAt(JONG_BATU.x + 20, JONG_BATU.z), 'rock');
  assert.equal(areaAt(RIPAS.x, RIPAS.pylonZ + 40), 'bridge');
  assert.equal(areaAt(ISLANDS[1].x + 30, ISLANDS[1].z), 'islets');
  assert.equal(areaAt(480, -385), 'deep');
  const random = dice(9);
  const share = (Object.keys(AREAS) as Area[]).map((a) => {
    const got = Array.from({ length: 4000 }, () => bite(a, random));
    const of = (sort: string) => got.filter(({ k }) => CATCHES[k].sort === sort).length / got.length;
    for (const { k } of got) assert.ok((CATCHES[k] as CatchKind).where[a], `${k} does not live in ${a}`);
    assert.ok(of('fish') > 0.55 && of('junk') > 0.08 && of('antique') > 0.015 && of('antique') < 0.15, a);
    return [...new Set(got.map(({ k }) => k))].filter((k) => CATCHES[k].sort === 'fish').sort().join();
  });
  assert.equal(new Set(share).size, share.length);
  for (const k of CATCH_KEYS) assert.ok(CATCHES[k].sort === 'fruit' || Object.keys(CATCHES[k].where).length, k);
});

test('a bigger fish is worth more, and an antique more than a fish', () => {
  assert.ok(worth({ k: 'siakap', cm: 100 }) > worth({ k: 'siakap', cm: 60 }));
  assert.equal(worth({ k: 'gong', cm: 42 }), CATCHES.gong.price);
});

test('the hoard survives whatever is pasted into it', () => {
  for (const raw of [null, 7, 'x', [], { basket: 'x', cabinet: [null, { k: '__proto__' }], placed: [{ k: 'gong' }], book: { constructor: { n: 3 }, gong: null } }]) assert.deepEqual(readHoard(raw), newHoard());
  const h = newHoard();
  h.basket = Array.from({ length: 40 }, () => ({ k: 'tin' as const, cm: 11 }));
  h.placed = [{ k: 'gong', cm: 9e9, u: 1, v: 2, yaw: NaN }];
  assert.equal(enter(h, { k: 'duri', cm: 30 }), 'first');
  assert.equal(enter(h, { k: 'duri', cm: 40 }), 'longest');
  assert.equal(enter(h, { k: 'duri', cm: 20 }), '');
  const back = readRig(JSON.parse(JSON.stringify({ hoard: h }))).hoard;
  assert.equal(back.basket.length, 24);
  assert.ok(back.placed[0].cm < 100 && back.placed[0].yaw === 0);
  assert.deepEqual(back.book.duri, { n: 3, best: 40 });
});

test('there is somewhere to put things down at home, and water to fish in', () => {
  const { table, bed } = FURNITURE;
  assert.ok(restAt(table.u, table.v)! > restAt(0, 9)!, 'on the table');
  assert.equal(restAt(bed.u, bed.v), null);
  assert.equal(restAt(0, 60), null, 'not on the river');
  for (let i = 0; i < CABINET.rows * CABINET.cols; i++) assert.ok(Math.abs(niche(i).v - FURNITURE.cabinet.v) < FURNITURE.cabinet.d / 2);
  assert.equal(wet(...toWorld(0, 30)), false, 'the jetty is dry');
  assert.equal(wet(...toWorld(10, 30)), true);
  assert.equal(wet(-365, -110), true, 'the Kianggeh');
  assert.equal(wet(-365, -150), false, 'the Tamu');
});
