import dgram from 'node:dgram';
import { isIP } from 'node:net';

export class DnsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DnsError';
  }
}

export const TYPES = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28, ANY: 255 };
const TYPE_NAMES = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [v, k]));

function labelsOf(name) {
  const trimmed = name.endsWith('.') ? name.slice(0, -1) : name;
  return trimmed === '' ? [] : trimmed.split('.');
}

function checkLabels(labels) {
  let total = 1;
  for (const l of labels) {
    const len = Buffer.byteLength(l);
    if (len === 0) throw new DnsError('empty label');
    if (len > 63) throw new DnsError('label too long');
    total += len + 1;
  }
  if (total > 255) throw new DnsError('name too long');
}

export function encodeName(name) {
  const labels = labelsOf(name);
  checkLabels(labels);
  const parts = labels.flatMap((l) => [Buffer.from([Buffer.byteLength(l)]), Buffer.from(l)]);
  return Buffer.concat([...parts, Buffer.from([0])]);
}

export function decodeName(buf, offset) {
  const labels = [];
  let pos = offset;
  let next = -1;
  let jumps = 0;
  let total = 0;
  for (;;) {
    if (pos >= buf.length) throw new DnsError('name runs past end of message');
    const len = buf[pos];
    if (len === 0) {
      if (next === -1) next = pos + 1;
      break;
    }
    const kind = len & 0xc0;
    if (kind === 0xc0) {
      if (pos + 1 >= buf.length) throw new DnsError('truncated pointer');
      const target = ((len & 0x3f) << 8) | buf[pos + 1];
      if (next === -1) next = pos + 2;
      if (++jumps > 64 || target >= buf.length) throw new DnsError('bad compression pointer');
      pos = target;
      continue;
    }
    if (kind !== 0) throw new DnsError('reserved label type');
    if (pos + 1 + len > buf.length) throw new DnsError('label runs past end of message');
    total += len + 1;
    if (total > 255) throw new DnsError('name too long');
    labels.push(buf.toString('utf8', pos + 1, pos + 1 + len));
    pos += 1 + len;
  }
  return { name: labels.join('.'), next };
}

function expandIPv6(text) {
  if (isIP(text) !== 6) throw new DnsError(`invalid IPv6 address ${text}`);
  let [head, tail] = text.split('::');
  const toGroups = (s) => (s ? s.split(':') : []);
  let groups;
  if (tail === undefined) groups = toGroups(head);
  else {
    const h = toGroups(head);
    const t = toGroups(tail);
    groups = [...h, ...Array(8 - h.length - t.length).fill('0'), ...t];
  }
  return groups.map((g) => parseInt(g, 16));
}

export function parseMessage(buf) {
  if (buf.length < 12) throw new DnsError('message shorter than header');
  const flagBits = buf.readUInt16BE(2);
  const flags = {
    qr: (flagBits >> 15) & 1,
    opcode: (flagBits >> 11) & 0xf,
    aa: (flagBits >> 10) & 1,
    tc: (flagBits >> 9) & 1,
    rd: (flagBits >> 8) & 1,
    ra: (flagBits >> 7) & 1,
    rcode: flagBits & 0xf,
  };
  const counts = [4, 6, 8, 10].map((o) => buf.readUInt16BE(o));
  let pos = 12;
  const need = (n) => { if (pos + n > buf.length) throw new DnsError('message truncated'); };

  const questions = [];
  for (let i = 0; i < counts[0]; i++) {
    const { name, next } = decodeName(buf, pos);
    pos = next;
    need(4);
    questions.push({ name, type: buf.readUInt16BE(pos), class: buf.readUInt16BE(pos + 2) });
    pos += 4;
  }

  const readRecord = () => {
    const { name, next } = decodeName(buf, pos);
    pos = next;
    need(10);
    const type = buf.readUInt16BE(pos);
    const klass = buf.readUInt16BE(pos + 2);
    const ttl = buf.readUInt32BE(pos + 4);
    const rdlen = buf.readUInt16BE(pos + 8);
    pos += 10;
    need(rdlen);
    const end = pos + rdlen;
    let data;
    switch (type) {
      case TYPES.A:
        if (rdlen !== 4) throw new DnsError('bad A length');
        data = [...buf.subarray(pos, end)].join('.');
        break;
      case TYPES.AAAA: {
        if (rdlen !== 16) throw new DnsError('bad AAAA length');
        const g = [];
        for (let i = 0; i < 16; i += 2) g.push(buf.readUInt16BE(pos + i).toString(16));
        data = g.join(':');
        break;
      }
      case TYPES.CNAME:
      case TYPES.NS:
        data = decodeName(buf, pos).name;
        break;
      case TYPES.MX:
        if (rdlen < 3) throw new DnsError('bad MX length');
        data = { preference: buf.readUInt16BE(pos), exchange: decodeName(buf, pos + 2).name };
        break;
      case TYPES.TXT: {
        data = [];
        let p = pos;
        while (p < end) {
          const n = buf[p++];
          if (p + n > end) throw new DnsError('bad TXT string');
          data.push(buf.toString('utf8', p, p + n));
          p += n;
        }
        break;
      }
      default:
        data = Buffer.from(buf.subarray(pos, end));
    }
    pos = end;
    return { name, type, class: klass, ttl, data };
  };

  const answers = [];
  for (let i = 0; i < counts[1]; i++) answers.push(readRecord());
  for (let i = 0; i < counts[2] + counts[3]; i++) readRecord();
  return { id: buf.readUInt16BE(0), flags, questions, answers };
}

