import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextOff, type Customer } from '../shared/game';

test('the arrow follows whoever was chosen, then a tour, then the nearest', () => {
  const c = (id: number, to: number, tour?: number) => ({ id, to, tour }) as Customer;
  const metres = (o: Customer) => [300, 100, 200][o.to];
  const [far, near, mid] = [c(1, 0), c(2, 1), c(3, 2)];
  const aboard = [far, near, mid];
  assert.equal(nextOff(aboard, null, metres), near);
  assert.equal(nextOff(aboard, 1, metres), far);
  assert.equal(nextOff([near, mid], 1, metres), near, 'landed: back to the nearest');
  const tour = c(4, 0, 0);
  assert.equal(nextOff([...aboard, tour], null, metres), tour);
  assert.equal(nextOff([...aboard, tour], 3, metres), mid);
  assert.equal(nextOff([], 1, metres), undefined);
});
