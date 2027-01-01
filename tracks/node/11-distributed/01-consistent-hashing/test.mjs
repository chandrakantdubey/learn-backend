import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createRing } = await load(import.meta.url);

const keys = Array.from({ length: 5000 }, (_, i) => `key-${i}`);

test('empty ring', () => {
  const ring = createRing();
  assert.equal(ring.getNode('a'), undefined);
  assert.deepEqual(ring.getNodes('a', 2), []);
});

test('lookups are deterministic and add/remove are idempotent', () => {
  const ring = createRing();
  ring.addNode('a');
  ring.addNode('a');
  ring.addNode('b');
  assert.deepEqual(ring.nodes.sort(), ['a', 'b']);
  const first = keys.map((k) => ring.getNode(k));
  assert.deepEqual(keys.map((k) => ring.getNode(k)), first);
  ring.removeNode('zzz');
  assert.deepEqual(ring.nodes.sort(), ['a', 'b']);
});

test('load is spread across nodes', () => {
  const ring = createRing({ vnodes: 200 });
  for (const n of ['a', 'b', 'c', 'd']) ring.addNode(n);
  const counts = {};
  for (const k of keys) counts[ring.getNode(k)] = (counts[ring.getNode(k)] ?? 0) + 1;
  for (const n of ['a', 'b', 'c', 'd']) {
    assert.ok(counts[n] > 5000 * 0.15 && counts[n] < 5000 * 0.35, `${n} owns ${counts[n]}`);
  }
});

test('adding a node moves only keys to the new node, about 1/N of them', () => {
  const ring = createRing({ vnodes: 200 });
  for (const n of ['a', 'b', 'c', 'd']) ring.addNode(n);
  const before = keys.map((k) => ring.getNode(k));
  ring.addNode('e');
  let moved = 0;
  keys.forEach((k, i) => {
    const now = ring.getNode(k);
    if (now !== before[i]) {
      moved++;
      assert.equal(now, 'e');
    }
  });
  assert.ok(moved > 5000 * 0.1 && moved < 5000 * 0.3, `moved ${moved}`);
});

test('removing a node only moves the keys it owned', () => {
  const ring = createRing({ vnodes: 100 });
  for (const n of ['a', 'b', 'c']) ring.addNode(n);
  const before = keys.map((k) => ring.getNode(k));
  ring.removeNode('b');
  keys.forEach((k, i) => {
    if (before[i] !== 'b') assert.equal(ring.getNode(k), before[i]);
    else assert.notEqual(ring.getNode(k), 'b');
  });
});

test('getNodes returns distinct owners starting with the primary', () => {
  const ring = createRing({ vnodes: 50 });
  for (const n of ['a', 'b', 'c']) ring.addNode(n);
  for (const k of keys.slice(0, 200)) {
    const owners = ring.getNodes(k, 3);
    assert.equal(owners.length, 3);
    assert.equal(new Set(owners).size, 3);
    assert.equal(owners[0], ring.getNode(k));
  }
  assert.equal(ring.getNodes('x', 10).length, 3);
});
