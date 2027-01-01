import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { validateToolCall, runAgent } = await load(import.meta.url);

const tools = {
  get_weather: {
    params: {
      city: { type: 'string', required: true },
      units: { type: 'string', enum: ['c', 'f'] },
      days: { type: 'integer', min: 1, max: 7 },
    },
    handler: async ({ city }) => ({ city, temp: 21 }),
  },
  broken: { params: {}, handler: async () => { throw new Error('secret db password in message'); } },
};

test('valid call, with arguments as an object or a JSON string', () => {
  assert.deepEqual(validateToolCall({ name: 'get_weather', arguments: { city: 'Oslo', days: 3 } }, tools), { ok: true, args: { city: 'Oslo', days: 3 } });
  assert.deepEqual(validateToolCall({ name: 'get_weather', arguments: '{"city":"Oslo","units":"c"}' }, tools), { ok: true, args: { city: 'Oslo', units: 'c' } });
});

test('unknown tools, including prototype names', () => {
  for (const name of ['rm_rf', 'toString', '__proto__', 'constructor']) {
    assert.deepEqual(validateToolCall({ name, arguments: {} }, tools), { ok: false, errors: { tool: 'unknown_tool' } }, name);
  }
});

test('arguments must be a JSON object', () => {
  for (const args of ['{nope', '[1]', 'null', '"x"', null, [1], 5]) {
    assert.deepEqual(validateToolCall({ name: 'broken', arguments: args }, tools), { ok: false, errors: { arguments: 'invalid_json' } }, String(args));
  }
});

test('argument errors are reported together', () => {
  const r = validateToolCall({ name: 'get_weather', arguments: { units: 'k', days: 1.5, extra: 1 } }, tools);
  assert.deepEqual(r, { ok: false, errors: { city: 'required', units: 'enum', days: 'type', extra: 'unknown_argument' } });
  assert.equal(validateToolCall({ name: 'get_weather', arguments: { city: 'x', days: 0 } }, tools).errors.days, 'min');
  assert.equal(validateToolCall({ name: 'get_weather', arguments: { city: 'x', days: 8 } }, tools).errors.days, 'max');
  assert.equal(validateToolCall({ name: 'get_weather', arguments: { city: 5 } }, tools).errors.city, 'type');
  assert.equal(validateToolCall({ name: 'get_weather', arguments: { city: 'x', days: '3' } }, tools).errors.days, 'type');
});

const scripted = (...replies) => {
  let i = 0;
  const seen = [];
  const model = async (messages) => { seen.push(messages); return replies[Math.min(i++, replies.length - 1)]; };
  model.seen = seen;
  return model;
};

test('agent answers directly', async () => {
  const r = await runAgent({ model: scripted({ type: 'final', content: 'hi' }), tools, input: 'hello' });
  assert.deepEqual(r, { status: 'done', output: 'hi', messages: [{ role: 'user', content: 'hello' }], steps: 1 });
});

test('agent calls a tool and continues with the result', async () => {
  const model = scripted({ type: 'tool_call', name: 'get_weather', arguments: '{"city":"Oslo"}' }, { type: 'final', content: 'It is 21 degrees' });
  const r = await runAgent({ model, tools, input: 'weather?' });
  assert.equal(r.status, 'done');
  assert.equal(r.steps, 2);
  assert.deepEqual(r.messages.slice(1), [
    { role: 'assistant', toolCall: { name: 'get_weather', arguments: '{"city":"Oslo"}' } },
    { role: 'tool', name: 'get_weather', result: { city: 'Oslo', temp: 21 } },
  ]);
  assert.equal(model.seen[1].length, 3);
});

test('the model gets a copy of the messages, not the live array', async () => {
  const model = scripted({ type: 'tool_call', name: 'get_weather', arguments: { city: 'x' } }, { type: 'final', content: 'ok' });
  await runAgent({ model, tools, input: 'q' });
  assert.equal(model.seen[0].length, 1);
});

test('invalid calls are not executed and the error is fed back', async () => {
  let called = false;
  const guarded = { t: { params: { n: { type: 'integer', required: true } }, handler: async () => { called = true; } } };
  const model = scripted({ type: 'tool_call', name: 't', arguments: { n: 'ten' } }, { type: 'tool_call', name: 'nope', arguments: {} }, { type: 'final', content: 'gave up' });
  const r = await runAgent({ model, tools: guarded, input: 'x' });
  assert.equal(called, false);
  assert.deepEqual(r.messages[2], { role: 'tool', name: 't', error: { n: 'type' } });
  assert.deepEqual(r.messages[4], { role: 'tool', name: 'nope', error: { tool: 'unknown_tool' } });
  assert.equal(r.status, 'done');
});

test('handler failures are reported without leaking the exception message', async () => {
  const model = scripted({ type: 'tool_call', name: 'broken', arguments: {} }, { type: 'final', content: 'sorry' });
  const r = await runAgent({ model, tools, input: 'x' });
  assert.deepEqual(r.messages[2], { role: 'tool', name: 'broken', error: { handler: 'failed' } });
  assert.ok(!JSON.stringify(r.messages).includes('secret'));
});

test('runaway loops stop at maxSteps', async () => {
  const model = scripted({ type: 'tool_call', name: 'get_weather', arguments: { city: 'x' } });
  const r = await runAgent({ model, tools, input: 'x', maxSteps: 3 });
  assert.equal(r.status, 'max_steps');
  assert.equal(r.steps, 3);
  assert.equal(model.seen.length, 3);
});

test('a malformed model reply is an error', async () => {
  const r = await runAgent({ model: scripted({ type: 'banana' }), tools, input: 'x' });
  assert.deepEqual([r.status, r.reason], ['error', 'bad_model_reply']);
  const r2 = await runAgent({ model: scripted(undefined), tools, input: 'x' });
  assert.equal(r2.status, 'error');
});
