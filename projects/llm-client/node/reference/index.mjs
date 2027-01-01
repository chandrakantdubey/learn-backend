export class LlmError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
    this.status = status;
  }
}

// ------------------------------------------------------------------ SSE

export async function* parseSse(chunks) {
  const decoder = new TextDecoder('utf-8', { stream: true });
  let buffer = '';
  let first = true;
  let event = { event: undefined, data: [], id: undefined };

  function* consumeLine(line) {
    if (line === '') {
      if (event.data.length) yield { event: event.event ?? 'message', data: event.data.join('\n'), id: event.id };
      event = { event: undefined, data: [], id: undefined };
      return;
    }
    if (line.startsWith(':')) return;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'data') event.data.push(value);
    else if (field === 'event') event.event = value;
    else if (field === 'id') event.id = value;
  }

  function* drain(final) {
    for (;;) {
      const m = /\r\n|\n|\r/.exec(buffer);
      if (!m) return;
      if (m[0] === '\r' && m.index === buffer.length - 1 && !final) return; // maybe the first half of \r\n
      const line = buffer.slice(0, m.index);
      buffer = buffer.slice(m.index + m[0].length);
      yield* consumeLine(line);
    }
  }

  for await (const chunk of chunks) {
    buffer += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    if (first && buffer.length) {
      buffer = buffer.replace(/^\uFEFF/, '');
      first = false;
    }
    yield* drain(false);
  }
  buffer += decoder.decode();
  yield* drain(true);
}

// ------------------------------------------------------------------ client

const RETRYABLE = new Set([429, 500, 502, 503, 504]);

function parseRetryAfter(header, now = Date.now()) {
  if (!header) return null;
  if (/^\d+$/.test(header.trim())) return Math.min(Number(header) * 1000, 60_000);
  const at = Date.parse(header);
  return Number.isNaN(at) ? null : Math.min(Math.max(0, at - now), 60_000);
}

