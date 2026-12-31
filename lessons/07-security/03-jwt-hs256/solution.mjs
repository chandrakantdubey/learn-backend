import { createHmac, timingSafeEqual } from 'node:crypto';

export class JwtError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'JwtError';
    this.code = code;
  }
}

const b64 = (input) => Buffer.from(input).toString('base64url');
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest();

export function signJwt(payload, secret, { expiresInSec, now = Date.now } = {}) {
  if (!Number.isInteger(expiresInSec) || expiresInSec <= 0) throw new RangeError('expiresInSec must be a positive integer');
  const iat = Math.floor(now() / 1000);
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify({ ...payload, iat, exp: iat + expiresInSec }));
  const signature = sign(`${header}.${body}`, secret).toString('base64url');
  return `${header}.${body}.${signature}`;
}

function decodeJson(segment) {
  if (!/^[A-Za-z0-9_-]*$/.test(segment)) throw new JwtError('malformed');
  try {
    const value = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new JwtError('malformed');
  }
}

export function verifyJwt(token, secret, { now = Date.now, issuer, audience, clockToleranceSec = 0 } = {}) {
  if (typeof token !== 'string') throw new JwtError('malformed');
  const parts = token.split('.');
  if (parts.length !== 3) throw new JwtError('malformed');
  const [h, p, s] = parts;
  const header = decodeJson(h);
  const payload = decodeJson(p);
  if (!/^[A-Za-z0-9_-]+$/.test(s)) throw new JwtError('malformed');

  if (header.alg !== 'HS256') throw new JwtError('unsupported_alg');

  const expected = sign(`${h}.${p}`, secret);
  const given = Buffer.from(s, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new JwtError('bad_signature');

  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) throw new JwtError('bad_claim', 'exp is required');
  if (issuer !== undefined && payload.iss !== issuer) throw new JwtError('bad_claim', 'issuer mismatch');
  if (audience !== undefined) {
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!aud.includes(audience)) throw new JwtError('bad_claim', 'audience mismatch');
  }
  const t = now();
  if (t >= (payload.exp + clockToleranceSec) * 1000) throw new JwtError('expired');
  if (typeof payload.nbf === 'number' && t < (payload.nbf - clockToleranceSec) * 1000) throw new JwtError('not_yet_valid');
  return payload;
}
