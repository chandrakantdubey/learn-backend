import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { serializeSetCookie: set, parseCookieHeader: parse } = await load(import.meta.url);

const bad = (name, value, options) => assert.throws(() => set(name, value, options), TypeError);

test('serializes a bare cookie, an empty value and a quoted value', () => {
  assert.equal(set('sid', 'abc'), 'sid=abc');
  assert.equal(set('sid', ''), 'sid=');
  assert.equal(set('sid', '"abc"'), 'sid="abc"');
  assert.equal(set('sid', 'a=b=='), 'sid=a=b==');
  assert.equal(set('sid', 'abc', null), 'sid=abc');
});

test('accepts every token character in a name', () => {
  assert.equal(set("!#$%&'*+-.^_`|~aZ09", 'v'), "!#$%&'*+-.^_`|~aZ09=v");
});

test('rejects invalid names', () => {
  for (const name of ['', 'a b', 'a;b', 'a=b', 'a,b', 'a"b', 'a(b)', 'a/b', 'a\r\nb', 'a\tb', 'é', 'a\x7f', 5, undefined]) {
    bad(name, 'v');
  }
});

test('rejects values that would break out of the header', () => {
  const values = ['a b', 'a;b', 'a,b', 'a"b', 'a\\b', 'a\r\nSet-Cookie: x=1', 'a\nb', 'a\tb', '\x7f', 'é', '"abc', 'abc"', '"a b"', '"a"b"', 5, undefined, null];
  for (const v of values) bad('a', v);
});

test('writes attributes in a fixed order with every attribute', () => {
  const expires = new Date(Date.UTC(1994, 10, 6, 8, 49, 37));
  assert.equal(
    set('id', 'a3fWa', { expires, maxAge: 3600, domain: 'example.com', path: '/docs', secure: true, httpOnly: true, sameSite: 'lax', partitioned: true }),
    'id=a3fWa; Expires=Sun, 06 Nov 1994 08:49:37 GMT; Max-Age=3600; Domain=example.com; Path=/docs; Secure; HttpOnly; SameSite=Lax; Partitioned',
  );
});

test('flags are written only when true; undefined options are ignored', () => {
  assert.equal(set('a', 'b', { secure: false, httpOnly: false, partitioned: false, path: undefined, maxAge: undefined }), 'a=b');
  assert.equal(set('a', 'b', { httpOnly: true }), 'a=b; HttpOnly');
});

test('formats Expires as an IMF-fixdate with padding', () => {
  assert.equal(set('a', 'b', { expires: new Date(Date.UTC(2024, 0, 5, 3, 4, 5)) }), 'a=b; Expires=Fri, 05 Jan 2024 03:04:05 GMT');
  assert.equal(set('a', 'b', { expires: new Date(Date.UTC(2038, 11, 31, 23, 59, 59)) }), 'a=b; Expires=Fri, 31 Dec 2038 23:59:59 GMT');
  assert.equal(set('a', 'b', { expires: new Date(0) }), 'a=b; Expires=Thu, 01 Jan 1970 00:00:00 GMT');
});

test('rejects invalid or out-of-range Expires', () => {
  bad('a', 'b', { expires: new Date(NaN) });
  bad('a', 'b', { expires: Date.now() });
  bad('a', 'b', { expires: '2030-01-01' });
  bad('a', 'b', { expires: new Date(Date.UTC(1600, 0, 1)) });
  bad('a', 'b', { expires: new Date(Date.UTC(10000, 0, 1)) });
});

test('Max-Age takes integers including zero and negatives', () => {
  assert.equal(set('a', 'b', { maxAge: 0 }), 'a=b; Max-Age=0');
  assert.equal(set('a', 'b', { maxAge: -1 }), 'a=b; Max-Age=-1');
  assert.equal(set('a', 'b', { maxAge: 31536000 }), 'a=b; Max-Age=31536000');
  for (const maxAge of [1.5, NaN, Infinity, '10', null, true]) bad('a', 'b', { maxAge });
});

test('Domain: validates labels and drops one leading dot', () => {
  assert.equal(set('a', 'b', { domain: 'example.com' }), 'a=b; Domain=example.com');
  assert.equal(set('a', 'b', { domain: '.example.com' }), 'a=b; Domain=example.com');
  assert.equal(set('a', 'b', { domain: 'localhost' }), 'a=b; Domain=localhost');
  assert.equal(set('a', 'b', { domain: 'a-b.x1.org' }), 'a=b; Domain=a-b.x1.org');
  for (const domain of ['', '.', '..example.com', 'exa mple.com', 'a;b.com', 'example.com/x', 'ex_ample.com', '-a.com', 'a-.com', 'a..com', 'example.com.', 'é.com', 'a.com\r\nX: 1', 5, null]) {
    bad('a', 'b', { domain });
  }
  bad('a', 'b', { domain: `${'a'.repeat(1025)}` });
});

test('Path: must start with / and avoid ; and control characters', () => {
  assert.equal(set('a', 'b', { path: '/' }), 'a=b; Path=/');
  assert.equal(set('a', 'b', { path: '/a b/c' }), 'a=b; Path=/a b/c');
  for (const path of ['', 'a', '/a;b', '/a\nb', '/a\r\nb', '/a\x7f', '/é', 5, null]) bad('a', 'b', { path });
  assert.equal(set('a', 'b', { path: `/${'p'.repeat(1023)}` }).length, 'a=b; Path='.length + 1024);
  bad('a', 'b', { path: `/${'p'.repeat(1024)}` });
});

