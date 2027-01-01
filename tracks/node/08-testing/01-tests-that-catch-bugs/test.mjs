import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
import { correct, mutants } from './subject.mjs';
const { check } = await load(import.meta.url);

test('your checks pass against the correct implementation', () => {
  check(correct, assert);
});

test('your checks catch every mutant', () => {
  const survivors = [];
  for (const [name, impl] of Object.entries(mutants)) {
    try {
      check(impl, assert);
      survivors.push(name);
    } catch {
      // caught: good
    }
  }
  assert.deepEqual(survivors, [], `Surviving mutants (write a test that fails for each):\n  - ${survivors.join('\n  - ')}`);
});
