import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
import { snippetA, snippetB, snippetC, snippetD } from './snippets.mjs';
const { expectedA, expectedB, expectedC, expectedD } = await load(import.meta.url);

test('A: nextTick, promise and timer ordering', async () => {
  assert.deepEqual(expectedA, await snippetA());
});
test('B: code after await is a microtask', async () => {
  assert.deepEqual(expectedB, await snippetB());
});
test('C: inside an I/O callback', async () => {
  assert.deepEqual(expectedC, await snippetC());
});
test('D: a blocked loop delays timers', async () => {
  assert.deepEqual(expectedD, await snippetD());
});
