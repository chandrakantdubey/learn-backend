import { crc32 } from 'node:zlib';

export const MAX_KEY_BYTES = 1024;
export const MAX_VALUE_BYTES = 16 * 1024 * 1024;

export async function openStore(dir, { syncWrites = false } = {}) {
  throw new Error('TODO: openStore');
}
