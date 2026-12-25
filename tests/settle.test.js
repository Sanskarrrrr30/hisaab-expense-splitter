import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeBalances, simplifyDebts, splitEqually } from '../shared/settle.js';

test('an equal split never loses a paisa', () => {
  assert.deepEqual(splitEqually(10000, 3), [3334, 3333, 3333]);
  for (let people = 1; people <= 20; people++) {
    assert.equal(splitEqually(9999, people).reduce((a, b) => a + b), 9999);
  }
});

test('balances count expenses and payments', () => {
  const expenses = [{ paidBy: 1, amount: 900, splits: [1, 2, 3].map((memberId) => ({ memberId, share: 300 })) }];
  const payments = [{ from: 2, to: 1, amount: 300 }];
  assert.deepEqual([...computeBalances([1, 2, 3], expenses, payments)], [[1, 300], [2, 0], [3, -300]]);
});

test('a chain of debts becomes one payment', () => {
  // A owes B 100 and B owes C 100, so A can pay C directly.
  assert.deepEqual(simplifyDebts(new Map([['A', -100], ['B', 0], ['C', 100]])), [{ from: 'A', to: 'C', amount: 100 }]);
});

test('settled and empty groups need no payments', () => {
  assert.deepEqual(simplifyDebts(new Map()), []);
  assert.deepEqual(simplifyDebts(new Map([[1, 0], [2, 0]])), []);
});

test('random groups: everyone reaches zero in at most n - 1 payments', () => {
  for (let round = 0; round < 500; round++) {
    const n = 2 + Math.floor(Math.random() * 12);
    const amounts = Array.from({ length: n - 1 }, () => Math.floor(Math.random() * 20001) - 10000);
    amounts.push(-amounts.reduce((a, b) => a + b, 0));
    const balance = new Map(amounts.map((amount, i) => [i, amount]));
    const payments = simplifyDebts(balance);
    assert.ok(payments.length <= n - 1);
    for (const p of payments) {
      assert.ok(p.amount > 0);
      balance.set(p.from, balance.get(p.from) + p.amount);
      balance.set(p.to, balance.get(p.to) - p.amount);
    }
    assert.ok([...balance.values()].every((v) => v === 0));
  }
});

test('known limit: greedy is not always the shortest answer', () => {
  // 3 payments are possible here: {-6, +3, +3} and {-4, +4}. Greedy needs 4.
  const payments = simplifyDebts(new Map([['A', -6], ['B', -4], ['C', 4], ['D', 3], ['E', 3]]));
  assert.equal(payments.length, 4);
});
