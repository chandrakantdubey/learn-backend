import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LEN = 32;
const MAX_PASSWORD = 1024;

function derive(password, salt, { N, r, p }) {
  return scryptAsync(password, salt, KEY_LEN, { N, r, p, maxmem: 128 * N * r * 2 });
}

function parse(stored) {
  if (typeof stored !== 'string') return null;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return null;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (![N, r, p].every((n) => Number.isInteger(n) && n > 0) || (N & (N - 1)) !== 0) return null;
  const salt = Buffer.from(parts[4], 'base64');
  const hash = Buffer.from(parts[5], 'base64');
  if (salt.length === 0 || hash.length !== KEY_LEN) return null;
  return { N, r, p, salt, hash };
}

export async function hashPassword(password, { N = 16384, r = 8, p = 1 } = {}) {
  if (typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD) {
    throw new RangeError(`password must be a string of 1-${MAX_PASSWORD} characters`);
  }
  const salt = randomBytes(16);
  const hash = await derive(password, salt, { N, r, p });
  return ['scrypt', N, r, p, salt.toString('base64'), hash.toString('base64')].join('$');
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD) return false;
  const parsed = parse(stored);
  if (!parsed) return false;
  try {
    const candidate = await derive(password, parsed.salt, parsed);
    return timingSafeEqual(candidate, parsed.hash);
  } catch {
    return false;
  }
}

export function needsRehash(stored, { N = 16384, r = 8, p = 1 } = {}) {
  const parsed = parse(stored);
  return !parsed || parsed.N !== N || parsed.r !== r || parsed.p !== p;
}
