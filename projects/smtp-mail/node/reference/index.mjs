import net from 'node:net';
import { randomBytes } from 'node:crypto';

export class MailError extends Error {
  constructor(category, message, code) {
    super(message);
    this.name = 'MailError';
    this.category = category;
    this.code = code;
  }

  get retryable() {
    return this.category === 'temporary' || this.category === 'network';
  }
}

const invalid = (message) => new MailError('invalid', message);
const hasLineBreak = (s) => /[\r\n]/.test(s);
const isAscii = (s) => /^[\x20-\x7e]*$/.test(s);

export function encodeHeader(value) {
  if (hasLineBreak(value)) throw invalid('header value contains a line break');
  if (isAscii(value)) return value;
  const words = [];
  let chunk = [];
  let bytes = 0;
  const flush = () => {
    if (chunk.length) words.push(`=?UTF-8?B?${Buffer.from(chunk.join('')).toString('base64')}?=`);
    chunk = [];
    bytes = 0;
  };
  for (const ch of value) {
    const size = Buffer.byteLength(ch);
    if (bytes + size > 45) flush();
    chunk.push(ch);
    bytes += size;
  }
  flush();
  return words.join('\r\n ');
}

const ADDRESS = /^[^\s<>@"\\,;:()[\]\r\n]+@[^\s<>@"\\,;:()[\]\r\n]+$/;

function checkAddress(address) {
  if (typeof address !== 'string' || !ADDRESS.test(address) || !isAscii(address)) throw invalid(`invalid address: ${JSON.stringify(address)}`);
  return address;
}

export function formatAddress(input) {
  if (typeof input === 'string') return checkAddress(input);
  if (input === null || typeof input !== 'object') throw invalid('address must be a string or { name, address }');
  const address = checkAddress(input.address);
  const name = input.name;
  if (!name) return address;
  if (hasLineBreak(name)) throw invalid('name contains a line break');
  if (!isAscii(name)) return `${encodeHeader(name)} <${address}>`;
  if (/^[A-Za-z0-9 ]+$/.test(name)) return `${name} <${address}>`;
  return `"${name.replace(/["\\]/g, '\\$&')}" <${address}>`;
}

const wrap76 = (buf) => (buf.toString('base64').match(/.{1,76}/g) ?? ['']).join('\r\n');

function part(contentType, body, extra = []) {
  const content = Buffer.isBuffer(body) ? body : Buffer.from(body);
  return [`Content-Type: ${contentType}`, 'Content-Transfer-Encoding: base64', ...extra, '', wrap76(content)].join('\r\n');
}

function multipart(kind, parts) {
  const boundary = `=_b_${randomBytes(12).toString('hex')}`;
  const body = parts.map((p) => `--${boundary}\r\n${p}`).join('\r\n');
  return { contentType: `multipart/${kind}; boundary="${boundary}"`, body: `${body}\r\n--${boundary}--` };
}

