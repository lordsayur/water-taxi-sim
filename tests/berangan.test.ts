import assert from 'node:assert/strict';
import test from 'node:test';
import { feeOn, newWallet, readWallet, receive } from '../shared/berangan';
import { worldDocks, worldLayouts } from '../shared/city';
import { TRANSFER_TIME, board, createGame, stepGame, type Customer } from '../shared/game';
import { newRig, readRig } from '../shared/rig';

const [docks, layouts] = [worldDocks(), worldLayouts()];

test('someone without cash boards only a boat that takes berangan, which keeps its share', () => {
  const g = createGame(docks, layouts, 0);
  assert.equal(g.cashless, false, 'nobody has joined to begin with');
  const c = { id: 900, from: 11, to: 0, phase: 'waiting', waitSince: 0, seat: 0, building: 0, destBuilding: 0, cashless: true } as Customer;
  g.waiting.push(c);
  g.docked = 11;
  assert.equal(board(g, 900, 0), false);
  g.cashless = true;
  assert.equal(board(g, 900, 0), true);
  stepGame(g, 11, docks, layouts, TRANSFER_TIME, 0.1);
  stepGame(g, 0, docks, layouts, 40, 0.1);
  const paid = [41, 45].flatMap((now) => stepGame(g, 0, docks, layouts, now, 0.1)).find((e) => e.type === 'delivery')!;
  assert.ok(paid.type === 'delivery' && paid.fare > 0 && paid.fee === feeOn(paid.fare) && paid.fee > 0);
  assert.equal(g.score, paid.fare - paid.fee);
});

test('visitors want it most', () => {
  const g = createGame(docks, layouts, 0);
  const seen = new Map<number, Customer>();
  for (let t = 0; t < 4000; t += 0.5) {
    stepGame(g, null, docks, layouts, t, 0.5);
    for (const c of g.moving) seen.set(c.id, c);
  }
  const share = (tourist: boolean) => { const all = [...seen.values()].filter((c) => !!c.tourist === tourist); return all.filter((c) => c.cashless).length / all.length; };
  assert.ok(share(true) > 0.45 && share(false) < 0.25 && share(false) > 0.05, `${share(true)} of visitors, ${share(false)} of locals`);
});

test('the wallet keeps its totals and latest payments, and a broken save does no harm', () => {
  assert.equal(newRig().berangan.joined, false);
  const w = newWallet();
  w.joined = true;
  for (let i = 1; i <= 40; i++) receive(w, { at: i, from: 1, to: 2, sen: 1000, fee: 50 });
  assert.deepEqual([w.rides, w.sen, w.fees, w.log[0].at], [40, 40000, 2000, 40]);
  assert.ok(w.log.length < 40);
  assert.deepEqual(readRig(JSON.parse(JSON.stringify({ ...newRig(), berangan: w }))).berangan, w);
  assert.deepEqual(readWallet({ joined: 'yes', rides: -3, sen: NaN, fees: '9', log: [null, 4, { at: 'x' }, { at: 1e99 }, { at: 5, sen: -1 }] }), { ...newWallet(), log: [{ at: 5, from: 0, to: 0, sen: 0, fee: 0 }] });
  assert.deepEqual(readWallet(undefined), newWallet());
});
