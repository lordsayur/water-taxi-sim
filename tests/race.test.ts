import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worldCollision } from '../shared/city';
import { collidePillars, collideWalls, createBoat } from '../shared/boat';
import { containBoat } from '../shared/islands';
import { onRamp } from '../shared/ramps';
import { COUNTDOWN, COURSES, GRID, createRace, courseRoute, findPath, gridSlot, navGrid, standings, stepRace } from '../shared/race';
import { ENGINES } from '../shared/rig';
import { createWake, waterAt } from '../shared/waves';

const { colliders, walls } = worldCollision();
const world = { pillars: colliders, walls };
const grid = navGrid(world);

for (const course of COURSES) {
  test(`${course.name}: every leg is open water and the rivals finish it`, () => {
    const stops: [number, number][] = [[course.start.x, course.start.z], ...course.gates.map((g): [number, number] => [g.x, g.z])];
    if (!course.craft) for (let i = 1; i < stops.length; i++) assert.ok(findPath(grid, stops[i - 1], stops[i]), `no way from ${stops[i - 1]} to ${stops[i]}`);
    const route = courseRoute(course, grid);
    if (course.craft) for (const [x, z] of route) {
      const b = createBoat([x, 0, z], 0);
      collidePillars(b, colliders);
      collideWalls(b, walls);
      containBoat(b);
      assert.ok(onRamp(x, z, 1) || (b.pos[0] === x && b.pos[2] === z), `something in the way at ${x}, ${z}`);
    }
    let len = 0;
    for (let i = 1; i < route.length; i++) len += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);

    const slot = gridSlot(course, 0);
    const race = createRace(course, createBoat([slot.x, 0, slot.z], slot.yaw), 'me', grid);
    const wake = createWake();
    const limit = len / 3 + 30;
    for (let t = 0; t < COUNTDOWN + limit && race.racers.slice(1).some((r) => r.finished === null); t += 1 / 120) stepRace(race, 1 / 120, t, () => (x, z, s) => waterAt(x, z, s, wake, 1), world);
    const times = race.racers.slice(1).map((r) => `${r.name} ${r.finished?.toFixed(1) ?? `stuck at gate ${r.gate} (${r.boat.pos.map((n) => n.toFixed(0))})`}`);
    console.log(`${course.name}: ${len.toFixed(0)} m, ${times.join(', ')}`);
    assert.ok(race.racers.slice(1).every((r) => r.finished !== null), times.join(', '));
    assert.equal(standings(race).at(-1)!.name, 'me', 'the one who never left is last');
  });
}

test('rivals with the biggest engine still get through the canals', () => {
  for (const course of COURSES) {
    const slot = gridSlot(course, 0);
    const race = createRace(course, createBoat([slot.x, 0, slot.z], slot.yaw), 'me', grid, ENGINES.outboard150.power);
    const wake = createWake();
    for (let t = 0; t < 330 && race.racers.slice(1).some((r) => r.finished === null); t += 1 / 120) stepRace(race, 1 / 120, t, () => (x, z, s) => waterAt(x, z, s, wake, 1), world);
    const times = race.racers.slice(1).map((r) => r.finished?.toFixed(0) ?? `stuck at gate ${r.gate} (${r.boat.pos.map((n) => n.toFixed(0))})`);
    console.log(`${course.name}, 150 hp: ${times.join(', ')}`);
    assert.ok(race.racers.slice(1).every((r) => r.finished !== null), times.join());
  }
});

test('a full room fits on every grid', () => {
  for (const course of COURSES) for (let i = 0; i < GRID; i++) {
    const s = gridSlot(course, i);
    const b = createBoat([s.x, 0, s.z], s.yaw);
    collidePillars(b, colliders);
    collideWalls(b, walls);
    containBoat(b);
    assert.ok(Math.hypot(b.pos[0] - s.x, b.pos[2] - s.z) < 0.01, `${course.name}, place ${i} is not clear`);
  }
});

test('nobody moves off before the signal', () => {
  const slot = gridSlot(COURSES[0], 0);
  const race = createRace(COURSES[0], createBoat([slot.x, 0, slot.z], slot.yaw), 'me', grid);
  const from = race.racers.map((r) => [...r.boat.pos]);
  for (let t = 0; t < COUNTDOWN - 0.1; t += 1 / 120) stepRace(race, 1 / 120, 0, () => () => ({ height: 0, nx: 0, ny: 1, nz: 0 }), world);
  race.racers.forEach((r, i) => assert.ok(Math.hypot(r.boat.pos[0] - from[i][0], r.boat.pos[2] - from[i][2]) < 1));
});
