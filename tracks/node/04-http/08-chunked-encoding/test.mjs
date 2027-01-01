import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { FramingError, createBodyDecoder } = await load(import.meta.url);

const CHUNKED = [['Transfer-Encoding', 'chunked']];
const length = (n) => [['Content-Length', String(n)]];
const b = (s) => Buffer.from(s, 'latin1');

// Feeds the pieces in order and returns everything the decoder reported.
function run(headers, pieces, options) {
  const decoder = createBodyDecoder(headers, options);
  const body = [];
  let rest = Buffer.alloc(0);
  let done = decoder.done;
  for (const piece of pieces) {
    const r = decoder.write(typeof piece === 'string' ? b(piece) : piece);
    body.push(r.data);
    done = r.done;
    if (r.done) rest = Buffer.concat([rest, r.rest]);
    else assert.equal(r.rest.length, 0, 'rest must be empty until done');
  }
  return { decoder, body: Buffer.concat(body).toString('latin1'), done, rest: rest.toString('latin1'), trailers: decoder.trailers };
}

function codeOf(fn) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof FramingError, `expected FramingError, got ${err}`);
    assert.equal(err.name, 'FramingError');
    return err.code;
  }
  assert.fail('expected a FramingError');
}

const bytes = (s) => [...s];
const whole = (headers, msg, options) => run(headers, [msg], options);
const failsWith = (headers, msg, options) => codeOf(() => run(headers, [msg], options));

test('no framing headers: the body is empty and the input is left over', () => {
  const d = createBodyDecoder([['Host', 'example.com']]);
  assert.equal(d.done, true);
  const r = d.write(b('GET /next HTTP/1.1\r\n'));
  assert.equal(r.data.length, 0);
  assert.equal(r.done, true);
  assert.equal(r.rest.toString(), 'GET /next HTTP/1.1\r\n');
  d.end();
});

test('Content-Length: reads exactly n bytes and returns the rest', () => {
  const r = whole(length(5), 'helloGET /');
  assert.equal(r.body, 'hello');
  assert.equal(r.done, true);
  assert.equal(r.rest, 'GET /');
});

test('Content-Length: works with any split, including byte by byte', () => {
  const r = run(length(11), bytes('hello world!'));
  assert.equal(r.body, 'hello world');
  assert.equal(r.rest, '!');
  assert.equal(r.done, true);
});

test('Content-Length: 0 is done immediately and keeps all input', () => {
  const d = createBodyDecoder(length(0));
  assert.equal(d.done, true);
  assert.equal(d.write(b('abc')).rest.toString(), 'abc');
});

test('Content-Length: not done until all bytes arrived; header name is case-insensitive', () => {
  const d = createBodyDecoder([['content-LENGTH', '4']]);
  assert.equal(d.done, false);
  assert.equal(d.write(b('ab')).done, false);
  assert.equal(d.done, false);
  const r = d.write(b('cd'));
  assert.equal(r.done, true);
  assert.equal(d.done, true);
  assert.equal(r.data.toString(), 'cd');
});

test('Content-Length: empty write is allowed; Uint8Array input works', () => {
  const d = createBodyDecoder(length(3));
  assert.equal(d.write(Buffer.alloc(0)).done, false);
  const r = d.write(new Uint8Array([97, 98, 99]));
  assert.equal(r.data.toString(), 'abc');
  assert.equal(r.done, true);
});

test('Content-Length: identical repeated values are accepted, leading zeros and spaces too', () => {
  assert.equal(whole([['Content-Length', '3'], ['Content-Length', '3']], 'abc').body, 'abc');
  assert.equal(whole([['Content-Length', '3, 3']], 'abc').body, 'abc');
  assert.equal(whole([['Content-Length', ' 03\t']], 'abcd').body, 'abc');
});

