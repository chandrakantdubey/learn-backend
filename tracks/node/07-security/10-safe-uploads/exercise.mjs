import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import zlib from 'node:zlib';

// Your task: the functions below. The ZIP reader (`readZip`) at the end of the
// file is provided.

export function storageName(kind, random) {
  throw new Error('TODO: implement storageName');
}

export function sanitizeDisplayName(name) {
  throw new Error('TODO: implement sanitizeDisplayName');
}

export function detectType(data) {
  throw new Error('TODO: implement detectType');
}

export function validateUpload(declaredType, data) {
  throw new Error('TODO: implement validateUpload');
}

export async function readLimited(source, maxBytes) {
  throw new Error('TODO: implement readLimited');
}

export function safeEntryName(name) {
  throw new Error('TODO: implement safeEntryName');
}

export async function extractZip(zipData, destDir, limits = {}) {
  // Use readZip(zipData) to list the entries, check them, then write the files.
  throw new Error('TODO: implement extractZip');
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
