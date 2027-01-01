import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import dns from 'node:dns';
import { loadProject } from '../../../../tools/project.mjs';
const { DnsError, TYPES, encodeName, decodeName, parseMessage, buildMessage, createDnsServer } = await loadProject(import.meta.url);

// ---- independent helpers (tests must not depend on the student's code) ----
const nameBytes = (n) => Buffer.concat([...n.split('.').filter(Boolean).flatMap((l) => [Buffer.from([l.length]), Buffer.from(l)]), Buffer.from([0])]);
function query({ id = 0x1234, name, type = 1, klass = 1, flags = 0x0100, extraQuestions = [] }) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(flags, 2);
  header.writeUInt16BE(1 + extraQuestions.length, 4);
  const q = (n, t, c) => { const tail = Buffer.alloc(4); tail.writeUInt16BE(t, 0); tail.writeUInt16BE(c, 2); return Buffer.concat([nameBytes(n), tail]); };
  return Buffer.concat([header, q(name, type, klass), ...extraQuestions.map((e) => q(e, 1, 1))]);
}
const sockets = new Set();
after(() => { for (const s of sockets) { try { s.close(); } catch { /* already closed */ } } });

async function startServer(zone) {
  const socket = createDnsServer({ zone });
  sockets.add(socket);
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.bind(0, '127.0.0.1', resolve); });
  return { socket, port: socket.address().port };
}

function ask(port, packet, { expectReply = true } = {}) {
  return new Promise((resolve, reject) => {
    const client = dgram.createSocket('udp4');
    sockets.add(client);
    const timer = setTimeout(() => { client.close(); expectReply ? reject(new Error('no reply')) : resolve(null); }, expectReply ? 1500 : 250);
    client.on('message', (msg) => { clearTimeout(timer); client.close(); resolve(msg); });
    client.send(packet, port, '127.0.0.1');
  });
}

// ---------------------------------------------------------------- names

test('encodeName', () => {
  assert.deepEqual([...encodeName('www.example.com')], [...nameBytes('www.example.com')]);
  assert.deepEqual([...encodeName('example.com.')], [...nameBytes('example.com')]);
  assert.deepEqual([...encodeName('')], [0]);
  assert.deepEqual([...encodeName('.')], [0]);
  assert.deepEqual([...encodeName('héllo.com')].slice(0, 7), [6, 0x68, 0xc3, 0xa9, 0x6c, 0x6c, 0x6f]);
});

test('encodeName rejects invalid names', () => {
  assert.throws(() => encodeName('a..b'), DnsError);
  assert.throws(() => encodeName(`${'a'.repeat(64)}.com`), DnsError);
  assert.doesNotThrow(() => encodeName(`${'a'.repeat(63)}.com`));
  assert.throws(() => encodeName(Array(60).fill('abcd').join('.')), DnsError);
  assert.throws(() => encodeName('.leading'), DnsError);
});

test('decodeName: plain, pointer, pointer chain, next offset', () => {
  const buf = Buffer.concat([Buffer.alloc(12), nameBytes('example.com'), Buffer.from([3, 0x77, 0x77, 0x77, 0xc0, 12]), Buffer.from([0xc0, 12 + 13])]);
  assert.deepEqual(decodeName(buf, 12), { name: 'example.com', next: 12 + 13 });
  const www = decodeName(buf, 12 + 13);
  assert.deepEqual(www, { name: 'www.example.com', next: 12 + 13 + 6 });
  assert.deepEqual(decodeName(buf, 12 + 13 + 6), { name: 'www.example.com', next: 12 + 13 + 8 });
  assert.deepEqual(decodeName(Buffer.from([0]), 0), { name: '', next: 1 });
});

test('decodeName: hostile input throws DnsError (never loops or reads out of range)', () => {
  const cases = {
    'self pointer': Buffer.from([0xc0, 0x00]),
    'pointer cycle': Buffer.from([0xc0, 0x02, 0xc0, 0x00]),
    'pointer out of range': Buffer.from([0xc0, 0x40]),
    'label runs off the end': Buffer.from([5, 0x61, 0x62]),
    'no terminator': Buffer.from([1, 0x61]),
    'truncated pointer': Buffer.from([0xc0]),
    'reserved label type 01': Buffer.from([0x40, 0x61, 0]),
    'reserved label type 10': Buffer.from([0x80, 0x61, 0]),
  };
  for (const [label, buf] of Object.entries(cases)) assert.throws(() => decodeName(buf, 0), DnsError, label);
  assert.throws(() => decodeName(Buffer.alloc(0), 0), DnsError);
});

// ---------------------------------------------------------------- messages

