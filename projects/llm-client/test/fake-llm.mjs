// A scriptable OpenAI-compatible server for tests (test infrastructure, not part of the exercise).
import http from 'node:http';

export async function startFakeLlm(script) {
  const requests = [];
  const sockets = new Set();
  let index = 0;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const text = Buffer.concat(chunks).toString('utf8');
    const record = { method: req.method, url: req.url, headers: req.headers, body: text ? JSON.parse(text) : null };
    requests.push(record);
    const step = typeof script === 'function' ? script(record, requests.length - 1) : script[Math.min(index++, script.length - 1)];
    await respond(res, typeof step === 'function' ? step(record) : step);
  });
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    requests,
    close() { for (const s of sockets) s.destroy(); server.close(); },
  };
}

async function respond(res, step) {
  if (step.hang) return; // never answer
  if (step.destroy) { res.socket.destroy(); return; }
  if (step.sse) {
    res.writeHead(step.status ?? 200, { 'content-type': 'text/event-stream', ...step.headers });
    for (const piece of step.sse) {
      if (piece === '__DESTROY__') { res.socket.destroy(); return; }
      if (piece === '__HANG__') return;
      res.write(piece);
      await new Promise((r) => setTimeout(r, step.gap ?? 2));
    }
    res.end();
    return;
  }
  const body = step.raw ?? JSON.stringify(step.json ?? {});
  res.writeHead(step.status ?? 200, { 'content-type': 'application/json', ...step.headers });
  res.end(body);
}

// ---- response builders
export const reply = (content, extra = {}) => ({ json: { id: 'x', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 }, ...extra } });
export const toolReply = (calls, content = null) => ({
  json: { choices: [{ index: 0, message: { role: 'assistant', content, tool_calls: calls.map((c, i) => ({ id: c.id ?? `call_${i + 1}`, type: 'function', function: { name: c.name, arguments: typeof c.arguments === 'string' ? c.arguments : JSON.stringify(c.arguments) } })) }, finish_reason: 'tool_calls' }] },
});
export const error = (status, message, headers = {}) => ({ status, headers, json: { error: { message, type: 'test' } } });
export const sseData = (obj) => `data: ${typeof obj === 'string' ? obj : JSON.stringify(obj)}\n\n`;
export const delta = (d, finish) => sseData({ choices: [{ index: 0, delta: d, ...(finish ? { finish_reason: finish } : {}) }] });
