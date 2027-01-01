import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
import { seededDb } from '../seed.mjs';
const q = await load(import.meta.url);

const run = (sql, ...params) => {
  assert.ok(sql.trim(), 'write a query first');
  return seededDb().prepare(sql).all(...params).map((r) => ({ ...r }));
};

test('revenueByCategory ignores cancelled orders and uses the price paid', () => {
  assert.deepEqual(run(q.revenueByCategory), [
    { category: 'bags', revenue_cents: 11700 },
    { category: 'home', revenue_cents: 6600 },
    { category: 'stationery', revenue_cents: 3450 },
  ]);
});

test('ordersPerCustomer includes zeros and excludes cancelled', () => {
  assert.deepEqual(run(q.ordersPerCustomer), [
    { name: 'Ana', order_count: 2 },
    { name: 'Bo', order_count: 1 },
    { name: 'Cy', order_count: 1 },
    { name: 'Di', order_count: 1 },
    { name: 'Eli', order_count: 0 },
  ]);
});

test('bigSpenders uses HAVING', () => {
  assert.deepEqual(run(q.bigSpenders), [
    { name: 'Di', total_cents: 11500 },
    { name: 'Ana', total_cents: 4900 },
  ]);
  assert.match(q.bigSpenders, /HAVING/i);
});

test('averageOrderValue averages order totals, not line totals', () => {
  assert.deepEqual(run(q.averageOrderValue), [{ avg_cents: 4350 }]);
});

test('topProductPerCategory', () => {
  assert.deepEqual(run(q.topProductPerCategory), [
    { category: 'bags', name: 'Pouch' },
    { category: 'home', name: 'Lamp' },
    { category: 'stationery', name: 'Pen' },
  ]);
});