test('parseMessage: a query', () => {
  const m = parseMessage(query({ id: 0xbeef, name: 'www.example.com', type: 28 }));
  assert.equal(m.id, 0xbeef);
  assert.deepEqual(m.flags, { qr: 0, opcode: 0, aa: 0, tc: 0, rd: 1, ra: 0, rcode: 0 });
  assert.deepEqual(m.questions, [{ name: 'www.example.com', type: 28, class: 1 }]);
  assert.deepEqual(m.answers, []);
});

test('parseMessage: flag bits', () => {
  const buf = query({ name: 'a.b', flags: 0b1_0010_1_1_1_1_000_0011 });
  assert.deepEqual(parseMessage(buf).flags, { qr: 1, opcode: 2, aa: 1, tc: 1, rd: 1, ra: 1, rcode: 3 });
});

test('buildMessage then parseMessage round-trips every record type', () => {
  const answers = [
    { name: 'example.com', type: TYPES.A, class: 1, ttl: 300, data: '93.184.216.34' },
    { name: 'example.com', type: TYPES.AAAA, class: 1, ttl: 300, data: '2001:db8::1' },
    { name: 'www.example.com', type: TYPES.CNAME, class: 1, ttl: 60, data: 'example.com' },
    { name: 'example.com', type: TYPES.MX, class: 1, ttl: 3600, data: { preference: 10, exchange: 'mail.example.com' } },
    { name: 'example.com', type: TYPES.NS, class: 1, ttl: 3600, data: 'ns1.example.com' },
    { name: 'example.com', type: TYPES.TXT, class: 1, ttl: 5, data: ['v=spf1 -all', 'second string'] },
  ];
  const bytes = buildMessage({ id: 7, flags: { qr: 1, aa: 1, rd: 1 }, questions: [{ name: 'example.com', type: 1, class: 1 }], answers });
  const m = parseMessage(bytes);
  assert.equal(m.id, 7);
  assert.deepEqual(m.flags, { qr: 1, opcode: 0, aa: 1, tc: 0, rd: 1, ra: 0, rcode: 0 });
  assert.deepEqual(m.answers.map((a) => [a.name, a.type, a.ttl, a.data]), [
    ['example.com', 1, 300, '93.184.216.34'],
    ['example.com', 28, 300, '2001:db8:0:0:0:0:0:1'],
    ['www.example.com', 5, 60, 'example.com'],
    ['example.com', 15, 3600, { preference: 10, exchange: 'mail.example.com' }],
    ['example.com', 2, 3600, 'ns1.example.com'],
    ['example.com', 16, 5, ['v=spf1 -all', 'second string']],
  ]);
});

test('buildMessage compresses repeated names', () => {
  const bytes = buildMessage({
    id: 1, flags: { qr: 1 },
    questions: [{ name: 'www.example.com', type: 1, class: 1 }],
    answers: [{ name: 'www.example.com', type: 1, class: 1, ttl: 1, data: '1.2.3.4' }],
  });
  // header 12 + question (17 + 4) + answer (2-byte pointer + 10 + 4)
  assert.equal(bytes.length, 12 + 17 + 4 + 2 + 10 + 4);
  assert.deepEqual([bytes[33], bytes[34]], [0xc0, 0x0c]);
});

test('buildMessage compresses shared suffixes and names inside rdata', () => {
  const plain = Buffer.concat([nameBytes('mail.example.com'), nameBytes('example.com')]).length;
  const bytes = buildMessage({
    id: 1,
    answers: [
      { name: 'example.com', type: TYPES.MX, class: 1, ttl: 1, data: { preference: 5, exchange: 'mail.example.com' } },
    ],
  });
  assert.ok(bytes.length < 12 + plain + 10 + 2, 'the exchange name should end in a pointer to example.com');
  assert.equal(parseMessage(bytes).answers[0].data.exchange, 'mail.example.com');
});

test('buildMessage compression is case-insensitive but preserves the first spelling', () => {
  const bytes = buildMessage({ id: 1, answers: [
    { name: 'Example.COM', type: 1, class: 1, ttl: 1, data: '1.1.1.1' },
    { name: 'example.com', type: 1, class: 1, ttl: 1, data: '2.2.2.2' },
  ] });
  const m = parseMessage(bytes);
  assert.equal(m.answers[0].name, 'Example.COM');
  assert.equal(m.answers[1].name, 'Example.COM');
});

test('parseMessage handles compressed names produced by another encoder', () => {
  const header = Buffer.from([0, 9, 0x81, 0x80, 0, 1, 0, 1, 0, 0, 0, 0]);
  const question = Buffer.concat([nameBytes('example.com'), Buffer.from([0, 1, 0, 1])]);
  const answer = Buffer.from([0xc0, 12, 0, 1, 0, 1, 0, 0, 0x0e, 0x10, 0, 4, 10, 0, 0, 7]);
  const m = parseMessage(Buffer.concat([header, question, answer]));
  assert.deepEqual(m.answers, [{ name: 'example.com', type: 1, class: 1, ttl: 3600, data: '10.0.0.7' }]);
});

