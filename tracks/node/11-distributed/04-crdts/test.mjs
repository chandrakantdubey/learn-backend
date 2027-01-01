import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createGCounter, createPNCounter, createLWWRegister, createORSet } = await load(import.meta.url);

test('g-counter converges and merge is idempotent and commutative', () => {
  const a = createGCounter('a');
  const b = createGCounter('b');
  a.increment(3);
  b.increment(4);
  a.merge(b);
  b.merge(a);
  assert.equal(a.value, 7);
  assert.equal(b.value, 7);
  a.merge(b);
  a.merge(b);
  assert.equal(a.value, 7);
  assert.deepEqual(a.state, { a: 3, b: 4 });
});

test('g-counter merge does not alias the other replica', () => {
  const a = createGCounter('a');
  const b = createGCounter('b');
  b.increment(1);
  a.merge(b);
  b.increment(5);
  assert.equal(a.value, 1);
});

test('pn-counter supports decrement and converges', () => {
  const a = createPNCounter('a');
  const b = createPNCounter('b');
  a.increment(10);
  b.decrement(3);
  a.merge(b);
  b.merge(a);
  assert.equal(a.value, 7);
  assert.equal(b.value, 7);
});

test('lww-register: latest timestamp wins, ties break by replica id', () => {
  let ta = 1;
  let tb = 2;
  const a = createLWWRegister('a', () => ta);
  const b = createLWWRegister('b', () => tb);
  a.set('old');
  b.set('new');
  a.merge(b);
  b.merge(a);
  assert.equal(a.value, 'new');
  assert.equal(b.value, 'new');
  tb = 5;
  ta = 5;
  a.set('from-a');
  b.set('from-b');
  a.merge(b);
  b.merge(a);
  assert.equal(a.value, 'from-b');
  assert.equal(b.value, 'from-b');
});

test('or-set: add, remove, has, values', () => {
  const s = createORSet('a');
  s.add('x');
  s.add('y');
  s.remove('x');
  assert.equal(s.has('x'), false);
  assert.deepEqual(s.values, ['y']);
  s.add('x');
  assert.equal(s.has('x'), true);
});

test('or-set: a concurrent add survives a remove on another replica', () => {
  const a = createORSet('a');
  const b = createORSet('b');
  a.add('x');
  b.merge(a);
  b.remove('x'); // b removes the tag it observed
  a.add('x'); // a concurrently adds a new tag
  a.merge(b);
  b.merge(a);
  assert.equal(a.has('x'), true);
  assert.equal(b.has('x'), true);
});

test('or-set: observed remove propagates', () => {
  const a = createORSet('a');
  const b = createORSet('b');
  a.add('x');
  b.merge(a);
  b.remove('x');
  a.merge(b);
  assert.equal(a.has('x'), false);
});
