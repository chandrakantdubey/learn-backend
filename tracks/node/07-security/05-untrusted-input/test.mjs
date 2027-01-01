import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { load } from '../../../../tools/load.mjs';
const { safeJoin, escapeHtml, isSafeRedirect, isPublicHttpUrl } = await load(import.meta.url);

const ROOT = resolve('/srv/files');

test('safeJoin allows paths inside root', () => {
  assert.equal(safeJoin(ROOT, 'a/b.txt'), join(ROOT, 'a/b.txt'));
  assert.equal(safeJoin(ROOT, './a/../b.txt'), join(ROOT, 'b.txt'));
  assert.equal(safeJoin(ROOT, ''), ROOT);
  assert.equal(safeJoin(ROOT, '.'), ROOT);
  assert.equal(safeJoin(ROOT, 'a/../..'.replace('..', 'x/..')), ROOT);
});

test('safeJoin rejects traversal, absolute escapes, siblings and NUL', () => {
  for (const bad of ['../etc/passwd', 'a/../../etc/passwd', '/etc/passwd', '../files-evil/x', '..', 'a/../../files-evil/x', 'ok\0.txt']) {
    assert.throws(() => safeJoin(ROOT, bad), (e) => e.code === 'EPATH', bad);
  }
  assert.throws(() => safeJoin(ROOT, undefined), (e) => e.code === 'EPATH');
});

test('safeJoin accepts an absolute path that is inside root', () => {
  assert.equal(safeJoin(ROOT, join(ROOT, 'inside.txt')), join(ROOT, 'inside.txt'));
});

test('escapeHtml escapes the five characters and coerces', () => {
  assert.equal(escapeHtml(`<script>alert("x" & 'y')</script>`), '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;');
  assert.equal(escapeHtml(42), '42');
  assert.equal(escapeHtml(null), 'null');
  assert.equal(escapeHtml('&amp;'), '&amp;amp;');
});

test('isSafeRedirect: relative paths', () => {
  for (const ok of ['/', '/dashboard', '/a/b?x=1#frag']) assert.equal(isSafeRedirect(ok), true, ok);
  for (const bad of ['//evil.com', '//evil.com/path', '/\\evil.com', '/path\\x', '/a\nb', 'dashboard', '', 'javascript:alert(1)', '\thttps://evil.com', 'data:text/html,x']) {
    assert.equal(isSafeRedirect(bad), false, JSON.stringify(bad));
  }
  assert.equal(isSafeRedirect(undefined), false);
});

test('isSafeRedirect: absolute URLs only for allow-listed hosts without credentials', () => {
  const opts = { allowedHosts: ['app.example.com'] };
  assert.equal(isSafeRedirect('https://app.example.com/x', opts), true);
  assert.equal(isSafeRedirect('https://APP.example.com/x', { allowedHosts: ['App.Example.com'] }), true);
  assert.equal(isSafeRedirect('https://evil.com', opts), false);
  assert.equal(isSafeRedirect('https://app.example.com.evil.com', opts), false);
  assert.equal(isSafeRedirect('https://app.example.com@evil.com', opts), false);
  assert.equal(isSafeRedirect('https://user:pw@app.example.com', opts), false);
  assert.equal(isSafeRedirect('ftp://app.example.com', opts), false);
  assert.equal(isSafeRedirect('https://app.example.com'), false);
});

test('isPublicHttpUrl accepts ordinary public URLs', () => {
  for (const ok of ['https://example.com/a?b=1', 'http://example.com:8080', 'https://93.184.216.34/', 'http://[2606:2800:220:1:248:1893:25c8:1946]/', 'https://172.15.0.1', 'https://172.32.0.1', 'https://8.8.8.8']) {
    assert.equal(isPublicHttpUrl(ok), true, ok);
  }
});

test('isPublicHttpUrl rejects private, loopback and metadata targets', () => {
  const bad = [
    'http://localhost', 'http://localhost:3000/admin', 'http://app.localhost', 'http://printer.local', 'http://db.internal',
    'http://127.0.0.1', 'http://127.1', 'http://2130706433', 'http://0x7f.0.0.1', 'http://0177.0.0.1', 'http://0.0.0.0',
    'http://10.0.0.5', 'http://172.16.0.1', 'http://172.31.255.255', 'http://192.168.1.1', 'http://169.254.169.254/latest/meta-data',
    'http://100.64.0.1', 'http://[::1]/', 'http://[::]/', 'http://[fc00::1]/', 'http://[fd12:3456::1]/', 'http://[fe80::1]/',
    'http://[::ffff:127.0.0.1]/', 'http://[::ffff:10.0.0.1]/', 'http://[::ffff:7f00:1]/', 'http://localhost./',
  ];
  for (const url of bad) assert.equal(isPublicHttpUrl(url), false, url);
});

test('isPublicHttpUrl rejects other schemes, credentials and garbage', () => {
  for (const bad of ['file:///etc/passwd', 'ftp://example.com', 'gopher://example.com', 'javascript:alert(1)', 'https://user:pw@example.com', 'https://user@example.com', 'not a url', '', 'http://']) {
    assert.equal(isPublicHttpUrl(bad), false, bad);
  }
  assert.equal(isPublicHttpUrl(undefined), false);
});
