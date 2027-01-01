import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createLamport, createVector, compareVectors } = await load(import.meta.url);

test('lamport: local events increment', () => {
  const c = createLamport();
  assert.equal(c.time, 0);
  assert.equal(c.tick(), 1);
  assert.equal(c.send(), 2);
  assert.equal(c.time, 2);
});

test('lamport: receive jumps past the remote time', () => {
  const c = createLamport();
  c.tick();
  assert.equal(c.receive(10), 11);
  assert.equal(c.receive(3), 12);
});

test('vector: send returns a copy', () => {
  const a = createVector('a');
  const sent = a.send();
  assert.deepEqual(sent, { a: 1 });
  sent.a = 99;
  assert.deepEqual(a.snapshot(), { a: 1 });
});

test('vector: receive merges then increments own entry', () => {
  const a = createVector('a');
  const b = createVector('b');
  a.tick();
  a.tick();
  b.tick();
  b.receive(a.send());
  assert.deepEqual(b.snapshot(), { a: 3, b: 2 });
});

test('compareVectors', () => {
  assert.equal(compareVectors({ a: 1 }, { a: 1 }), 'equal');
  assert.equal(compareVectors({}, {}), 'equal');
  assert.equal(compareVectors({ a: 1 }, { a: 2 }), 'before');
  assert.equal(compareVectors({ a: 2, b: 1 }, { a: 1 }), 'after');
  assert.equal(compareVectors({ a: 1 }, { a: 1, b: 1 }), 'before');
  assert.equal(compareVectors({ a: 2 }, { b: 1 }), 'concurrent');
});

test('causality: a message makes the receive after the send; independent writes are concurrent', () => {
  const a = createVector('a');
  const b = createVector('b');
  const c = createVector('c');
  const m = a.send();
  b.receive(m);
  assert.equal(compareVectors(m, b.snapshot()), 'before');
  c.tick();
  assert.equal(compareVectors(b.snapshot(), c.snapshot()), 'concurrent');
});
