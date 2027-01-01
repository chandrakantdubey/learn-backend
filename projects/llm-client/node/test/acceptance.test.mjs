import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../../tools/project.mjs';
import { startFakeLlm, reply, toolReply, error, sseData, delta } from './fake-llm.mjs';
const { LlmError, parseSse, createLlmClient, runAgent, trimToBudget, extractJson, generateStructured } = await loadProject(import.meta.url);

const servers = [];
after(() => { for (const s of servers) s.close(); });
async function fake(script) { const s = await startFakeLlm(script); servers.push(s); return s; }
function client(server, options = {}) {
  const sleeps = [];
  const c = createLlmClient({ baseUrl: server.baseUrl, apiKey: 'sk-test', model: 'test-model', sleep: async (ms) => { sleeps.push(ms); }, timeoutMs: 2000, ...options });
  return Object.assign(c, { sleeps });
}
const user = (content) => [{ role: 'user', content }];
const collect = async (iterable) => { const out = []; for await (const x of iterable) out.push(x); return out; };
const bytes = (s) => Buffer.from(s);
async function* oneByOne(text) { for (const b of Buffer.from(text)) yield Buffer.from([b]); }

// ------------------------------------------------------------------ SSE parser

test('parseSse: basic events, default event name, ids', async () => {
  const events = await collect(parseSse([bytes('data: one\n\nevent: ping\ndata: two\nid: 7\n\n')]));
  assert.deepEqual(events, [{ event: 'message', data: 'one', id: undefined }, { event: 'ping', data: 'two', id: '7' }]);
});

test('parseSse: multi-line data, only one leading space removed, comments and unknown fields ignored', async () => {
  const input = ': keep-alive\ndata:  two spaces\ndata:no-space\nretry: 5000\nfoo: bar\ndata\n\n';
  assert.deepEqual(await collect(parseSse([input])), [{ event: 'message', data: ' two spaces\nno-space\n', id: undefined }]);
});

test('parseSse: an event with an empty data line is dispatched, one without data is not', async () => {
  assert.deepEqual((await collect(parseSse(['data:\n\n']))).map((e) => e.data), ['']);
  assert.deepEqual(await collect(parseSse(['event: x\n\n: comment\n\n'])), []);
});

test('parseSse: \\n, \\r\\n and \\r line endings, including \\r\\n split across chunks', async () => {
  for (const nl of ['\n', '\r\n', '\r']) {
    assert.deepEqual((await collect(parseSse([`data: a${nl}data: b${nl}${nl}data: c${nl}${nl}`]))).map((e) => e.data), ['a\nb', 'c'], JSON.stringify(nl));
  }
  assert.deepEqual((await collect(parseSse(['data: x\r', '\n\r', '\ndata: y\r\n\r\n']))).map((e) => e.data), ['x', 'y']);
});

test('parseSse: any chunking gives the same events, even one byte at a time', async () => {
  const text = 'data: {"a":1}\n\nevent: e\ndata: héllo ✓ 🙂\n\n: c\ndata: last\n\n';
  const whole = await collect(parseSse([text]));
  assert.equal(whole.length, 3);
  assert.deepEqual(await collect(parseSse(oneByOne(text))), whole);
  assert.equal(whole[1].data, 'héllo ✓ 🙂');
});

test('parseSse: accepts async iterables, strings and Uint8Arrays', async () => {
  async function* gen() { yield 'data: a\n\n'; yield new Uint8Array(Buffer.from('data: b\n\n')); yield Buffer.from('data: c\n\n'); }
  assert.deepEqual((await collect(parseSse(gen()))).map((e) => e.data), ['a', 'b', 'c']);
});

test('parseSse: a partial event at the end of the stream is discarded; a BOM is ignored', async () => {
  assert.deepEqual((await collect(parseSse(['data: done\n\ndata: cut off']))).map((e) => e.data), ['done']);
  assert.deepEqual((await collect(parseSse([Buffer.from('\uFEFFdata: x\n\n')]))).map((e) => e.data), ['x']);
});

// ------------------------------------------------------------------ complete()

