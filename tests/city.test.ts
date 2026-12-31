import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITY_DOCKS, worldCollision, worldDocks, worldLayouts } from '../shared/city';
import { collidePillars, collideWalls, createBoat, stepBoat } from '../shared/boat';
import { backwash, dockedAt, touchOf } from '../shared/docks';
import { NIGHT, createGame, isNight, quoteFor, stepGame } from '../shared/game';
import { HULLS } from '../shared/rig';
import { CANAL, KEDAYAN, QUAY, containBoat, onRiver } from '../shared/islands';
import { createWake, waterAt } from '../shared/waves';

const docks = worldDocks();
const { colliders, walls } = worldCollision();

test('a boat lands at every city jetty and stays while her engine holds her', () => {
  for (const d of CITY_DOCKS) {
    const i = docks.indexOf(d) >= 0 ? docks.indexOf(d) : docks.findIndex((x) => x.name === d.name);
    const [ox, oz] = [Math.sin(d.yaw), Math.cos(d.yaw)];
    const boat = createBoat([d.pos[0] + ox * 9, 0, d.pos[2] + oz * 9], d.yaw + Math.PI);
    boat.vel = [-ox * 0.8, 0, -oz * 0.8];
    const wake = createWake();
    let held: number | null = null;
    for (let k = 0; k < 30 * 120; k++) {
      stepBoat(boat, 1 / 120, k / 120, { throttle: 0.35, steer: 0 }, (x, z, t) => waterAt(x, z, t, wake, 1));
      collidePillars(boat, colliders);
      collideWalls(boat, walls);
      containBoat(boat);
      backwash(boat, docks, 1 / 120);
      held = dockedAt(boat, docks, held);
    }
    assert.equal(held, i, `${d.name}: ${JSON.stringify(touchOf(boat, d))}`);
  }
});

test('at Yayasan any boat lands anywhere along the river steps, and nowhere past their ends', () => {
  const d = CITY_DOCKS[0];
  const i = docks.findIndex((x) => x.name === d.name);
  for (const [side, hull, lands] of [[-14, 'plank', true], [9, 'tourist', true], [15, 'regatta', true], [d.half! + 3.5, 'plank', false]] as const) {
    const { shape } = HULLS[hull];
    const boat = createBoat([d.pos[0] + 5.5 + 4 * shape.length, 0, d.pos[2] - side], -Math.PI / 2, shape);
    boat.vel = [-1.3, 0, 0];
    const wake = createWake();
    for (let k = 0; k < 25 * 120; k++) {
      stepBoat(boat, 1 / 120, k / 120, { throttle: 0.35, steer: 0 }, (x, z, t) => waterAt(x, z, t, wake, 1));
      collideWalls(boat, walls);
      containBoat(boat);
      backwash(boat, docks, 1 / 120);
    }
    assert.equal(dockedAt(boat, docks) === i, lands, `${hull} ${side} m along: ${JSON.stringify(touchOf(boat, d))}`);
    if (lands) assert.ok(Math.abs(boat.pos[2] - d.pos[2] + side) < 2.5, `${hull} was dragged along the steps`);
  }
});

test('at night fewer people travel, and each pays more', () => {
  assert.deepEqual([0, 5, 6, 12, 18.9, 19, 23].map(isNight), [true, true, false, false, false, true, true]);
  const layouts = worldLayouts();
  const trade = (night: boolean) => {
    const g = createGame(docks, layouts, 0);
    g.night = night;
    let came = 0;
    const seen = new Set<number>();
    let fare = 0;
    for (let now = 0; now < 1200; now += 0.25) {
      stepGame(g, null, docks, layouts, now, 0.25);
      for (const c of g.waiting) if (!seen.has(c.id) && c.tour === undefined) {
        seen.add(c.id);
        came++;
        fare += quoteFor(c, docks) / quoteFor({ ...c, night: false }, docks);
      }
    }
    return { came, pay: fare / came };
  };
  // Those already on their way when the game begins are few beside twenty minutes of trade.
  const [day, night] = [trade(false), trade(true)];
  assert.ok(night.came < day.came * 0.7, `${night.came} by night, ${day.came} by day`);
  assert.equal(day.pay, 1);
  assert.ok(night.pay > (1 + NIGHT.pay) / 2 && night.pay <= NIGHT.pay + 0.02, `paying ${night.pay}`);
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
  const top = run(-275, 252);
  assert.ok(top < KEDAYAN.x1 + 10 && top > KEDAYAN.x1, `sailed the Kedayan to ${top.toFixed(0)}`);
  const end = run(-280, -108);
  assert.ok(end < CANAL.x1 + 10 && end > CANAL.x1, `sailed the canal to ${end.toFixed(0)}`);
});

test('off the eco corridor a boat reaches the Kedayan, and past it the bank holds her', () => {
  const boat = createBoat([-280, 0, 240], 0);
  let jump = 0;
  for (let k = 0; k < 30 * 120; k++) {
    const [x, , z] = boat.pos;
    stepBoat(boat, 1 / 120, 0, { throttle: 1, steer: 0 }, () => ({ height: 0, nx: 0, ny: 1, nz: 0 }));
    collideWalls(boat, walls);
    containBoat(boat);
    jump = Math.max(jump, Math.hypot(boat.pos[0] - x, boat.pos[2] - z));
  }
  assert.ok(boat.pos[2] > 260 && onRiver(boat.pos[0], boat.pos[2]), `held at ${boat.pos[2].toFixed(0)}`);
  assert.ok(jump < 0.5, `thrown ${jump.toFixed(1)} m in one step`);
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
