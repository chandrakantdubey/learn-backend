import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { loadProject } from '../../../../tools/project.mjs';
import { startFakeSmtp } from './fake-smtp.mjs';
const { MailError, encodeHeader, formatAddress, buildMessage, dotStuff, sendMail, createMailQueue } = await loadProject(import.meta.url);

// ---- independent MIME reader used by the tests -----------------------------------------
function parseHeaders(block) {
  const headers = {};
  for (const line of block.replace(/\r\n[ \t]+/g, ' ').split('\r\n')) {
    const i = line.indexOf(':');
    headers[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim();
  }
  return headers;
}
function parseMime(raw) {
  assert.ok(!/(^|[^\r])\n/.test(raw), 'every line ending must be CRLF');
  const split = raw.indexOf('\r\n\r\n');
  const headers = parseHeaders(raw.slice(0, split));
  const body = raw.slice(split + 4);
  const type = headers['content-type'] ?? '';
  const boundary = /boundary="([^"]+)"/.exec(type)?.[1];
  if (boundary) {
    const chunks = body.split(`--${boundary}`);
    assert.equal(chunks.at(-1).trim(), '--', 'closing boundary');
    return { headers, parts: chunks.slice(1, -1).map((c) => parseMime(c.replace(/^\r\n/, '').replace(/\r\n$/, ''))) };
  }
  const decoded = headers['content-transfer-encoding'] === 'base64' ? Buffer.from(body.replace(/\r\n/g, ''), 'base64') : Buffer.from(body);
  for (const line of body.split('\r\n')) if (headers['content-transfer-encoding'] === 'base64') assert.ok(line.length <= 76, 'base64 lines are at most 76 characters');
  return { headers, body: decoded };
}
const decodeWords = (s) => s.replace(/(\?=)\s+(=\?)/g, '$1$2').replace(/=\?UTF-8\?B\?([^?]*)\?=/g, (_, b) => Buffer.from(b, 'base64').toString('utf8'));
const base = { from: 'alice@example.org', to: ['bob@example.com'], subject: 'Hello', messageId: '<fixed@example.org>', date: new Date('2023-11-14T22:13:20Z') };

// ------------------------------------------------------------------ headers and addresses

test('MailError.retryable', () => {
  assert.equal(new MailError('temporary', 'x', 451).retryable, true);
  assert.equal(new MailError('network', 'x').retryable, true);
  assert.equal(new MailError('permanent', 'x', 550).retryable, false);
  assert.equal(new MailError('invalid', 'x').retryable, false);
  assert.equal(new MailError('protocol', 'x').retryable, false);
});

