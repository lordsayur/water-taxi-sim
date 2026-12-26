import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITY_DOCKS, worldCollision, worldDocks, worldLayouts } from '../shared/city';
import { collidePillars, collideWalls, createBoat, stepBoat } from '../shared/boat';
import { approach, dockedAt, holdStair } from '../shared/docks';
import { createGame, stepGame } from '../shared/game';
import { CANAL, QUAY, containBoat } from '../shared/islands';
import { createWake, waterAt } from '../shared/waves';

const docks = worldDocks();
const { colliders, walls } = worldCollision();

test('a boat lands at every city jetty and stays', () => {
  for (const d of CITY_DOCKS) {
    const i = docks.indexOf(d) >= 0 ? docks.indexOf(d) : docks.findIndex((x) => x.name === d.name);
    const [ox, oz] = [Math.sin(d.yaw), Math.cos(d.yaw)];
    const boat = createBoat([d.pos[0] + ox * 9, 0, d.pos[2] + oz * 9], d.yaw + Math.PI);
    boat.vel = [-ox * 1.4, 0, -oz * 1.4];
    const wake = createWake();
    let held: number | null = null;
    for (let k = 0; k < 30 * 120; k++) {
      stepBoat(boat, 1 / 120, k / 120, { throttle: 0, steer: 0 }, (x, z, t) => waterAt(x, z, t, wake, 1));
      collidePillars(boat, colliders);
      collideWalls(boat, walls);
      containBoat(boat);
      holdStair(boat, docks, 0, 1 / 120);
      held = dockedAt(boat, docks, held);
    }
    assert.equal(held, i, `${d.name}: ${JSON.stringify(approach(boat, d))}`);
  }
});

test('the river wall stops a boat, and the canal lets one up to its end', () => {
  const run = (x: number, z: number) => {
    const boat = createBoat([x, 0, z], -Math.PI / 2);
    for (let k = 0; k < 40 * 120; k++) {
      stepBoat(boat, 1 / 120, 0, { throttle: 1, steer: 0 }, () => ({ height: 0, nx: 0, ny: 1, nz: 0 }));
      collideWalls(boat, walls);
      containBoat(boat);
    }
    return boat.pos[0];
  };
  assert.ok(run(-270, 60) > QUAY.x, 'held off the land');
  const end = run(-280, -108);
  assert.ok(end < CANAL.x1 + 10 && end > CANAL.x1, `sailed the canal to ${end.toFixed(0)}`);
});

test('most trips cross between land and the water villages', () => {
  const layouts = worldLayouts();
  const g = createGame(docks, layouts, 0);
  let [all, across] = [0, 0];
  for (let t = 0; t < 4000; t += 0.5) {
    const known = g.nextId;
    stepGame(g, null, docks, layouts, t, 0.5);
    for (const c of g.moving) if (c.id >= known) {
      all++;
      if (!!docks[c.from].land !== !!docks[c.to].land) across++;
    }
  }
  assert.ok(all > 300 && across / all > 0.8, `${across} of ${all}`);
});