test('parseMessage throws DnsError on truncated or inconsistent packets', () => {
  const good = buildMessage({ id: 1, questions: [{ name: 'example.com', type: 1, class: 1 }], answers: [{ name: 'example.com', type: 1, class: 1, ttl: 1, data: '1.2.3.4' }] });
  for (let cut = 0; cut < good.length; cut++) {
    assert.throws(() => parseMessage(good.subarray(0, cut)), DnsError, `cut at ${cut}`);
  }
  const lying = Buffer.from(good);
  lying.writeUInt16BE(50, 6); // claims 50 answers
  assert.throws(() => parseMessage(lying), DnsError);
  const badRdLen = Buffer.from(good);
  badRdLen.writeUInt16BE(200, badRdLen.length - 6);
  assert.throws(() => parseMessage(badRdLen), DnsError);
});

// ---------------------------------------------------------------- server

const ZONE = [
  { name: 'example.com', type: 'A', ttl: 300, data: '93.184.216.34' },
  { name: 'example.com', type: 'AAAA', ttl: 300, data: '2001:db8::1' },
  { name: 'example.com', type: 'MX', ttl: 3600, data: { preference: 10, exchange: 'mail.example.com' } },
  { name: 'example.com', type: 'MX', ttl: 3600, data: { preference: 20, exchange: 'backup.example.com' } },
  { name: 'example.com', type: 'TXT', ttl: 60, data: ['v=spf1 -all'] },
  { name: 'example.com', type: 'NS', ttl: 3600, data: 'ns1.example.com' },
  { name: 'mail.example.com', type: 'A', ttl: 300, data: '192.0.2.25' },
  { name: 'www.example.com', type: 'CNAME', ttl: 60, data: 'example.com' },
  { name: 'blog.example.com', type: 'CNAME', ttl: 60, data: 'www.example.com' },
  { name: 'ext.example.com', type: 'CNAME', ttl: 60, data: 'elsewhere.test' },
];

test('server: answers A queries authoritatively', async () => {
  const { port } = await startServer(ZONE);
  const m = parseMessage(await ask(port, query({ id: 0xabcd, name: 'example.com', type: 1 })));
  assert.equal(m.id, 0xabcd);
  assert.deepEqual(m.flags, { qr: 1, opcode: 0, aa: 1, tc: 0, rd: 1, ra: 0, rcode: 0 });
  assert.deepEqual(m.questions, [{ name: 'example.com', type: 1, class: 1 }]);
  assert.deepEqual(m.answers.map((a) => [a.name, a.type, a.ttl, a.data]), [['example.com', 1, 300, '93.184.216.34']]);
});

test('server: names are matched case-insensitively and the asked spelling is echoed', async () => {
  const { port } = await startServer(ZONE);
  const m = parseMessage(await ask(port, query({ name: 'ExAmPlE.CoM', type: 1 })));
  assert.equal(m.answers.length, 1);
  assert.equal(m.answers[0].name, 'ExAmPlE.CoM');
});

test('server: multiple records of one type, MX, TXT, AAAA', async () => {
  const { port } = await startServer(ZONE);
  const mx = parseMessage(await ask(port, query({ name: 'example.com', type: 15 })));
  assert.deepEqual(mx.answers.map((a) => a.data), [{ preference: 10, exchange: 'mail.example.com' }, { preference: 20, exchange: 'backup.example.com' }]);
  const txt = parseMessage(await ask(port, query({ name: 'example.com', type: 16 })));
  assert.deepEqual(txt.answers[0].data, ['v=spf1 -all']);
  const aaaa = parseMessage(await ask(port, query({ name: 'example.com', type: 28 })));
  assert.equal(aaaa.answers[0].data, '2001:db8:0:0:0:0:0:1');
});

test('server: NXDOMAIN for unknown names, NOERROR/empty for missing types', async () => {
  const { port } = await startServer(ZONE);
  const nx = parseMessage(await ask(port, query({ name: 'nope.example.com', type: 1 })));
  assert.equal(nx.flags.rcode, 3);
  assert.equal(nx.flags.aa, 1);
  assert.deepEqual(nx.answers, []);
  const nodata = parseMessage(await ask(port, query({ name: 'mail.example.com', type: 28 })));
  assert.equal(nodata.flags.rcode, 0);
  assert.deepEqual(nodata.answers, []);
});