test('encodeHeader: ASCII passes through, other text becomes RFC 2047 words', () => {
  assert.equal(encodeHeader('Plain subject'), 'Plain subject');
  const encoded = encodeHeader('Ünïcödé ✓');
  assert.match(encoded, /^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
  assert.equal(decodeWords(encoded), 'Ünïcödé ✓');
});

test('encodeHeader: long text is split into words of at most 75 characters without breaking characters', () => {
  const text = 'データ'.repeat(40) + ' 🙂'.repeat(20);
  const encoded = encodeHeader(text);
  const words = encoded.split('\r\n ');
  assert.ok(words.length > 3);
  for (const w of words) {
    assert.ok(w.length <= 75, `word of ${w.length} characters`);
    assert.doesNotMatch(Buffer.from(/\?B\?(.*)\?=/.exec(w)[1], 'base64').toString('utf8'), /\uFFFD/, 'a character was cut in half');
  }
  assert.equal(decodeWords(encoded), text);
});

test('encodeHeader rejects line breaks (header injection)', () => {
  for (const bad of ['hi\r\nBcc: evil@example.com', 'hi\nBcc: x', 'a\rb', 'ünï\r\nBcc: x']) {
    assert.throws(() => encodeHeader(bad), (e) => e instanceof MailError && e.category === 'invalid');
  }
});

test('formatAddress', () => {
  assert.equal(formatAddress('bob@example.com'), 'bob@example.com');
  assert.equal(formatAddress({ address: 'bob@example.com' }), 'bob@example.com');
  assert.equal(formatAddress({ name: 'Bob Smith', address: 'bob@example.com' }), 'Bob Smith <bob@example.com>');
  assert.equal(formatAddress({ name: 'Smith, Bob "B"', address: 'bob@example.com' }), '"Smith, Bob \\"B\\"" <bob@example.com>');
  assert.equal(decodeWords(formatAddress({ name: 'Zoë Müller', address: 'zoe@example.com' })), 'Zoë Müller <zoe@example.com>');
});

test('formatAddress rejects malformed addresses and injection attempts', () => {
  for (const bad of ['', 'nobody', 'a@b@c', '@example.com', 'a@', 'a b@example.com', 'a@example.com\r\nBcc: x@y.z', '<a@b.c>', 'a@b.c, d@e.f', '"quoted"@example.com', 'ünï@example.com', 42, undefined]) {
    assert.throws(() => formatAddress(bad), (e) => e instanceof MailError && e.category === 'invalid', JSON.stringify(bad));
  }
  assert.throws(() => formatAddress({ name: 'Bob\r\nBcc: x', address: 'b@c.d' }), MailError);
});

// ------------------------------------------------------------------ message builder

test('buildMessage: plain text message and header block', () => {
  const raw = buildMessage({ ...base, text: 'Hello Bob,\nThis is a test.\n' });
  const m = parseMime(raw);
  assert.equal(m.headers.from, 'alice@example.org');
  assert.equal(m.headers.to, 'bob@example.com');
  assert.equal(m.headers.subject, 'Hello');
  assert.equal(m.headers.date, 'Tue, 14 Nov 2023 22:13:20 +0000');
  assert.equal(m.headers['message-id'], '<fixed@example.org>');
  assert.equal(m.headers['mime-version'], '1.0');
  assert.equal(m.headers['content-type'], 'text/plain; charset=utf-8');
  assert.equal(m.body.toString(), 'Hello Bob,\nThis is a test.\n');
  const order = raw.split('\r\n').filter((l) => /^[A-Z][A-Za-z-]+:/.test(l)).map((l) => l.split(':')[0]);
  assert.deepEqual(order.slice(0, 6), ['From', 'To', 'Subject', 'Date', 'Message-ID', 'MIME-Version']);
});

test('buildMessage: html only, unicode bodies, empty text', () => {
  assert.equal(parseMime(buildMessage({ ...base, html: '<p>héllo ✓</p>' })).headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(parseMime(buildMessage({ ...base, html: '<p>héllo ✓</p>' })).body.toString(), '<p>héllo ✓</p>');
  assert.equal(parseMime(buildMessage({ ...base, text: '' })).body.length, 0);
});

test('buildMessage: unicode subject and display names are encoded; folded recipients', () => {
  const raw = buildMessage({ ...base, subject: 'Résumé ✓', from: { name: 'Zoë', address: 'zoe@example.org' }, to: ['a@example.com', { name: 'B', address: 'b@example.com' }], cc: ['c@example.com'], text: 'x' });
  const m = parseMime(raw);
  assert.equal(decodeWords(m.headers.subject), 'Résumé ✓');
  assert.equal(decodeWords(m.headers.from), 'Zoë <zoe@example.org>');
  assert.equal(m.headers.to, 'a@example.com, B <b@example.com>');
  assert.equal(m.headers.cc, 'c@example.com');
  for (const line of raw.split('\r\n')) assert.ok(line.length <= 998);
  assert.doesNotMatch(raw.split('\r\n\r\n')[0], /[^\x20-\x7e\r\n]/, 'headers must be pure ASCII');
});

test('buildMessage: text + html is multipart/alternative with text first', () => {
  const m = parseMime(buildMessage({ ...base, text: 'plain', html: '<b>rich</b>' }));
  assert.match(m.headers['content-type'], /^multipart\/alternative; boundary="[^"]+"$/);
  assert.equal(m.parts.length, 2);
  assert.equal(m.parts[0].headers['content-type'], 'text/plain; charset=utf-8');
  assert.equal(m.parts[0].body.toString(), 'plain');
  assert.equal(m.parts[1].headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(m.parts[1].body.toString(), '<b>rich</b>');
});

test('buildMessage: attachments make multipart/mixed; binary content survives; long lines wrap', () => {
  const bytes = Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 7) % 256));
  const raw = buildMessage({ ...base, text: 'see attached', html: '<p>see attached</p>', attachments: [
    { filename: 'data.bin', content: bytes, contentType: 'application/x-test' },
    { filename: 'notes.txt', content: 'plain notes' },
    { filename: 'réport.pdf', content: 'pdf', contentType: 'application/pdf' },
  ] });
  const m = parseMime(raw);
  assert.match(m.headers['content-type'], /^multipart\/mixed/);
  assert.equal(m.parts.length, 4);
  assert.match(m.parts[0].headers['content-type'], /^multipart\/alternative/);
  assert.equal(m.parts[0].parts.length, 2);
  const [, bin, notes, pdf] = m.parts;
  assert.match(bin.headers['content-type'], /^application\/x-test; name="data\.bin"$/);
  assert.equal(bin.headers['content-disposition'], 'attachment; filename="data.bin"');
  assert.ok(bin.body.equals(bytes));
  assert.match(notes.headers['content-type'], /^application\/octet-stream/);
  assert.equal(notes.body.toString(), 'plain notes');
  assert.match(pdf.headers['content-disposition'], /^attachment; filename="r_port\.pdf"; filename\*=UTF-8''r%C3%A9port\.pdf$/);
});

