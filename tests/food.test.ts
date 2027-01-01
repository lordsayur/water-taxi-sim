import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCourier, handOver, heatOf, newCourier, newOrder, shakeUp } from '../shared/food';
import { worldDocks, worldLayouts } from '../shared/city';
import { PARTY, bookTour, board, createGame, headsOf, partyFor, pick, quoteFor, roomAt, seatsFree } from '../shared/game';
import { GOODS, restockGoods, type Load } from '../shared/goods';
import { HULLS, handOutVests, holdIn, inspect, insideOf, newRig, readRig, seatsIn, takeOut, treatOf, vestsToGive, VEST_FINE } from '../shared/rig';

const [docks, layouts] = [worldDocks(), worldLayouts()];

test('food goes from a kitchen in the city to a village not far off, for a fair price', () => {
  for (let i = 0; i < 200; i++) {
    const o = newOrder(docks, -200, 0, newCourier(), false);
    assert.ok(docks[o.from].land && !docks[o.to].land && o.sen > 300 && o.sen < 8000 && o.keeps > 50, JSON.stringify(o));
  }
});

test('hot and whole earns stars and a tip, cold or spilt neither, and a knock before it is fetched does nothing', () => {
  const order = () => ({ ...newOrder(docks, -200, 0, newCourier(), false, () => 0.3), dish: 1, sen: 1000, keeps: 100 });
  const [c, good, bad] = [newCourier(), order(), order()];
  shakeUp(good, 9);
  assert.equal(good.whole, 1);
  good.taken = bad.taken = 0;
  assert.equal(heatOf(good, 40), 1);
  assert.deepEqual(handOver(good, 40, c), { sen: 1600, stars: 5 });
  for (let i = 0; i < 4; i++) shakeUp(bad, 4);
  const poor = handOver(bad, 140, c);
  assert.ok(poor.sen === 500 && poor.stars <= 2 && c.done === 2 && c.stars < 4 && c.stars > 2.5, JSON.stringify([poor, c]));
  assert.deepEqual(readCourier({ on: 1, done: 'x', stars: 99 }), { on: false, done: 0, stars: 5 });
  const rig = newRig();
  rig.papers.food = { on: true, done: 3, stars: 4.5 };
  assert.deepEqual(readRig(JSON.parse(JSON.stringify(rig))).papers.food, rig.papers.food);
});

test('a party takes a seat and a vest for each, pays for all, and boards only where all of them fit', () => {
  const g = createGame(docks, layouts, 0);
  const from = docks.findIndex((d) => d.land);
  g.seats = 24;
  const c = bookTour(g, from, 0, 100, docks, layouts, 0, 15)!;
  assert.equal(headsOf(c), 15);
  assert.ok(Math.abs(quoteFor(c, docks) - quoteFor({ ...c, party: undefined }, docks) * (1 + 14 * PARTY.pay)) < 50);
  g.docked = from;
  g.seats = 14;
  assert.ok(!pick(g, c.id) && !board(g, c.id, 0));
  g.seats = 24;
  g.treat = 1.2;
  assert.ok(pick(g, c.id));
  assert.equal(roomAt(g, from), 9);
  assert.ok(board(g, c.id, 0));
  assert.equal(seatsFree(g), 9);
  assert.equal(c.treat, 1.2);
  const rig = { ...newRig(), vests: 14 };
  assert.equal(vestsToGive(rig, [c]), 0);
  assert.equal(inspect([c]), 15 * VEST_FINE);
  rig.vests = 15;
  handOutVests(rig, [c]);
  assert.ok(c.vest);
  for (let i = 0; i < 99; i++) assert.ok(partyFor(6) >= 2 && partyFor(6) <= 5 && partyFor(24) <= 21);
});

test('the cargo boat has room for any load there is, a village boat not for bulk, and what is fitted stays with its boat', () => {
  const all: Load[] = [];
  restockGoods(all, docks);
  const room = (boat: keyof typeof HULLS, inside = insideOf(boat)) => holdIn({ boat, inside }) + seatsIn({ boat, inside });
  assert.ok(Math.max(...GOODS.map((g) => g.seats)) <= holdIn({ boat: 'barge', inside: 'hold' }));
  assert.ok(room('plank') < 5 && room('plank', 'hold') > room('plank'));
  assert.equal(seatsIn({ boat: 'ferry', inside: insideOf('ferry') }), 24);
  assert.equal(seatsIn({ boat: 'jetski', inside: 'hold' }), 0);
  const rig = newRig();
  rig.owned.push('barge', 'lounge');
  rig.inside = 'lounge';
  takeOut(rig, 'barge');
  assert.equal(rig.inside, 'hold');
  assert.equal(rig.parked.plank!.inside, 'lounge');
  const back = readRig(JSON.parse(JSON.stringify(rig)));
  assert.deepEqual([back.inside, back.parked.plank!.inside], ['hold', 'lounge']);
  assert.equal(readRig({ inside: 'mixed' }).inside, 'benches', 'never bought');
  assert.equal(readRig({ boat: 'tourist', owned: ['tourist'] }).inside, 'cushions', 'a save from before');
  assert.ok(treatOf(rig) === 1 && treatOf({ ...rig, boat: 'ferry', inside: 'cushions' }) > 1);
});