test('server: CNAME chains are followed inside the zone', async () => {
  const { port } = await startServer(ZONE);
  const www = parseMessage(await ask(port, query({ name: 'www.example.com', type: 1 })));
  assert.deepEqual(www.answers.map((a) => [a.name, a.type, a.data]), [['www.example.com', 5, 'example.com'], ['example.com', 1, '93.184.216.34']]);
  const blog = parseMessage(await ask(port, query({ name: 'blog.example.com', type: 1 })));
  assert.deepEqual(blog.answers.map((a) => a.type), [5, 5, 1]);
  const ext = parseMessage(await ask(port, query({ name: 'ext.example.com', type: 1 })));
  assert.deepEqual(ext.answers.map((a) => [a.type, a.data]), [[5, 'elsewhere.test']]);
  const asCname = parseMessage(await ask(port, query({ name: 'www.example.com', type: 5 })));
  assert.deepEqual(asCname.answers.map((a) => a.type), [5]);
});

test('server: a CNAME loop terminates', async () => {
  const { port } = await startServer([
    { name: 'a.test', type: 'CNAME', ttl: 1, data: 'b.test' },
    { name: 'b.test', type: 'CNAME', ttl: 1, data: 'a.test' },
  ]);
  const m = parseMessage(await ask(port, query({ name: 'a.test', type: 1 })));
  assert.ok(m.answers.length <= 9);
  assert.equal(m.flags.rcode, 0);
});

test('server: ANY returns every record at the name', async () => {
  const { port } = await startServer(ZONE);
  const m = parseMessage(await ask(port, query({ name: 'example.com', type: 255 })));
  assert.equal(m.answers.length, 6);
});

test('server: rejects unsupported opcodes and classes', async () => {
  const { port } = await startServer(ZONE);
  const notimp = parseMessage(await ask(port, query({ name: 'example.com', flags: 0x2800 | 0x0100 })));
  assert.equal(notimp.flags.rcode, 4);
  const refused = parseMessage(await ask(port, query({ name: 'example.com', klass: 3 })));
  assert.equal(refused.flags.rcode, 5);
});

test('server: malformed packets get FORMERR with the same id, tiny ones are dropped', async () => {
  const { port } = await startServer(ZONE);
  const truncated = query({ id: 0x4242, name: 'example.com' }).subarray(0, 20);
  const m = parseMessage(await ask(port, truncated));
  assert.equal(m.id, 0x4242);
  assert.equal(m.flags.qr, 1);
  assert.equal(m.flags.rcode, 1);
  assert.equal(await ask(port, Buffer.from([1]), { expectReply: false }), null);
  const two = parseMessage(await ask(port, query({ id: 5, name: 'example.com', extraQuestions: ['example.org'] })));
  assert.equal(two.flags.rcode, 1);
});

test('server: ignores responses (QR=1) so it cannot be used for reflection loops', async () => {
  const { port } = await startServer(ZONE);
  assert.equal(await ask(port, query({ name: 'example.com', flags: 0x8180 }), { expectReply: false }), null);
});

test('server: oversized answers are truncated with TC set', async () => {
  const records = Array.from({ length: 60 }, (_, i) => ({ name: 'big.test', type: 'A', ttl: 1, data: `10.0.0.${i}` }));
  const { port } = await startServer(records);
  const reply = await ask(port, query({ name: 'big.test', type: 1 }));
  assert.ok(reply.length <= 512);
  const m = parseMessage(reply);
  assert.equal(m.flags.tc, 1);
  assert.deepEqual(m.answers, []);
  assert.equal(m.questions.length, 1);
});

test('server: a real resolver (c-ares via node:dns) understands the answers', async () => {
  const { port } = await startServer(ZONE);
  const resolver = new dns.promises.Resolver({ timeout: 1000, tries: 1 });
  resolver.setServers([`127.0.0.1:${port}`]);
  assert.deepEqual(await resolver.resolve4('example.com'), ['93.184.216.34']);
  assert.deepEqual(await resolver.resolve6('example.com'), ['2001:db8::1']);
  assert.deepEqual((await resolver.resolveMx('example.com')).sort((a, b) => a.priority - b.priority), [
    { priority: 10, exchange: 'mail.example.com' },
    { priority: 20, exchange: 'backup.example.com' },
  ]);
  assert.deepEqual(await resolver.resolveTxt('example.com'), [['v=spf1 -all']]);
  assert.deepEqual(await resolver.resolveCname('www.example.com'), ['example.com']);
  assert.deepEqual(await resolver.resolveNs('example.com'), ['ns1.example.com']);
  await assert.rejects(resolver.resolve4('nope.example.com'), (e) => e.code === 'ENOTFOUND');
});
