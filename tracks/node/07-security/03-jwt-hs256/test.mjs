import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { load } from '../../../../tools/load.mjs';
const { JwtError, signJwt, verifyJwt } = await load(import.meta.url);

const SECRET = 'test-secret-with-enough-entropy-0123456789';
const NOW = 1_700_000_000_000;
const now = () => NOW;
const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const hs256 = (data, secret = SECRET) => createHmac('sha256', secret).update(data).digest('base64url');
const forge = (header, payload, secret = SECRET) => {
  const signing = `${b64(header)}.${b64(payload)}`;
  return `${signing}.${hs256(signing, secret)}`;
};
const code = (c) => (e) => e instanceof JwtError && e.code === c;

test('sign produces a standard HS256 token verifiable by an independent implementation', () => {
  const token = signJwt({ sub: 'u1' }, SECRET, { expiresInSec: 60, now });
  const [h, p, s] = token.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'HS256', typ: 'JWT' });
  assert.deepEqual(JSON.parse(Buffer.from(p, 'base64url')), { sub: 'u1', iat: 1_700_000_000, exp: 1_700_000_060 });
  assert.equal(s, hs256(`${h}.${p}`));
});

test('sign does not mutate the payload and requires a positive integer expiry', () => {
  const payload = { sub: 'u1' };
  signJwt(payload, SECRET, { expiresInSec: 10, now });
  assert.deepEqual(payload, { sub: 'u1' });
  for (const bad of [undefined, 0, -1, 1.5, '60']) assert.throws(() => signJwt({}, SECRET, { expiresInSec: bad }), RangeError);
});

test('round trip returns the payload', () => {
  const token = signJwt({ sub: 'u1', role: 'admin' }, SECRET, { expiresInSec: 60, now });
  assert.deepEqual(verifyJwt(token, SECRET, { now }), { sub: 'u1', role: 'admin', iat: 1_700_000_000, exp: 1_700_000_060 });
});

test('wrong secret and tampered payload are bad_signature', () => {
  const token = signJwt({ sub: 'u1', role: 'user' }, SECRET, { expiresInSec: 60, now });
  assert.throws(() => verifyJwt(token, 'other-secret', { now }), code('bad_signature'));
  const [h, , s] = token.split('.');
  const evil = `${h}.${b64({ sub: 'u1', role: 'admin', exp: 9_999_999_999 })}.${s}`;
  assert.throws(() => verifyJwt(evil, SECRET, { now }), code('bad_signature'));
  assert.throws(() => verifyJwt(`${token.slice(0, -2)}AA`, SECRET, { now }), code('bad_signature'));
});

test('alg none and other algorithms are rejected, even with a "valid" signature', () => {
  const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'x', exp: 9_999_999_999 })}.`;
  assert.throws(() => verifyJwt(none, SECRET, { now }), (e) => e instanceof JwtError && ['unsupported_alg', 'malformed'].includes(e.code));
  assert.throws(() => verifyJwt(forge({ alg: 'HS512', typ: 'JWT' }, { exp: 9_999_999_999 }), SECRET, { now }), code('unsupported_alg'));
  assert.throws(() => verifyJwt(forge({ alg: 'hs256', typ: 'JWT' }, { exp: 9_999_999_999 }), SECRET, { now }), code('unsupported_alg'));
  assert.throws(() => verifyJwt(forge({ typ: 'JWT' }, { exp: 9_999_999_999 }), SECRET, { now }), code('unsupported_alg'));
});

test('malformed tokens', () => {
  const good = signJwt({}, SECRET, { expiresInSec: 60, now });
  for (const bad of ['', 'a.b', 'a.b.c.d', `${good}.extra`, '...', 'not a jwt', null, undefined, 42, `${b64('[]')}.${b64('{}')}.AAAA`, `${b64('{}')}.${b64('null')}.AAAA`, `${b64('{}')}.${b64('{}')}.***`]) {
    assert.throws(() => verifyJwt(bad, SECRET, { now }), code('malformed'), String(bad));
  }
});

test('exp is required and enforced (with tolerance)', () => {
  assert.throws(() => verifyJwt(forge({ alg: 'HS256' }, { sub: 'x' }), SECRET, { now }), code('bad_claim'));
  assert.throws(() => verifyJwt(forge({ alg: 'HS256' }, { exp: '9999999999' }), SECRET, { now }), code('bad_claim'));
  const token = signJwt({}, SECRET, { expiresInSec: 60, now });
  assert.doesNotThrow(() => verifyJwt(token, SECRET, { now: () => NOW + 59_999 }));
  assert.throws(() => verifyJwt(token, SECRET, { now: () => NOW + 60_000 }), code('expired'));
  assert.doesNotThrow(() => verifyJwt(token, SECRET, { now: () => NOW + 60_000, clockToleranceSec: 5 }));
  assert.throws(() => verifyJwt(token, SECRET, { now: () => NOW + 65_000, clockToleranceSec: 5 }), code('expired'));
});

test('nbf is enforced', () => {
  const token = forge({ alg: 'HS256' }, { exp: 1_700_001_000, nbf: 1_700_000_100 });
  assert.throws(() => verifyJwt(token, SECRET, { now }), code('not_yet_valid'));
  assert.doesNotThrow(() => verifyJwt(token, SECRET, { now: () => 1_700_000_100_000 }));
  assert.doesNotThrow(() => verifyJwt(token, SECRET, { now, clockToleranceSec: 200 }));
});

test('issuer and audience checks', () => {
  const token = signJwt({ iss: 'auth.example', aud: ['api', 'admin'] }, SECRET, { expiresInSec: 60, now });
  assert.doesNotThrow(() => verifyJwt(token, SECRET, { now, issuer: 'auth.example', audience: 'api' }));
  assert.throws(() => verifyJwt(token, SECRET, { now, issuer: 'evil' }), code('bad_claim'));
  assert.throws(() => verifyJwt(token, SECRET, { now, audience: 'billing' }), code('bad_claim'));
  const single = signJwt({ aud: 'api' }, SECRET, { expiresInSec: 60, now });
  assert.doesNotThrow(() => verifyJwt(single, SECRET, { now, audience: 'api' }));
  const none = signJwt({}, SECRET, { expiresInSec: 60, now });
  assert.throws(() => verifyJwt(none, SECRET, { now, audience: 'api' }), code('bad_claim'));
});

test('signature is checked before claims are trusted', () => {
  const forged = forge({ alg: 'HS256' }, { exp: 1, iss: 'x' }, 'wrong-secret');
  assert.throws(() => verifyJwt(forged, SECRET, { now }), code('bad_signature'));
});
