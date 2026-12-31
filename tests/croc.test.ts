import { test } from 'node:test';
import { ISLANDS, SWAMP } from '../shared/islands';
import assert from 'node:assert/strict';
import { askMama } from '../client/mama';
import { takeOff } from '../shared/bird';
import { worldDocks, worldLayouts } from '../shared/city';
import { BREATH, HAUNTS, isUp, newCroc, newSwim, quiet as calmPace, sendHome, spotIn, stepCroc, stepSwim, swims, type Around, type Croc, type CrocEvent } from '../shared/croc';
import { CATCHES, cast, fights, snatch, stepLine, strike, type LineEvent } from '../shared/fishing';
import { createGame, fareFor, quoteFor, scareOff, stepGame, stepTours, touring, type Customer, type GameState } from '../shared/game';
import { TOURS } from '../shared/tours';

const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const quiet: Around = { boat: [0, -100], speed: 0, revs: 0, idle: false, loud: false, guests: false, home: false, calm: false, swimmers: [], fish: null };
/** Run him for `sec`, and list what he did and when. */
function live(c: Croc, w: Partial<Around> | ((t: number) => Partial<Around>), sec: number, random = dice(4)): { e: CrocEvent; t: number }[] {
  const did: { e: CrocEvent; t: number }[] = [];
  for (let t = 0; t < sec; t += 1 / 60) {
    const e = stepCroc(c, { ...quiet, ...(typeof w === 'function' ? w(t) : w) }, 1 / 60, random);
    if (e) did.push({ e, t });
    assert.ok(swims(c.x, c.z), `on dry land at ${c.x.toFixed(1)}, ${c.z.toFixed(1)}`);
  }
  return did;
}
const { x: X, z: Z } = SWAMP;
const croc = (x = X, z = Z) => Object.assign(newCroc(dice(2)), { x, z, yaw: 0 });
const [docks, layouts] = [worldDocks(), worldLayouts()];
const person = (o: Partial<Customer> = {}): Customer => ({ id: 1, from: 0, to: 3, boardedAt: 0, phase: 'aboard', moveAt: 0, moveDur: 0, building: 0, destBuilding: 0, legDock: 0, legBuilding: 0, waitSince: 0, seat: 0, shirt: 0, ...o });

test('every haunt has water to lie in', () => {
  HAUNTS.forEach((h, i) => {
    for (let k = 0; k < 20; k++) {
      const [x, z] = spotIn(i, undefined, 0, dice(k));
      assert.ok(swims(x, z) && Math.hypot(x - h.x, z - h.z) <= h.r, h.name);
    }
  });
});

test('a log until a boat is close; then it blinks, sinks, and comes up elsewhere', () => {
  const c = croc();
  assert.deepEqual(live(c, { boat: [X, Z + 23] }, 10), []);
  const was = [c.x, c.z];
  assert.deepEqual(live(c, { boat: [c.x + 9, c.z] }, 6).map((q) => q.e), ['blink', 'sank']);
  assert.equal(isUp(c), false);
  live(c, { boat: [X - 75, Z] }, 30);
  assert.ok(isUp(c) && Math.hypot(c.x - was[0], c.z - was[1]) > 5);
});

test('he comes for whoever falls in, with time to save them; he takes a slipper and goes', () => {
  for (const [x, z] of [[X + 18, Z], [X - 70, Z], [X + 5, Z + 10]]) {
    const did = live(croc(), { swimmers: [{ id: 7, x, z }], boat: [x + 5, z] }, 100);
    assert.equal(did[0].e, 'hunting');
    const stole = did.find((q) => q.e === 'stole');
    assert.ok(stole && stole.t > 10 && stole.t < 75, `${x}: after ${stole?.t.toFixed(0)} s`);
  }
  const c = croc();
  const did = live(c, (t) => ({ swimmers: [{ id: 7, x: X + 18, z: Z }], boat: [X + 13, Z], loud: t > 5 && t < 5.5 }), 9);
  assert.deepEqual(did.map((q) => q.e), ['hunting', 'scared'], 'the horn sends him off');
  // Round the islet, not over it.
  const isle = Object.assign(croc(ISLANDS[2].x, ISLANDS[2].z + 24), { haunt: 1 });
  assert.ok(live(isle, { swimmers: [{ id: 7, x: ISLANDS[2].x, z: ISLANDS[2].z - 24 }], boat: [ISLANDS[2].x, ISLANDS[2].z - 31] }, 110).some((q) => q.e === 'stole'));
});