test('complete: request shape and parsed response', async () => {
  const server = await fake([reply('Hello there')]);
  const c = client(server);
  const out = await c.complete(user('Hi'), { temperature: 0.2, maxTokens: 50 });
  assert.equal(out.content, 'Hello there');
  assert.equal(out.finishReason, 'stop');
  assert.deepEqual(out.usage, { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 });
  assert.deepEqual(out.toolCalls, []);
  const req = server.requests[0];
  assert.equal(req.method, 'POST');
  assert.equal(req.url, '/v1/chat/completions');
  assert.equal(req.headers.authorization, 'Bearer sk-test');
  assert.match(req.headers['content-type'], /application\/json/);
  assert.deepEqual(req.body, { model: 'test-model', messages: user('Hi'), stream: false, temperature: 0.2, max_tokens: 50 });
});

test('complete: optional fields are omitted when not given; baseUrl trailing slash is fine', async () => {
  const server = await fake([reply('x')]);
  await client(server, { baseUrl: `${server.baseUrl}/` }).complete(user('Hi'));
  assert.deepEqual(Object.keys(server.requests[0].body).sort(), ['messages', 'model', 'stream']);
});

test('complete: tools are sent as function definitions without the implementation', async () => {
  const server = await fake([reply('x')]);
  const tools = { add: { description: 'Add', parameters: { type: 'object', properties: { a: { type: 'number' } } }, fn: () => 1 } };
  await client(server).complete(user('Hi'), { tools });
  assert.deepEqual(server.requests[0].body.tools, [{ type: 'function', function: { name: 'add', description: 'Add', parameters: tools.add.parameters } }]);
});

test('complete: tool calls are parsed; bad argument JSON is kept raw with arguments null', async () => {
  const server = await fake([toolReply([{ id: 'c1', name: 'add', arguments: { a: 1, b: 2 } }, { id: 'c2', name: 'broken', arguments: '{"a": ' }])]);
  const out = await client(server).complete(user('Hi'));
  assert.equal(out.content, '');
  assert.equal(out.finishReason, 'tool_calls');
  assert.deepEqual(out.toolCalls, [
    { id: 'c1', name: 'add', arguments: { a: 1, b: 2 }, rawArguments: '{"a":1,"b":2}' },
    { id: 'c2', name: 'broken', arguments: null, rawArguments: '{"a": ' },
  ]);
});

test('complete: 429 honors Retry-After; 503 uses exponential backoff; success afterwards', async () => {
  const server = await fake([error(429, 'slow down', { 'retry-after': '2' }), error(503, 'overloaded'), reply('finally')]);
  const c = client(server, { maxRetries: 3 });
  assert.equal((await c.complete(user('Hi'))).content, 'finally');
  assert.deepEqual(c.sleeps, [2000, 1000]);
  assert.equal(server.requests.length, 3);
});

test('complete: backoff doubles from 500 ms; Retry-After is capped at 60 s', async () => {
  const server = await fake([error(500, 'a'), error(502, 'b'), error(504, 'c'), error(429, 'd', { 'retry-after': '3600' }), reply('ok')]);
  const c = client(server, { maxRetries: 4 });
  await c.complete(user('x'));
  assert.deepEqual(c.sleeps, [500, 1000, 2000, 60_000]);
});

test('complete: gives up after maxRetries with the last error', async () => {
  const server = await fake([error(503, 'still down')]);
  const c = client(server, { maxRetries: 2 });
  await assert.rejects(c.complete(user('Hi')), (e) => e instanceof LlmError && e.code === 'http_error' && e.status === 503 && /still down/.test(e.message));
  assert.equal(server.requests.length, 3);
  assert.equal(c.sleeps.length, 2);
});

test('complete: other 4xx fail immediately with the server message', async () => {
  for (const status of [400, 401, 403, 404, 422]) {
    const server = await fake([error(status, `bad thing ${status}`)]);
    const c = client(server);
    await assert.rejects(c.complete(user('Hi')), (e) => e.code === 'http_error' && e.status === status && e.message.includes(`bad thing ${status}`));
    assert.equal(server.requests.length, 1, `status ${status} must not be retried`);
    assert.deepEqual(c.sleeps, []);
  }
});