test('Content-Length: different values are rejected', () => {
  assert.equal(codeOf(() => createBodyDecoder([['Content-Length', '3'], ['Content-Length', '4']])), 'conflicting_content_length');
  assert.equal(codeOf(() => createBodyDecoder([['Content-Length', '3, 4']])), 'conflicting_content_length');
  assert.equal(codeOf(() => createBodyDecoder([['Content-Length', '3'], ['content-length', '03']])), 'conflicting_content_length');
});

test('Content-Length: invalid values are rejected', () => {
  for (const v of ['', 'abc', '-1', '+5', '5 5', '0x10', '1e3', '1.5', '5,', ',5', '99999999999999999999']) {
    assert.equal(codeOf(() => createBodyDecoder([['Content-Length', v]])), 'invalid_content_length', JSON.stringify(v));
  }
});

test('Content-Length above maxBodySize is rejected before any data; equal to the limit is fine', () => {
  assert.equal(codeOf(() => createBodyDecoder(length(11), { maxBodySize: 10 })), 'body_too_large');
  assert.equal(whole(length(10), '0123456789', { maxBodySize: 10 }).body, '0123456789');
  assert.equal(codeOf(() => createBodyDecoder(length(1048577))), 'body_too_large');
});

test('Transfer-Encoding together with Content-Length is always rejected', () => {
  assert.equal(codeOf(() => createBodyDecoder([['Transfer-Encoding', 'chunked'], ['Content-Length', '5']])), 'conflicting_framing');
  assert.equal(codeOf(() => createBodyDecoder([['content-length', '5'], ['TRANSFER-ENCODING', 'chunked']])), 'conflicting_framing');
  assert.equal(codeOf(() => createBodyDecoder([['Transfer-Encoding', 'chunked'], ['Content-Length', 'abc']])), 'conflicting_framing');
  assert.equal(codeOf(() => createBodyDecoder([['Transfer-Encoding', 'gzip'], ['Content-Length', '5']])), 'conflicting_framing');
});

test('Transfer-Encoding other than exactly chunked is rejected', () => {
  for (const v of ['gzip', 'gzip, chunked', 'chunked, gzip', 'chunked, chunked', 'identity', '', 'xchunked', 'chunked;q=1']) {
    assert.equal(codeOf(() => createBodyDecoder([['Transfer-Encoding', v]])), 'unsupported_transfer_encoding', JSON.stringify(v));
  }
  assert.equal(codeOf(() => createBodyDecoder([['Transfer-Encoding', 'chunked'], ['Transfer-Encoding', 'chunked']])), 'unsupported_transfer_encoding');
  assert.equal(codeOf(() => createBodyDecoder([['Transfer-Encoding', 'gzip'], ['Transfer-Encoding', 'chunked']])), 'unsupported_transfer_encoding');
});

test('Transfer-Encoding: chunked is case-insensitive and ignores surrounding whitespace', () => {
  assert.equal(whole([['transfer-encoding', ' Chunked ']], '1\r\na\r\n0\r\n\r\n').body, 'a');
});

test('chunked: single and multiple chunks', () => {
  const r = whole(CHUNKED, '5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n');
  assert.equal(r.body, 'hello world');
  assert.equal(r.done, true);
  assert.equal(r.rest, '');
  assert.deepEqual(r.trailers, []);
});

test('chunked: an empty body is just the last chunk', () => {
  const r = whole(CHUNKED, '0\r\n\r\n');
  assert.equal(r.body, '');
  assert.equal(r.done, true);
});

test('chunked: hex sizes in either case, with leading zeros', () => {
  const data = '0123456789abcdefghij'; // 20 bytes
  assert.equal(whole(CHUNKED, `a\r\n${data.slice(0, 10)}\r\nA\r\n${data.slice(10)}\r\n0\r\n\r\n`).body, data);
  assert.equal(whole(CHUNKED, `0000014\r\n${data}\r\n0\r\n\r\n`).body, data);
  const big = 'x'.repeat(255);
  assert.equal(whole(CHUNKED, `fF\r\n${big}\r\n0\r\n\r\n`).body, big);
  assert.equal(whole(CHUNKED, `Ff\r\n${big}\r\n000\r\n\r\n`).body, big);
});

