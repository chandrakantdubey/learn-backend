import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { safeJsonParse, parseJsonObject, stableStringify } = await load(import.meta.url);

test('safeJsonParse returns ok/value', () => {
  assert.deepEqual(safeJsonParse('{"a":1}'), { ok: true, value: { a: 1 } });
  assert.deepEqual(safeJsonParse('null'), { ok: true, value: null });
});

test('safeJsonParse never throws on garbage', () => {
  for (const bad of ['{', '', 'undefined', "{'a':1}", '{"a":1,}']) {
    const r = safeJsonParse(bad);
    assert.equal(r.ok, false, bad);
    assert.equal(typeof r.error, 'string');
  }
});

test('parseJsonObject rejects non-objects', () => {
  for (const text of ['null', '[1]', '1', '"x"', 'true']) {
    assert.deepEqual(parseJsonObject(text), { ok: false, error: 'expected a JSON object' }, text);
  }
  assert.equal(parseJsonObject('{').ok, false);
  assert.deepEqual(parseJsonObject('{"x":[]}'), { ok: true, value: { x: [] } });
});

test('stableStringify sorts keys at every depth', () => {
  assert.equal(stableStringify({ b: 1, a: { d: 1, c: 2 } }), '{"a":{"c":2,"d":1},"b":1}');
  assert.equal(stableStringify({ z: [{ b: 1, a: 2 }] }), '{"z":[{"a":2,"b":1}]}');
});

test('equal objects with different key order serialize identically', () => {
  assert.equal(stableStringify({ x: 1, y: 2 }), stableStringify({ y: 2, x: 1 }));
});

test('matches JSON.stringify semantics for undefined and primitives', () => {
  assert.equal(stableStringify({ a: undefined, b: 1 }), '{"b":1}');
  assert.equal(stableStringify([undefined, 1]), '[null,1]');
  assert.equal(stableStringify('x'), '"x"');
  assert.equal(stableStringify(new Date(0)), '"1970-01-01T00:00:00.000Z"');
});
