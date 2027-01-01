import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { loadProject } from '../../../../tools/project.mjs';
const { openStore } = await loadProject(import.meta.url);

async function tmp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'kv-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const text = async (store, key) => (await store.get(key))?.toString();

// independent record encoder for crafting files
function record(key, value) {
  const k = Buffer.from(key);
  const v = value === null ? Buffer.alloc(0) : Buffer.from(value);
  const body = Buffer.alloc(8 + k.length + v.length);
  body.writeUInt32BE(k.length, 0);
  body.writeInt32BE(value === null ? -1 : v.length, 4);
  k.copy(body, 8);
  v.copy(body, 8 + k.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([crc, body]);
}

test('set, get, overwrite, delete', async (t) => {
  const store = await openStore(await tmp(t));
  t.after(() => store.close());
  assert.equal(await store.get('a'), undefined);
  await store.set('a', '1');
  await store.set('b', Buffer.from([0, 255, 10, 13]));
  assert.equal(await text(store, 'a'), '1');
  assert.deepEqual([...(await store.get('b'))], [0, 255, 10, 13]);
  await store.set('a', 'two');
  assert.equal(await text(store, 'a'), 'two');
  assert.equal(await store.delete('a'), true);
  assert.equal(await store.delete('a'), false);
  assert.equal(await store.get('a'), undefined);
  assert.deepEqual(store.keys(), ['b']);
  assert.equal(store.size, 1);
  assert.equal(store.has('b'), true);
  assert.equal(store.has('a'), false);
});

test('empty values, unicode keys and values are distinct from missing keys', async (t) => {
  const store = await openStore(await tmp(t));
  t.after(() => store.close());
  await store.set('empty', '');
  await store.set('ключ-🔑', 'значение ✓');
  assert.equal((await store.get('empty')).length, 0);
  assert.equal(store.has('empty'), true);
  assert.equal(await text(store, 'ключ-🔑'), 'значение ✓');
});

test('data survives close and reopen, including deletes and overwrites', async (t) => {
  const dir = await tmp(t);
  const a = await openStore(dir);
  await a.set('x', '1');
  await a.set('y', '2');
  await a.set('x', '3');
  await a.delete('y');
  await a.set('z', 'big'.repeat(10_000));
  await a.close();
  const b = await openStore(dir);
  t.after(() => b.close());
  assert.deepEqual(b.keys(), ['x', 'z']);
  assert.equal(await text(b, 'x'), '3');
  assert.equal((await b.get('z')).length, 30_000);
  assert.deepEqual(b.recovery, { truncatedBytes: 0 });
});

test('on-disk format: big-endian header, crc32 over everything after the crc', async (t) => {
  const dir = await tmp(t);
  const store = await openStore(dir);
  await store.set('key', 'value');
  await store.delete('key');
  await store.close();
  const file = await readFile(join(dir, 'data.log'));
  const expected = Buffer.concat([record('key', 'value'), record('key', null)]);
  assert.ok(file.equals(expected), `expected ${expected.toString('hex')}\n     got ${file.toString('hex')}`);
});

test('opens a log written by another implementation', async (t) => {
  const dir = await tmp(t);
  await writeFile(join(dir, 'data.log'), Buffer.concat([record('a', '1'), record('b', 'two'), record('a', 'uno'), record('b', null)]));
  const store = await openStore(dir);
  t.after(() => store.close());
  assert.deepEqual(store.keys(), ['a']);
  assert.equal(await text(store, 'a'), 'uno');
});

test('recovery: a torn final record is truncated and earlier data survives', async (t) => {
  const dir = await tmp(t);
  const good = Buffer.concat([record('a', '1'), record('b', '2')]);
  const torn = record('c', 'three');
  for (const cut of [1, 5, 12, torn.length - 1]) {
    await writeFile(join(dir, 'data.log'), Buffer.concat([good, torn.subarray(0, cut)]));
    const store = await openStore(dir);
    assert.deepEqual(store.keys(), ['a', 'b'], `cut ${cut}`);
    assert.deepEqual(store.recovery, { truncatedBytes: cut });
    assert.equal((await stat(join(dir, 'data.log'))).size, good.length);
    await store.set('d', '4');
    await store.close();
    const again = await openStore(dir);
    assert.deepEqual(again.keys(), ['a', 'b', 'd'], `cut ${cut} after a new write`);
    assert.deepEqual(again.recovery, { truncatedBytes: 0 });
    await again.close();
  }
});

test('recovery: a corrupted record stops the scan; earlier records are kept', async (t) => {
  const dir = await tmp(t);
  const r1 = record('a', '1');
  const r2 = record('b', '2');
  const r3 = record('c', '3');
  const bad = Buffer.from(r2);
  bad[bad.length - 1] ^= 0xff; // flip a bit in the value
  await writeFile(join(dir, 'data.log'), Buffer.concat([r1, bad, r3]));
  const store = await openStore(dir);
  t.after(() => store.close());
  assert.deepEqual(store.keys(), ['a']);
  assert.equal(store.recovery.truncatedBytes, r2.length + r3.length);
});

test('recovery: garbage lengths do not cause huge allocations or crashes', async (t) => {
  const dir = await tmp(t);
  const junk = Buffer.alloc(40, 0xff);
  await writeFile(join(dir, 'data.log'), Buffer.concat([record('a', '1'), junk]));
  const store = await openStore(dir);
  t.after(() => store.close());
  assert.deepEqual(store.keys(), ['a']);
  assert.equal(store.recovery.truncatedBytes, 40);
});

test('parallel writes are serialized and all persisted', async (t) => {
  const dir = await tmp(t);
  const store = await openStore(dir);
  await Promise.all(Array.from({ length: 200 }, (_, i) => store.set(`k${i % 50}`, `v${i}`)));
  const expected = {};
  for (let i = 0; i < 200; i++) expected[`k${i % 50}`] = `v${i}`;
  for (const [k, v] of Object.entries(expected)) assert.equal(await text(store, k), v);
  await store.close();
  const reopened = await openStore(dir);
  t.after(() => reopened.close());
  assert.equal(reopened.size, 50);
  assert.equal(reopened.recovery.truncatedBytes, 0);
  for (const [k, v] of Object.entries(expected)) assert.equal(await text(reopened, k), v);
});

test('stats track live keys and garbage; compaction reclaims it', async (t) => {
  const dir = await tmp(t);
  const store = await openStore(dir);
  t.after(() => store.close());
  for (let i = 0; i < 20; i++) await store.set('hot', `value-${i}`.padEnd(100, 'x'));
  await store.set('cold', 'stays');
  await store.set('gone', 'x');
  await store.delete('gone');
  const before = store.stats();
  assert.equal(before.liveKeys, 2);
  assert.ok(before.garbageBytes > 0 && before.garbageBytes < before.fileBytes);
  const live = record('hot', 'value-19'.padEnd(100, 'x')).length + record('cold', 'stays').length;
  assert.equal(before.fileBytes - before.garbageBytes, live);

  await store.compact();
  const after = store.stats();
  assert.equal(after.garbageBytes, 0);
  assert.equal(after.fileBytes, live);
  assert.equal((await stat(join(dir, 'data.log'))).size, live);
  assert.equal(await text(store, 'hot'), 'value-19'.padEnd(100, 'x'));
  assert.equal(await text(store, 'cold'), 'stays');
  assert.equal(await store.get('gone'), undefined);
  assert.deepEqual((await readdir(dir)).sort(), ['data.log']);
});

test('the store keeps working after compaction and survives a reopen', async (t) => {
  const dir = await tmp(t);
  const store = await openStore(dir);
  await store.set('a', '1');
  await store.set('a', '2');
  await store.compact();
  await store.set('b', '3');
  await store.delete('a');
  await store.close();
  const reopened = await openStore(dir);
  t.after(() => reopened.close());
  assert.deepEqual(reopened.keys(), ['b']);
  assert.equal(await text(reopened, 'b'), '3');
});

test('compaction concurrent with writes loses nothing', async (t) => {
  const dir = await tmp(t);
  const store = await openStore(dir);
  t.after(() => store.close());
  const writes = [];
  for (let i = 0; i < 30; i++) {
    writes.push(store.set(`k${i}`, `v${i}`));
    if (i % 10 === 5) writes.push(store.compact());
  }
  await Promise.all(writes);
  for (let i = 0; i < 30; i++) assert.equal(await text(store, `k${i}`), `v${i}`);
});

test('a leftover data.log.compact from a crashed compaction is ignored and removed', async (t) => {
  const dir = await tmp(t);
  await writeFile(join(dir, 'data.log'), record('a', '1'));
  await writeFile(join(dir, 'data.log.compact'), record('zzz', 'half-written'));
  const store = await openStore(dir);
  t.after(() => store.close());
  assert.deepEqual(store.keys(), ['a']);
  assert.equal(existsSync(join(dir, 'data.log.compact')), false);
});

test('input validation and closed stores', async (t) => {
  const store = await openStore(await tmp(t));
  assert.throws(() => store.set('', 'x'), RangeError);
  assert.throws(() => store.set('k'.repeat(1025), 'x'), RangeError);
  assert.throws(() => store.set(5, 'x'), TypeError);
  assert.throws(() => store.set('k', 5), TypeError);
  assert.throws(() => store.set('k', Buffer.alloc(16 * 1024 * 1024 + 1)), RangeError);
  await store.set('k'.repeat(1024), 'ok');
  await store.close();
  await store.close();
  assert.throws(() => store.set('a', 'b'), /store is closed/);
  await assert.rejects(async () => store.get('a'), /store is closed/);
});

test('syncWrites mode behaves the same', async (t) => {
  const dir = await tmp(t);
  const store = await openStore(dir, { syncWrites: true });
  await store.set('a', '1');
  await store.close();
  const reopened = await openStore(dir);
  t.after(() => reopened.close());
  assert.equal(await text(reopened, 'a'), '1');
});

test('creates missing directories', async (t) => {
  const dir = join(await tmp(t), 'nested', 'deeper');
  const store = await openStore(dir);
  t.after(() => store.close());
  await store.set('a', '1');
  assert.ok(existsSync(join(dir, 'data.log')));
});