test('complete: non-JSON error bodies still produce a useful error', async () => {
  const server = await fake([{ status: 502, raw: '<html>Bad gateway</html>' }]);
  await assert.rejects(client(server, { maxRetries: 0 }).complete(user('Hi')), (e) => e.status === 502 && /Bad gateway/.test(e.message));
});

test('complete: network failures are retried', async () => {
  const server = await fake([{ destroy: true }, reply('recovered')]);
  const c = client(server);
  assert.equal((await c.complete(user('Hi'))).content, 'recovered');
  assert.deepEqual(c.sleeps, [500]);
  const dead = await fake([{ destroy: true }]);
  await assert.rejects(client(dead, { maxRetries: 1 }).complete(user('Hi')), (e) => e.code === 'network');
});

test('complete: a response without choices, or invalid JSON, is bad_response and not retried', async () => {
  for (const step of [{ json: { choices: [] } }, { json: { nothing: true } }, { raw: 'not json at all' }]) {
    const server = await fake([step]);
    await assert.rejects(client(server).complete(user('Hi')), (e) => e instanceof LlmError && e.code === 'bad_response');
    assert.equal(server.requests.length, 1);
  }
});

test('complete: timeouts are reported as timeout and retried', async () => {
  const server = await fake([{ hang: true }, reply('second time lucky')]);
  const c = client(server, { timeoutMs: 100 });
  assert.equal((await c.complete(user('Hi'))).content, 'second time lucky');
  const stuck = await fake([{ hang: true }]);
  const started = Date.now();
  await assert.rejects(client(stuck, { timeoutMs: 80, maxRetries: 1 }).complete(user('Hi')), (e) => e.code === 'timeout');
  assert.ok(Date.now() - started < 1500);
});

test('complete: the caller can abort; aborts are never retried', async () => {
  const server = await fake([{ hang: true }]);
  const controller = new AbortController();
  const c = client(server, { timeoutMs: 5000, maxRetries: 3 });
  const pending = c.complete(user('Hi'), { signal: controller.signal });
  setTimeout(() => controller.abort(), 50);
  await assert.rejects(pending, (e) => e.code === 'aborted');
  assert.equal(server.requests.length, 1);
  await assert.rejects(c.complete(user('Hi'), { signal: AbortSignal.abort() }), (e) => e.code === 'aborted');
  assert.equal(server.requests.length, 1, 'an already-aborted signal must not send a request');
});

// ------------------------------------------------------------------ stream()

test('stream: yields text deltas then a done event', async () => {
  const server = await fake([{ sse: [delta({ role: 'assistant', content: '' }), delta({ content: 'Hel' }), delta({ content: 'lo' }), delta({}, 'stop'), 'data: [DONE]\n\n'] }]);
  const events = await collect(client(server).stream(user('Hi')));
  assert.deepEqual(events.slice(0, -1), [{ type: 'text', delta: 'Hel' }, { type: 'text', delta: 'lo' }]);
  assert.deepEqual(events.at(-1), { type: 'done', message: { content: 'Hello', toolCalls: [] }, finishReason: 'stop' });
  assert.equal(server.requests[0].body.stream, true);
});

test('stream: events split at arbitrary byte boundaries, including inside multibyte characters', async () => {
  const payload = Buffer.from(delta({ content: 'héllo ✓ 🙂' }) + delta({}, 'stop') + 'data: [DONE]\n\n');
  const pieces = [];
  for (let i = 0; i < payload.length; i += 3) pieces.push(payload.subarray(i, i + 3));
  const server = await fake([{ sse: pieces, gap: 0 }]);
  const events = await collect(client(server).stream(user('Hi')));
  assert.equal(events.filter((e) => e.type === 'text').map((e) => e.delta).join(''), 'héllo ✓ 🙂');
  assert.equal(events.at(-1).message.content, 'héllo ✓ 🙂');
});