test('buildMessage: the boundary never appears inside part content', () => {
  const raw = buildMessage({ ...base, text: '--=_b_ fake boundary lines\r\n--', html: '--x', attachments: [{ filename: 'a.txt', content: '--a--' }] });
  const m = parseMime(raw);
  assert.equal(m.parts.length, 2);
});

test('buildMessage: generated message ids and dates are valid', () => {
  const m = parseMime(buildMessage({ from: 'alice@example.org', to: ['bob@example.com'], subject: 's', text: 't' }));
  assert.match(m.headers['message-id'], /^<[^<>\s@]+@example\.org>$/);
  assert.ok(!Number.isNaN(Date.parse(m.headers.date)));
  assert.notEqual(parseMime(buildMessage({ from: 'alice@example.org', to: ['b@c.d'], subject: 's', text: 't' })).headers['message-id'], m.headers['message-id']);
});

test('buildMessage validates its input', () => {
  const bad = [
    { ...base, text: 't', to: [] }, { ...base, text: 't', to: 'bob@example.com' }, { ...base }, { ...base, text: 't', subject: undefined },
    { ...base, text: 't', subject: 'x\r\nBcc: evil@example.com' }, { ...base, text: 't', from: 'bad' }, { ...base, text: 't', to: ['ok@example.com', 'bad address'] },
    { ...base, text: 't', messageId: 'no-brackets' }, { ...base, text: 't', messageId: '<a@b>\r\nX: y' },
    ...['', 'a\r\nb.txt', 'a"b.txt', '../x', 'dir/file', 'back\\slash'].map((filename) => ({ ...base, text: 't', attachments: [{ filename, content: 'x' }] })),
  ];
  for (const options of bad) assert.throws(() => buildMessage(options), (e) => e instanceof MailError && e.category === 'invalid', JSON.stringify(options).slice(0, 80));
});

// ------------------------------------------------------------------ dot stuffing

test('dotStuff: doubles leading dots, normalizes line endings, ends with CRLF', () => {
  assert.equal(dotStuff('hello\r\n.hidden\r\n..two\r\nend.\r\n'), 'hello\r\n..hidden\r\n...two\r\nend.\r\n');
  assert.equal(dotStuff('.first'), '..first\r\n');
  assert.equal(dotStuff('a\nb\rc\r\nd'), 'a\r\nb\r\nc\r\nd\r\n');
  assert.equal(dotStuff(''), '\r\n');
  assert.equal(dotStuff('x\r\n.\r\n'), 'x\r\n..\r\n');
});

// ------------------------------------------------------------------ SMTP client

async function withServer(t, options) {
  const server = await startFakeSmtp(options);
  t.after(() => server.close());
  return server;
}
const mail = (server, extra = {}) => ({ host: '127.0.0.1', port: server.port, from: 'alice@example.org', to: ['bob@example.com'], message: buildMessageStub(), timeoutMs: 1000, ...extra });
const buildMessageStub = () => 'From: alice@example.org\r\nTo: bob@example.com\r\nSubject: hi\r\n\r\nbody\r\n';

test('sendMail: the full conversation, in order', async (t) => {
  const server = await withServer(t);
  const result = await sendMail(mail(server, { heloName: 'client.example.org' }));
  assert.deepEqual(result.accepted, ['bob@example.com']);
  assert.deepEqual(result.rejected, []);
  assert.match(result.response, /^250 .*ABC123/);
  assert.deepEqual(server.commands.slice(0, 4), ['EHLO client.example.org', 'MAIL FROM:<alice@example.org>', 'RCPT TO:<bob@example.com>', 'DATA']);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(server.commands.at(-1), 'QUIT');
  assert.equal(server.messages.length, 1);
  assert.deepEqual([server.messages[0].from, server.messages[0].to], ['alice@example.org', ['bob@example.com']]);
  assert.equal(server.messages[0].data, buildMessageStub());
});

