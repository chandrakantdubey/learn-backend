import http from 'node:http';
import { pipeline } from 'node:stream';
import { randomBytes } from 'node:crypto';

const HOP_BY_HOP = ['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'proxy-connection'];
const RETRYABLE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const UPSTREAM_FAILURE_STATUS = new Set([502, 503, 504]);

function stripHopByHop(headers) {
  const out = { ...headers };
  const named = String(headers.connection ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  for (const name of [...HOP_BY_HOP, ...named]) delete out[name];
  return out;
}

const appendVia = (existing) => (existing ? `${existing}, 1.1 proxy` : '1.1 proxy');

export function createProxy({ targets, now = Date.now, failureThreshold = 3, cooldownMs = 10_000, timeoutMs = 5000, maxRetries = 1, trustForwarded = false }) {
  if (!Array.isArray(targets) || targets.length === 0) throw new TypeError('targets must be a non-empty array');
  const pool = targets.map((target) => {
    let url;
    try { url = new URL(target); } catch { throw new TypeError(`invalid target ${target}`); }
    if (url.protocol !== 'http:') throw new TypeError(`only http targets are supported: ${target}`);
    return { target, url, failures: 0, ejectedUntil: 0 };
  });
  let cursor = 0;

  const isEjected = (b) => b.ejectedUntil > now();
  function pick(tried) {
    for (let i = 0; i < pool.length; i++) {
      const b = pool[(cursor + i) % pool.length];
      if (isEjected(b) || tried.has(b)) continue;
      cursor = (cursor + i + 1) % pool.length;
      return b;
    }
    return null;
  }
  const fail = (b) => { if (++b.failures >= failureThreshold) b.ejectedUntil = now() + cooldownMs; };
  const succeed = (b) => { b.failures = 0; b.ejectedUntil = 0; };

  function sendError(res, status, code, message) {
    if (res.headersSent) { res.destroy(); return; }
    const body = JSON.stringify({ error: { code, message } });
    res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
    res.end(body);
  }

  function requestHeaders(req, backend) {
    const headers = stripHopByHop(req.headers);
    const ip = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    headers['x-forwarded-for'] = trustForwarded && req.headers['x-forwarded-for'] ? `${req.headers['x-forwarded-for']}, ${ip}` : ip;
    headers['x-forwarded-proto'] = 'http';
    headers['x-forwarded-host'] = req.headers.host ?? '';
    headers.via = appendVia(req.headers.via);
    headers.host = backend.url.host;
    return headers;
  }

  function attempt(backend, req, headers, bodyless) {
    return new Promise((resolve, reject) => {
      const up = http.request({ hostname: backend.url.hostname, port: backend.url.port || 80, method: req.method, path: req.url, headers }, (upRes) => {
        up.setTimeout(0);
        resolve({ up, upRes });
      });
      up.setTimeout(timeoutMs, () => up.destroy(Object.assign(new Error('upstream timeout'), { kind: 'timeout' })));
      up.on('error', (err) => reject(Object.assign(err, { kind: err.kind ?? 'connect' })));
      if (bodyless) up.end();
      else pipeline(req, up, () => {});
    });
  }

  const server = http.createServer(async (req, res) => {
    const retryable = RETRYABLE_METHODS.has(req.method);
    const incomingId = req.headers['x-request-id'];
    const requestId = typeof incomingId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(incomingId) ? incomingId : randomBytes(16).toString('base64url');
    const tried = new Set();
    let lastKind = null;
    let attempts = 0;
    let clientGone = false;
    res.on('close', () => { if (!res.writableFinished) clientGone = true; });

    for (;;) {
      const backend = pick(tried);
      if (!backend) break;
      tried.add(backend);
      attempts++;
      const headers = requestHeaders(req, backend);
      headers['x-request-id'] = requestId;
      let result;
      try {
        result = await attempt(backend, req, headers, retryable);
      } catch (err) {
        fail(backend);
        lastKind = err.kind;
        if (clientGone) return;
        if (!retryable || attempts > maxRetries) break;
        continue;
      }
      const { up, upRes } = result;
      if (clientGone) { up.destroy(); upRes.destroy(); return; }
      if (UPSTREAM_FAILURE_STATUS.has(upRes.statusCode)) {
        fail(backend);
        if (retryable && attempts <= maxRetries && pool.some((b) => !isEjected(b) && !tried.has(b))) {
          upRes.resume();
          lastKind = 'status';
          continue;
        }
      } else succeed(backend);

      const outHeaders = stripHopByHop(upRes.headers);
      outHeaders.via = appendVia(upRes.headers.via);
      outHeaders['x-request-id'] = requestId;
      res.writeHead(upRes.statusCode, upRes.statusMessage, outHeaders);
      pipeline(upRes, res, () => { up.destroy(); });
      res.on('close', () => { up.destroy(); upRes.destroy(); });
      return;
    }
    if (tried.size === 0) return sendError(res, 503, 'no_healthy_upstream', 'No healthy upstream is available');
    if (lastKind === 'timeout') return sendError(res, 504, 'gateway_timeout', 'The upstream did not respond in time');
    return sendError(res, 502, 'bad_gateway', 'The upstream request failed');
  });

  return {
    server,
    pool: {
      status: () => pool.map((b) => ({ target: b.target, healthy: !isEjected(b), failures: b.failures, ejectedUntil: isEjected(b) ? b.ejectedUntil : null })),
    },
  };
}