function parseToolCall(call) {
  const raw = call.args ?? call.rawArguments ?? '';
  let parsed = null;
  try {
    const v = raw === '' ? {} : JSON.parse(raw);
    parsed = v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch { /* keep null */ }
  return { id: call.id, name: call.name, arguments: parsed, rawArguments: raw };
}

export function createLlmClient({ baseUrl, apiKey, model, fetch = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), maxRetries = 2, timeoutMs = 30_000 }) {
  const url = `${baseUrl.replace(/\/$/, '')}/v1/chat/completions`;

  function toolDefs(tools) {
    if (!tools) return undefined;
    const defs = Object.entries(tools).map(([name, t]) => ({ type: 'function', function: { name, description: t.description, parameters: t.parameters ?? { type: 'object', properties: {} } } }));
    return defs.length ? defs : undefined;
  }

  function body(messages, { tools, temperature, maxTokens }, stream) {
    return JSON.stringify({
      model, messages, stream,
      ...(toolDefs(tools) ? { tools: toolDefs(tools) } : {}),
      ...(temperature !== undefined ? { temperature } : {}),
      ...(maxTokens !== undefined ? { max_tokens: maxTokens } : {}),
    });
  }

  // One HTTP exchange with retries. `read(response)` runs inside the timeout window.
  async function exchange(payload, signal, { stream }, read) {
    for (let attempt = 1; ; attempt++) {
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
      const onAbort = () => controller.abort();
      if (signal) {
        if (signal.aborted) { clearTimeout(timer); throw new LlmError('aborted', 'request aborted'); }
        signal.addEventListener('abort', onAbort, { once: true });
      }
      const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); };
      let failure;
      let backoff = 500 * 2 ** (attempt - 1);
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
          body: payload,
          signal: controller.signal,
        });
        if (response.ok) {
          if (stream) clearTimeout(timer);
          const result = await read(response, cleanup);
          if (!stream) cleanup();
          return result;
        }
        const text = await response.text().catch(() => '');
        let message = text.slice(0, 200);
        try { message = JSON.parse(text).error?.message ?? message; } catch { /* plain text */ }
        failure = new LlmError('http_error', `HTTP ${response.status}: ${message}`, response.status);
        if (!RETRYABLE.has(response.status)) { cleanup(); throw failure; }
        backoff = parseRetryAfter(response.headers.get('retry-after')) ?? backoff;
      } catch (err) {
        cleanup();
        if (err instanceof LlmError && err.code !== 'network' && err.code !== 'timeout' && err.status !== undefined && !RETRYABLE.has(err.status)) throw err;
        if (signal?.aborted) throw new LlmError('aborted', 'request aborted');
        if (err instanceof LlmError && (err.code === 'bad_response' || err.code === 'stream_error' || err.code === 'stream_truncated')) throw err;
        failure = err instanceof LlmError ? err : timedOut ? new LlmError('timeout', `no response within ${timeoutMs} ms`) : new LlmError('network', `network error: ${err?.message ?? err}`);
      }
      cleanup();
      if (attempt > maxRetries) throw failure;
      await sleep(backoff);
    }
  }

  return {
    async complete(messages, options = {}) {
      return exchange(body(messages, options, false), options.signal, { stream: false }, async (response) => {
        let json;
        try { json = JSON.parse(await response.text()); } catch (err) {
          if (err?.name === 'AbortError' || options.signal?.aborted) throw err;
          throw new LlmError('bad_response', 'response is not valid JSON');
        }
        const choice = json?.choices?.[0];
        if (!choice?.message) throw new LlmError('bad_response', 'response has no choices[0].message');
        const calls = (choice.message.tool_calls ?? []).map((c) => parseToolCall({ id: c.id, name: c.function?.name, rawArguments: c.function?.arguments }));
        return { content: choice.message.content ?? '', toolCalls: calls, finishReason: choice.finish_reason, usage: json.usage };
      });
    },

    async *stream(messages, options = {}) {
      const run = await exchange(body(messages, options, true), options.signal, { stream: true }, async (response) => response);
      const response = run;
      let content = '';
      let finishReason;
      let usage;
      let done = false;
      const slots = [];
      const onAbort = () => response.body?.cancel().catch(() => {});
      options.signal?.addEventListener('abort', onAbort, { once: true });
      try {
        for await (const ev of parseSse(response.body)) {
          if (ev.data === '[DONE]') { done = true; break; }
          let json;
          try { json = JSON.parse(ev.data); } catch { throw new LlmError('bad_response', 'stream event is not valid JSON'); }
          if (json.error) throw new LlmError('stream_error', json.error.message ?? 'stream error');
          if (json.usage) usage = json.usage;
          const choice = json.choices?.[0];
          if (!choice) continue;
          const delta = choice.delta ?? {};
          if (delta.content) {
            content += delta.content;
            yield { type: 'text', delta: delta.content };
          }
          for (const tc of delta.tool_calls ?? []) {
            const slot = (slots[tc.index ?? 0] ??= { id: '', name: '', args: '' });
            if (tc.id) slot.id = tc.id;
            if (tc.function?.name) slot.name += tc.function.name;
            if (tc.function?.arguments) slot.args += tc.function.arguments;
          }
          if (choice.finish_reason) finishReason = choice.finish_reason;
        }
      } catch (err) {
        if (options.signal?.aborted) throw new LlmError('aborted', 'request aborted');
        if (err instanceof LlmError) throw err;
        throw new LlmError('network', `stream failed: ${err?.message ?? err}`);
      } finally {
        options.signal?.removeEventListener('abort', onAbort);
      }
      if (options.signal?.aborted) throw new LlmError('aborted', 'request aborted');
      if (!done && finishReason === undefined) throw new LlmError('stream_truncated', 'stream ended before [DONE] or a finish_reason');
      yield { type: 'done', message: { content, toolCalls: slots.filter(Boolean).map(parseToolCall) }, finishReason, ...(usage ? { usage } : {}) };
    },
  };
}

// ------------------------------------------------------------------ agent

