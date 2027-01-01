import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import zlib from 'node:zlib';

const TYPES = {
  png: { ext: 'png', mime: 'image/png' },
  jpeg: { ext: 'jpg', mime: 'image/jpeg' },
  pdf: { ext: 'pdf', mime: 'application/pdf' },
  zip: { ext: 'zip', mime: 'application/zip' },
};
const MIME_ALIASES = { 'application/x-zip-compressed': 'application/zip' };

function uploadError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

// The storage name is random and its extension comes from the detected type.
// Nothing from the client reaches the file system.
export function storageName(kind, random) {
  if (!Object.hasOwn(TYPES, kind)) throw new Error(`unknown kind: ${kind}`);
  if (!(random instanceof Uint8Array) || random.length !== 16) throw new Error('random must be 16 bytes');
  return `${Buffer.from(random).toString('hex')}.${TYPES[kind].ext}`;
}

// Characters removed outright: C0/C1 controls and invisible or bidi formatting.
const REMOVED = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu;

export function sanitizeDisplayName(name) {
  let s = String(name).split(/[/\\]/).pop();
  s = s.replace(/[ \t\r\n]+/g, ' ').replace(REMOVED, '');
  s = s.replace(/[<>:"|?*]/g, '_');
  const trim = (v) => v.replace(/^[ .]+|[ .]+$/g, '');
  s = trim(s);
  s = trim(Array.from(s).slice(0, 100).join(''));
  return s === '' ? 'upload' : s;
}

function startsWith(data, bytes) {
  if (!(data instanceof Uint8Array) || data.length < bytes.length) return false;
  return bytes.every((b, i) => data[i] === b);
}

export function detectType(data) {
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(data, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(data, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf';
  if (startsWith(data, [0x50, 0x4b, 0x03, 0x04]) || startsWith(data, [0x50, 0x4b, 0x05, 0x06])) return 'zip';
  return null;
}

export function validateUpload(declaredType, data) {
  const kind = detectType(data);
  if (kind === null) throw uploadError('EUPLOAD_UNSUPPORTED', 'content is not a supported type');
  let declared = String(declaredType ?? '').split(';')[0].trim().toLowerCase();
  declared = MIME_ALIASES[declared] ?? declared;
  if (declared !== TYPES[kind].mime) {
    throw uploadError('EUPLOAD_MISMATCH', `declared ${declared || '(none)'} but content is ${TYPES[kind].mime}`);
  }
  return kind;
}

// Stops pulling from `source` as soon as the limit is crossed.
export async function readLimited(source, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of source) {
    total += chunk.length;
    if (total > maxBytes) throw uploadError('EUPLOAD_TOO_LARGE', `upload exceeds ${maxBytes} bytes`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function zipError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

// Returns the normalized relative path. A trailing "/" (directory) is kept.
export function safeEntryName(name) {
  const bad = (why) => zipError('EZIP_PATH', `unsafe entry name ${JSON.stringify(name)}: ${why}`);
  if (typeof name !== 'string' || name === '') throw bad('empty');
  if (name.includes('\0')) throw bad('NUL byte');
  const unified = name.replaceAll('\\', '/');
  if (unified.startsWith('/')) throw bad('absolute path');
  if (/^[A-Za-z]:/.test(unified)) throw bad('drive letter');
  const parts = [];
  for (const part of unified.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) throw bad('escapes the destination');
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  if (parts.length === 0) throw bad('no file name');
  return parts.join('/') + (unified.endsWith('/') ? '/' : '');
}

const S_IFMT = 0o170000;
const S_IFLNK = 0o120000;

export async function extractZip(zipData, destDir, limits = {}) {
  const { maxEntries = 100, maxTotalBytes = 10 * 1024 * 1024, maxRatio = 100 } = limits;
  const entries = readZip(zipData);
  if (entries.length > maxEntries) throw zipError('EZIP_ENTRIES', `more than ${maxEntries} entries`);

  // Validate every header before reading or writing anything.
  const plan = [];
  const seen = new Set();
  let total = 0;
  for (const entry of entries) {
    const name = safeEntryName(entry.name);
    if ((entry.mode & S_IFMT) === S_IFLNK) throw zipError('EZIP_SYMLINK', `symlink entry ${entry.name}`);
    const key = name.replace(/\/$/, '');
    if (seen.has(key)) throw zipError('EZIP_DUPLICATE', `duplicate entry ${key}`);
    seen.add(key);
    if (entry.size > 0 && (entry.compressedSize === 0 || entry.size / entry.compressedSize > maxRatio)) {
      throw zipError('EZIP_RATIO', `entry ${key} has a compression ratio above ${maxRatio}`);
    }
    total += entry.size;
    if (total > maxTotalBytes) throw zipError('EZIP_SIZE', `archive expands beyond ${maxTotalBytes} bytes`);
    plan.push({ entry, key, isDir: name.endsWith('/') });
  }

  // Inflate everything into memory (bounded by maxTotalBytes) before writing.
  const root = resolve(destDir);
  const loaded = plan.map((p) => ({ ...p, data: p.isDir ? null : p.entry.read() }));

  await mkdir(root, { recursive: true });
  const written = [];
  for (const { key, isDir, data } of loaded) {
    const target = resolve(root, key);
    if (!target.startsWith(root + sep)) throw zipError('EZIP_PATH', `entry ${key} escapes the destination`);
    if (isDir) {
      await mkdir(target, { recursive: true });
    } else {
      await mkdir(join(target, '..'), { recursive: true });
      await writeFile(target, data, { flag: 'wx' });
      written.push(key);
    }
  }
  return written;
}

// ---------------------------------------------------------------------------
// Provided: a minimal ZIP reader (central directory, stored and deflate).
// Node.js has no ZIP reader in its standard library. You do not need to change
// this part. It reports what the archive *claims*; the safety checks are yours.
//
// readZip(buffer) returns entries of this shape:
//   { name, size, compressedSize, method, mode, read() }
// `size` and `compressedSize` come from the archive headers, so an attacker
// chooses them. `mode` is the Unix mode from the external attributes (0 when
// the archive was not made on Unix). `read()` inflates the entry and throws
// EZIP_FORMAT unless the result is exactly `size` bytes, so it never produces
// more than `size` bytes.
// ---------------------------------------------------------------------------

function formatError(message) {
  const err = new Error(message);
  err.code = 'EZIP_FORMAT';
  return err;
}

export function readZip(buf) {
  const need = (ok, message) => {
    if (!ok) throw formatError(message);
  };
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  need(eocd >= 0, 'end of central directory not found');
  const count = buf.readUInt16LE(eocd + 10);
  let pos = buf.readUInt32LE(eocd + 16);
  need(count !== 0xffff && pos !== 0xffffffff, 'ZIP64 is not supported');

  const entries = [];
  for (let n = 0; n < count; n++) {
    need(pos + 46 <= buf.length && buf.readUInt32LE(pos) === 0x02014b50, 'bad central directory');
    const madeBy = buf.readUInt16LE(pos + 4);
    const flags = buf.readUInt16LE(pos + 8);
    const method = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const size = buf.readUInt32LE(pos + 24);
    const nameLength = buf.readUInt16LE(pos + 28);
    const extraLength = buf.readUInt16LE(pos + 30);
    const commentLength = buf.readUInt16LE(pos + 32);
    const externalAttrs = buf.readUInt32LE(pos + 38);
    const localOffset = buf.readUInt32LE(pos + 42);
    need(pos + 46 + nameLength <= buf.length, 'truncated central directory');
    need((flags & 1) === 0, 'encrypted entries are not supported');
    need(method === 0 || method === 8, `unsupported compression method ${method}`);
    const name = buf.toString('utf8', pos + 46, pos + 46 + nameLength);
    const mode = madeBy >> 8 === 3 ? externalAttrs >>> 16 : 0;
    entries.push({
      name,
      size,
      compressedSize,
      method,
      mode,
      read() {
        need(localOffset + 30 <= buf.length && buf.readUInt32LE(localOffset) === 0x04034b50, 'bad local header');
        const start = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
        need(start + compressedSize <= buf.length, 'truncated entry data');
        const raw = buf.subarray(start, start + compressedSize);
        let out;
        if (method === 0) {
          out = raw;
        } else {
          try {
            out = zlib.inflateRawSync(raw, { maxOutputLength: Math.max(size, 1) });
          } catch {
            throw formatError(`entry ${name} does not inflate to its declared size`);
          }
        }
        need(out.length === size, `entry ${name} does not match its declared size`);
        return Buffer.from(out);
      },
    });
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}
// ---------------------------------------------------------------------------
