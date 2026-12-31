import { open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { dirname, basename, join } from 'node:path';

export async function readJson(path, fallback) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
  return JSON.parse(text);
}

export async function writeJsonAtomic(path, value) {
  const data = `${JSON.stringify(value, null, 2)}\n`;
  const tmp = join(dirname(path), `.${basename(path)}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    const fh = await open(tmp, 'w');
    try {
      await fh.writeFile(data);
      await fh.sync();
    } finally {
      await fh.close();
    }
    await rename(tmp, path);
  } catch (err) {
    await rm(tmp, { force: true });
    throw err;
  }
}

export async function withFileLock(lockPath, fn) {
  let handle;
  try {
    handle = await open(lockPath, 'wx');
  } catch (err) {
    if (err.code === 'EEXIST') {
      throw Object.assign(new Error(`locked: ${lockPath}`), { code: 'ELOCKED' });
    }
    throw err;
  }
  await handle.writeFile(String(process.pid));
  await handle.close();
  try {
    return await fn();
  } finally {
    await rm(lockPath, { force: true });
  }
}
