import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { runEvals, compareRuns, gate } = await load(import.meta.url);

const answers = { capital: 'The capital of France is Paris.', sum: ' 4 ', json: '{"user":{"tags":["a","b"],"age":30}}', bad: 'not json' };
const system = async (input) => {
  if (input === 'explode') throw new Error('upstream 500');
  return answers[input];
};

test('scorers: exact, contains, regex, json', async () => {
  const report = await runEvals([
    { id: 'exact', input: 'sum', expect: { type: 'exact', value: '4' } },
    { id: 'contains', input: 'capital', expect: { type: 'contains', value: 'PARIS' } },
    { id: 'contains-all', input: 'capital', expect: { type: 'contains', value: ['france', 'paris'] } },
    { id: 'contains-missing', input: 'capital', expect: { type: 'contains', value: ['paris', 'berlin'] } },
    { id: 'regex', input: 'sum', expect: { type: 'regex', value: '^\\s*\\d\\s*$' } },
    { id: 'json', input: 'json', expect: { type: 'json', path: 'user.tags.1', value: 'b' } },
    { id: 'json-object', input: 'json', expect: { type: 'json', path: 'user', value: { tags: ['a', 'b'], age: 30 } } },
    { id: 'json-missing', input: 'json', expect: { type: 'json', path: 'user.email', value: 'x' } },
    { id: 'json-invalid', input: 'bad', expect: { type: 'json', path: 'a', value: 1 } },
  ], system);
  assert.deepEqual(report.results.map((r) => [r.id, r.pass]), [
    ['exact', true], ['contains', true], ['contains-all', true], ['contains-missing', false], ['regex', true],
    ['json', true], ['json-object', true], ['json-missing', false], ['json-invalid', false],
  ]);
  assert.equal(report.total, 9);
  assert.equal(report.passed, 6);
  assert.equal(report.failed, 3);
  assert.equal(report.passRate, 6 / 9);
});

test('errors fail the case without stopping the run', async () => {
  const report = await runEvals([
    { id: 'a', input: 'explode', expect: { type: 'exact', value: 'x' } },
    { id: 'b', input: 'sum', expect: { type: 'exact', value: '4' } },
    { id: 'c', input: 'sum', expect: { type: 'telepathy', value: '4' } },
  ], system);
  assert.deepEqual(report.results[0], { id: 'a', pass: false, output: '', error: 'upstream 500' });
  assert.equal(report.results[1].pass, true);
  assert.deepEqual([report.results[2].pass, report.results[2].error], [false, 'unknown expectation']);
});

test('cases run one at a time in order, and no cases is a zero rate', async () => {
  const order = [];
  let running = 0;
  let peak = 0;
  const slow = async (input) => {
    order.push(input);
    peak = Math.max(peak, ++running);
    await new Promise((r) => setTimeout(r, 2));
    running--;
    return input;
  };
  await runEvals([1, 2, 3].map((n) => ({ id: `c${n}`, input: String(n), expect: { type: 'exact', value: String(n) } })), slow);
  assert.deepEqual(order, ['1', '2', '3']);
  assert.equal(peak, 1);
  assert.deepEqual(await runEvals([], system), { total: 0, passed: 0, failed: 0, passRate: 0, results: [] });
});

const run = (spec) => ({ results: Object.entries(spec).map(([id, pass]) => ({ id, pass })) });

test('compareRuns finds regressions, fixes, additions and removals', () => {
  const baseline = run({ a: true, b: false, c: true, gone: true });
  const current = run({ a: false, b: true, c: true, fresh: false });
  assert.deepEqual(compareRuns(baseline, current), { regressions: ['a'], fixes: ['b'], added: ['fresh'], removed: ['gone'] });
});

test('gate checks the pass rate and regressions', () => {
  const baseline = { ...run({ a: true, b: true }), passRate: 1 };
  const worse = { ...run({ a: false, b: true }), passRate: 0.5 };
  assert.deepEqual(gate(worse, baseline), { ok: false, reasons: ['pass rate 0.5 is below 0.9', 'regressions: a'] });
  assert.deepEqual(gate(worse, baseline, { minPassRate: 0.5, maxRegressions: 1 }), { ok: true, reasons: [] });
  assert.deepEqual(gate(worse, null, { minPassRate: 0.4 }), { ok: true, reasons: [] });
  assert.deepEqual(gate({ ...run({ a: true }), passRate: 1 }, baseline), { ok: true, reasons: [] });
});
