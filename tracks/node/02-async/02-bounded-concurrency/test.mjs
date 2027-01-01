import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { mapSeries, mapLimit, settle } = await load(import.meta.url);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function tracker() {
  let active = 0;
  let peak = 0;
  return {
    get peak() { return peak; },
    async run(value, ms = 5) {
      active++;
      peak = Math.max(peak, active);
      await sleep(ms);
      active--;
      return value;
    },
  };
}

test('mapSeries runs one at a time, in order', async () => {
  const t = tracker();
  const out = await mapSeries([1, 2, 3], (x, i) => t.run(x * 10 + i));
  assert.deepEqual(out, [10, 21, 32]);
  assert.equal(t.peak, 1);
});

test('mapLimit never exceeds the limit but does use it', async () => {
  const t = tracker();
  const out = await mapLimit([1, 2, 3, 4, 5, 6, 7], 3, (x) => t.run(x));
  assert.deepEqual(out, [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(t.peak, 3);
});

test('mapLimit keeps input order even when completion order differs', async () => {
  const out = await mapLimit([30, 1, 15], 3, async (ms) => { await sleep(ms); return ms; });
  assert.deepEqual(out, [30, 1, 15]);
});

test('mapLimit handles empty input and limit larger than input', async () => {
  assert.deepEqual(await mapLimit([], 4, (x) => x), []);
  assert.deepEqual(await mapLimit([1, 2], 10, (x) => x + 1), [2, 3]);
});

test('mapLimit rejects on first error and stops starting work', async () => {
  const started = [];
  await assert.rejects(
    mapLimit([1, 2, 3, 4, 5, 6, 7, 8], 2, async (x) => {
      started.push(x);
      await sleep(5);
      if (x === 2) throw new Error('bad 2');
      return x;
    }),
    /bad 2/,
  );
  await sleep(40);
  assert.ok(started.length < 8, `started ${started.length} of 8 after failure`);
});

test('mapLimit validates limit', async () => {
  await assert.rejects(mapLimit([1], 0, (x) => x), RangeError);
});

test('settle returns every outcome in order', async () => {
  const out = await settle([1, 2, 3], 2, async (x) => { if (x === 2) throw new Error('two'); return x; });
  assert.equal(out[0].status, 'fulfilled');
  assert.equal(out[0].value, 1);
  assert.equal(out[1].status, 'rejected');
  assert.match(out[1].reason.message, /two/);
  assert.deepEqual(out[2], { status: 'fulfilled', value: 3 });
});
