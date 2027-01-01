import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { validate } = await load(import.meta.url);

const user = {
  type: 'object',
  properties: {
    name: { type: 'string', trim: true, minLength: 1, maxLength: 10 },
    age: { type: 'integer', min: 0, max: 150, optional: true },
    role: { type: 'string', enum: ['user', 'admin'], default: 'user' },
    email: { type: 'string', pattern: /^[^@\s]+@[^@\s]+$/ },
    tags: { type: 'array', items: { type: 'string', minLength: 1 }, maxItems: 3, optional: true },
    address: { type: 'object', optional: true, properties: { zip: { type: 'string', pattern: /^\d{5}$/ } } },
  },
};

const codes = (r) => r.errors.map((e) => `${e.path}:${e.code}`).sort();

test('accepts a valid value, applies defaults, trims, strips unknown keys', () => {
  const r = validate(user, { name: '  Ann ', email: 'a@b.co', role: undefined, isAdmin: true, __proto__: { x: 1 } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { name: 'Ann', role: 'user', email: 'a@b.co' });
});

test('does not mutate its input', () => {
  const input = { name: ' Ann ', email: 'a@b.co', extra: 1 };
  const copy = structuredClone(input);
  validate(user, input);
  assert.deepEqual(input, copy);
});

test('reports every problem with a path and code', () => {
  const r = validate(user, { name: '', age: 1.5, email: 'nope', tags: ['a', '', 'c', 'd'], address: { zip: '1' } });
  assert.equal(r.ok, false);
  assert.deepEqual(codes(r), ['address.zip:pattern', 'age:type', 'email:pattern', 'name:minLength', 'tags:maxItems']);
});

test('array item errors carry the index', () => {
  const r = validate(user, { name: 'a', email: 'a@b.co', tags: ['ok', ''] });
  assert.deepEqual(codes(r), ['tags[1]:minLength']);
});

test('missing required values are reported as required', () => {
  const r = validate(user, {});
  assert.deepEqual(codes(r), ['email:required', 'name:required']);
});

test('no silent coercion', () => {
  assert.deepEqual(codes(validate(user, { name: 5, email: 'a@b.co' })), ['name:type']);
  assert.deepEqual(codes(validate(user, { name: 'a', email: 'a@b.co', age: '5' })), ['age:type']);
  assert.deepEqual(codes(validate(user, { name: 'a', email: 'a@b.co', age: NaN })), ['age:type']);
});

test('null is rejected unless nullable; arrays and null are not objects', () => {
  assert.deepEqual(codes(validate(user, { name: null, email: 'a@b.co' })), ['name:type']);
  assert.deepEqual(codes(validate(user, null)), [':type']);
  assert.deepEqual(codes(validate(user, [])), [':type']);
  const s = { type: 'object', properties: { note: { type: 'string', nullable: true } } };
  assert.deepEqual(validate(s, { note: null }), { ok: true, value: { note: null } });
});

test('number bounds and enum', () => {
  assert.deepEqual(codes(validate(user, { name: 'a', email: 'a@b.co', age: -1 })), ['age:min']);
  assert.deepEqual(codes(validate(user, { name: 'a', email: 'a@b.co', age: 151 })), ['age:max']);
  assert.deepEqual(codes(validate(user, { name: 'a', email: 'a@b.co', role: 'root' })), ['role:enum']);
});

test('trim applies before length checks', () => {
  assert.deepEqual(codes(validate(user, { name: '   ', email: 'a@b.co' })), ['name:minLength']);
});

test('root-level non-object schemas and nested arrays of objects', () => {
  const order = { type: 'object', properties: { items: { type: 'array', minItems: 1, items: { type: 'object', properties: { sku: { type: 'string' }, qty: { type: 'integer', min: 1 } } } } } };
  assert.deepEqual(codes(validate(order, { items: [] })), ['items:minItems']);
  assert.deepEqual(codes(validate(order, { items: [{ sku: 'a', qty: 0 }, { qty: 1 }] })), ['items[0].qty:min', 'items[1].sku:required']);
  assert.deepEqual(validate({ type: 'integer', min: 1 }, 3), { ok: true, value: 3 });
});

test('inherited properties are not read from input', () => {
  const input = Object.create({ name: 'inherited' });
  input.email = 'a@b.co';
  assert.deepEqual(codes(validate(user, input)), ['name:required']);
});
