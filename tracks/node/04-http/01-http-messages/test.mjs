import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { HttpParseError, parseRequest, formatResponse } = await load(import.meta.url);

const req = (...lines) => lines.join('\r\n');

test('parses method, path, query, headers and body', () => {
  const body = '{"item":"book"}';
  const r = parseRequest(req(
    'POST /orders?express=1&tag=a&tag=b HTTP/1.1',
    'Host: shop.example',
    'Content-Type: application/json',
    `Content-Length: ${body.length}`,
    '', body,
  ));
  assert.equal(r.method, 'POST');
  assert.equal(r.target, '/orders?express=1&tag=a&tag=b');
  assert.equal(r.path, '/orders');
  assert.equal(r.version, 'HTTP/1.1');
  assert.deepEqual(r.query, { express: '1', tag: ['a', 'b'] });
  assert.equal(r.headers['content-type'], 'application/json');
  assert.equal(r.headers.host, 'shop.example');
  assert.equal(r.body, body);
});

test('no query and no body', () => {
  const r = parseRequest(req('GET /health HTTP/1.1', 'Host: x', '', ''));
  assert.deepEqual(r.query, {});
  assert.equal(r.path, '/health');
  assert.equal(r.body, '');
});

test('repeated headers are joined, values are trimmed, names are lowercased', () => {
  const r = parseRequest(req('GET / HTTP/1.1', 'Accept:  text/html ', 'ACCEPT: application/json', '', ''));
  assert.equal(r.headers.accept, 'text/html, application/json');
});

test('query values are percent-decoded', () => {
  const r = parseRequest(req('GET /s?q=a%20b&x= HTTP/1.1', '', ''));
  assert.deepEqual(r.query, { q: 'a b', x: '' });
});

test('content-length counts bytes and ignores trailing bytes', () => {
  const r = parseRequest(req('POST / HTTP/1.1', 'Content-Length: 2', '', 'éEXTRA'));
  assert.equal(r.body, 'é');
});

test('incomplete body is rejected', () => {
  assert.throws(() => parseRequest(req('POST / HTTP/1.1', 'Content-Length: 10', '', 'abc')), (e) => e instanceof HttpParseError && /incomplete/.test(e.message));
});

test('malformed messages throw HttpParseError', () => {
  const bad = [
    'GET / HTTP/1.1\r\nHost: x\r\n',
    req('GET /', '', ''),
    req('GET / HTTP/2', '', ''),
    req('get / HTTP/1.1', '', ''),
    req('GET / HTTP/1.1', 'NoColonHere', '', ''),
    req('GET / HTTP/1.1', 'Host : x', '', ''),
  ];
  for (const raw of bad) assert.throws(() => parseRequest(raw), HttpParseError, JSON.stringify(raw));
});

test('formatResponse builds status line, headers, byte length and body', () => {
  const out = formatResponse({ status: 201, headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: 'créé' });
  assert.equal(out, 'HTTP/1.1 201 Created\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 6\r\n\r\ncréé');
});

test('formatResponse with defaults and unknown status', () => {
  assert.equal(formatResponse({ status: 404 }), 'HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n');
  assert.match(formatResponse({ status: 299 }), /^HTTP\/1\.1 299 /);
});

test('204 and 304 have no length and no body', () => {
  assert.equal(formatResponse({ status: 204, body: 'ignored' }), 'HTTP/1.1 204 No Content\r\n\r\n');
  assert.equal(formatResponse({ status: 304, headers: { ETag: '"a"' } }), 'HTTP/1.1 304 Not Modified\r\nETag: "a"\r\n\r\n');
});

test('round trip: parse what a client would send, format a reply', () => {
  const r = parseRequest(req('GET /ping HTTP/1.1', 'Host: a', '', ''));
  const res = formatResponse({ status: 200, headers: { 'Content-Type': 'text/plain' }, body: r.path });
  assert.match(res, /\r\n\r\n\/ping$/);
});
