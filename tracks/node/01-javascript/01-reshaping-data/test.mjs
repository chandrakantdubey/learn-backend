import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { groupBy, indexBy, countBy, pick, omit } = await load(import.meta.url);

const rows = [
  { id: 1, team: 'a' },
  { id: 2, team: 'b' },
  { id: 3, team: 'a' },
];

test('groupBy returns a Map of arrays in input order', () => {
  const g = groupBy(rows, (r) => r.team);
  assert.ok(g instanceof Map);
  assert.deepEqual(g.get('a'), [rows[0], rows[2]]);
  assert.deepEqual([...g.keys()], ['a', 'b']);
});

test('indexBy keeps the last item for a duplicate key', () => {
  const m = indexBy(rows, (r) => r.team);
  assert.equal(m.get('a').id, 3);
  assert.equal(m.size, 2);
});

test('countBy counts per key', () => {
  assert.deepEqual([...countBy(rows, (r) => r.team)], [['a', 2], ['b', 1]]);
});

test('hostile keys are safe in Map-based helpers', () => {
  const g = groupBy([{ k: '__proto__' }, { k: 'constructor' }], (r) => r.k);
  assert.equal(g.size, 2);
});

test('pick keeps only listed own keys and does not mutate', () => {
  const src = { id: 1, name: 'x', passwordHash: 'h' };
  assert.deepEqual(pick(src, ['id', 'name', 'missing']), { id: 1, name: 'x' });
  assert.deepEqual(src, { id: 1, name: 'x', passwordHash: 'h' });
});

test('pick ignores inherited properties and never touches the prototype', () => {
  const src = Object.create({ inherited: 1 });
  src.own = 2;
  assert.deepEqual(pick(src, ['inherited', 'own']), { own: 2 });
  const out = pick({}, ['__proto__']);
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
  assert.equal(Object.keys(out).length, 0);
});

test('omit removes keys without mutating', () => {
  const src = { id: 1, secret: 's', n: 2 };
  assert.deepEqual(omit(src, ['secret']), { id: 1, n: 2 });
  assert.equal(src.secret, 's');
});