test('SameSite is case-insensitive, canonicalized, and validated', () => {
  assert.equal(set('a', 'b', { sameSite: 'strict' }), 'a=b; SameSite=Strict');
  assert.equal(set('a', 'b', { sameSite: 'LAX' }), 'a=b; SameSite=Lax');
  assert.equal(set('a', 'b', { sameSite: 'None', secure: true }), 'a=b; Secure; SameSite=None');
  for (const sameSite of ['', 'loose', 'Lax; Secure', true, null]) bad('a', 'b', { sameSite });
});

test('SameSite=None without Secure is rejected', () => {
  bad('a', 'b', { sameSite: 'None' });
  bad('a', 'b', { sameSite: 'none', secure: false });
});

test('Partitioned requires Secure', () => {
  assert.equal(set('a', 'b', { partitioned: true, secure: true }), 'a=b; Secure; Partitioned');
  bad('a', 'b', { partitioned: true });
});

test('__Secure- prefix requires Secure, in any letter case', () => {
  assert.equal(set('__Secure-a', 'b', { secure: true }), '__Secure-a=b; Secure');
  bad('__Secure-a', 'b');
  bad('__secure-a', 'b', { httpOnly: true });
  bad('__SECURE-a', 'b', { secure: false });
  assert.equal(set('x__Secure-a', 'b'), 'x__Secure-a=b');
});

test('__Host- prefix requires Secure, Path=/ and no Domain', () => {
  assert.equal(set('__Host-a', 'b', { secure: true, path: '/' }), '__Host-a=b; Path=/; Secure');
  assert.equal(set('__host-a', 'b', { secure: true, path: '/' }), '__host-a=b; Path=/; Secure');
  bad('__Host-a', 'b', { path: '/' });
  bad('__Host-a', 'b', { secure: true });
  bad('__Host-a', 'b', { secure: true, path: '/app' });
  bad('__Host-a', 'b', { secure: true, path: '/', domain: 'example.com' });
  bad('__HOST-a', 'b', {});
});

test('name and value together may be 4096 bytes, not more; quotes count', () => {
  const ok = set('a'.repeat(10), 'b'.repeat(4086));
  assert.equal(ok.length, 4097);
  bad('a'.repeat(10), 'b'.repeat(4087));
  bad('a'.repeat(4097), '');
  assert.equal(set('a', `"${'b'.repeat(4093)}"`).length, 4097);
  bad('a', `"${'b'.repeat(4094)}"`);
});

test('parses pairs in order and keeps duplicates', () => {
  assert.deepEqual(parse('a=1; b=2'), [{ name: 'a', value: '1' }, { name: 'b', value: '2' }]);
  assert.deepEqual(parse('a=1; a=2; b=3; a=4'), [
    { name: 'a', value: '1' }, { name: 'a', value: '2' }, { name: 'b', value: '3' }, { name: 'a', value: '4' },
  ]);
});

test('trims spaces and tabs around names and values', () => {
  assert.deepEqual(parse('  a=1 ;\tb = 2\t;c=3'), [
    { name: 'a', value: '1' }, { name: 'b', value: '2' }, { name: 'c', value: '3' },
  ]);
});

test('removes one pair of quotes; a quoted value with spaces is skipped', () => {
  assert.deepEqual(parse('a="xyz"; b=""; c="a b"; d=""x""'), [{ name: 'a', value: 'xyz' }, { name: 'b', value: '' }]);
  assert.deepEqual(parse('a="abc; b=2'), [{ name: 'b', value: '2' }]);
});

test('splits at the first = only', () => {
  assert.deepEqual(parse('t=YWJj==; u=a=b=c'), [{ name: 't', value: 'YWJj==' }, { name: 'u', value: 'a=b=c' }]);
  assert.deepEqual(parse('a='), [{ name: 'a', value: '' }]);
});

test('skips malformed pieces and keeps the rest', () => {
  assert.deepEqual(parse('novalue; a=1; =x; b c=1; d=e f; g=h,i; ;; j=2;'), [
    { name: 'a', value: '1' }, { name: 'j', value: '2' },
  ]);
});

test('skips control characters and non-ASCII', () => {
  assert.deepEqual(parse('a=1\r\nb=2; c=é; d=\x7f; e=5'), [{ name: 'e', value: '5' }]);
});

test('missing, empty and non-string headers give an empty list', () => {
  for (const h of [undefined, null, '', 5, {}, ['a=1']]) assert.deepEqual(parse(h), []);
  assert.deepEqual(parse(' ; '), []);
});

test('does not percent-decode', () => {
  assert.deepEqual(parse('a=hello%20world'), [{ name: 'a', value: 'hello%20world' }]);
});

test('names such as __proto__ are ordinary data', () => {
  const out = parse('__proto__=x; constructor=y');
  assert.deepEqual(out.map((p) => p.name), ['__proto__', 'constructor']);
  assert.equal(({}).x, undefined);
});

test('enforces the 4096 byte limit on name plus value', () => {
  const ok = `${'a'.repeat(10)}=${'b'.repeat(4086)}`;
  const tooBig = `${'a'.repeat(10)}=${'b'.repeat(4087)}`;
  const out = parse(`${tooBig}; z=1; ${ok}`);
  assert.deepEqual(out.map((p) => p.name), ['z', 'a'.repeat(10)]);
});

test('a serialized name=value pair round-trips through the parser', () => {
  const header = set('sid', '"q1w2=="', { path: '/' });
  const pair = header.split('; ')[0];
  assert.deepEqual(parse(pair), [{ name: 'sid', value: 'q1w2==' }]);
});