test('a boat that lies too long is followed and knocked, unless it makes a noise', () => {
  const idle = { boat: [X + 18, Z] as [number, number], idle: true };
  const did = live(croc(), idle, 70).map((q) => q.e);
  assert.ok(did.indexOf('stalks') >= 0 && did.indexOf('bump') > did.indexOf('stalks'), did.join());
  const c = croc();
  let seen = false;
  const off = live(c, () => ({ ...idle, loud: (seen ||= c.mode === 'stalk') }), 60).map((q) => q.e);
  assert.ok(off.includes('scared') && !off.includes('bump'), off.join());
  assert.ok(!live(croc(), { ...idle, calm: true }, 90).some((q) => ['stalks', 'bump'].includes(q.e)), 'the bomoh has spoken to him');
});

test('visitors find him at home and may come near, but not too near', () => {
  const c = Object.assign(croc(...spotIn(2, undefined, 0, dice(1))), { haunt: 2 });
  live(c, { boat: [X - 22, Z], home: true, guests: true }, 40);
  assert.equal(c.haunt, 0);
  assert.ok(isUp(c));
  const tour = TOURS.findIndex((t) => t.stops.some((s) => s.wild));
  const g = createGame(docks, layouts, 0);
  const visitor = person({ tour, stop: 0, tourist: true });
  g.aboard.push(visitor);
  const film = (d: number, up = true, easy = true) => stepTours(g, c.x + d, c.z, 0, 5, { x: c.x, z: c.z, up, easy }, () => 0);
  assert.equal(film(8, false).length + film(8, true, false).length + film(25).length, 0, 'nothing while he is under, uneasy or far');
  assert.equal(film(17)[0].type, 'picture');
  assert.equal(film(17).length, 0, 'the next one has to be closer');
  film(12);
  assert.deepEqual(film(8).map((e) => e.type), ['picture', 'sight']);
  assert.equal(visitor.extra, 300 + 700 + 1500 + 1500);
  assert.ok(touring(visitor), 'the monkeys next');
  assert.deepEqual(live(c, { boat: [c.x + 8, c.z], home: true, guests: true }, 10).filter((q) => q.e !== 'blink'), []);
  assert.ok(live(c, () => ({ boat: [c.x + 3, c.z], home: true, guests: true }), 3).some((q) => q.e === 'spooked'));
});

test('shy: a patient boatman gets close, a hasty one sees him go', () => {
  /** Come from 38 m off at up to `pace(d)`, waiting while he is more uneasy than `nerve`. */
  const come = (pace: (d: number) => number, nerve: number) => {
    const c = Object.assign(croc(), { mode: 'look' as const });
    let [d, t, spooked] = [38, 0, 0];
    for (; t < 180 && d > 8.5; t += 1 / 60) {
      const speed = c.wary > nerve ? 0 : pace(d);
      d -= speed / 60;
      if (stepCroc(c, { ...quiet, home: true, guests: true, boat: [c.x - d, c.z], speed, revs: 0.3 }, 1 / 60, dice(3)) === 'spooked') return { d, t, spooked: ++spooked };
    }
    return { d, t, spooked };
  };
  const good = come((d) => calmPace(d) * 0.95, 0.5);
  assert.ok(!good.spooked && good.t > 12 && good.t < 60, `${good.t.toFixed(0)} s`);
  assert.equal(come(() => 3, 0.4).spooked, 0, 'too fast, but stopping in time');
  assert.ok(come(() => 6, 1).d > 18, 'at speed he is gone before the first picture');
});

