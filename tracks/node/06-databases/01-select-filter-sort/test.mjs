import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
import { seededDb } from '../seed.mjs';
const q = await load(import.meta.url);

const run = (sql, ...params) => {
  assert.ok(sql.trim(), 'write a query first');
  return seededDb().prepare(sql).all(...params).map((r) => ({ ...r }));
};

test('inStockProducts', () => {
  assert.deepEqual(run(q.inStockProducts), [
    { name: 'Backpack', price_cents: 4500 },
    { name: 'Lamp', price_cents: 2500 },
    { name: 'Poster', price_cents: 1200 },
    { name: 'Pouch', price_cents: 900 },
    { name: 'Notebook', price_cents: 450 },
    { name: 'Pen', price_cents: 150 },
  ]);
});

test('berlinOrParisCustomers', () => {
  assert.deepEqual(run(q.berlinOrParisCustomers).map((r) => r.name), ['Ana', 'Bo', 'Cy', 'Eli']);
});

test('cheapestThree', () => {
  assert.deepEqual(run(q.cheapestThree).map((r) => r.name), ['Pen', 'Notebook', 'Mug']);
});

test('nameContains is parameterized and treats input as data', () => {
  assert.deepEqual(run(q.nameContains, 'o').map((r) => r.name), ['Notebook', 'Poster', 'Pouch']);
  assert.deepEqual(run(q.nameContains, "x' OR '1'='1"), []);
  assert.equal(run(q.nameContains, '').length, 7);
  assert.match(q.nameContains, /\?/);
  assert.doesNotMatch(q.nameContains, /\$\{/);
});

test('distinctCities', () => {
  assert.deepEqual(run(q.distinctCities).map((r) => r.city), ['Berlin', 'Madrid', 'Paris']);
});