test('chunked: extensions are ignored', () => {
  const r = whole(CHUNKED, '5;name=value\r\nhello\r\n3 ;a="b;c"\r\nabc\r\n2\t;x\r\nde\r\n0;last=1\r\n\r\n');
  assert.equal(r.body, 'helloabcde');
  assert.equal(r.done, true);
});

test('chunked: data may contain CR, LF and CRLF', () => {
  const r = whole(CHUNKED, '6\r\na\r\nb\r\n\r\n0\r\n\r\n');
  assert.equal(r.body, 'a\r\nb\r\n');
});

test('chunked: binary data survives', () => {
  const data = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
  const d = createBodyDecoder(CHUNKED);
  const r = d.write(Buffer.concat([b('100\r\n'), data, b('\r\n0\r\n\r\n')]));
  assert.deepEqual(r.data, data);
  assert.equal(r.done, true);
});

test('chunked: trailers are collected with lowercase names and trimmed values', () => {
  const r = whole(CHUNKED, '3\r\nabc\r\n0\r\nExpires: never\r\nX-Sum:\t  42 \t\r\nEmpty:\r\n\r\n');
  assert.equal(r.body, 'abc');
  assert.equal(r.done, true);
  assert.deepEqual(r.trailers, [['expires', 'never'], ['x-sum', '42'], ['empty', '']]);
});

test('chunked: the bytes after the final empty line are returned as rest', () => {
  const next = 'GET /admin HTTP/1.1\r\nHost: x\r\n\r\n';
  const r = whole(CHUNKED, `3\r\nabc\r\n0\r\n\r\n${next}`);
  assert.equal(r.body, 'abc');
  assert.equal(r.rest, next);
  const t = whole(CHUNKED, `0\r\nA: b\r\n\r\n${next}`);
  assert.equal(t.rest, next);
  assert.deepEqual(t.trailers, [['a', 'b']]);
});

test('chunked: a request hidden in a chunk stays body data', () => {
  const hidden = 'GET /admin HTTP/1.1\r\n\r\n';
  const r = whole(CHUNKED, `${hidden.length.toString(16)}\r\n${hidden}\r\n0\r\n\r\n`);
  assert.equal(r.body, hidden);
  assert.equal(r.rest, '');
});

test('chunked: the result is the same for every split point', () => {
  const msg = '5;e=1\r\nhello\r\nA\r\n0123456789\r\n0\r\nT-One: 1\r\nT-Two: 2\r\n\r\nNEXT';
  const expected = whole(CHUNKED, msg);
  assert.equal(expected.body, 'hello0123456789');
  assert.equal(expected.rest, 'NEXT');
  for (let i = 0; i <= msg.length; i++) {
    const r = run(CHUNKED, [msg.slice(0, i), msg.slice(i)]);
    assert.equal(r.body, expected.body, `split at ${i}`);
    assert.equal(r.rest, expected.rest, `split at ${i}`);
    assert.equal(r.done, true, `split at ${i}`);
    assert.deepEqual(r.trailers, expected.trailers, `split at ${i}`);
  }
  const bytewise = run(CHUNKED, bytes(msg));
  assert.equal(bytewise.body, expected.body);
  assert.equal(bytewise.rest, 'NEXT');
  assert.deepEqual(bytewise.trailers, expected.trailers);
});

test('chunked: done is false until the final empty line', () => {
  const d = createBodyDecoder(CHUNKED);
  for (const part of ['3\r\nabc\r\n', '0\r\n', 'X: y\r\n', '\r']) {
    assert.equal(d.write(b(part)).done, false, JSON.stringify(part));
    assert.equal(d.done, false);
  }
  assert.equal(d.write(b('\n')).done, true);
  assert.equal(d.done, true);
});

test('chunked: invalid chunk sizes', () => {
  const bad = ['\r\n', 'g\r\n', 'x5\r\n', '-1\r\n', '+5\r\n', '0x5\r\n', ' 5\r\n', '5 \r\n', '5x\r\n', ';ext\r\n', '1234567890123456\r\n', '0000000000000005\r\n'];
  for (const line of bad) {
    assert.equal(failsWith(CHUNKED, `${line}hello\r\n0\r\n\r\n`), 'invalid_chunk_size', JSON.stringify(line));
  }
});

