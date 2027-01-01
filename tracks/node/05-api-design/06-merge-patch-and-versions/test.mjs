import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { applyMergePatch, createStore } = await load(import.meta.url);

test('RFC 7396 examples', () => {
  const target = { title: 'Goodbye!', author: { givenName: 'John', familyName: 'Doe' }, tags: ['example', 'sample'], content: 'This will be unchanged' };
  const patch = { title: 'Hello!', phoneNumber: '+01-123-456-7890', author: { familyName: null }, tags: ['example'] };
  assert.deepEqual(applyMergePatch(target, patch), {
    title: 'Hello!',
    author: { givenName: 'John' },
    tags: ['example'],
    content: 'This will be unchanged',
    phoneNumber: '+01-123-456-7890',
  });
});

test('null deletes, absent keys are untouched, nested merge', () => {
  assert.deepEqual(applyMergePatch({ a: 1, b: { c: 2, d: 3 } }, { a: null, b: { c: 9 } }), { b: { c: 9, d: 3 } });
  assert.deepEqual(applyMergePatch({ a: 1 }, {}), { a: 1 });
});

test('non-object patches replace the target', () => {
  assert.deepEqual(applyMergePatch({ a: 1 }, ['x']), ['x']);
  assert.equal(applyMergePatch({ a: 1 }, 'text'), 'text');
  assert.deepEqual(applyMergePatch('str', { a: 1 }), { a: 1 });
  assert.deepEqual(applyMergePatch({ a: { b: 1 } }, { a: 5 }), { a: 5 });
  assert.deepEqual(applyMergePatch({ a: 5 }, { a: { b: { c: null } } }), { a: { b: {} } });
});

test('inputs are not mutated and results do not alias them', () => {
  const target = { a: { b: 1 }, list: [1] };
  const patch = { a: { c: { deep: true } }, extra: { x: 1 } };
  const out = applyMergePatch(target, patch);
  assert.deepEqual(target, { a: { b: 1 }, list: [1] });
  out.extra.x = 99;
  out.a.c.deep = false;
  assert.equal(patch.extra.x, 1);
  assert.equal(patch.a.c.deep, true);
});

test('__proto__ in a patch cannot pollute prototypes', () => {
  const patch = JSON.parse('{"__proto__":{"polluted":true},"ok":1}');
  const out = applyMergePatch({}, patch);
  assert.equal(({}).polluted, undefined);
  assert.equal(out.polluted, undefined);
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
  assert.equal(out.ok, 1);
});

test('store: create/get and duplicates', () => {
  const s = createStore();
  assert.deepEqual(s.create('1', { name: 'a' }), { id: '1', data: { name: 'a' }, version: 1 });
  assert.deepEqual(s.get('1'), { id: '1', data: { name: 'a' }, version: 1 });
  assert.equal(s.get('missing'), undefined);
  assert.throws(() => s.create('1', {}), (e) => e.code === 'exists');
});

test('store: update applies the patch and bumps the version', () => {
  const s = createStore();
  s.create('1', { name: 'a', note: 'x' });
  const r = s.update('1', { name: 'b', note: null }, 1);
  assert.deepEqual(r, { id: '1', data: { name: 'b' }, version: 2 });
  assert.deepEqual(s.get('1'), r);
});

test('store: the lost-update scenario is detected', () => {
  const s = createStore();
  s.create('1', { qty: 1, label: 'x' });
  const seenByA = s.get('1');
  const seenByB = s.get('1');
  s.update('1', { qty: 5 }, seenByA.version);
  assert.throws(() => s.update('1', { label: 'y' }, seenByB.version), (e) => e.code === 'version_conflict');
  assert.deepEqual(s.get('1').data, { qty: 5, label: 'x' });
  const fresh = s.get('1');
  assert.equal(s.update('1', { label: 'y' }, fresh.version).version, 3);
});

test('store: missing record and missing precondition', () => {
  const s = createStore();
  assert.throws(() => s.update('nope', {}, 1), (e) => e.code === 'not_found');
  s.create('1', {});
  assert.throws(() => s.update('1', { a: 1 }), (e) => e.code === 'precondition_required');
  assert.equal(s.get('1').version, 1);
});

test('store: returned records do not alias internal state', () => {
  const s = createStore();
  const created = s.create('1', { nested: { n: 1 } });
  created.data.nested.n = 99;
  const got = s.get('1');
  got.data.nested.n = 42;
  got.version = 1000;
  assert.deepEqual(s.get('1'), { id: '1', data: { nested: { n: 1 } }, version: 1 });
});
