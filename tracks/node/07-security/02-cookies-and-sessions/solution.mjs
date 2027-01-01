import { createHash, randomBytes } from 'node:crypto';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const pair of header.split(';')) {
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    const name = pair.slice(0, eq).trim();
    if (!name || FORBIDDEN_KEYS.has(name) || Object.hasOwn(out, name)) continue;
    let value = pair.slice(eq + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) value = value.slice(1, -1);
    try {
      value = decodeURIComponent(value);
    } catch { /* keep raw */ }
    out[name] = value;
  }
  return out;
}

const TOKEN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const BAD_ATTR = /[;\u0000-\u001f\u007f]/;

export function serializeCookie(name, value, options = {}) {
  if (!TOKEN.test(name)) throw new TypeError(`invalid cookie name: ${name}`);
  const { maxAge, path, domain, httpOnly, secure } = options;
  const sameSite = options.sameSite ? String(options.sameSite).toLowerCase() : undefined;
  const parts = [`${name}=${encodeURIComponent(value)}`];
  if (maxAge !== undefined) {
    if (!Number.isInteger(maxAge)) throw new TypeError('maxAge must be an integer number of seconds');
    parts.push(`Max-Age=${maxAge}`);
  }
  if (path !== undefined) {
    if (BAD_ATTR.test(path)) throw new TypeError('invalid path');
    parts.push(`Path=${path}`);
  }
  if (domain !== undefined) {
    if (BAD_ATTR.test(domain)) throw new TypeError('invalid domain');
    parts.push(`Domain=${domain}`);
  }
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  if (sameSite !== undefined) {
    if (!['strict', 'lax', 'none'].includes(sameSite)) throw new TypeError('invalid sameSite');
    if (sameSite === 'none' && !secure) throw new TypeError('SameSite=None requires Secure');
    parts.push(`SameSite=${sameSite[0].toUpperCase()}${sameSite.slice(1)}`);
  }
  return parts.join('; ');
}

const digest = (id) => createHash('sha256').update(String(id)).digest('hex');

export function createSessionStore({ idleMs, now = Date.now }) {
  const sessions = new Map(); // sha256(id) -> { data, expiresAt }

  function purge() {
    const t = now();
    for (const [key, s] of sessions) if (s.expiresAt <= t) sessions.delete(key);
  }

  function live(id) {
    const key = digest(id);
    const s = sessions.get(key);
    if (!s) return undefined;
    if (s.expiresAt <= now()) {
      sessions.delete(key);
      return undefined;
    }
    return { key, session: s };
  }

  return {
    create(data) {
      const id = randomBytes(32).toString('base64url');
      sessions.set(digest(id), { data: structuredClone(data), expiresAt: now() + idleMs });
      return id;
    },
    get(id) {
      const hit = live(id);
      if (!hit) return undefined;
      hit.session.expiresAt = now() + idleMs;
      return structuredClone(hit.session.data);
    },
    regenerate(id) {
      const hit = live(id);
      if (!hit) return undefined;
      sessions.delete(hit.key);
      const next = randomBytes(32).toString('base64url');
      sessions.set(digest(next), { data: hit.session.data, expiresAt: now() + idleMs });
      return next;
    },
    destroy(id) {
      sessions.delete(digest(id));
    },
    get size() {
      purge();
      return sessions.size;
    },
  };
}
