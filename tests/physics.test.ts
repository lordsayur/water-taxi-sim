import { test } from 'node:test';
import assert from 'node:assert/strict';
import { G, LIGHT_WAVES, WAVES, gerstner, setSea, prepareWaves, waterAt, createWake, emitWake, wakeAt } from '../shared/waves';
import { createBody, PLANK, stepBody, stepBoat, createBoat, pushAside, floaterSpec, horizontalSpeed, rotate } from '../shared/boat';
import { flatWater, shipLie } from '../shared/waves';
import { JONG } from '../shared/islands';
import { SHIP } from '../shared/traffic';
import { DEBRIS_TYPES } from '../shared/debris';

const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b} (eps ${eps})`);

test('gerstner dy matches hand-written sum', () => {
  const t = 1.3;
  const x = 2.7;
  const z = -1.4;
  const prepared = prepareWaves(WAVES);
  let sum = 0;
  for (const w of prepared) {
    const f = w.k * (w.dx * x + w.dz * z - w.c * t);
    sum += w.a * Math.sin(f);
  }
  near(gerstner(x, z, t).dy, sum, 1e-12);
  assert.ok(Number.isFinite(gerstner(x, z, t).dy));
});

test('inversion round-trip recovers displaced height', () => {
  const t = 0.9;
  const x = 3.1;
  const z = 5.2;
  const w = gerstner(x, z, t);
  const s = waterAt(x + w.dx, z + w.dz, t);
  near(s.height, w.dy, 1e-3);
});

test('flat water body above gains downward velocity, below gains upward', () => {
  const spec = PLANK.spec;
  const up = createBody([0, -2, 0]);
  stepBody(spec, up, 1 / 120, 0, flatWater);
  assert.ok(up.vel[1] > 0);
  const down = createBody([0, 5, 0]);
  stepBody(spec, down, 1 / 120, 0, flatWater);
  assert.ok(down.vel[1] < 0);
});

test('boat settles upright on flat water', () => {
  const boat = createBoat([0, 0.5, 0]);
  for (let i = 0; i < 15 * 120; i++) stepBody(PLANK.spec, boat, 1 / 120, i / 120, flatWater);
  assert.ok(Math.abs(boat.vel[1]) < 0.05, `vel.y ${boat.vel[1]}`);
  assert.ok(boat.q[3] > 0.999, `q.w ${boat.q[3]}`);
});

test('boat reaches speed and stays afloat on real waves', () => {
  const wake = createWake();
  const boat = createBoat([0, 0, 0]);
  const water = (x: number, z: number, t: number) => waterAt(x, z, t, wake, 1);
  for (let i = 0; i < 20 * 120; i++) {
    const t = i / 120;
    stepBoat(boat, 1 / 120, t, { throttle: 1, steer: 0.3 }, water);
    if (i % 12 === 0) emitWake(wake, boat.pos[0], boat.pos[2], horizontalSpeed(boat), t);
  }
  assert.ok(boat.pos[1] > -0.8 && boat.pos[1] < 0.8, `y ${boat.pos[1]}`);
  assert.ok(horizontalSpeed(boat) > 4, `speed ${horizontalSpeed(boat)}`);
});

test('boat keeps speed through a long full-steer turn', () => {
  const wake = createWake();
  const boat = createBoat([0, 0, 0]);
  const water = (x: number, z: number, t: number) => waterAt(x, z, t, wake, 1);
  for (let i = 0; i < 30 * 120; i++) {
    const t = i / 120;
    stepBoat(boat, 1 / 120, t, { throttle: 1, steer: 1 }, water);
    if (i % 12 === 0) emitWake(wake, boat.pos[0], boat.pos[2], horizontalSpeed(boat), t);
  }
  assert.ok(boat.pos[1] > -0.8 && boat.pos[1] < 0.8, `y ${boat.pos[1]}`);
  assert.ok(rotate(boat.q, [0, 1, 0])[1] > 0.9, 'boat stayed upright');
  assert.ok(horizontalSpeed(boat) > 4, `speed ${horizontalSpeed(boat)}`);
});

test('empty wake is flat', () => {
  const wake = createWake();
  const s = wakeAt(wake, 1, 2, 3);
  assert.equal(s.h, 0);
  assert.equal(s.gx, 0);
  assert.equal(s.gz, 0);
});

test('wake emission is rate-limited and wraps', () => {
  const wake = createWake();
  assert.equal(emitWake(wake, 0, 0, 5, 0), true);
  assert.equal(emitWake(wake, 0, 0, 5, 0.05), false);
  assert.equal(emitWake(wake, 0, 0, 5, 0.1), true);
  for (let i = 0; i < wake.count + 3; i++) emitWake(wake, i, 0, 5, 0.1 * (i + 2));
  assert.ok(wake.index >= 0 && wake.index < wake.count);
});

test('boats sharing a wake buffer each keep their own emit rate', () => {
  const wake = createWake();
  assert.equal(emitWake(wake, 0, 0, 5, 0, 0), true);
  // A second boat emits in the same tick; the first boat must not block it.
  assert.equal(emitWake(wake, 1, 0, 5, 0, 1), true);
  assert.equal(emitWake(wake, 0, 0, 5, 0.05, 0), false, 'first boat still rate-limited');
  assert.equal(emitWake(wake, 1, 0, 5, 0.05, 1), false, 'second boat still rate-limited');
});

test('a wake still shows about five seconds behind the boat', () => {
  const wake = createWake();
  emitWake(wake, 0, 0, 8, 0);
  // A point behind the source, sampled 5 s later, still ripples: the trail is
  // long. With the old 2.5 s decay this amplitude would be ~0.37x smaller.
  // Sample a quarter wavelength off the ring centre (the ring itself is a zero
  // crossing) at 5 s, where the trail has drifted far from the source.
  const behind = 0.7 + (8 / 3) * 5 + wake.wavelength / 4;
  const s5 = wakeAt(wake, behind, 0, 5);
  assert.ok(Math.abs(s5.h) > 1e-4, `still rippling at 5 s (${s5.h})`);
});

test('wake gradient matches finite differences', () => {
  const wake = createWake();
  emitWake(wake, 0, 0, 8, 0);
  const t = 0.6;
  const x = 2;
  const z = 0.4;
  const s = wakeAt(wake, x, z, t);
  assert.ok(Math.abs(s.h) > 1e-3);
  const e = 1e-5;
  const gx = (wakeAt(wake, x + e, z, t).h - wakeAt(wake, x - e, z, t).h) / (2 * e);
  const gz = (wakeAt(wake, x, z + e, t).h - wakeAt(wake, x, z - e, t).h) / (2 * e);
  near(s.gx, gx, 1e-4);
  near(s.gz, gz, 1e-4);
});

test('debris settles at the right draft', () => {
  const spec = floaterSpec([0.6, 0.45, 0.8], 350);
  const body = createBody([0, 0, 0]);
  for (let i = 0; i < 20 * 120; i++) stepBody(spec, body, 1 / 120, i / 120, flatWater);
  near(body.pos[1], 0.45 / 2 - (350 / 1000) * 0.45, 0.005);
});

test('pushAside separates and reports once', () => {
  const boat = createBoat([0, 0, 0]);
  const debris = createBody([0, 0, 0]);
  assert.equal(pushAside(boat, debris, 0.3), true);
  const d = Math.hypot(debris.pos[0], debris.pos[2]);
  assert.ok(d >= 0.75 + 0.3 - 1e-9, `d ${d}`);
  assert.equal(pushAside(boat, debris, 0.3), false);
});

test('debris in a fresh wake reacts more than on calm water', () => {
  const spec = floaterSpec([0.6, 0.45, 0.8], 350);
  const wake = createWake();
  emitWake(wake, 0, 0, 8, 0);
  const water = (x: number, z: number, t: number) => waterAt(x, z, t, wake, 0);
  const body = createBody([0, 0, 4]);
  let peak = 0;
  for (let i = 0; i < 4 * 120; i++) {
    stepBody(spec, body, 1 / 120, i / 120, water);
    peak = Math.max(peak, Math.abs(body.vel[1]));
  }
  assert.ok(peak > 0.05, `peak ${peak}`);
});

test('big ships move with the river: seen, but gently, the longer the less', () => {
  const most = (size: { length: number; beam: number }) => {
    let [heave, pitch, roll] = [0, 0, 0];
    for (let t = 0; t < 180; t += 0.1) {
      const l = shipLie(408, -292, 0.87, size, t);
      [heave, pitch, roll] = [Math.max(heave, Math.abs(l.heave)), Math.max(pitch, Math.abs(l.pitch)), Math.max(roll, Math.abs(l.roll))];
    }
    console.log(`${size.length} m: ${heave.toFixed(2)} m, pitch ${(pitch * 57.3).toFixed(1)}, roll ${(roll * 57.3).toFixed(1)} degrees`);
    assert.ok(heave > 0.1 && heave < 0.5 && roll > 0.02 && roll < 0.09 && pitch > 0.003, 'moves');
    assert.ok(heave + (size.length / 2) * pitch < 1.2, 'keel stays under');
    return pitch;
  };
  assert.ok(most(JONG) < most(SHIP));
});

test('light water: the long waves only, boats and flotsam ride it on the coarse steps it is given', () => {
  setSea(1, true);
  try {
    // The same surface as the shader draws: the first waves, displaced.
    const g = gerstner(12, -7, 3, prepareWaves(WAVES.slice(0, LIGHT_WAVES)));
    assert.ok(Math.abs(waterAt(12 + g.dx, -7 + g.dz, 3).height - g.dy) < 0.005);
    // Nobody feels a wake.
    const wake = createWake();
    emitWake(wake, 0, 0, 8, 0);
    assert.deepEqual(waterAt(2, 0, 1, wake), waterAt(2, 0, 1));
    const water = (x: number, z: number, t: number) => waterAt(x, z, t);
    // The player's step, and the ones other boats get near and far (FAR_LIGHT, shared/traffic.ts).
    const speeds = [1 / 120, 1 / 60, 1 / 30].map((dt) => {
      const boat = createBoat([0, 0, 0]);
      for (let t = 0; t < 40; t += dt) {
        stepBoat(boat, dt, t, { throttle: 1, steer: t > 15 ? 0.6 : 0 }, water);
        assert.ok(rotate(boat.q, [0, 1, 0])[1] > 0.8 && Math.abs(boat.pos[1]) < 1.2, `upright and afloat at ${dt}`);
      }
      return horizontalSpeed(boat);
    });
    assert.ok(Math.max(...speeds) - Math.min(...speeds) < 1, `as fast on any step: ${speeds}`);
    // Flotsam goes three steps at a time.
    for (const d of DEBRIS_TYPES) {
      const body = createBody([3, 0.2, 5]);
      for (let t = 0; t < 30; t += 1 / 40) {
        stepBody(floaterSpec(d.dims, d.density), body, 1 / 40, t, water);
        if (t > 5) assert.ok(Math.abs(body.pos[1] - water(body.pos[0], body.pos[2], t).height) < 0.5, `${d.name} stays on the water`);
      }
    }
  } finally {
    setSea(1);
  }
});

test('a wake is skipped only where it is not: with and without the box round it the water is the same', () => {
  const wake = createWake();
  for (let i = 0; i < 90; i++) emitWake(wake, i * 0.7, Math.sin(i / 9) * 6, 4 + (i % 5), i * 0.1);
  const all = { ...wake, reach: { box: [-1e9, -1e9, 1e9, 1e9] as [number, number, number, number], from: -1e9, until: 1e9 } };
  let felt = 0;
  for (const t of [9, 9.1, 9.24, 9.6, 14, 9.2]) for (let x = -40; x < 110; x += 3) for (let z = -50; z < 50; z += 3) {
    const [a, b] = [wakeAt(wake, x, z, t), wakeAt(all, x, z, t)];
    assert.deepEqual(a, b);
    if (a.h) felt++;
  }
  assert.ok(felt > 500);
});