test('stream: assembles tool calls from fragments, several calls by index', async () => {
  const server = await fake([{ sse: [
    delta({ tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'add', arguments: '' } }] }),
    delta({ tool_calls: [{ index: 0, function: { arguments: '{"a":' } }] }),
    delta({ tool_calls: [{ index: 1, id: 'call_b', function: { name: 'echo', arguments: '{"t' } }] }),
    delta({ tool_calls: [{ index: 0, function: { arguments: '1,"b":2}' } }] }),
    delta({ tool_calls: [{ index: 1, function: { arguments: 'ext":"hi"}' } }] }, 'tool_calls'),
    'data: [DONE]\n\n',
  ] }]);
  const done = (await collect(client(server).stream(user('Hi')))).at(-1);
  assert.equal(done.finishReason, 'tool_calls');
  assert.deepEqual(done.message.toolCalls, [
    { id: 'call_a', name: 'add', arguments: { a: 1, b: 2 }, rawArguments: '{"a":1,"b":2}' },
    { id: 'call_b', name: 'echo', arguments: { text: 'hi' }, rawArguments: '{"text":"hi"}' },
  ]);
});

test('stream: comments, usage chunks and a stream that ends with finish_reason but no [DONE]', async () => {
  const server = await fake([{ sse: [': ping\n\n', delta({ content: 'a' }), sseData({ choices: [], usage: { total_tokens: 9 } }), delta({}, 'length')] }]);
  const events = await collect(client(server).stream(user('Hi')));
  assert.deepEqual(events.at(-1), { type: 'done', message: { content: 'a', toolCalls: [] }, finishReason: 'length', usage: { total_tokens: 9 } });
});

test('stream: an error event mid-stream throws stream_error after the earlier text', async () => {
  const server = await fake([{ sse: [delta({ content: 'partial' }), sseData({ error: { message: 'model overloaded' } })] }]);
  const seen = [];
  await assert.rejects(async () => { for await (const e of client(server).stream(user('Hi'))) seen.push(e); }, (e) => e.code === 'stream_error' && /overloaded/.test(e.message));
  assert.deepEqual(seen, [{ type: 'text', delta: 'partial' }]);
});

test('stream: a connection cut mid-stream is stream_truncated or network, never a silent success', async () => {
  const server = await fake([{ sse: [delta({ content: 'half an ans' }), '__DESTROY__'] }]);
  await assert.rejects(collect(client(server).stream(user('Hi'))), (e) => e instanceof LlmError && ['stream_truncated', 'network'].includes(e.code));
  const clean = await fake([{ sse: [delta({ content: 'cut' })] }]);
  await assert.rejects(collect(client(clean).stream(user('Hi'))), (e) => e.code === 'stream_truncated');
});

test('stream: HTTP errors before the body are retried like complete()', async () => {
  const server = await fake([error(429, 'busy', { 'retry-after': '1' }), { sse: [delta({ content: 'ok' }), delta({}, 'stop'), 'data: [DONE]\n\n'] }]);
  const c = client(server);
  const events = await collect(c.stream(user('Hi')));
  assert.equal(events.at(-1).message.content, 'ok');
  assert.deepEqual(c.sleeps, [1000]);
  const bad = await fake([error(401, 'bad key')]);
  await assert.rejects(collect(client(bad).stream(user('Hi'))), (e) => e.status === 401);
});

test('stream: aborting stops the generator', async () => {
  const server = await fake([{ sse: [delta({ content: 'one' }), '__HANG__'] }]);
  const controller = new AbortController();
  const seen = [];
  await assert.rejects(async () => {
    for await (const e of client(server).stream(user('Hi'), { signal: controller.signal })) {
      seen.push(e);
      controller.abort();
    }
  }, (e) => e.code === 'aborted');
  assert.deepEqual(seen, [{ type: 'text', delta: 'one' }]);
});

test('stream: the timeout covers connecting, not the whole answer', async () => {
  const server = await fake([{ sse: [delta({ content: 'a' }), delta({ content: 'b' }), delta({ content: 'c' }), delta({}, 'stop'), 'data: [DONE]\n\n'], gap: 60 }]);
  const events = await collect(client(server, { timeoutMs: 150 }).stream(user('Hi')));
  assert.equal(events.at(-1).message.content, 'abc');
});