test('sendMail: delivers a real built message intact, including dot-lines', async (t) => {
  const server = await withServer(t);
  const message = buildMessage({ ...base, text: 'line\n.dot line\n..two dots\n.', attachments: [{ filename: 'x.txt', content: '.\n.leading' }] });
  await sendMail(mail(server, { message }));
  const stored = server.messages[0].data;
  assert.equal(stored, dotStuff(message));
  assert.equal(parseMime(stored).parts[0].body.toString(), 'line\n.dot line\n..two dots\n.');
});

test('sendMail: a message that itself contains a lone "." line does not end the data early', async (t) => {
  const server = await withServer(t);
  const message = 'Subject: x\r\n\r\nbefore\r\n.\r\nafter\r\n';
  await sendMail(mail(server, { message }));
  assert.equal(server.messages.length, 1);
  assert.equal(server.messages[0].data, message);
});

test('sendMail: multi-line replies and replies split into single bytes', async (t) => {
  const server = await withServer(t, { chunked: true, ehlo: ['fake.local', 'PIPELINING', 'SIZE 5000000', 'AUTH PLAIN', 'ENHANCEDSTATUSCODES'] });
  const result = await sendMail(mail(server));
  assert.deepEqual(result.accepted, ['bob@example.com']);
});

test('sendMail: AUTH PLAIN with correct and wrong credentials', async (t) => {
  const server = await withServer(t, { credentials: { user: 'alice', pass: 's3cret' } });
  await sendMail(mail(server, { auth: { user: 'alice', pass: 's3cret' } }));
  const authLine = server.commands.find((c) => c.startsWith('AUTH'));
  assert.equal(authLine, `AUTH PLAIN ${Buffer.from('\0alice\0s3cret').toString('base64')}`);
  await assert.rejects(sendMail(mail(server, { auth: { user: 'alice', pass: 'wrong' } })), (e) => e.category === 'permanent' && e.code === 535 && e.retryable === false);
  assert.equal(server.commands.filter((c) => c.startsWith('MAIL')).length, 1, 'no MAIL FROM after failed auth');
});

test('sendMail: AUTH requested but not offered is a permanent error', async (t) => {
  const server = await withServer(t, { ehlo: ['fake.local', '8BITMIME'] });
  await assert.rejects(sendMail(mail(server, { auth: { user: 'a', pass: 'b' } })), (e) => e.category === 'permanent');
});

test('sendMail: falls back to HELO when EHLO is not understood', async (t) => {
  const server = await withServer(t, { ehloReply: '502 5.5.1 command not implemented' });
  const result = await sendMail(mail(server));
  assert.deepEqual(result.accepted, ['bob@example.com']);
  assert.ok(server.commands.some((c) => c.startsWith('HELO')));
});

test('sendMail: partially rejected recipients are reported, delivery continues', async (t) => {
  const server = await withServer(t, { rcptReplies: { 'ghost@example.com': '550 5.1.1 No such user', 'full@example.com': '452 4.2.2 Mailbox full' } });
  const result = await sendMail(mail(server, { to: ['bob@example.com', 'ghost@example.com', 'full@example.com', 'amy@example.com'] }));
  assert.deepEqual(result.accepted, ['bob@example.com', 'amy@example.com']);
  assert.deepEqual(result.rejected.map((r) => [r.address, r.code]), [['ghost@example.com', 550], ['full@example.com', 452]]);
  assert.match(result.rejected[0].message, /No such user/);
  assert.deepEqual(server.messages[0].to, ['bob@example.com', 'amy@example.com']);
});

test('sendMail: all recipients rejected throws with the first rejection\'s class', async (t) => {
  const permanent = await withServer(t, { rcptReplies: { 'bob@example.com': '550 no such user' } });
  await assert.rejects(sendMail(mail(permanent)), (e) => e instanceof MailError && e.category === 'permanent' && e.code === 550);
  const temporary = await withServer(t, { rcptReplies: { 'bob@example.com': '451 try later' } });
  await assert.rejects(sendMail(mail(temporary)), (e) => e.category === 'temporary' && e.code === 451 && e.retryable);
  assert.equal(permanent.messages.length + temporary.messages.length, 0);
});

