import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { load } from '../../../../tools/load.mjs';
const { readJson, writeJsonAtomic, withFileLock } = await load(import.meta.url);

async function sandbox(t) {
  const dir = await mkdtemp(join(tmpdir(), 'lb-files-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('readJson returns fallback only for a missing file', async (t) => {
  const dir = await sandbox(t);
  assert.deepEqual(await readJson(join(dir, 'nope.json'), { items: [] }), { items: [] });
  await writeFile(join(dir, 'bad.json'), '{oops');
  await assert.rejects(readJson(join(dir, 'bad.json'), null), SyntaxError);
  await assert.rejects(readJson(dir, null), (e) => e.code === 'EISDIR');
});

test('writeJsonAtomic writes formatted JSON and leaves no temp files', async (t) => {
  const dir = await sandbox(t);
  const file = join(dir, 'data.json');
  await writeJsonAtomic(file, { a: 1 });
  assert.equal(await readFile(file, 'utf8'), '{\n  "a": 1\n}\n');
  await writeJsonAtomic(file, { a: 2 });
  assert.deepEqual(await readJson(file), { a: 2 });
  assert.deepEqual(await readdir(dir), ['data.json']);
});

test('a failed write leaves the original intact and cleans up', async (t) => {
  const dir = await sandbox(t);
  const file = join(dir, 'data.json');
  await writeJsonAtomic(file, { keep: true });
  const circular = {};
  circular.self = circular;
  await assert.rejects(writeJsonAtomic(file, circular), TypeError);
  assert.deepEqual(await readJson(file), { keep: true });
  assert.deepEqual(await readdir(dir), ['data.json']);
});

test('write to a missing directory rejects with ENOENT', async (t) => {
  const dir = await sandbox(t);
  await assert.rejects(writeJsonAtomic(join(dir, 'missing', 'x.json'), {}), (e) => e.code === 'ENOENT');
});

test('concurrent writers never produce a torn file', async (t) => {
  const dir = await sandbox(t);
  const file = join(dir, 'data.json');
  const big = (n) => ({ n, pad: 'x'.repeat(200_000) });
  await Promise.all(Array.from({ length: 8 }, (_, i) => writeJsonAtomic(file, big(i))));
  const final = await readJson(file);
  assert.equal(final.pad.length, 200_000);
});

test('withFileLock excludes a second holder and releases afterwards', async (t) => {
  const dir = await sandbox(t);
  const lock = join(dir, 'job.lock');
  let inner;
  const result = await withFileLock(lock, async () => {
    inner = await withFileLock(lock, async () => 'never').catch((e) => e);
    return 'outer';
  });
  assert.equal(result, 'outer');
  assert.equal(inner.code, 'ELOCKED');
  assert.deepEqual(await readdir(dir), []);
});

test('withFileLock releases the lock when fn throws', async (t) => {
  const dir = await sandbox(t);
  const lock = join(dir, 'job.lock');
  await assert.rejects(withFileLock(lock, async () => { throw new Error('boom'); }), /boom/);
  assert.equal(await withFileLock(lock, async () => 'again'), 'again');
});