// ------------------------------------------------------------------ agent loop

const tools = (extra = {}) => ({
  add: { description: 'Add two numbers', parameters: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } } }, fn: ({ a, b }) => ({ sum: a + b }) },
  echo: { description: 'Echo text', parameters: { type: 'object' }, fn: async ({ text }) => text },
  ...extra,
});

test('agent: one tool round trip, then the final answer', async () => {
  const server = await fake([toolReply([{ id: 'call_1', name: 'add', arguments: { a: 2, b: 3 } }]), reply('The sum is 5.')]);
  const result = await runAgent({ client: client(server), messages: user('What is 2+3?'), tools: tools() });
  assert.equal(result.content, 'The sum is 5.');
  assert.equal(result.steps, 2);
  assert.deepEqual(result.messages.map((m) => m.role), ['user', 'assistant', 'tool', 'assistant']);
  assert.deepEqual(result.messages[1].tool_calls, [{ id: 'call_1', type: 'function', function: { name: 'add', arguments: '{"a":2,"b":3}' } }]);
  assert.deepEqual(result.messages[2], { role: 'tool', tool_call_id: 'call_1', content: '{"sum":5}' });
  const second = server.requests[1].body.messages;
  assert.deepEqual(second.map((m) => m.role), ['user', 'assistant', 'tool']);
  assert.equal(second[2].tool_call_id, 'call_1');
  assert.ok(server.requests[0].body.tools.length === 2);
});

test('agent: several tool calls in one step run in order; string results are not re-quoted', async () => {
  const order = [];
  const t = tools({ echo: { description: 'e', fn: async ({ text }) => { order.push(text); return text; } } });
  const server = await fake([toolReply([{ id: 'a', name: 'echo', arguments: { text: 'first' } }, { id: 'b', name: 'echo', arguments: { text: 'second' } }]), reply('done')]);
  const result = await runAgent({ client: client(server), messages: user('go'), tools: t });
  assert.deepEqual(order, ['first', 'second']);
  assert.deepEqual(result.messages.filter((m) => m.role === 'tool').map((m) => [m.tool_call_id, m.content]), [['a', 'first'], ['b', 'second']]);
});

test('agent: tool failures are reported to the model and the loop continues', async () => {
  const t = tools({ boom: { description: 'fails', fn: () => { throw new Error('database is down'); } } });
  const server = await fake([
    toolReply([{ id: '1', name: 'boom', arguments: {} }, { id: '2', name: 'nope', arguments: {} }, { id: '3', name: 'add', arguments: '{"a": ' }, { id: '4', name: 'add', arguments: '[1,2]' }]),
    reply('recovered'),
  ]);
  const result = await runAgent({ client: client(server), messages: user('go'), tools: t });
  assert.equal(result.content, 'recovered');
  const contents = result.messages.filter((m) => m.role === 'tool').map((m) => JSON.parse(m.content).error);
  assert.match(contents[0], /database is down/);
  assert.doesNotMatch(contents[0], /at .*\.mjs/);
  assert.match(contents[1], /unknown tool: nope/);
  assert.match(contents[2], /invalid arguments/);
  assert.match(contents[3], /invalid arguments/);
});

test('agent: tool names cannot reach inherited properties', async () => {
  const server = await fake([toolReply([{ id: '1', name: 'constructor', arguments: {} }, { id: '2', name: '__proto__', arguments: {} }]), reply('ok')]);
  const result = await runAgent({ client: client(server), messages: user('go'), tools: tools() });
  assert.ok(result.messages.filter((m) => m.role === 'tool').every((m) => /unknown tool/.test(m.content)));
});

test('agent: oversized tool output is truncated', async () => {
  const t = tools({ big: { description: 'big', fn: () => 'x'.repeat(500) } });
  const server = await fake([toolReply([{ id: '1', name: 'big', arguments: {} }]), reply('ok')]);
  const result = await runAgent({ client: client(server), messages: user('go'), tools: t, maxToolOutput: 100 });
  const out = result.messages.find((m) => m.role === 'tool').content;
  assert.equal(out, `${'x'.repeat(100)}…[truncated]`);
});

