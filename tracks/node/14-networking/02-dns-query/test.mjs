import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { load } from '../../../../tools/load.mjs';
const { encodeName, buildQuery, decodeResponse, addressesFor, resolve } = await load(import.meta.url);

// ---- helpers to hand-build wire messages ----
const u16 = (n) => Buffer.from([n >> 8, n & 0xff]);
const u32 = (n) => Buffer.from([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
const name = (s) => Buffer.concat([...s.split('.').filter(Boolean).map((l) => Buffer.concat([Buffer.from([l.length]), Buffer.from(l)])), Buffer.from([0])]);
const ptr = (offset) => u16(0xc000 | offset);
const question = (n, type = 1) => Buffer.concat([n, u16(type), u16(1)]);
const record = (n, type, ttl, rdata) => Buffer.concat([n, u16(type), u16(1), u32(ttl), u16(rdata.length), rdata]);
function message({ id = 0x1234, flags = 0x8180, qd = [], an = [] }) {
  return Buffer.concat([u16(id), u16(flags), u16(qd.length), u16(an.length), u16(0), u16(0), ...qd, ...an]);
}

// ---- encodeName ----
test('encodeName writes length-prefixed labels and a zero byte', () => {
  assert.deepEqual([...encodeName('example.com')], [7, ...Buffer.from('example'), 3, ...Buffer.from('com'), 0]);
});

test('encodeName accepts one trailing dot and the root name', () => {
  assert.deepEqual(encodeName('a.b.'), encodeName('a.b'));
  assert.deepEqual([...encodeName('')], [0]);
  assert.deepEqual([...encodeName('.')], [0]);
});

test('encodeName rejects empty labels, long labels, long names and non-ASCII', () => {
  assert.throws(() => encodeName('a..b'));
  assert.throws(() => encodeName('.a'));
  assert.throws(() => encodeName('x'.repeat(64) + '.com'));
  assert.doesNotThrow(() => encodeName('x'.repeat(63) + '.com'));
  assert.throws(() => encodeName(Array(130).fill('ab').join('.')));
  assert.throws(() => encodeName('bücher.de'));
});

test('encodeName accepts a name whose encoding is exactly 255 bytes', () => {
  const n = [63, 63, 63, 61].map((l) => 'a'.repeat(l)).join('.'); // 4 labels: 64*3 + 62 + 1 = 255
  assert.equal(encodeName(n).length, 255);
  assert.throws(() => encodeName(n + 'b'));
});

// ---- buildQuery ----
test('buildQuery produces the exact bytes of a recursive A query', () => {
  const q = buildQuery({ id: 0xabcd, name: 'example.com' });
  const expected = Buffer.concat([u16(0xabcd), u16(0x0100), u16(1), u16(0), u16(0), u16(0), encodeName('example.com'), u16(1), u16(1)]);
  assert.deepEqual(q, expected);
  assert.equal(q.length, 12 + 13 + 4);
});

test('buildQuery sets the type and clears RD when asked', () => {
  const q = buildQuery({ id: 1, name: 'a.io', type: 'AAAA', rd: false });
  assert.equal(q.readUInt16BE(2), 0);
  assert.equal(q.readUInt16BE(q.length - 4), 28);
  assert.equal(q.readUInt16BE(q.length - 2), 1);
  assert.equal(buildQuery({ id: 1, name: 'a.io', type: 'CNAME' }).readUInt16BE(q.length - 4), 5);
});

test('buildQuery validates id and type', () => {
  assert.throws(() => buildQuery({ id: -1, name: 'a.io' }));
  assert.throws(() => buildQuery({ id: 65536, name: 'a.io' }));
  assert.throws(() => buildQuery({ id: 1.5, name: 'a.io' }));
  assert.throws(() => buildQuery({ id: 1, name: 'a.io', type: 'MX' }));
  assert.equal(buildQuery({ id: 65535, name: 'a.io' }).readUInt16BE(0), 65535);
});

test('a built query decodes as a question (qr false)', () => {
  const res = decodeResponse(buildQuery({ id: 7, name: 'Example.COM', type: 'AAAA' }));
  assert.equal(res.id, 7);
  assert.equal(res.qr, false);
  assert.equal(res.rd, true);
  assert.deepEqual(res.questions, [{ name: 'Example.COM', type: 'AAAA' }]);
  assert.deepEqual(res.answers, []);
});

// ---- decodeResponse ----
test('decodeResponse reads header flags', () => {
  // QR=1 opcode=2 AA=1 TC=1 RD=1 RA=1 RCODE=3
  const flags = 0x8000 | (2 << 11) | 0x0400 | 0x0200 | 0x0100 | 0x0080 | 3;
  const res = decodeResponse(message({ id: 0xbeef, flags }));
  assert.deepEqual({ ...res, questions: [], answers: [] }, {
    id: 0xbeef, qr: true, opcode: 2, aa: true, tc: true, rd: true, ra: true, rcode: 3, questions: [], answers: [],
  });
  const plain = decodeResponse(message({ flags: 0x8000 }));
  assert.deepEqual([plain.aa, plain.tc, plain.rd, plain.ra, plain.rcode, plain.opcode], [false, false, false, false, 0, 0]);
});

test('decodeResponse reads an A answer with a compression pointer to the question', () => {
  const buf = message({
    qd: [question(name('example.com'))],
    an: [record(ptr(12), 1, 300, Buffer.from([93, 184, 216, 34]))],
  });
  const res = decodeResponse(buf);
  assert.deepEqual(res.questions, [{ name: 'example.com', type: 'A' }]);
  assert.deepEqual(res.answers, [{ name: 'example.com', type: 'A', ttl: 300, data: '93.184.216.34' }]);
});

test('decodeResponse formats AAAA as eight 4-digit lowercase hex groups', () => {
  const addr = Buffer.from('20010db8000000000000000000000001', 'hex');
  const res = decodeResponse(message({ qd: [question(name('v6.test'), 28)], an: [record(ptr(12), 28, 60, addr)] }));
  assert.equal(res.answers[0].type, 'AAAA');
  assert.equal(res.answers[0].data, '2001:0db8:0000:0000:0000:0000:0000:0001');
  const ff = decodeResponse(message({ an: [record(name('x'), 28, 1, Buffer.alloc(16, 0xab))] }));
  assert.equal(ff.answers[0].data, Array(8).fill('abab').join(':'));
});

test('decodeResponse follows a CNAME whose target uses a pointer into a suffix', () => {
  // www.example.com CNAME web.example.com (web + pointer to "example.com" inside the question)
  const q = question(name('www.example.com')); // name starts at 12: www at 12, example at 16
  const cnameTarget = Buffer.concat([Buffer.from([3]), Buffer.from('web'), ptr(16)]);
  const a = record(Buffer.concat([Buffer.from([3]), Buffer.from('web'), ptr(16)]), 1, 30, Buffer.from([10, 0, 0, 1]));
  const res = decodeResponse(message({
    qd: [q],
    an: [record(ptr(12), 5, 120, cnameTarget), a],
  }));
  assert.deepEqual(res.answers[0], { name: 'www.example.com', type: 'CNAME', ttl: 120, data: 'web.example.com' });
  assert.deepEqual(res.answers[1], { name: 'web.example.com', type: 'A', ttl: 30, data: '10.0.0.1' });
});

test('decodeResponse handles a pointer to a pointer', () => {
  const q = question(name('a.example.com'));
  // answer 1 name: pointer to question (offset 12). answer 2 name: pointer to answer 1's name field.
  const first = record(ptr(12), 1, 1, Buffer.from([1, 1, 1, 1]));
  const firstOffset = 12 + q.length;
  const second = record(ptr(firstOffset), 1, 2, Buffer.from([2, 2, 2, 2]));
  const res = decodeResponse(message({ qd: [q], an: [first, second] }));
  assert.deepEqual(res.answers.map((a) => a.name), ['a.example.com', 'a.example.com']);
  assert.deepEqual(res.answers.map((a) => a.data), ['1.1.1.1', '2.2.2.2']);
});

test('decodeResponse reports unknown record types by number with hex data', () => {
  const res = decodeResponse(message({ an: [record(name('t.io'), 16, 5, Buffer.from([0x03, 0x61, 0x62, 0x63]))] }));
  assert.deepEqual(res.answers, [{ name: 't.io', type: 16, ttl: 5, data: '03616263' }]);
});

test('decodeResponse keeps TTLs above 2^31 unsigned', () => {
  const res = decodeResponse(message({ an: [record(name('t.io'), 1, 0xfffffffe, Buffer.from([1, 2, 3, 4]))] }));
  assert.equal(res.answers[0].ttl, 4294967294);
});

test('decodeResponse returns NXDOMAIN with no answers', () => {
  const res = decodeResponse(message({ flags: 0x8183, qd: [question(name('nope.test'))] }));
  assert.equal(res.rcode, 3);
  assert.deepEqual(res.answers, []);
});

test('decodeResponse rejects truncated input at every prefix length', () => {
  const full = message({
    qd: [question(name('example.com'))],
    an: [record(ptr(12), 1, 300, Buffer.from([1, 2, 3, 4])), record(ptr(12), 28, 5, Buffer.alloc(16, 1))],
  });
  assert.doesNotThrow(() => decodeResponse(full));
  for (let n = 0; n < full.length; n++) {
    assert.throws(() => decodeResponse(full.subarray(0, n)), `prefix of ${n} bytes should throw`);
  }
});

test('decodeResponse rejects a pointer loop and a self pointer', () => {
  const self = message({ an: [record(ptr(12), 1, 1, Buffer.from([1, 1, 1, 1]))] });
  assert.throws(() => decodeResponse(self));
  // two labels that point at each other: offset 12 -> 14, offset 14 -> 12
  const loop = Buffer.concat([u16(1), u16(0x8180), u16(1), u16(0), u16(0), u16(0), ptr(14), ptr(12), u16(1), u16(1)]);
  assert.throws(() => decodeResponse(loop));
});

test('decodeResponse rejects a forward pointer', () => {
  const forward = message({ qd: [question(name('a.b'))], an: [record(ptr(0x3fff), 1, 1, Buffer.from([1, 1, 1, 1]))] });
  assert.throws(() => decodeResponse(forward));
});

test('decodeResponse rejects bad record lengths and reserved label types', () => {
  assert.throws(() => decodeResponse(message({ an: [record(name('a.b'), 1, 1, Buffer.from([1, 2, 3]))] })));
  assert.throws(() => decodeResponse(message({ an: [record(name('a.b'), 28, 1, Buffer.alloc(4))] })));
  const reserved = message({ qd: [Buffer.concat([Buffer.from([0x80, 0x01, 0x00]), u16(1), u16(1)])] });
  assert.throws(() => decodeResponse(reserved));
});

test('decodeResponse rejects a record whose rdlength runs past the message', () => {
  const rr = record(name('a.b'), 1, 1, Buffer.from([1, 2, 3, 4]));
  const bad = Buffer.from(rr);
  bad.writeUInt16BE(200, bad.length - 6);
  assert.throws(() => decodeResponse(message({ an: [bad] })));
});

test('decodeResponse rejects a counts field that promises more than the message holds', () => {
  const buf = message({ an: [record(name('a.b'), 1, 1, Buffer.from([1, 2, 3, 4]))] });
  buf.writeUInt16BE(2, 6);
  assert.throws(() => decodeResponse(buf));
});

// ---- addressesFor ----
test('addressesFor follows a CNAME chain and filters by type', () => {
  const res = {
    answers: [
      { name: 'www.example.com', type: 'CNAME', ttl: 1, data: 'edge.cdn.net' },
      { name: 'edge.cdn.net', type: 'CNAME', ttl: 1, data: 'Node7.CDN.net' },
      { name: 'node7.cdn.net', type: 'A', ttl: 1, data: '10.0.0.7' },
      { name: 'node7.cdn.net', type: 'A', ttl: 1, data: '10.0.0.8' },
      { name: 'node7.cdn.net', type: 'AAAA', ttl: 1, data: '::1' },
      { name: 'other.net', type: 'A', ttl: 1, data: '9.9.9.9' },
    ],
  };
  assert.deepEqual(addressesFor(res, 'WWW.example.com.'), ['10.0.0.7', '10.0.0.8']);
  assert.deepEqual(addressesFor(res, 'www.example.com', 'AAAA'), ['::1']);
  assert.deepEqual(addressesFor(res, 'missing.test'), []);
});

test('addressesFor terminates on a CNAME loop', () => {
  const res = { answers: [
    { name: 'a.test', type: 'CNAME', ttl: 1, data: 'b.test' },
    { name: 'b.test', type: 'CNAME', ttl: 1, data: 'a.test' },
  ] };
  assert.deepEqual(addressesFor(res, 'a.test'), []);
});

// ---- resolve against a fake UDP server ----
const sockets = new Set();
after(() => { for (const s of sockets) try { s.close(); } catch {} });

function fakeServer(handler) {
  const socket = dgram.createSocket('udp4');
  sockets.add(socket);
  const seen = [];
  socket.on('message', (msg, rinfo) => {
    seen.push(msg);
    handler(msg, (reply) => socket.send(reply, rinfo.port, rinfo.address), rinfo);
  });
  return new Promise((ok) => socket.bind(0, '127.0.0.1', () => ok({ socket, port: socket.address().port, seen })));
}

const echoQuestion = (q) => q.subarray(12);

test('resolve sends a query and decodes the answer', async () => {
  const srv = await fakeServer((q, send) => {
    const id = q.readUInt16BE(0);
    send(message({ id, qd: [echoQuestion(q)], an: [record(ptr(12), 1, 60, Buffer.from([127, 0, 0, 9]))] }));
  });
  const res = await resolve({ port: srv.port, name: 'svc.test', id: 0x4242, timeoutMs: 1000 });
  assert.equal(res.id, 0x4242);
  assert.equal(res.rcode, 0);
  assert.deepEqual(addressesFor(res, 'svc.test'), ['127.0.0.9']);
  assert.deepEqual(srv.seen[0], buildQuery({ id: 0x4242, name: 'svc.test' }));
});

test('resolve passes the record type through', async () => {
  const srv = await fakeServer((q, send) => {
    send(message({ id: q.readUInt16BE(0), qd: [echoQuestion(q)], an: [record(ptr(12), 28, 1, Buffer.alloc(16, 0))] }));
  });
  const res = await resolve({ port: srv.port, name: 'v6.test', type: 'AAAA', id: 5, timeoutMs: 1000 });
  assert.equal(srv.seen[0].readUInt16BE(srv.seen[0].length - 4), 28);
  assert.equal(res.answers[0].type, 'AAAA');
});

test('resolve returns NXDOMAIN as a response, not an exception', async () => {
  const srv = await fakeServer((q, send) => send(message({ id: q.readUInt16BE(0), flags: 0x8183, qd: [echoQuestion(q)] })));
  const res = await resolve({ port: srv.port, name: 'nope.test', id: 9, timeoutMs: 1000 });
  assert.equal(res.rcode, 3);
  assert.deepEqual(res.answers, []);
});

test('resolve ignores replies with a different id and waits for the right one', async () => {
  const srv = await fakeServer((q, send) => {
    const id = q.readUInt16BE(0);
    send(message({ id: id ^ 1, qd: [echoQuestion(q)], an: [record(ptr(12), 1, 1, Buffer.from([6, 6, 6, 6]))] }));
    send(message({ id, qd: [echoQuestion(q)], an: [record(ptr(12), 1, 1, Buffer.from([1, 2, 3, 4]))] }));
  });
  const res = await resolve({ port: srv.port, name: 'spoof.test', id: 100, timeoutMs: 1000 });
  assert.deepEqual(res.answers.map((a) => a.data), ['1.2.3.4']);
});

test('resolve ignores datagrams from a different source port', async () => {
  const evil = await fakeServer(() => {});
  const srv = await fakeServer((q, send, rinfo) => {
    const id = q.readUInt16BE(0);
    evil.socket.send(message({ id, qd: [echoQuestion(q)], an: [record(ptr(12), 1, 1, Buffer.from([6, 6, 6, 6]))] }), rinfo.port, rinfo.address, () => {
      setTimeout(() => send(message({ id, qd: [echoQuestion(q)], an: [record(ptr(12), 1, 1, Buffer.from([1, 2, 3, 4]))] })), 20);
    });
  });
  const res = await resolve({ port: srv.port, name: 'port.test', id: 3, timeoutMs: 1000 });
  assert.deepEqual(res.answers.map((a) => a.data), ['1.2.3.4']);
});

test('resolve rejects with code ETIMEDOUT when the server stays silent', async () => {
  const srv = await fakeServer(() => {});
  const started = Date.now();
  await assert.rejects(resolve({ port: srv.port, name: 'slow.test', id: 1, timeoutMs: 50 }), (err) => err.code === 'ETIMEDOUT');
  assert.ok(Date.now() - started < 1000);
});

test('resolve rejects when the matching reply is malformed', async () => {
  const srv = await fakeServer((q, send) => send(Buffer.concat([q.subarray(0, 2), Buffer.from([0x81, 0x80, 0, 1])])));
  await assert.rejects(resolve({ port: srv.port, name: 'bad.test', id: 2, timeoutMs: 1000 }));
});

test('resolve rejects an invalid name without touching the network', async () => {
  const srv = await fakeServer(() => {});
  await assert.rejects(resolve({ port: srv.port, name: 'a..b', id: 2, timeoutMs: 1000 }));
  assert.equal(srv.seen.length, 0);
});

test('resolve does not leave sockets open: many sequential lookups succeed', async () => {
  const srv = await fakeServer((q, send) => send(message({ id: q.readUInt16BE(0), qd: [echoQuestion(q)], an: [record(ptr(12), 1, 1, Buffer.from([1, 1, 1, 1]))] })));
  for (let i = 0; i < 20; i++) {
    const res = await resolve({ port: srv.port, name: 'loop.test', id: i, timeoutMs: 1000 });
    assert.equal(res.id, i);
  }
});
