import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { parseCookies, serializeCookie, createSessionStore } = await load(import.meta.url);

test('parseCookies basics, decoding and trimming', () => {
  assert.deepEqual(parseCookies('a=1; b=hello%20world;  c = 3 '), { a: '1', b: 'hello world', c: '3' });
  assert.deepEqual(parseCookies(undefined), {});
  assert.deepEqual(parseCookies(''), {});
});

test('parseCookies: first wins, junk skipped, bad encoding kept raw, quotes stripped', () => {
  assert.deepEqual(parseCookies('a=1; a=2; flag; =x; b=%E0%A4%A; q="v"'), { a: '1', b: '%E0%A4%A', q: 'v' });
  assert.deepEqual(parseCookies('k=a=b'), { k: 'a=b' });
});

test('parseCookies cannot poison prototypes', () => {
  const out = parseCookies('__proto__=x; constructor=y; prototype=z; ok=1');
  assert.deepEqual(out, { ok: 1 + '' });
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
  assert.equal(Object.hasOwn(out, '__proto__'), false);
});

test('serializeCookie output order and flags', () => {
  assert.equal(
    serializeCookie('sid', 'abc', { maxAge: 3600, path: '/', domain: 'example.com', httpOnly: true, secure: true, sameSite: 'lax' }),
    'sid=abc; Max-Age=3600; Path=/; Domain=example.com; HttpOnly; Secure; SameSite=Lax',
  );
  assert.equal(serializeCookie('a', 'b'), 'a=b');
  assert.equal(serializeCookie('a', 'b', { sameSite: 'STRICT' }), 'a=b; SameSite=Strict');
  assert.equal(serializeCookie('a', 'b', { maxAge: 0 }), 'a=b; Max-Age=0');
});

test('serializeCookie encodes values so they cannot inject attributes', () => {
  const out = serializeCookie('a', 'x; Domain=evil.com\r\nSet-Cookie: b=1');
  assert.equal(out.includes(';'), false);
  assert.equal(out.includes('\r'), false);
  assert.equal(parseCookies(out)['a'], 'x; Domain=evil.com\r\nSet-Cookie: b=1');
});

test('serializeCookie rejects dangerous input', () => {
  assert.throws(() => serializeCookie('bad name', 'v'), TypeError);
  assert.throws(() => serializeCookie('a;b', 'v'), TypeError);
  assert.throws(() => serializeCookie('', 'v'), TypeError);
  assert.throws(() => serializeCookie('a', 'v', { maxAge: 1.5 }), TypeError);
  assert.throws(() => serializeCookie('a', 'v', { sameSite: 'None' }), TypeError);
  assert.doesNotThrow(() => serializeCookie('a', 'v', { sameSite: 'None', secure: true }));
  assert.throws(() => serializeCookie('a', 'v', { path: '/; Secure' }), TypeError);
  assert.throws(() => serializeCookie('a', 'v', { domain: 'x.com\r\nX: y' }), TypeError);
  assert.throws(() => serializeCookie('a', 'v', { sameSite: 'Sometimes' }), TypeError);
});

function clock() {
  let t = 0;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

test('sessions: ids are long random base64url strings', () => {
  const c = clock();
  const s = createSessionStore({ idleMs: 1000, now: c.now });
  const ids = new Set(Array.from({ length: 50 }, () => s.create({ uid: 1 })));
  assert.equal(ids.size, 50);
  for (const id of ids) {
    assert.match(id, /^[A-Za-z0-9_-]{43}$/);
  }
});

test('sessions: get returns a copy, not the stored object', () => {
  const s = createSessionStore({ idleMs: 1000 });
  const id = s.create({ uid: 1, flags: { admin: false } });
  const copy = s.get(id);
  copy.flags.admin = true;
  assert.deepEqual(s.get(id), { uid: 1, flags: { admin: false } });
  assert.equal(s.get('unknown'), undefined);
});

test('sessions: sliding idle expiry', () => {
  const c = clock();
  const s = createSessionStore({ idleMs: 1000, now: c.now });
  const id = s.create({ uid: 1 });
  c.advance(900);
  assert.ok(s.get(id));
  c.advance(900);
  assert.ok(s.get(id), 'use at t=900 should have extended expiry to t=1900');
  c.advance(1000);
  assert.equal(s.get(id), undefined);
  assert.equal(s.size, 0);
});

test('sessions: regenerate invalidates the old id (fixation defense)', () => {
  const s = createSessionStore({ idleMs: 1000 });
  const old = s.create({ uid: 1 });
  const fresh = s.regenerate(old);
  assert.notEqual(fresh, old);
  assert.equal(s.get(old), undefined);
  assert.deepEqual(s.get(fresh), { uid: 1 });
  assert.equal(s.regenerate('nope'), undefined);
  assert.equal(s.size, 1);
});

test('sessions: destroy and size', () => {
  const c = clock();
  const s = createSessionStore({ idleMs: 100, now: c.now });
  const a = s.create({});
  s.create({});
  assert.equal(s.size, 2);
  s.destroy(a);
  assert.equal(s.get(a), undefined);
  assert.equal(s.size, 1);
  c.advance(101);
  assert.equal(s.size, 0);
});