test('chunked: bare LF and stray CR in a size line are invalid', () => {
  assert.equal(failsWith(CHUNKED, '5\nhello\r\n0\r\n\r\n'), 'invalid_chunk_size');
  assert.equal(failsWith(CHUNKED, '5;a\rb\r\nhello\r\n0\r\n\r\n'), 'invalid_chunk_size');
  assert.equal(failsWith(CHUNKED, '5\r\r\nhello\r\n0\r\n\r\n'), 'invalid_chunk_size');
});

test('chunked: missing or wrong CRLF after chunk data', () => {
  assert.equal(failsWith(CHUNKED, '5\r\nhelloXX0\r\n\r\n'), 'missing_chunk_crlf');
  assert.equal(failsWith(CHUNKED, '5\r\nhello\n0\r\n\r\n'), 'missing_chunk_crlf');
  assert.equal(failsWith(CHUNKED, '5\r\nhello\rX0\r\n\r\n'), 'missing_chunk_crlf');
  assert.equal(failsWith(CHUNKED, '3\r\nhello\r\n0\r\n\r\n'), 'missing_chunk_crlf');
});

test('chunked: the error is raised as soon as the bad byte arrives', () => {
  const d = createBodyDecoder(CHUNKED);
  d.write(b('5\r\nhello'));
  assert.equal(codeOf(() => d.write(b('X'))), 'missing_chunk_crlf');
});

test('chunked: a missing last chunk shows up at end()', () => {
  const d = createBodyDecoder(CHUNKED);
  d.write(b('5\r\nhello\r\n'));
  assert.equal(codeOf(() => d.end()), 'incomplete_body');
  const e = createBodyDecoder(CHUNKED);
  e.write(b('0\r\nX: y\r\n'));
  assert.equal(codeOf(() => e.end()), 'incomplete_body');
});

test('end(): fine when the body is complete, incomplete_body for a short Content-Length', () => {
  const d = createBodyDecoder(length(5));
  d.write(b('abc'));
  assert.equal(codeOf(() => d.end()), 'incomplete_body');
  d.write(b('de'));
  d.end();
  const c = createBodyDecoder(CHUNKED);
  c.write(b('0\r\n\r\n'));
  c.end();
});

test('chunked: body size limit counts decoded bytes and fails at the size line', () => {
  const d = createBodyDecoder(CHUNKED, { maxBodySize: 10 });
  assert.equal(d.write(b('6\r\nabcdef\r\n')).data.toString(), 'abcdef');
  // 4 more bytes are fine, 5 are not. Only the size line has arrived.
  assert.equal(codeOf(() => d.write(b('5\r\n'))), 'body_too_large');
  assert.equal(codeOf(() => run(CHUNKED, ['B\r\n'], { maxBodySize: 10 })), 'body_too_large');
  assert.equal(whole(CHUNKED, 'A\r\n0123456789\r\n0\r\n\r\n', { maxBodySize: 10 }).body, '0123456789');
  assert.equal(whole(CHUNKED, '6\r\nabcdef\r\n4\r\nghij\r\n0\r\n\r\n', { maxBodySize: 10 }).body, 'abcdefghij');
  assert.equal(failsWith(CHUNKED, '6\r\nabcdef\r\n5\r\nghijk\r\n0\r\n\r\n', { maxBodySize: 10 }), 'body_too_large');
});

test('chunked: a huge declared size is rejected without waiting for data', () => {
  assert.equal(codeOf(() => run(CHUNKED, ['ffffffffff\r\n'])), 'body_too_large');
  assert.equal(codeOf(() => run(CHUNKED, ['7fffffffffffffff\r\n'])), 'invalid_chunk_size');
});

