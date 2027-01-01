import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { load } from '../../../../tools/load.mjs';
const { QueryError, parseListQuery, toSql } = await load(import.meta.url);

const config = {
  sortable: ['price', 'name', 'createdAt'],
  defaultSort: '-createdAt',
  maxLimit: 100,
  defaultLimit: 20,
  filterable: {
    status: { type: 'enum', values: ['active', 'archived'] },
    minPrice: { type: 'number', column: 'price', op: '>=' },
    inStock: { type: 'bool', column: 'in_stock' },
    q: { type: 'string', column: 'name', op: 'LIKE' },
  },
};
const columnMap = { createdAt: 'created_at' };

function errorsOf(query) {
  try {
    parseListQuery(query, config);
  } catch (err) {
    assert.ok(err instanceof QueryError);
    return err.errors.map((e) => e.param).sort();
  }
  assert.fail('expected QueryError');
}

test('defaults', () => {
  assert.deepEqual(parseListQuery({}, config), { sort: [{ field: 'createdAt', dir: 'desc' }], filters: [], limit: 20 });
});

test('parses sort, filters (in config order) and limit with types', () => {
  const parsed = parseListQuery({ minPrice: '10.5', status: 'active', sort: '-price,name', limit: '25', inStock: 'false' }, config);
  assert.deepEqual(parsed.sort, [{ field: 'price', dir: 'desc' }, { field: 'name', dir: 'asc' }]);
  assert.deepEqual(parsed.filters, [
    { name: 'status', value: 'active' },
    { name: 'minPrice', value: 10.5 },
    { name: 'inStock', value: false },
  ]);
  assert.equal(parsed.limit, 25);
});

test('rejects unknown parameters, not ignores them', () => {
  assert.deepEqual(errorsOf({ stauts: 'active' }), ['stauts']);
});

test('rejects bad values with one error per parameter', () => {
  assert.deepEqual(errorsOf({ status: 'deleted', minPrice: 'abc', inStock: 'yes', limit: '0' }), ['inStock', 'limit', 'minPrice', 'status']);
  assert.deepEqual(errorsOf({ limit: '101' }), ['limit']);
  assert.deepEqual(errorsOf({ limit: '1.5' }), ['limit']);
  assert.deepEqual(errorsOf({ minPrice: '' }), ['minPrice']);
});

test('sort allow-list, duplicates and hostile input', () => {
  assert.deepEqual(errorsOf({ sort: 'password' }), ['sort']);
  assert.deepEqual(errorsOf({ sort: 'price,-price' }), ['sort']);
  assert.deepEqual(errorsOf({ sort: 'price; DROP TABLE products' }), ['sort']);
  assert.deepEqual(errorsOf({ sort: 'constructor' }), ['sort']);
});

test('repeated parameters (arrays) are rejected', () => {
  assert.deepEqual(errorsOf({ status: ['active', 'archived'] }), ['status']);
});

test('toSql builds a parameterized query with mapped columns', () => {
  const parsed = parseListQuery({ status: 'active', minPrice: '10', sort: '-price,createdAt', inStock: 'true' }, config);
  const { sql, params } = toSql(parsed, config, 'products', columnMap);
  assert.equal(sql, 'SELECT * FROM products WHERE status = ? AND price >= ? AND in_stock = ? ORDER BY price DESC, created_at ASC LIMIT ?');
  assert.deepEqual(params, ['active', 10, 1, 20]);
});

test('toSql without filters or sort', () => {
  const { sql, params } = toSql({ sort: [], filters: [], limit: 5 }, config, 'products');
  assert.equal(sql, 'SELECT * FROM products LIMIT ?');
  assert.deepEqual(params, [5]);
});

test('LIKE values are escaped and the generated SQL really runs', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price REAL, status TEXT, in_stock INTEGER, created_at TEXT)');
  const ins = db.prepare('INSERT INTO products (name, price, status, in_stock, created_at) VALUES (?, ?, ?, ?, ?)');
  ins.run('100% cotton', 10, 'active', 1, '2024-01-03');
  ins.run('1000 pins', 5, 'active', 1, '2024-01-02');
  ins.run('under_score', 20, 'archived', 0, '2024-01-01');
  const run = (query) => {
    const { sql, params } = toSql(parseListQuery(query, config), config, 'products', columnMap);
    return db.prepare(sql).all(...params).map((r) => r.name);
  };
  assert.deepEqual(run({ q: '100%' }), ['100% cotton']);
  assert.deepEqual(run({ q: '_' }), ['under_score']);
  assert.deepEqual(run({ status: 'active', sort: 'price' }), ['1000 pins', '100% cotton']);
  assert.deepEqual(run({ inStock: 'false' }), ['under_score']);
  assert.deepEqual(run({}), ['100% cotton', '1000 pins', 'under_score']);
  assert.deepEqual(run({ limit: '1' }), ['100% cotton']);
});
