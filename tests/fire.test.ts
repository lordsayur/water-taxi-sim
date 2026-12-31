import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collidePillars, collideWalls, createBoat, stepBoat } from '../shared/boat';
import { worldCollision, worldDocks, worldLayouts } from '../shared/city';
import { BUCKET, catches, douse, kindle, stepFire } from '../shared/fire';
import { createGame, stepGame } from '../shared/game';
import { JONG } from '../shared/islands';
import { COURSES, navGrid } from '../shared/race';
import { createTraffic, fireOn, ignite, stepTraffic, type Point } from '../shared/traffic';
import { waterAt } from '../shared/waves';

const [docks, layouts] = [worldDocks(), worldLayouts()];
const { colliders, walls } = worldCollision();
const world = { pillars: colliders, walls };
const grid = navGrid(world);
const water = (x: number, z: number, t: number) => waterAt(x, z, t);

test('only a hard knock starts a fire, and buckets can put it out', () => {
  assert.ok(!catches(4.4, 0) && catches(6, 0.05) && !catches(6, 0.07) && !catches(20, 0.21));
  const f = kindle(createBoat([0, 0, 0]));
  let s = 0;
  for (; s < 60 && stepFire(f, 0.1); s += 0.1) if (Math.round(s * 10) % 5 === 0) douse(f, BUCKET); // two a second
  assert.ok(s < 10, `${s.toFixed(1)} s`);
  const left = kindle(createBoat([0, 0, 0]));
  for (s = 0; stepFire(left, 0.1); s += 0.1);
  assert.ok(s > 140 && s < 200, 'burns out in the end');
});

test('a taxi alight: the fire boat comes, puts it out, and she is mended and back at work', () => {
  const g = createGame(docks, layouts, 0);
  const t = createTraffic(docks, grid, world);
  const me = createBoat([-230, 0, -300]);
  const [x] = t.taxis;
  const dt = 1 / 60;
  let [lit, out, mended] = [0, 0, 0];
  for (let now = 0; now < 420 && !mended; now += dt) {
    stepGame(g, null, docks, layouts, now, dt);
    stepTraffic(t, g, docks, layouts, me, now, dt, now, water);
    if (!lit && now > 20) ignite(t, x.v.body), (lit = now);
    if (lit && !out && !fireOn(t, x.v.body)) out = now;
    if (out && !x.charred) mended = now;
  }
  console.log(`alight ${lit.toFixed(0)} s, out ${out.toFixed(0)} s, mended ${mended.toFixed(0)} s`);
  assert.ok(out && out - lit < 90 && mended, `now ${x.state} at ${x.v.at.map(Math.round)}`);
});

test('the player alight anywhere is reached in time, by a boat that keeps off', () => {
  for (const at of [[-28, 8], [851, -580], [-335, -110], [180, 399], [400, -300], [-289, 60]] as Point[]) {
    const t = createTraffic(docks, grid, world);
    const g = createGame(docks, layouts, 0);
    const me = createBoat([at[0], 0, at[1]]);
    ignite(t, me);
    let [s, close] = [0, Infinity];
    const dt = 1 / 60;
    for (; s < 200 && (fireOn(t, me)?.heat ?? 0) > 0; s += dt) {
      stepTraffic(t, g, docks, layouts, me, s, dt, s, water);
      stepBoat(me, dt, s, { throttle: 0, steer: 0 }, water);
      collidePillars(me, colliders);
      collideWalls(me, walls);
      close = Math.min(close, Math.hypot(t.brigade.v.at[0] - me.pos[0], t.brigade.v.at[1] - me.pos[2]));
    }
    console.log(`from ${at}: ${s.toFixed(0)} s, ${close.toFixed(1)} m off`);
    assert.ok(s < 75 && close > 6, `from ${at}: ${s.toFixed(0)} s, came within ${close.toFixed(1)} m`);
  }
});

test('the royal jong lies clear of every dock, race and boat, and stops a hull', () => {
  const far = (x: number, z: number) => Math.hypot(x - JONG.x, z - JONG.z);
  for (const d of docks) assert.ok(far(d.pos[0], d.pos[2]) > 90, d.name);
  for (const c of COURSES) for (const g of [c.start, ...c.gates]) assert.ok(far(g.x, g.z) > 70, c.name);
  const me = createBoat([JONG.x - 30, 0, JONG.z + 30], Math.atan2(30, -30));
  for (let s = 0; s < 20; s += 1 / 60) stepBoat(me, 1 / 60, s, { throttle: 1, steer: 0 }, water), collideWalls(me, walls);
  assert.ok(far(me.pos[0], me.pos[2]) > JONG.beam / 2);
});