export function buildMessage({ id, flags = {}, questions = [], answers = [] }) {
  const out = [];
  const names = new Map(); // lowercase suffix -> offset
  const u8 = (n) => out.push(n & 0xff);
  const u16 = (n) => { u8(n >> 8); u8(n); };
  const u32 = (n) => { u16(Math.floor(n / 65536)); u16(n % 65536); };

  const writeName = (name) => {
    const labels = labelsOf(name);
    checkLabels(labels);
    for (let i = 0; i < labels.length; i++) {
      const suffix = labels.slice(i).join('.').toLowerCase();
      if (names.has(suffix)) {
        u16(0xc000 | names.get(suffix));
        return;
      }
      if (out.length < 0x4000) names.set(suffix, out.length);
      const bytes = Buffer.from(labels[i]);
      u8(bytes.length);
      out.push(...bytes);
    }
    u8(0);
  };

  const { qr = 0, opcode = 0, aa = 0, tc = 0, rd = 0, ra = 0, rcode = 0 } = flags;
  u16(id);
  u16((qr << 15) | (opcode << 11) | (aa << 10) | (tc << 9) | (rd << 8) | (ra << 7) | rcode);
  u16(questions.length);
  u16(answers.length);
  u16(0);
  u16(0);

  for (const q of questions) {
    writeName(q.name);
    u16(q.type);
    u16(q.class ?? 1);
  }

  for (const a of answers) {
    writeName(a.name);
    u16(a.type);
    u16(a.class ?? 1);
    u32(a.ttl ?? 0);
    const lenAt = out.length;
    u16(0);
    switch (a.type) {
      case TYPES.A: {
        const parts = a.data.split('.').map(Number);
        if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) throw new DnsError(`invalid IPv4 address ${a.data}`);
        parts.forEach(u8);
        break;
      }
      case TYPES.AAAA:
        expandIPv6(a.data).forEach(u16);
        break;
      case TYPES.CNAME:
      case TYPES.NS:
        writeName(a.data);
        break;
      case TYPES.MX:
        u16(a.data.preference);
        writeName(a.data.exchange);
        break;
      case TYPES.TXT:
        for (const s of a.data) {
          const bytes = Buffer.from(s);
          if (bytes.length > 255) throw new DnsError('TXT string too long');
          u8(bytes.length);
          out.push(...bytes);
        }
        break;
      default:
        out.push(...a.data);
    }
    const rdlen = out.length - lenAt - 2;
    out[lenAt] = rdlen >> 8;
    out[lenAt + 1] = rdlen & 0xff;
  }
  return Buffer.from(out);
}

export function createDnsServer({ zone }) {
  const byName = new Map();
  for (const r of zone) {
    const key = r.name.replace(/\.$/, '').toLowerCase();
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(r);
  }

  function resolve(name, type) {
    const answers = [];
    let current = name.replace(/\.$/, '');
    let exists = false;
    for (let hop = 0; hop < 9; hop++) {
      const records = byName.get(current.toLowerCase());
      if (!records) break;
      exists = true;
      const label = hop === 0 ? name : current;
      const direct = records.filter((r) => type === TYPES.ANY || TYPES[r.type] === type);
      if (direct.length) {
        answers.push(...direct.map((r) => ({ name: label, type: TYPES[r.type], class: 1, ttl: r.ttl, data: r.data })));
        break;
      }
      const cname = records.find((r) => r.type === 'CNAME');
      if (!cname || type === TYPES.CNAME) break;
      answers.push({ name: label, type: TYPES.CNAME, class: 1, ttl: cname.ttl, data: cname.data });
      current = cname.data.replace(/\.$/, '');
    }
    return { exists, answers };
  }

  const socket = dgram.createSocket('udp4');
  socket.on('message', (msg, rinfo) => {
    let query;
    try {
      query = parseMessage(msg);
    } catch {
      if (msg.length < 2) return;
      const reply = buildMessage({ id: msg.readUInt16BE(0), flags: { qr: 1, rcode: 1 } });
      socket.send(reply, rinfo.port, rinfo.address);
      return;
    }
    if (query.flags.qr) return;
    const base = { id: query.id, flags: { qr: 1, opcode: query.flags.opcode, aa: 1, rd: query.flags.rd, ra: 0, rcode: 0 }, questions: query.questions };
    let response;
    if (query.questions.length !== 1) response = { ...base, flags: { ...base.flags, aa: 0, rcode: 1 }, questions: [] };
    else if (query.flags.opcode !== 0) response = { ...base, flags: { ...base.flags, aa: 0, rcode: 4 }, questions: [] };
    else if (query.questions[0].class !== 1) response = { ...base, flags: { ...base.flags, aa: 0, rcode: 5 } };
    else {
      const q = query.questions[0];
      const { exists, answers } = resolve(q.name, q.type);
      response = { ...base, flags: { ...base.flags, rcode: exists ? 0 : 3 }, answers };
    }
    let bytes = buildMessage(response);
    if (bytes.length > 512) bytes = buildMessage({ ...response, flags: { ...response.flags, tc: 1 }, answers: [] });
    socket.send(bytes, rinfo.port, rinfo.address);
  });
  return socket;
}