function attachmentPart(att) {
  const name = att.filename;
  if (typeof name !== 'string' || name === '' || /[\r\n"/\\]/.test(name)) throw invalid(`invalid attachment filename ${JSON.stringify(name)}`);
  const type = att.contentType ?? 'application/octet-stream';
  if (hasLineBreak(type)) throw invalid('invalid content type');
  const fallback = name.replace(/[^\x20-\x7e]/g, '_');
  let disposition = `Content-Disposition: attachment; filename="${fallback}"`;
  if (!isAscii(name)) disposition += `; filename*=UTF-8''${encodeURIComponent(name)}`;
  return part(`${type}; name="${fallback}"`, att.content, [disposition]);
}

export function buildMessage({ from, to, cc = [], subject, text, html, attachments = [], date = new Date(), messageId }) {
  if (!Array.isArray(to) || to.length === 0) throw invalid('at least one recipient is required');
  if (typeof subject !== 'string') throw invalid('subject is required');
  if (text === undefined && html === undefined) throw invalid('text or html is required');
  const fromText = formatAddress(from);
  const fromAddress = typeof from === 'string' ? from : from.address;
  if (messageId !== undefined && !/^<[^<>\s@]+@[^<>\s@]+>$/.test(messageId)) throw invalid('invalid message id');
  const id = messageId ?? `<${randomBytes(12).toString('hex')}@${fromAddress.split('@')[1]}>`;

  let body;
  if (text !== undefined && html !== undefined) {
    const alt = multipart('alternative', [part('text/plain; charset=utf-8', text), part('text/html; charset=utf-8', html)]);
    body = { contentType: alt.contentType, content: alt.body };
  } else if (text !== undefined) {
    body = { single: part('text/plain; charset=utf-8', text) };
  } else {
    body = { single: part('text/html; charset=utf-8', html) };
  }

  let structure;
  const innerPart = body.single ?? `Content-Type: ${body.contentType}\r\n\r\n${body.content}`;
  if (attachments.length) {
    const mixed = multipart('mixed', [innerPart, ...attachments.map(attachmentPart)]);
    structure = { contentType: mixed.contentType, content: mixed.body };
  } else if (body.single) {
    structure = { single: body.single };
  } else {
    structure = { contentType: body.contentType, content: body.content };
  }

  const headers = [
    `From: ${fromText}`,
    `To: ${to.map(formatAddress).join(',\r\n ')}`,
    ...(cc.length ? [`Cc: ${cc.map(formatAddress).join(',\r\n ')}`] : []),
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${date.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${id}`,
    'MIME-Version: 1.0',
  ];
  const tail = structure.single ?? `Content-Type: ${structure.contentType}\r\n\r\n${structure.content}`;
  return `${headers.join('\r\n')}\r\n${tail}\r\n`;
}

export function dotStuff(message) {
  const normalized = message.replace(/\r\n|\r|\n/g, '\r\n');
  const stuffed = normalized.replace(/(^|\r\n)\./g, '$1..');
  return stuffed.endsWith('\r\n') ? stuffed : `${stuffed}\r\n`;
}

const categoryFor = (code) => (code >= 400 && code < 500 ? 'temporary' : code >= 500 ? 'permanent' : 'protocol');

export async function sendMail({ host, port, from, to, message, auth, heloName = 'localhost', timeoutMs = 5000 }) {
  checkAddress(from);
  to.forEach(checkAddress);
  if (to.length === 0) throw invalid('at least one recipient is required');

  const socket = net.connect({ host, port });
  let buffer = '';
  let pending = [];
  let closedError = null;
  const waiters = [];

  const wake = () => { while (waiters.length) waiters.shift()(); };
  socket.setEncoding('utf8');
  socket.on('data', (chunk) => { buffer += chunk; wake(); });
  socket.on('error', (err) => { closedError = new MailError('network', `socket error: ${err.message}`); wake(); });
  socket.on('close', () => { closedError ??= new MailError('network', 'connection closed unexpectedly'); wake(); });

  async function readReply() {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      let nl;
      while ((nl = buffer.indexOf('\r\n')) !== -1 || (nl = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nl).replace(/\r$/, '');
        buffer = buffer.slice(buffer.startsWith('\r\n', nl) ? nl + 2 : nl + 1);
        const m = /^(\d{3})([ -])(.*)$/.exec(line);
        if (!m) throw new MailError('protocol', `malformed reply: ${JSON.stringify(line)}`);
        pending.push({ code: Number(m[1]), text: m[3] });
        if (m[2] === ' ') {
          const lines = pending;
          pending = [];
          return { code: lines[0].code, lines: lines.map((l) => l.text), text: lines.map((l) => l.text).join('\n') };
        }
      }
      if (closedError) throw closedError;
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new MailError('network', 'timed out waiting for the server');
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, remaining);
        waiters.push(() => { clearTimeout(timer); resolve(); });
      });
    }
  }

  const fail = (reply, what) => new MailError(categoryFor(reply.code), `${what}: ${reply.code} ${reply.text}`, reply.code);
  const send = (line) => { if (!socket.destroyed) socket.write(`${line}\r\n`); };

  async function command(line, ok, what = line) {
    send(line);
    const reply = await readReply();
    if (!ok.includes(reply.code)) throw fail(reply, what);
    return reply;
  }

  try {
    const greeting = await readReply();
    if (greeting.code !== 220) throw fail(greeting, 'greeting');

    send(`EHLO ${heloName}`);
    let ehlo = await readReply();
    if (ehlo.code >= 500) {
      send(`HELO ${heloName}`);
      ehlo = await readReply();
    }
    if (ehlo.code !== 250) throw fail(ehlo, 'EHLO');
    const extensions = ehlo.lines.slice(1).map((l) => l.toUpperCase());
    const sizeLimit = extensions.map((e) => /^SIZE (\d+)/.exec(e)).find(Boolean)?.[1];

    if (auth) {
      if (!extensions.some((e) => /^AUTH\b.*\bPLAIN\b/.test(e))) throw new MailError('permanent', 'server does not offer AUTH PLAIN');
      const token = Buffer.from(`\0${auth.user}\0${auth.pass}`).toString('base64');
      await command(`AUTH PLAIN ${token}`, [235], 'AUTH');
    }
    if (sizeLimit !== undefined && Buffer.byteLength(message) > Number(sizeLimit)) {
      throw new MailError('permanent', `message exceeds the server size limit of ${sizeLimit} bytes`, 552);
    }

    await command(`MAIL FROM:<${from}>`, [250], 'MAIL FROM');
    const accepted = [];
    const rejected = [];
    let firstRejection;
    for (const address of to) {
      send(`RCPT TO:<${address}>`);
      const reply = await readReply();
      if (reply.code === 250 || reply.code === 251) accepted.push(address);
      else {
        rejected.push({ address, code: reply.code, message: reply.text });
        firstRejection ??= reply;
      }
    }
    if (accepted.length === 0) throw fail(firstRejection, 'RCPT TO');

    await command('DATA', [354], 'DATA');
    socket.write(`${dotStuff(message)}.\r\n`);
    const final = await readReply();
    if (final.code !== 250) throw fail(final, 'message');
    return { accepted, rejected, response: `${final.code} ${final.text}` };
  } catch (err) {
    throw err instanceof MailError ? err : new MailError('network', err.message);
  } finally {
    if (!socket.destroyed) {
      socket.write('QUIT\r\n');
      socket.end();
      setTimeout(() => socket.destroy(), 200).unref();
    }
  }
}

export function createMailQueue({ send, maxAttempts = 5, backoffMs = (attempt) => 1000 * 2 ** (attempt - 1), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const counters = { sent: 0, partial: 0, failed: 0 };
  return {
    async deliver({ from, to, message }) {
      let todo = [...to];
      const delivered = [];
      const failed = [];
      let attempts = 0;
      while (todo.length && attempts < maxAttempts) {
        attempts++;
        let again = [];
        try {
          const result = await send({ from, to: todo, message });
          delivered.push(...result.accepted);
          for (const r of result.rejected) (r.code >= 400 && r.code < 500 ? again : failed).push(r);
        } catch (err) {
          const retryable = err instanceof MailError && err.retryable;
          if (retryable) again = todo.map((address) => ({ address, code: err.code, message: err.message }));
          else failed.push(...todo.map((address) => ({ address, code: err.code, message: err.message })));
        }
        todo = again.map((r) => r.address);
        if (todo.length && attempts >= maxAttempts) failed.push(...again);
        if (todo.length && attempts < maxAttempts) await sleep(backoffMs(attempts));
        if (attempts >= maxAttempts) todo = [];
      }
      const status = failed.length === 0 ? 'sent' : delivered.length === 0 ? 'failed' : 'partial';
      counters[status]++;
      return { status, attempts, delivered, failed };
    },
    stats: () => ({ ...counters }),
  };
}
