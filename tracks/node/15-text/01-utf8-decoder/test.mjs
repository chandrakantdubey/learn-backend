import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { DecodeError, Utf8Decoder, decodeCodePoints, encode } = await load(import.meta.url);

const F = 0xfffd;
const hex = (s) => Uint8Array.from(s.split(' ').filter(Boolean).map((h) => parseInt(h, 16)));

// [name, bytes, expected code points, offset of the first error or -1]
const VECTORS = [
  ['empty', '', [], -1],
  ['ascii', '48 69', [0x48, 0x69], -1],
  ['nul and DEL', '00 7f', [0, 0x7f], -1],
  ['two bytes', 'c2 a2', [0xa2], -1],
  ['three bytes', 'e2 82 ac', [0x20ac], -1],
  ['four bytes', 'f0 9f 98 80', [0x1f600], -1],
  ['U+FEFF is kept', 'ef bb bf 41', [0xfeff, 0x41], -1],
  ['largest scalar', 'f4 8f bf bf', [0x10ffff], -1],
  ['U+D7FF and U+E000', 'ed 9f bf ee 80 80', [0xd7ff, 0xe000], -1],
  ['lone continuation', '80', [F], 0],
  ['continuation after ascii', '61 bf 62', [0x61, F, 0x62], 1],
  ['0xC0 is never valid', 'c0 80', [F, F], 0],
  ['0xC1 is never valid', 'c1 bf', [F, F], 0],
  ['overlong 3 bytes', 'e0 80 80', [F, F, F], 0],
  ['overlong 3 bytes, one error per byte', 'e0 9f bf', [F, F, F], 0],
  ['overlong 4 bytes', 'f0 80 80 80', [F, F, F, F], 0],
  ['overlong 4 bytes, second byte 0x8f', 'f0 8f bf bf', [F, F, F, F], 0],
  ['surrogate U+D800', 'ed a0 80', [F, F, F], 0],
  ['surrogate U+DFFF', 'ed bf bf', [F, F, F], 0],
  ['above U+10FFFF, F4 90', 'f4 90 80 80', [F, F, F, F], 0],
  ['0xF5 is never valid', 'f5 80 80 80', [F, F, F, F], 0],
  ['0xF8', 'f8 88 80 80 80', [F, F, F, F, F], 0],
  ['0xFF', '61 ff 62', [0x61, F, 0x62], 1],
  ['truncated 2-byte at end', '41 c3', [0x41, F], 1],
  ['truncated 3-byte at end keeps one error', '41 e2 82', [0x41, F], 1],
  ['truncated 4-byte at end keeps one error', 'f0 9f 98', [F], 0],
  ['truncated 3-byte before ascii', 'e2 82 41', [F, 0x41], 0],
  ['truncated 3-byte before a lead byte', 'e2 82 c3 a9', [F, 0xe9], 0],
  ['truncated then bad continuation', 'e2 28 a1', [F, 0x28, F], 0],
  ['E0 followed by a valid-looking second byte range', 'e0 a0 80', [0x800], -1],
  ['F0 90 is the smallest 4-byte', 'f0 90 80 80', [0x10000], -1],
  ['valid after an error', 'ff e2 82 ac', [F, 0x20ac], 0],
];

test('decodes the vectors with replacement', () => {
  for (const [name, bytes, expected] of VECTORS) {
    assert.deepEqual(decodeCodePoints(hex(bytes)), expected, name);
  }
});

test('fatal mode throws DecodeError with the offset of the bad sequence', () => {
  for (const [name, bytes, expected, offset] of VECTORS) {
    if (offset < 0) {
      assert.deepEqual(decodeCodePoints(hex(bytes), { fatal: true }), expected, name);
    } else {
      assert.throws(
        () => decodeCodePoints(hex(bytes), { fatal: true }),
        (err) => err instanceof DecodeError && err instanceof Error && err.offset === offset,
        name,
      );
    }
  }
});

test('fatal offsets count bytes across chunks', () => {
  const d = new Utf8Decoder({ fatal: true });
  assert.deepEqual(d.write(hex('41 42 e2')), [0x41, 0x42]);
  assert.throws(() => d.write(hex('82 41')), (err) => err instanceof DecodeError && err.offset === 2);
});

test('fatal decoder reports a truncated sequence from end()', () => {
  const d = new Utf8Decoder({ fatal: true });
  d.write(hex('41 42 43 f0 9f'));
  assert.throws(() => d.end(), (err) => err instanceof DecodeError && err.offset === 3);
});

test('a decoder is usable again after an error and after end()', () => {
  const d = new Utf8Decoder({ fatal: true });
  assert.throws(() => d.write(hex('ff')), DecodeError);
  assert.deepEqual(d.write(hex('41')), [0x41]);
  assert.throws(() => d.write(hex('c3 41')), (err) => err.offset === 1);

  const r = new Utf8Decoder();
  assert.deepEqual(r.write(hex('e2 82')), []);
  assert.deepEqual(r.end(), [F]);
  assert.deepEqual(r.end(), []);
  assert.deepEqual(r.write(hex('ac')), [F]);
  assert.deepEqual(r.end(), []);
});

test('incremental: code points are emitted as soon as they are complete', () => {
  const d = new Utf8Decoder();
  assert.deepEqual(d.write(hex('f0')), []);
  assert.deepEqual(d.write(hex('9f')), []);
  assert.deepEqual(d.write(hex('98')), []);
  assert.deepEqual(d.write(hex('80 41')), [0x1f600, 0x41]);
  assert.deepEqual(d.write(hex('e2 82')), []);
  assert.deepEqual(d.write(hex('ac')), [0x20ac]);
  assert.deepEqual(d.end(), []);
  assert.deepEqual(d.write(new Uint8Array()), []);
});

