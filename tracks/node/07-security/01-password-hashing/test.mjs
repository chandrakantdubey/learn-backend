import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { load } from '../../../../tools/load.mjs';
const { hashPassword, verifyPassword, needsRehash } = await load(import.meta.url);

const FAST = { N: 1024, r: 8, p: 1 };

test('format: scrypt$N$r$p$salt$hash with a 16-byte salt and 32-byte key', async () => {
  const h = await hashPassword('correct horse', FAST);
  const parts = h.split('$');
  assert.deepEqual(parts.slice(0, 4), ['scrypt', '1024', '8', '1']);
  assert.equal(Buffer.from(parts[4], 'base64').length, 16);
  assert.equal(Buffer.from(parts[5], 'base64').length, 32);
});

test('the hash really is scrypt of password and salt', async () => {
  const h = await hashPassword('correct horse', FAST);
  const [, N, r, p, salt, hash] = h.split('$');
  const expected = scryptSync('correct horse', Buffer.from(salt, 'base64'), 32, { N: +N, r: +r, p: +p });
  assert.equal(expected.toString('base64'), hash);
});

test('same password hashes differently each time (random salt)', async () => {
  const [a, b] = await Promise.all([hashPassword('same', FAST), hashPassword('same', FAST)]);
  assert.notEqual(a, b);
});

test('verifyPassword accepts the right password and rejects others', async () => {
  const h = await hashPassword('s3cret!', FAST);
  assert.equal(await verifyPassword('s3cret!', h), true);
  assert.equal(await verifyPassword('s3cret', h), false);
  assert.equal(await verifyPassword('S3CRET!', h), false);
  assert.equal(await verifyPassword('', h), false);
});

test('verification uses the parameters stored in the hash, not the defaults', async () => {
  const weak = await hashPassword('pw', { N: 512, r: 8, p: 1 });
  const strong = await hashPassword('pw', { N: 2048, r: 8, p: 1 });
  assert.equal(await verifyPassword('pw', weak), true);
  assert.equal(await verifyPassword('pw', strong), true);
});

test('malformed stored values return false, never throw', async () => {
  for (const bad of ['', 'plaintext', 'scrypt$x$8$1$AAAA$BBBB', 'scrypt$1024$8$1$AAAA', 'bcrypt$1024$8$1$AAAA$BBBB', 'scrypt$1000$8$1$AAAA$BBBB', 'scrypt$1024$8$1$$', null, undefined, 42]) {
    assert.equal(await verifyPassword('pw', bad), false, String(bad));
  }
});

test('input bounds', async () => {
  await assert.rejects(hashPassword('', FAST), RangeError);
  await assert.rejects(hashPassword(123, FAST), RangeError);
  await assert.rejects(hashPassword('x'.repeat(1025), FAST), RangeError);
  await hashPassword('x'.repeat(1024), FAST);
  const h = await hashPassword('pw', FAST);
  assert.equal(await verifyPassword('x'.repeat(100_000), h), false);
  assert.equal(await verifyPassword(null, h), false);
});

test('hashing does not block the event loop', async () => {
  let ticks = 0;
  const timer = setInterval(() => ticks++, 1);
  try {
    await hashPassword('pw', { N: 1 << 15, r: 8, p: 1 });
  } finally {
    clearInterval(timer);
  }
  assert.ok(ticks >= 3, `event loop starved (ticks=${ticks}); use the async scrypt`);
});

test('needsRehash compares stored parameters with the target', async () => {
  const h = await hashPassword('pw', FAST);
  assert.equal(needsRehash(h, FAST), false);
  assert.equal(needsRehash(h, { N: 2048, r: 8, p: 1 }), true);
  assert.equal(needsRehash(h), true);
  assert.equal(needsRehash('garbage', FAST), true);
});