test('sendMail: failures at each stage map to the right category', async (t) => {
  await assert.rejects(sendMail(mail(await withServer(t, { greeting: '421 4.3.2 shutting down' }))), (e) => e.category === 'temporary' && e.code === 421);
  await assert.rejects(sendMail(mail(await withServer(t, { greeting: '554 no service' }))), (e) => e.category === 'permanent' && e.code === 554);
  await assert.rejects(sendMail(mail(await withServer(t, { mailReply: '550 sender rejected' }))), (e) => e.category === 'permanent' && e.code === 550);
  await assert.rejects(sendMail(mail(await withServer(t, { mailReply: '452 too many' }))), (e) => e.category === 'temporary');
  await assert.rejects(sendMail(mail(await withServer(t, { dataReply: '554 transaction failed' }))), (e) => e.category === 'permanent');
  await assert.rejects(sendMail(mail(await withServer(t, { finalReply: '451 4.3.0 local error in processing' }))), (e) => e.category === 'temporary' && e.code === 451);
});

test('sendMail: oversize messages are refused locally using the advertised SIZE', async (t) => {
  const server = await withServer(t, { ehlo: ['fake.local', 'SIZE 100'] });
  await assert.rejects(sendMail(mail(server, { message: 'x'.repeat(500) })), (e) => e.category === 'permanent');
  assert.ok(!server.commands.some((c) => c.startsWith('MAIL')));
});

test('sendMail: invalid addresses fail before any connection is made', async (t) => {
  const server = await withServer(t);
  for (const options of [{ to: ['bad'] }, { from: 'x\r\nRCPT TO:<evil@example.com>' }, { to: ['ok@example.com', 'a b@example.com'] }, { to: ['a@b.c>\r\nDATA'] }, { to: [] }]) {
    await assert.rejects(sendMail(mail(server, options)), (e) => e instanceof MailError && e.category === 'invalid');
  }
  assert.equal(server.state.connections, 0);
});

test('sendMail: network failures are retryable network errors', async (t) => {
  const closed = net.createServer();
  await new Promise((r) => closed.listen(0, '127.0.0.1', r));
  const port = closed.address().port;
  await new Promise((r) => closed.close(r));
  await assert.rejects(sendMail({ host: '127.0.0.1', port, from: 'a@b.c', to: ['d@e.f'], message: 'x', timeoutMs: 500 }), (e) => e.category === 'network' && e.retryable);

  const silent = await withServer(t, { silent: true });
  const started = Date.now();
  await assert.rejects(sendMail(mail(silent, { timeoutMs: 150 })), (e) => e.category === 'network' && /timed out/.test(e.message));
  assert.ok(Date.now() - started < 1500);

  const drops = await withServer(t, { dropOn: 'RCPT' });
  await assert.rejects(sendMail(mail(drops)), (e) => e.category === 'network' && e.retryable);
});

test('sendMail: garbage instead of a reply is a protocol error', async (t) => {
  const server = await withServer(t, { greeting: 'hello there, I am not SMTP' });
  await assert.rejects(sendMail(mail(server)), (e) => e.category === 'protocol');
});

test('sendMail: closes the connection after success and after failure', async (t) => {
  const ok = await withServer(t);
  await sendMail(mail(ok));
  const bad = await withServer(t, { mailReply: '550 no' });
  await assert.rejects(sendMail(mail(bad)));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(ok.state.sockets.size, 0);
  assert.equal(bad.state.sockets.size, 0);
  assert.equal(bad.commands.at(-1), 'QUIT');
});

// ------------------------------------------------------------------ queue

function scripted(steps) {
  const calls = [];
  const send = async (job) => {
    calls.push(job.to);
    const step = steps[Math.min(calls.length - 1, steps.length - 1)];
    return typeof step === 'function' ? step(job) : step;
  };
  return { send, calls };
}
const ok = (job) => ({ accepted: job.to, rejected: [], response: '250 ok' });
const sleeps = () => { const waits = []; return { waits, sleep: async (ms) => { waits.push(ms); } }; };

test('queue: success on the first attempt', async () => {
  const s = scripted([ok]);
  const q = createMailQueue({ send: s.send, sleep: async () => {} });
  const r = await q.deliver({ from: 'a@b.c', to: ['x@y.z'], message: 'm' });
  assert.deepEqual(r, { status: 'sent', attempts: 1, delivered: ['x@y.z'], failed: [] });
  assert.deepEqual(q.stats(), { sent: 1, partial: 0, failed: 0 });
});