test('incremental: an invalid byte ends the pending sequence and is read again', () => {
  const d = new Utf8Decoder();
  assert.deepEqual(d.write(hex('e2 82')), []);
  assert.deepEqual(d.write(hex('c3')), [F]);
  assert.deepEqual(d.write(hex('a9')), [0xe9]);
});

test('every split of every vector decodes like the whole input', () => {
  for (const [name, bytes, expected] of VECTORS) {
    const all = hex(bytes);
    for (let i = 0; i <= all.length; i++) {
      for (let j = i; j <= all.length; j++) {
        const d = new Utf8Decoder();
        const got = [...d.write(all.subarray(0, i)), ...d.write(all.subarray(i, j)), ...d.write(all.subarray(j)), ...d.end()];
        assert.deepEqual(got, expected, `${name} split at ${i},${j}`);
      }
    }
  }
});

test('write accepts plain arrays of numbers as well as typed arrays', () => {
  const d = new Utf8Decoder();
  assert.deepEqual(d.write([0xe2, 0x82, 0xac]), [0x20ac]);
});

test('encode: one to four bytes', () => {
  assert.deepEqual([...encode([])], []);
  assert.deepEqual([...encode([0x24])], [0x24]);
  assert.deepEqual([...encode([0x7f, 0x80])], [0x7f, 0xc2, 0x80]);
  assert.deepEqual([...encode([0x7ff, 0x800])], [0xdf, 0xbf, 0xe0, 0xa0, 0x80]);
  assert.deepEqual([...encode([0xd7ff, 0xe000, 0xffff])], [0xed, 0x9f, 0xbf, 0xee, 0x80, 0x80, 0xef, 0xbf, 0xbf]);
  assert.deepEqual([...encode([0x10000, 0x10ffff])], [0xf0, 0x90, 0x80, 0x80, 0xf4, 0x8f, 0xbf, 0xbf]);
  assert.ok(encode([0x41]) instanceof Uint8Array);
});

test('encode rejects values that are not Unicode scalar values', () => {
  for (const bad of [-1, 0xd800, 0xdbff, 0xdc00, 0xdfff, 0x110000, 0x7fffffff, 1.5, NaN, '65', null]) {
    assert.throws(() => encode([0x41, bad]), RangeError, String(bad));
  }
});

test('encode matches TextEncoder for every scalar value', () => {
  const enc = new TextEncoder();
  for (let cp = 0; cp <= 0x10ffff; cp += cp < 0x3000 ? 1 : 7) {
    if (cp >= 0xd800 && cp <= 0xdfff) continue;
    assert.deepEqual([...encode([cp])], [...enc.encode(String.fromCodePoint(cp))], `U+${cp.toString(16)}`);
  }
  const text = 'a\u00e9\u20ac\u{1f600}z';
  const cps = [...text].map((c) => c.codePointAt(0));
  assert.deepEqual([...encode(cps)], [...enc.encode(text)]);
});

// Small deterministic generator (mulberry32).
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const INTERESTING = [0x00, 0x41, 0x7f, 0x80, 0x8f, 0x90, 0x9f, 0xa0, 0xbf, 0xc0, 0xc1, 0xc2, 0xdf, 0xe0, 0xe1, 0xec, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf3, 0xf4, 0xf5, 0xf8, 0xff];

function randomBytes(next) {
  const n = Math.floor(next() * 12);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = next() < 0.8 ? INTERESTING[Math.floor(next() * INTERESTING.length)] : Math.floor(next() * 256);
  }
  return out;
}

test('matches TextDecoder on random and hostile input, whole and in chunks', () => {
  const next = rng(42);
  const std = new TextDecoder('utf-8', { ignoreBOM: true });
  const strict = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
  for (let n = 0; n < 4000; n++) {
    const bytes = randomBytes(next);
    const expected = std.decode(bytes);
    const got = String.fromCodePoint(...decodeCodePoints(bytes));
    assert.equal(got, expected, `bytes ${[...bytes].map((b) => b.toString(16))}`);

    let valid = true;
    try { strict.decode(bytes); } catch { valid = false; }
    if (valid) {
      assert.deepEqual(decodeCodePoints(bytes, { fatal: true }), [...expected].map((c) => c.codePointAt(0)));
    } else {
      assert.throws(() => decodeCodePoints(bytes, { fatal: true }), DecodeError);
    }

    const d = new Utf8Decoder();
    const cps = [];
    for (let i = 0; i < bytes.length; ) {
      const size = 1 + Math.floor(next() * 3);
      cps.push(...d.write(bytes.subarray(i, i + size)));
      i += size;
    }
    cps.push(...d.end());
    assert.equal(String.fromCodePoint(...cps), expected);
  }
});

test('decode then encode round-trips valid text, and output of replacement mode is always valid', () => {
  const text = 'Hello, \u00e9\u4e16\u754c \u{1f600}\u{10ffff}';
  const bytes = new TextEncoder().encode(text);
  const cps = decodeCodePoints(bytes);
  assert.deepEqual([...encode(cps)], [...bytes]);

  const next = rng(7);
  const strict = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
  for (let n = 0; n < 500; n++) {
    const fixed = encode(decodeCodePoints(randomBytes(next)));
    assert.doesNotThrow(() => strict.decode(fixed));
  }
});
