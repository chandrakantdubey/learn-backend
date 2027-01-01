import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { load } from '../../../../tools/load.mjs';
import { seededDb } from '../seed.mjs';
const { withTransaction, transfer, placeOrder } = await load(import.meta.url);

function bank() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance_cents INTEGER NOT NULL CHECK (balance_cents >= 0))');
  db.exec('INSERT INTO accounts VALUES (1, 1000), (2, 500)');
  return db;
}
const balances = (db) => db.prepare('SELECT id, balance_cents FROM accounts ORDER BY id').all().map((r) => ({ ...r }));
const codeOf = (code) => (e) => e.code === code;

test('withTransaction commits on success and returns the result', () => {
  const db = bank();
  const r = withTransaction(db, () => { db.exec('UPDATE accounts SET balance_cents = 1 WHERE id = 1'); return 'done'; });
  assert.equal(r, 'done');
  assert.equal(balances(db)[0].balance_cents, 1);
  assert.equal(db.isTransaction, false);
});

test('withTransaction rolls back and rethrows on error', () => {
  const db = bank();
  assert.throws(() => withTransaction(db, () => { db.exec('UPDATE accounts SET balance_cents = 1 WHERE id = 1'); throw new Error('boom'); }), /boom/);
  assert.equal(balances(db)[0].balance_cents, 1000);
  assert.equal(db.isTransaction, false);
});

test('nested failure rolls back only the inner work', () => {
  const db = bank();
  withTransaction(db, () => {
    db.exec('UPDATE accounts SET balance_cents = 11 WHERE id = 1');
    assert.throws(() => withTransaction(db, () => { db.exec('UPDATE accounts SET balance_cents = 22 WHERE id = 2'); throw new Error('inner'); }), /inner/);
    assert.equal(db.isTransaction, true);
  });
  assert.deepEqual(balances(db), [{ id: 1, balance_cents: 11 }, { id: 2, balance_cents: 500 }]);
});

test('a nested success is kept only if the outer commits', () => {
  const db = bank();
  assert.throws(() => withTransaction(db, () => {
    withTransaction(db, () => db.exec('UPDATE accounts SET balance_cents = 0 WHERE id = 1'));
    throw new Error('outer fails');
  }), /outer fails/);
  assert.equal(balances(db)[0].balance_cents, 1000);
});

test('async callbacks are rejected and the transaction is closed', () => {
  const db = bank();
  assert.throws(() => withTransaction(db, async () => 1), TypeError);
  assert.equal(db.isTransaction, false);
});

test('transfer moves money atomically', () => {
  const db = bank();
  transfer(db, 1, 2, 300);
  assert.deepEqual(balances(db), [{ id: 1, balance_cents: 700 }, { id: 2, balance_cents: 800 }]);
});

test('transfer errors leave balances untouched', () => {
  const db = bank();
  assert.throws(() => transfer(db, 1, 2, 5000), codeOf('INSUFFICIENT_FUNDS'));
  assert.throws(() => transfer(db, 1, 99, 100), codeOf('ACCOUNT_NOT_FOUND'));
  assert.throws(() => transfer(db, 99, 1, 100), codeOf('ACCOUNT_NOT_FOUND'));
  for (const bad of [0, -5, 1.5, '10', NaN]) assert.throws(() => transfer(db, 1, 2, bad), codeOf('INVALID_AMOUNT'));
  assert.throws(() => transfer(db, 1, 1, 10), codeOf('INVALID_AMOUNT'));
  assert.deepEqual(balances(db), [{ id: 1, balance_cents: 1000 }, { id: 2, balance_cents: 500 }]);
  assert.equal(db.isTransaction, false);
});

test('transfer works inside a caller transaction', () => {
  const db = bank();
  withTransaction(db, () => { transfer(db, 1, 2, 100); transfer(db, 2, 1, 50); });
  assert.deepEqual(balances(db), [{ id: 1, balance_cents: 950 }, { id: 2, balance_cents: 550 }]);
});

test('placeOrder writes order, lines and stock together', () => {
  const db = seededDb();
  const { orderId, totalCents } = placeOrder(db, 5, [{ productId: 1, qty: 2 }, { productId: 3, qty: 1 }]);
  assert.equal(totalCents, 2 * 150 + 2500);
  const order = db.prepare('SELECT customer_id, status FROM orders WHERE id = ?').get(orderId);
  assert.deepEqual({ ...order }, { customer_id: 5, status: 'paid' });
  assert.equal(db.prepare('SELECT stock FROM products WHERE id = 1').get().stock, 98);
  assert.equal(db.prepare('SELECT stock FROM products WHERE id = 3').get().stock, 9);
  const lines = db.prepare('SELECT product_id, qty, unit_price_cents FROM order_items WHERE order_id = ? ORDER BY product_id').all(orderId).map((r) => ({ ...r }));
  assert.deepEqual(lines, [{ product_id: 1, qty: 2, unit_price_cents: 150 }, { product_id: 3, qty: 1, unit_price_cents: 2500 }]);
});

test('placeOrder is all-or-nothing when a later item is out of stock', () => {
  const db = seededDb();
  assert.throws(() => placeOrder(db, 5, [{ productId: 1, qty: 5 }, { productId: 5, qty: 6 }]), codeOf('OUT_OF_STOCK'));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 6);
  assert.equal(db.prepare('SELECT stock FROM products WHERE id = 1').get().stock, 100);
  assert.equal(db.prepare('SELECT stock FROM products WHERE id = 5').get().stock, 5);
  assert.equal(db.isTransaction, false);
});

test('placeOrder validates products and emptiness', () => {
  const db = seededDb();
  assert.throws(() => placeOrder(db, 5, [{ productId: 999, qty: 1 }]), codeOf('UNKNOWN_PRODUCT'));
  assert.throws(() => placeOrder(db, 5, []), codeOf('EMPTY_ORDER'));
  assert.throws(() => placeOrder(db, 5, [{ productId: 4, qty: 1 }]), codeOf('OUT_OF_STOCK'));
});

test('stock never goes negative: exactly the available units sell', () => {
  const db = seededDb();
  let sold = 0;
  for (let i = 0; i < 10; i++) {
    try { placeOrder(db, 1, [{ productId: 5, qty: 1 }]); sold++; } catch (e) { assert.equal(e.code, 'OUT_OF_STOCK'); }
  }
  assert.equal(sold, 5);
  assert.equal(db.prepare('SELECT stock FROM products WHERE id = 5').get().stock, 0);
});
