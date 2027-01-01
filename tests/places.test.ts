import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worldCollision, worldDocks, worldLayouts } from '../shared/city';
import { berthPoint } from '../shared/docks';
import { createGame, quoteFor, stepGame, villageWalk, type Customer } from '../shared/game';
import { alongside, SERVICES } from '../shared/harbour';
import { KINDS, PLACES, PLANS, fromPlace, placeBlocked } from '../shared/places';
import { COURSES, findPath, navGrid } from '../shared/race';
import { shoreAt } from '../shared/shore';
import { townGround } from '../shared/town';
import { TOURS } from '../shared/tours';

const [docks, layouts] = [worldDocks(), worldLayouts()];
const { colliders, walls, stairs } = worldCollision();

test('every place has stairs, and its guests walk to them without wetting their feet or meeting a wall', () => {
  assert.equal(docks.length, layouts.length);
  assert.equal(docks.length, stairs.length);
  PLACES.forEach((p, i) => {
    const at = layouts.findIndex((l) => l.place?.i === i);
    assert.ok(at >= 0, `${p.name} has no way to its stairs`);
    assert.equal(docks[at].name, p.stairs ?? p.name);
    for (let b = layouts[at].place!.first; b < layouts[at].buildings.length; b++) {
      const way = villageWalk(layouts[at], b, true);
      for (let k = 1; k < way.length; k++) {
        const n = Math.ceil(Math.hypot(way[k][0] - way[k - 1][0], way[k][1] - way[k - 1][1]) / 0.25);
        for (let s = 0; s < n; s++) {
          const [x, z] = [way[k - 1][0] + ((way[k][0] - way[k - 1][0]) * s) / n, way[k - 1][1] + ((way[k][1] - way[k - 1][1]) * s) / n];
          // Beyond their own floor they keep to the village's walkways, up to its rails.
          const dry = k < PLANS[p.kind].ways[0].length ? townGround(x, z) !== null : [0, 1, 2, 3, 4, 5, 6, 7].some((a) => townGround(x + Math.cos(a * 0.785) * 0.8, z + Math.sin(a * 0.785) * 0.8) !== null);
          assert.ok(dry, `${p.name}: over the water at ${x.toFixed(1)}, ${z.toFixed(1)}`);
          if (k > 1 && p.kind !== 'resort') assert.ok(!placeBlocked(x, z, 0.1), `${p.name}: through a wall`);
        }
      }
    }
  });
});

test('they stand in open water, out of the way of boats, races and tours', () => {
  const grid = navGrid({ pillars: colliders, walls });
  PLACES.forEach((p, i) => {
    for (const [x0, x1, z0, z1] of PLANS[p.kind].decks) for (const u of [x0, x1]) for (const v of [z0, z1]) assert.ok(shoreAt(...fromPlace(p, u, v)) > -2, `${p.name} is ashore`);
    const off = (x: number, z: number) => Math.min(...PLANS[p.kind].decks.map(([x0, x1, z0, z1]) => Math.hypot(...((q) => [fromPlace(p, ...q)[0] - x, fromPlace(p, ...q)[1] - z])([(x0 + x1) / 2, (z0 + z1) / 2] as [number, number])) - Math.hypot(x1 - x0, z1 - z0) / 2));
    for (const c of COURSES) for (const g of c.gates) assert.ok(off(g.x, g.z) > 12, `${p.name} by a gate of ${c.name}`);
    for (const t of TOURS) for (const s of t.stops) assert.ok(off(s.x, s.z) > 5, `${p.name} at ${s.name}`);
    for (const s of SERVICES) assert.ok(off(...alongside(s)) > 8, `${p.name} by ${s.name}`);
    const at = berthPoint(docks[layouts.findIndex((l) => l.place?.i === i)]);
    assert.ok(findPath(grid, [-250, 40], [at[0], at[2]])?.length, `no way by boat to ${p.name}`);
  });
});

test('visitors ask for them, pay more to get there, and want to go back to the city', () => {
  const g = createGame(docks, layouts, 0);
  const seen = new Map<number, Customer>();
  for (let now = 0; now < 2400; now += 0.5) {
    stepGame(g, null, docks, layouts, now, 0.5);
    for (const c of [...g.moving, ...g.waiting]) seen.set(c.id, { ...c });
  }
  const going = [...seen.values()].filter((c) => c.place !== undefined);
  for (const [i, p] of PLACES.entries()) assert.ok(going.some((c) => c.place === i), `nobody goes to ${p.name}`);
  for (const c of going) {
    assert.ok(c.tourist && docks[c.from].land && layouts[c.to].place?.i === c.place && c.destBuilding >= layouts[c.to].place!.first);
    const plain = quoteFor({ ...c, place: undefined }, docks);
    assert.ok(Math.abs(quoteFor(c, docks) - plain * KINDS[PLACES[c.place!].kind].pay) <= 20);
  }
  const back = [...seen.values()].filter((c) => c.tourist && !docks[c.from].land);
  assert.ok(back.length > 10 && back.every((c) => docks[c.to].land && layouts[c.from].place));
});