test('chunked: lines longer than maxLineLength fail before their LF arrives', () => {
  assert.equal(failsWith(CHUNKED, `5;${'a'.repeat(200)}`, { maxLineLength: 64 }), 'line_too_long');
  assert.equal(failsWith(CHUNKED, '0'.repeat(100), { maxLineLength: 64 }), 'line_too_long');
  assert.equal(failsWith(CHUNKED, `0\r\nX: ${'a'.repeat(200)}`, { maxLineLength: 64 }), 'line_too_long');
  // A line that fits is fine, and data is not subject to the line limit.
  const r = whole(CHUNKED, `5;${'a'.repeat(40)}\r\n${'h'.repeat(5)}\r\n0\r\n\r\n`, { maxLineLength: 64 });
  assert.equal(r.body, 'hhhhh');
  assert.equal(whole(CHUNKED, `100\r\n${'d'.repeat(256)}\r\n0\r\n\r\n`, { maxLineLength: 16 }).body.length, 256);
});

test('chunked: the default line limit is 1024', () => {
  assert.equal(failsWith(CHUNKED, `5;${'a'.repeat(1100)}`), 'line_too_long');
});

test('chunked: invalid trailers', () => {
  const cases = ['no colon\r\n', ' folded: x\r\n', '\tfolded: x\r\n', 'bad name: x\r\n', ': empty name\r\n', 'Content-Length: 5\r\n', 'content-length: 5\r\n', 'Transfer-Encoding: chunked\r\n', 'A: b\n'];
  for (const line of cases) {
    assert.equal(failsWith(CHUNKED, `0\r\n${line}\r\n`), 'invalid_trailer', JSON.stringify(line));
  }
});

test('chunked: the trailer section is limited by maxTrailerBytes', () => {
  assert.equal(failsWith(CHUNKED, `0\r\n${'X-A: 1\r\n'.repeat(20)}\r\n`, { maxTrailerBytes: 64 }), 'trailers_too_large');
  // exactly at the limit: "A: b\r\n" (6) + "\r\n" (2) = 8
  const ok = whole(CHUNKED, '0\r\nA: b\r\n\r\n', { maxTrailerBytes: 8 });
  assert.equal(ok.done, true);
  assert.equal(failsWith(CHUNKED, '0\r\nA: b\r\n\r\n', { maxTrailerBytes: 7 }), 'trailers_too_large');
  // the size line before the trailers does not count
  assert.equal(whole(CHUNKED, '0;some=extension\r\n\r\n', { maxTrailerBytes: 2 }).done, true);
});

test('a failed decoder keeps failing with the same error', () => {
  const d = createBodyDecoder(CHUNKED);
  const first = codeOf(() => d.write(b('zz\r\n')));
  assert.equal(first, 'invalid_chunk_size');
  assert.equal(codeOf(() => d.write(b('0\r\n\r\n'))), 'invalid_chunk_size');
  assert.equal(d.done, false);
});

test('after the body is complete, write passes everything through as rest', () => {
  const d = createBodyDecoder(CHUNKED);
  d.write(b('0\r\n\r\n'));
  const r = d.write(b('5\r\nhello'));
  assert.equal(r.data.length, 0);
  assert.equal(r.done, true);
  assert.equal(r.rest.toString(), '5\r\nhello');
  const l = createBodyDecoder(length(1));
  l.write(b('x'));
  assert.equal(l.write(b('yz')).rest.toString(), 'yz');
});

test('trailers is a copy', () => {
  const d = createBodyDecoder(CHUNKED);
  d.write(b('0\r\nA: b\r\n\r\n'));
  d.trailers.push(['evil', 'x']);
  assert.deepEqual(d.trailers, [['a', 'b']]);
});

test('decoders are independent', () => {
  const a = createBodyDecoder(CHUNKED);
  const c = createBodyDecoder(length(3));
  a.write(b('3\r\nab'));
  assert.equal(c.write(b('xyz')).data.toString(), 'xyz');
  assert.equal(a.write(b('c\r\n0\r\n\r\n')).data.toString(), 'c');
});