test('seen home by the police, he goes, and does not lie about on the way', () => {
  const c = Object.assign(croc(...spotIn(1, undefined, 0, dice(1))), { haunt: 1 });
  sendHome(c);
  const boat: [number, number] = [c.x + 12, c.z];
  live(c, { boat, guests: true }, 90);
  assert.ok(Math.hypot(c.x - HAUNTS[0].x, c.z - HAUNTS[0].z) < 40, `${c.x.toFixed(0)}, ${c.z.toFixed(0)}`);
});

test('no crocodile, no tour of him and no bomoh', () => {
  const wild = TOURS.findIndex((t) => t.stops.some((s) => s.wild));
  for (const on of [false, true]) {
    const g = createGame(docks, layouts, 0);
    g.croc = on;
    g.spawnAt.fill(0);
    const seen: Customer[] = [];
    const random = Math.random;
    Math.random = dice(9);
    try {
      for (let i = 0; i < 400; i++) {
        g.moving.length = g.waiting.length = 0;
        g.spawnAt.fill(0);
        // Spawning is the only thing left to happen.
        stepSpawn(g);
        seen.push(...g.moving);
      }
    } finally {
      Math.random = random;
    }
    assert.equal(seen.some((c) => c.tour === wild), on);
    assert.equal(seen.some((c) => c.bomoh), on);
  }
});
const stepSpawn = (g: GameState) => void stepGame(g, null, docks, layouts, 1, 1 / 60);

test('saved from the crocodile they are grateful; robbed, they are not', () => {
  const q = quoteFor(person(), docks);
  const fare = (o: Partial<Customer>) => fareFor(person({ soaked: true, ...o }), docks, 5);
  assert.ok(fare({ hunted: true }) > q && fare({}) < q && fare({ hunted: true, robbed: true }) === fare({}));
  assert.equal(fareFor(person({ extra: 1000 }), docks, 5) - fareFor(person(), docks, 5), 1000);
});

test('he takes the fish, fights for it, and leaves a tooth', () => {
  let won = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const random = dice(seed);
    const l = cast(15, { k: 'duri', cm: 35 }, 1, random);
    let end: LineEvent | null = null;
    for (let t = 0; t < 200 && !['landed', 'snapped', 'slipped'].includes(end!); t += 1 / 60) {
      if (l.phase === 'bite') strike(l);
      if (l.phase === 'fight' && l.t > 2 && !l.croc) snatch(l);
      end = stepLine(l, { lean: -l.runs, reel: l.tension < 0.8 }, 1 / 60, random);
    }
    assert.ok(fights(l) && l.what.k === 'gigi' && CATCHES.gigi.sort === 'antique');
    if (end === 'landed') won++;
  }
  assert.ok(won >= 14, `${won}/20 to a good hand`);
});

test('being him: he swims, dives for as long as his breath lasts, and keeps to the water', () => {
  assert.equal(askMama('ma mau jadi buaya').become, 'croc');
  assert.equal(askMama('ada buaya kah').become, undefined);
  const [b, s] = [takeOff(X, 0, Z, 0), newSwim()];
  s.down = true;
  for (let i = 0; i < 60 * (BREATH - 1); i++) {
    stepSwim(b, s, 1, i % 300 < 60 ? 1 : 0, 1 / 60);
    assert.ok(swims(b.x, b.z));
  }
  assert.ok(s.depth > 0.9);
  for (let i = 0; i < 60 * 4; i++) stepSwim(b, s, 1, 0, 1 / 60);
  assert.ok(!s.down && s.depth < 0.1 && s.breath > 5, 'up for air');
});

test('he frightens a customer off the stairs', () => {
  const g = createGame(docks, layouts, 0);
  g.waiting.push(person({ phase: 'waiting', from: 2 }));
  assert.equal(scareOff(g, 1, layouts, 5), null);
  assert.equal(scareOff(g, 2, layouts, 5)?.phase, 'departing');
  assert.equal(g.waiting.length, 0);
});