test('agent: a model that never stops calling tools hits max_steps', async () => {
  const server = await fake([toolReply([{ id: 'loop', name: 'add', arguments: { a: 1, b: 1 } }])]);
  await assert.rejects(runAgent({ client: client(server), messages: user('go'), tools: tools(), maxSteps: 3 }), (e) => e instanceof LlmError && e.code === 'max_steps');
  assert.equal(server.requests.length, 3);
});

test('agent: does not mutate the caller\'s messages and passes the abort signal to tools', async () => {
  const input = user('go');
  const copy = structuredClone(input);
  let seenSignal;
  const t = tools({ add: { description: 'a', fn: (args, { signal }) => { seenSignal = signal; return 1; } } });
  const controller = new AbortController();
  const server = await fake([toolReply([{ name: 'add', arguments: { a: 1, b: 2 } }]), reply('done')]);
  await runAgent({ client: client(server), messages: input, tools: t, signal: controller.signal });
  assert.deepEqual(input, copy);
  assert.equal(seenSignal, controller.signal);
});

test('agent: client errors propagate', async () => {
  const server = await fake([error(401, 'invalid api key')]);
  await assert.rejects(runAgent({ client: client(server), messages: user('go'), tools: tools() }), (e) => e.status === 401);
});

// ------------------------------------------------------------------ context budget

const msg = (role, content, extra = {}) => ({ role, content, ...extra });
const tokens = (m) => String(m.content ?? '').length;

test('trimToBudget: everything fits', () => {
  const messages = [msg('system', 'sys'), msg('user', 'a'), msg('assistant', 'b'), msg('user', 'c')];
  assert.deepEqual(trimToBudget(messages, 1000, tokens), messages);
  assert.notEqual(trimToBudget(messages, 1000, tokens), messages, 'returns a new array');
});

test('trimToBudget: keeps system messages and the most recent messages that fit', () => {
  const messages = [msg('system', 'S'.repeat(10)), msg('user', 'u'.repeat(30)), msg('assistant', 'a'.repeat(30)), msg('user', 'q'.repeat(30)), msg('assistant', 'r'.repeat(30))];
  const out = trimToBudget(messages, 80, tokens);
  assert.deepEqual(out.map((m) => m.role), ['system', 'user', 'assistant']);
  assert.equal(out[1].content[0], 'q');
});

test('trimToBudget: tool calls and their results are kept or dropped together', () => {
  const call = msg('assistant', '', { tool_calls: [{ id: '1' }, { id: '2' }] });
  const messages = [msg('system', 's'), msg('user', 'u'.repeat(40)), call, msg('tool', 'r'.repeat(20), { tool_call_id: '1' }), msg('tool', 'r'.repeat(20), { tool_call_id: '2' }), msg('user', 'now')];
  const tight = trimToBudget(messages, 1 + 3 + 40 - 1 + 0, tokens); // leaves no room for the tool group
  assert.deepEqual(tight.map((m) => m.role), ['system', 'user']);
  const roomy = trimToBudget(messages, 1 + 3 + 40 + 20, tokens);
  assert.deepEqual(roomy.map((m) => m.role), ['system', 'assistant', 'tool', 'tool', 'user']);
  for (const budget of [4, 10, 30, 50, 70, 100]) {
    let out;
    try { out = trimToBudget(messages, budget, tokens); } catch { continue; }
    const toolIds = out.filter((m) => m.role === 'tool').length;
    assert.ok(toolIds === 0 || toolIds === 2, `budget ${budget} split a tool group`);
    if (toolIds) assert.ok(out.includes(call));
  }
});

test('trimToBudget: throws when the essentials do not fit', () => {
  assert.throws(() => trimToBudget([msg('system', 'x'.repeat(50)), msg('user', 'hi')], 20, tokens), (e) => e instanceof LlmError && e.code === 'context_too_large');
  assert.throws(() => trimToBudget([msg('user', 'x'.repeat(50))], 10, tokens), (e) => e.code === 'context_too_large');
});

