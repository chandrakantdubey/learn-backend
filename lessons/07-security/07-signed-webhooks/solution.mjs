import { createHmac, timingSafeEqual } from 'node:crypto';

export class WebhookError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'WebhookError';
    this.code = code;
  }
}

const mac = (timestamp, body, secret) =>
  createHmac('sha256', secret).update(`${timestamp}.`).update(body).digest();

export function signWebhook(body, secret, { timestamp = Math.floor(Date.now() / 1000) } = {}) {
  return `t=${timestamp},v1=${mac(timestamp, body, secret).toString('hex')}`;
}

export function verifyWebhook(body, header, secrets, { toleranceSec = 300, now = Date.now } = {}) {
  if (typeof header !== 'string' || header === '') throw new WebhookError('malformed');
  let timestamp;
  const signatures = [];
  for (const part of header.split(',')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === 't' && timestamp === undefined) timestamp = value;
    else if (key === 'v1') signatures.push(value);
  }
  if (timestamp === undefined || !/^\d+$/.test(timestamp) || signatures.length === 0) throw new WebhookError('malformed');
  const t = Number(timestamp);
  if (Math.abs(now() / 1000 - t) > toleranceSec) throw new WebhookError('stale');

  const candidates = (Array.isArray(secrets) ? secrets : [secrets]).map((s) => mac(timestamp, body, s));
  for (const given of signatures) {
    if (!/^[0-9a-f]{64}$/i.test(given)) continue;
    const buf = Buffer.from(given, 'hex');
    if (candidates.some((c) => timingSafeEqual(c, buf))) return true;
  }
  throw new WebhookError('bad_signature');
}

export function createReplayGuard({ ttlMs = 86_400_000, now = Date.now } = {}) {
  const seen = new Map(); // id -> expiresAt
  return {
    firstTime(id) {
      const t = now();
      for (const [key, expiresAt] of seen) {
        if (expiresAt <= t) seen.delete(key);
        else break; // insertion order is expiry order for a fixed ttl
      }
      if (seen.has(id)) return false;
      seen.set(id, t + ttlMs);
      return true;
    },
  };
}
