import { Readable, Transform } from 'node:stream';

export async function* lines(readable) {
  const decoder = new TextDecoder('utf-8');
  let pending = '';
  for await (const chunk of readable) {
    pending += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = pending.indexOf('\n')) !== -1) {
      let line = pending.slice(0, idx);
      if (line.endsWith('\r')) line = line.slice(0, -1);
      pending = pending.slice(idx + 1);
      yield line;
    }
  }
  pending += decoder.decode();
  if (pending.length) yield pending.endsWith('\r') ? pending.slice(0, -1) : pending;
}

export function countBytes() {
  const t = new Transform({
    transform(chunk, enc, cb) {
      t.bytes += Buffer.byteLength(chunk, enc === 'buffer' ? undefined : enc);
      cb(null, chunk);
    },
  });
  t.bytes = 0;
  return t;
}

export function toUpperCase(readable) {
  return Readable.from((async function* () {
    const decoder = new TextDecoder('utf-8');
    for await (const chunk of readable) {
      const text = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
      if (text) yield text.toUpperCase();
    }
    const rest = decoder.decode();
    if (rest) yield rest.toUpperCase();
  })());
}

export async function collect(readable, maxBytes) {
  const parts = [];
  let total = 0;
  for await (const chunk of readable) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      readable.destroy();
      throw Object.assign(new Error(`stream exceeded ${maxBytes} bytes`), { code: 'ETOOBIG' });
    }
    parts.push(buf);
  }
  return Buffer.concat(parts);
}