test('trimToBudget: the default token estimate is chars/4 rounded up plus 4', () => {
  const messages = [msg('user', 'a'.repeat(40)), msg('user', 'b'.repeat(40)), msg('user', 'c'.repeat(40))];
  assert.equal(trimToBudget(messages, 28, undefined).length, 2); // each message costs 14
  assert.equal(trimToBudget(messages, 27, undefined).length, 1);
});

// ------------------------------------------------------------------ structured output

test('extractJson: plain, fenced, embedded and nested forms', () => {
  assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
  assert.deepEqual(extractJson('  [1, 2, 3]\n'), [1, 2, 3]);
  assert.deepEqual(extractJson('Sure! Here you go:\n```json\n{"name": "x", "tags": ["a"]}\n```\nAnything else?'), { name: 'x', tags: ['a'] });
  assert.deepEqual(extractJson('```\n{"plain": true}\n```'), { plain: true });
  assert.deepEqual(extractJson('The answer is {"ok": true, "n": {"deep": [1, {"x": "}"}]}} as requested.'), { ok: true, n: { deep: [1, { x: '}' }] } });
  assert.deepEqual(extractJson('Result: [1, 2] done'), [1, 2]);
});

test('extractJson: braces inside strings and escaped quotes do not confuse the scanner', () => {
  assert.deepEqual(extractJson('text {"msg": "a \\"quoted\\" } brace", "n": 1} tail'), { msg: 'a "quoted" } brace', n: 1 });
});

test('extractJson: skips invalid candidates and prefers valid ones; throws when there is none', () => {
  assert.deepEqual(extractJson('```json\n{broken\n```\nand also ```json\n{"fixed": 1}\n```'), { fixed: 1 });
  assert.deepEqual(extractJson('{not json} but {"real": true}'), { real: true });
  for (const bad of ['no json here', '', '{unclosed', '```json\nnope\n```', 'just {braces} words']) {
    assert.throws(() => extractJson(bad), (e) => e instanceof LlmError && e.code === 'no_json', JSON.stringify(bad));
  }
});

const person = (v) => (v && typeof v.name === 'string' && Number.isInteger(v.age) ? { ok: true, value: v } : { ok: false, errors: ['name must be a string', 'age must be an integer'].filter((_, i) => (i === 0 ? typeof v?.name !== 'string' : !Number.isInteger(v?.age))) });

test('generateStructured: valid output on the first try', async () => {
  const server = await fake([reply('```json\n{"name":"Ada","age":36}\n```')]);
  const out = await generateStructured({ client: client(server), messages: user('Give me a person'), validate: person });
  assert.deepEqual(out, { value: { name: 'Ada', age: 36 }, attempts: 1 });
  assert.equal(server.requests.length, 1);
});

test('generateStructured: invalid output is repaired with the validator\'s errors', async () => {
  const server = await fake([reply('{"name":"Ada","age":"thirty-six"}'), reply('I could not format that.'), reply('{"name":"Ada","age":36}')]);
  const out = await generateStructured({ client: client(server), messages: user('Give me a person'), validate: person });
  assert.deepEqual(out, { value: { name: 'Ada', age: 36 }, attempts: 3 });
  const second = server.requests[1].body.messages;
  assert.deepEqual(second.map((m) => m.role), ['user', 'assistant', 'user']);
  assert.equal(second[1].content, '{"name":"Ada","age":"thirty-six"}');
  assert.equal(second[2].content, 'Your previous reply was invalid: age must be an integer. Reply with only the corrected JSON.');
  assert.match(server.requests[2].body.messages.at(-1).content, /no JSON/);
});

test('generateStructured: gives up after maxRepairs', async () => {
  const server = await fake([reply('{"name": 5}')]);
  await assert.rejects(generateStructured({ client: client(server), messages: user('x'), validate: person, maxRepairs: 1 }), (e) => e instanceof LlmError && e.code === 'invalid_output');
  assert.equal(server.requests.length, 2);
});

test('generateStructured: transport errors are not swallowed by the repair loop', async () => {
  const server = await fake([error(401, 'bad key')]);
  await assert.rejects(generateStructured({ client: client(server), messages: user('x'), validate: person }), (e) => e.status === 401);
});
