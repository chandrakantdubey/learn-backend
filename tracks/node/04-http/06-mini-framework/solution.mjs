import http from 'node:http';

const BODY_LIMIT = 1024 * 1024;

class BodyError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function compose(middlewares) {
  return async (ctx, last) => {
    let index = -1;
    const dispatch = async (i) => {
      if (i <= index) throw new Error('next() called multiple times');
      index = i;
      const fn = i === middlewares.length ? last : middlewares[i];
      return fn ? fn(ctx, () => dispatch(i + 1)) : undefined;
    };
    return dispatch(0);
  };
}

const split = (path) => {
  const parts = path.split('/').slice(1);
  if (parts.length && parts.at(-1) === '') parts.pop();
  return parts;
};

async function readJson(req) {
  const type = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return undefined;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > BODY_LIMIT) throw new BodyError(413, 'payload_too_large', 'Request body too large');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (text.trim() === '') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new BodyError(400, 'invalid_json', 'Request body is not valid JSON');
  }
}

export function createApp() {
  const middlewares = [];
  const routes = [];
  let server;

  function addRoute(method, pattern, handler) {
    routes.push({ method, segments: split(pattern), handler });
  }

  function makeCtx(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const ctx = {
      req, res,
      method: req.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      params: {},
      body: undefined,
      state: {},
      sent: false,
      json(status, data) {
        const body = JSON.stringify(data);
        ctx.sent = true;
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...ctx.headers });
        res.end(req.method === 'HEAD' ? undefined : body);
      },
      text(status, text) {
        ctx.sent = true;
        res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': Buffer.byteLength(text), ...ctx.headers });
        res.end(req.method === 'HEAD' ? undefined : text);
      },
      headers: {},
    };
    return ctx;
  }

  function dispatch(ctx) {
    const segments = split(ctx.path);
    const matches = [];
    for (const route of routes) {
      if (route.segments.length !== segments.length) continue;
      let score = 0;
      let ok = true;
      for (let i = 0; i < segments.length && ok; i++) {
        const want = route.segments[i];
        if (want.startsWith(':')) ok = segments[i] !== '';
        else if (want === segments[i]) score += 1 << (segments.length - i);
        else ok = false;
      }
      if (ok) matches.push({ route, score });
    }
    if (!matches.length) return ctx.json(404, { error: { code: 'not_found', message: `No route for ${ctx.path}` } });

    const wanted = ctx.method === 'HEAD' ? ['HEAD', 'GET'] : [ctx.method];
    for (const m of wanted) {
      const best = matches.filter((x) => x.route.method === m).sort((a, b) => b.score - a.score)[0];
      if (!best) continue;
      try {
        best.route.segments.forEach((seg, i) => {
          if (seg.startsWith(':')) ctx.params[seg.slice(1)] = decodeURIComponent(segments[i]);
        });
      } catch {
        return ctx.json(400, { error: { code: 'bad_path', message: 'Invalid percent-encoding in path' } });
      }
      return best.route.handler(ctx);
    }
    const allow = new Set(matches.map((x) => x.route.method));
    if (allow.has('GET')) allow.add('HEAD');
    ctx.headers.Allow = [...allow].sort().join(', ');
    return ctx.json(405, { error: { code: 'method_not_allowed', message: `${ctx.method} not allowed` } });
  }

  const app = {
    onError: () => {},
    use(mw) { middlewares.push(mw); return app; },
    get(p, h) { addRoute('GET', p, h); return app; },
    post(p, h) { addRoute('POST', p, h); return app; },
    put(p, h) { addRoute('PUT', p, h); return app; },
    patch(p, h) { addRoute('PATCH', p, h); return app; },
    delete(p, h) { addRoute('DELETE', p, h); return app; },

    async handle(req, res) {
      const ctx = makeCtx(req, res);
      try {
        if (['POST', 'PUT', 'PATCH'].includes(req.method)) ctx.body = await readJson(req);
        await compose(middlewares)(ctx, async () => {
          const returned = await dispatch(ctx);
          if (!ctx.sent && returned !== undefined) ctx.json(200, returned);
        });
        if (!ctx.sent && !res.writableEnded) ctx.json(404, { error: { code: 'not_found', message: 'No response produced' } });
      } catch (err) {
        if (ctx.sent || res.headersSent) { res.destroy(); return; }
        const status = Number.isInteger(err?.status) && err.status >= 400 && err.status <= 599 ? err.status : 0;
        if (status && err.expose !== false) {
          return ctx.json(status, { error: { code: err.code ?? 'error', message: err.message } });
        }
        try { app.onError(err, ctx); } catch { /* ignore reporter failures */ }
        ctx.json(500, { error: { code: 'internal', message: 'Internal Server Error' } });
      }
    },

    async listen(port = 0) {
      server = http.createServer((req, res) => app.handle(req, res));
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
      const actual = server.address().port;
      return { port: actual, url: `http://127.0.0.1:${actual}` };
    },

    async close() {
      if (!server) return;
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    },
  };
  return app;
}
