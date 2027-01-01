import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
import { seededDb } from '../seed.mjs';
const q = await load(import.meta.url);

const run = (sql, ...params) => {
  assert.ok(sql.trim(), 'write a query first');
  return seededDb().prepare(sql).all(...params).map((r) => ({ ...r }));
};

test('orderCustomer', () => {
  assert.deepEqual(run(q.orderCustomer), [
    { order_id: 1, customer: 'Ana' }, { order_id: 2, customer: 'Ana' }, { order_id: 3, customer: 'Bo' },
    { order_id: 4, customer: 'Cy' }, { order_id: 5, customer: 'Cy' }, { order_id: 6, customer: 'Di' },
  ]);
});

test('customersWithoutOrders', () => {
  assert.deepEqual(run(q.customersWithoutOrders).map((r) => r.name), ['Eli']);
});

test('orderLines is parameterized by order id', () => {
  assert.deepEqual(run(q.orderLines, 1), [{ product: 'Notebook', qty: 2 }, { product: 'Pen', qty: 10 }]);
  assert.deepEqual(run(q.orderLines, 6), [{ product: 'Backpack', qty: 2 }, { product: 'Lamp', qty: 1 }]);
  assert.deepEqual(run(q.orderLines, 999), []);
});

test('productsNeverSold', () => {
  assert.deepEqual(run(q.productsNeverSold).map((r) => r.name), ['Poster']);
});

test('cityOrderCounts includes cities whose customers never ordered', () => {
  assert.deepEqual(run(q.cityOrderCounts), [
    { city: 'Berlin', orders: 4 },
    { city: 'Madrid', orders: 1 },
    { city: 'Paris', orders: 1 },
  ]);
});
