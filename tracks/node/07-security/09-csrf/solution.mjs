import { createHmac, timingSafeEqual } from 'node:crypto';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const MAX_FORM_BYTES = 64 * 1024;

export function csrfToken(sessionId, secret) {
  return createHmac('sha256', secret).update(sessionId).digest('hex');
}

export function verifyCsrfToken(sessionId, token, secret) {
  if (typeof token !== 'string' || typeof sessionId !== 'string') return false;
  const expected = Buffer.from(csrfToken(sessionId, secret));
  const actual = Buffer.from(token);
  // timingSafeEqual throws on different lengths; the length of a token is not secret.
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// scheme://host[:port] of a URL string, or null when it is not an http(s) URL.
function originOf(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url.origin; // lower-cased, default port dropped, user info and path discarded
}

export function checkProvenance({ method, headers }, { allowedOrigins }) {
  if (SAFE_METHODS.has(method.toUpperCase())) return { ok: true, reason: 'safe_method' };

  const site = headers['sec-fetch-site'];
  if (site !== undefined) {
    return site === 'same-origin' || site === 'none'
      ? { ok: true, reason: 'fetch_metadata' }
      : { ok: false, reason: 'cross_site' };
  }

  const origin = headers.origin;
  if (origin !== undefined) {
    return allowedOrigins.includes(origin)
      ? { ok: true, reason: 'origin' }
      : { ok: false, reason: 'origin_not_allowed' };
  }

  const referer = headers.referer;
  if (referer !== undefined) {
    const refererOrigin = originOf(referer);
    return refererOrigin !== null && allowedOrigins.includes(refererOrigin)
      ? { ok: true, reason: 'referer' }
      : { ok: false, reason: 'referer_not_allowed' };
  }

  return { ok: false, reason: 'no_provenance' };
}

function reject(res, reason) {
  res.writeHead(403, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'csrf', reason }));
}

// Resolves to the body text, or null when it is larger than the limit (the rest is drained).
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_FORM_BYTES) {
        tooLarge = true;
        chunks.length = 0;
      } else if (!tooLarge) {
        chunks.push(chunk);
      }
    });
    req.on('end', () => resolve(tooLarge ? null : Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function csrfProtect(handler, { allowedOrigins, secret, getSessionId }) {
  return async (req, res) => {
    const verdict = checkProvenance({ method: req.method, headers: req.headers }, { allowedOrigins });
    if (!verdict.ok) return reject(res, verdict.reason);
    if (secret === undefined || verdict.reason === 'safe_method') return handler(req, res);

    const sessionId = getSessionId(req);
    if (typeof sessionId !== 'string' || sessionId === '') return reject(res, 'session_missing');

    let token = req.headers['x-csrf-token'];
    if (token === undefined && (req.headers['content-type'] ?? '').startsWith('application/x-www-form-urlencoded')) {
      const body = await readBody(req);
      if (body === null) {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        return res.end('{"error":"body_too_large"}');
      }
      req.body = body;
      token = new URLSearchParams(body).get('_csrf') ?? undefined;
    }
    if (token === undefined) return reject(res, 'token_missing');
    if (!verifyCsrfToken(sessionId, token, secret)) return reject(res, 'token_invalid');
    return handler(req, res);
  };
}