export async function runAgent({ client, messages, tools, maxSteps = 8, signal, maxToolOutput = 10_000 }) {
  const history = [...messages];
  for (let step = 1; step <= maxSteps; step++) {
    const reply = await client.complete(history, { tools, signal });
    const assistant = { role: 'assistant', content: reply.content };
    if (reply.toolCalls.length) {
      assistant.tool_calls = reply.toolCalls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.rawArguments } }));
    }
    history.push(assistant);
    if (reply.toolCalls.length === 0) return { content: reply.content, messages: history, steps: step };

    for (const call of reply.toolCalls) {
      let content;
      const tool = Object.hasOwn(tools ?? {}, call.name) ? tools[call.name] : undefined;
      if (!tool) content = JSON.stringify({ error: `unknown tool: ${call.name}` });
      else if (call.arguments === null) content = JSON.stringify({ error: 'invalid arguments: expected a JSON object' });
      else {
        try {
          const result = await tool.fn(call.arguments, { signal });
          content = typeof result === 'string' ? result : JSON.stringify(result ?? null);
        } catch (err) {
          content = JSON.stringify({ error: String(err?.message ?? err) });
        }
      }
      if (content.length > maxToolOutput) content = `${content.slice(0, maxToolOutput)}…[truncated]`;
      history.push({ role: 'tool', tool_call_id: call.id, content });
    }
  }
  throw new LlmError('max_steps', `no final answer after ${maxSteps} steps`);
}

// ------------------------------------------------------------------ context

const defaultCount = (m) => Math.ceil(String(m.content ?? '').length / 4) + 4;

export function trimToBudget(messages, maxTokens, countTokens = defaultCount) {
  const system = messages.filter((m) => m.role === 'system');
  const rest = messages.filter((m) => m.role !== 'system');
  // group an assistant tool_calls message with the tool messages that follow it
  const units = [];
  for (const m of rest) {
    if (m.role === 'tool' && units.length) units.at(-1).push(m);
    else units.push([m]);
  }
  const cost = (list) => list.reduce((n, m) => n + countTokens(m), 0);
  let used = cost(system);
  const kept = [];
  for (let i = units.length - 1; i >= 0; i--) {
    const c = cost(units[i]);
    if (i === units.length - 1) {
      if (used + c > maxTokens) throw new LlmError('context_too_large', 'system prompt and latest message exceed the budget');
    } else if (used + c > maxTokens) break;
    used += c;
    kept.unshift(...units[i]);
  }
  return [...system, ...kept];
}

// ------------------------------------------------------------------ structured output

function balancedSlice(text) {
  for (let start = 0; start < text.length; start++) {
    const open = text[start];
    if (open !== '{' && open !== '[') continue;
    const stack = [];
    let inString = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        if (c === '\\') i++;
        else if (c === '"') inString = false;
        continue;
      }
      if (c === '"') inString = true;
      else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
      else if (c === '}' || c === ']') {
        if (stack.pop() !== c) break;
        if (stack.length === 0) {
          const candidate = text.slice(start, i + 1);
          try { return JSON.parse(candidate); } catch { break; }
        }
      }
    }
  }
  return undefined;
}

export function extractJson(text) {
  const trimmed = String(text).trim();
  try { return JSON.parse(trimmed); } catch { /* fall through */ }
  for (const m of trimmed.matchAll(/```(?:json)?\s*\n?([\s\S]*?)```/gi)) {
    try { return JSON.parse(m[1].trim()); } catch { /* try the next block */ }
  }
  const found = balancedSlice(trimmed);
  if (found !== undefined) return found;
  throw new LlmError('no_json', 'no JSON found in the model output');
}

export async function generateStructured({ client, messages, validate, maxRepairs = 2 }) {
  const history = [...messages];
  let lastErrors = [];
  for (let attempt = 1; attempt <= maxRepairs + 1; attempt++) {
    const reply = await client.complete(history);
    let errors;
    try {
      const result = validate(extractJson(reply.content));
      if (result.ok) return { value: result.value, attempts: attempt };
      errors = result.errors;
    } catch (err) {
      if (!(err instanceof LlmError) || err.code !== 'no_json') throw err;
      errors = ['the reply contained no JSON'];
    }
    lastErrors = errors;
    history.push({ role: 'assistant', content: reply.content });
    history.push({ role: 'user', content: `Your previous reply was invalid: ${errors.join('; ')}. Reply with only the corrected JSON.` });
  }
  throw new LlmError('invalid_output', `model output stayed invalid after ${maxRepairs} repairs: ${lastErrors.join('; ')}`);
}