test('queue: temporary and network errors are retried with exponential backoff', async () => {
  const s = scripted([() => { throw new MailError('temporary', 'greylisted', 451); }, () => { throw new MailError('network', 'reset'); }, ok]);
  const clock = sleeps();
  const q = createMailQueue({ send: s.send, sleep: clock.sleep });
  const r = await q.deliver({ from: 'a@b.c', to: ['x@y.z'], message: 'm' });
  assert.equal(r.status, 'sent');
  assert.equal(r.attempts, 3);
  assert.deepEqual(clock.waits, [1000, 2000]);
});

test('queue: gives up after maxAttempts and never sleeps after the last attempt', async () => {
  const s = scripted([() => { throw new MailError('temporary', 'busy', 421); }]);
  const clock = sleeps();
  const q = createMailQueue({ send: s.send, sleep: clock.sleep, maxAttempts: 3, backoffMs: (n) => n * 10 });
  const r = await q.deliver({ from: 'a@b.c', to: ['x@y.z'], message: 'm' });
  assert.equal(r.status, 'failed');
  assert.equal(r.attempts, 3);
  assert.deepEqual(clock.waits, [10, 20]);
  assert.deepEqual(r.failed.map((f) => [f.address, f.code]), [['x@y.z', 421]]);
});

test('queue: permanent errors are not retried', async () => {
  const s = scripted([() => { throw new MailError('permanent', 'no such domain', 550); }]);
  const clock = sleeps();
  const q = createMailQueue({ send: s.send, sleep: clock.sleep });
  const r = await q.deliver({ from: 'a@b.c', to: ['x@y.z'], message: 'm' });
  assert.deepEqual([r.status, r.attempts, clock.waits], ['failed', 1, []]);
  assert.equal(s.calls.length, 1);
});

test('queue: only the still-undelivered recipients are retried; 5xx rejections are final', async () => {
  const s = scripted([
    (job) => ({ accepted: ['a@x.com'], rejected: [{ address: 'b@x.com', code: 451, message: 'try later' }, { address: 'c@x.com', code: 550, message: 'no such user' }], response: '250' }),
    (job) => ok(job),
  ]);
  const q = createMailQueue({ send: s.send, sleep: async () => {} });
  const r = await q.deliver({ from: 'f@x.com', to: ['a@x.com', 'b@x.com', 'c@x.com'], message: 'm' });
  assert.deepEqual(s.calls, [['a@x.com', 'b@x.com', 'c@x.com'], ['b@x.com']]);
  assert.equal(r.status, 'partial');
  assert.deepEqual(r.delivered, ['a@x.com', 'b@x.com']);
  assert.deepEqual(r.failed.map((f) => [f.address, f.code]), [['c@x.com', 550]]);
  assert.equal(r.attempts, 2);
  assert.deepEqual(q.stats(), { sent: 0, partial: 1, failed: 0 });
});

test('queue: recipients that keep getting 4xx are reported failed after the last attempt', async () => {
  const s = scripted([(job) => ({ accepted: [], rejected: job.to.map((address) => ({ address, code: 452, message: 'mailbox full' })), response: '' })]);
  const q = createMailQueue({ send: s.send, sleep: async () => {}, maxAttempts: 2 });
  const r = await q.deliver({ from: 'f@x.com', to: ['a@x.com'], message: 'm' });
  assert.deepEqual([r.status, r.attempts, r.failed.map((f) => f.address)], ['failed', 2, ['a@x.com']]);
});

test('queue: unexpected non-MailError exceptions are treated as final failures, not retried', async () => {
  const s = scripted([() => { throw new TypeError('bug'); }]);
  const q = createMailQueue({ send: s.send, sleep: async () => {} });
  const r = await q.deliver({ from: 'a@b.c', to: ['x@y.z'], message: 'm' });
  assert.equal(r.status, 'failed');
  assert.equal(r.attempts, 1);
});

test('queue: end to end against the fake server with a flaky first attempt', async (t) => {
  const server = await withServer(t);
  let first = true;
  const q = createMailQueue({
    sleep: async () => {},
    send: async (job) => {
      if (first) { first = false; throw new MailError('temporary', 'greylisted', 450); }
      return sendMail({ host: '127.0.0.1', port: server.port, ...job, timeoutMs: 1000 });
    },
  });
  const r = await q.deliver({ from: 'alice@example.org', to: ['bob@example.com'], message: buildMessageStub() });
  assert.deepEqual([r.status, r.attempts], ['sent', 2]);
  assert.equal(server.messages.length, 1);
});
