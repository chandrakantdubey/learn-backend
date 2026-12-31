import { mkdir, open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';

export const MAX_KEY_BYTES = 1024;
export const MAX_VALUE_BYTES = 16 * 1024 * 1024;
const HEADER = 12;

function encodeRecord(key, value) {
  const k = Buffer.from(key);
  const v = value === null ? Buffer.alloc(0) : Buffer.isBuffer(value) ? value : Buffer.from(value);
  const buf = Buffer.alloc(HEADER + k.length + v.length);
  buf.writeUInt32BE(k.length, 4);
  buf.writeInt32BE(value === null ? -1 : v.length, 8);
  k.copy(buf, HEADER);
  v.copy(buf, HEADER + k.length);
  buf.writeUInt32BE(crc32(buf.subarray(4)), 0);
  return { buf, keyLength: k.length, valueLength: v.length };
}

async function scan(handle, fileSize) {
  const index = new Map();
  let offset = 0;
  let garbage = 0;
  const header = Buffer.alloc(HEADER);
  while (offset + HEADER <= fileSize) {
    const { bytesRead } = await handle.read(header, 0, HEADER, offset);
    if (bytesRead < HEADER) break;
    const keyLen = header.readUInt32BE(4);
    const valLen = header.readInt32BE(8);
    if (keyLen === 0 || keyLen > MAX_KEY_BYTES || valLen < -1 || valLen > MAX_VALUE_BYTES) break;
    const bodyLen = keyLen + Math.max(valLen, 0);
    const total = HEADER + bodyLen;
    if (offset + total > fileSize) break;
    const body = Buffer.alloc(bodyLen);
    await handle.read(body, 0, bodyLen, offset + HEADER);
    const check = crc32(Buffer.concat([header.subarray(4), body]));
    if (check !== header.readUInt32BE(0)) break;
    const key = body.toString('utf8', 0, keyLen);
    const previous = index.get(key);
    if (previous) garbage += previous.recordLength;
    if (valLen === -1) {
      index.delete(key);
      garbage += total;
    } else {
      index.set(key, { valueOffset: offset + HEADER + keyLen, valueLength: valLen, recordLength: total });
    }
    offset += total;
  }
  return { index, validEnd: offset, garbage };
}

export async function openStore(dir, { syncWrites = false } = {}) {
  await mkdir(dir, { recursive: true });
  const path = join(dir, 'data.log');
  await rm(`${path}.compact`, { force: true });
  let handle = await open(path, 'a+');
  await handle.close();
  handle = await open(path, 'r+');

  const { size } = await handle.stat();
  let { index, validEnd, garbage } = await scan(handle, size);
  const recovery = { truncatedBytes: size - validEnd };
  if (size !== validEnd) await handle.truncate(validEnd);
  let fileSize = validEnd;
  let closed = false;
  let queue = Promise.resolve();

  const enqueue = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const alive = () => { if (closed) throw new Error('store is closed'); };

  function validateKey(key) {
    if (typeof key !== 'string') throw new TypeError('key must be a string');
    const n = Buffer.byteLength(key);
    if (n === 0 || n > MAX_KEY_BYTES) throw new RangeError(`key must be 1-${MAX_KEY_BYTES} bytes`);
  }

  async function append(key, value) {
    const { buf, keyLength } = encodeRecord(key, value);
    await handle.write(buf, 0, buf.length, fileSize);
    if (syncWrites) await handle.sync();
    const at = fileSize;
    fileSize += buf.length;
    return { at, length: buf.length, keyLength };
  }

  const store = {
    recovery,
    set(key, value) {
      alive();
      validateKey(key);
      if (typeof value !== 'string' && !Buffer.isBuffer(value)) throw new TypeError('value must be a string or Buffer');
      if (Buffer.byteLength(value) > MAX_VALUE_BYTES) throw new RangeError('value too large');
      return enqueue(async () => {
        alive();
        const { at, length, keyLength } = await append(key, value);
        const previous = index.get(key);
        if (previous) garbage += previous.recordLength;
        index.set(key, { valueOffset: at + HEADER + keyLength, valueLength: Buffer.byteLength(value), recordLength: length });
      });
    },
    async get(key) {
      alive();
      await queue; // read-your-writes
      const entry = index.get(key);
      if (!entry) return undefined;
      const buf = Buffer.alloc(entry.valueLength);
      if (entry.valueLength) await handle.read(buf, 0, entry.valueLength, entry.valueOffset);
      return buf;
    },
    delete(key) {
      alive();
      validateKey(key);
      return enqueue(async () => {
        alive();
        const previous = index.get(key);
        if (!previous) return false;
        const { length } = await append(key, null);
        garbage += previous.recordLength + length;
        index.delete(key);
        return true;
      });
    },
    has: (key) => index.has(key),
    keys: () => [...index.keys()].sort(),
    get size() { return index.size; },
    stats: () => ({ liveKeys: index.size, fileBytes: fileSize, garbageBytes: garbage }),
    compact() {
      alive();
      return enqueue(async () => {
        alive();
        const tmpPath = `${path}.compact`;
        const out = await open(tmpPath, 'w');
        const newIndex = new Map();
        let pos = 0;
        for (const [key, entry] of index) {
          const value = Buffer.alloc(entry.valueLength);
          if (entry.valueLength) await handle.read(value, 0, entry.valueLength, entry.valueOffset);
          const { buf, keyLength } = encodeRecord(key, value);
          await out.write(buf, 0, buf.length, pos);
          newIndex.set(key, { valueOffset: pos + HEADER + keyLength, valueLength: entry.valueLength, recordLength: buf.length });
          pos += buf.length;
        }
        await out.sync();
        await out.close();
        await handle.close();
        await rename(tmpPath, path);
        handle = await open(path, 'r+');
        index = newIndex;
        fileSize = pos;
        garbage = 0;
      });
    },
    async close() {
      if (closed) return;
      await queue;
      closed = true;
      await handle.close();
    },
  };
  return store;
}
