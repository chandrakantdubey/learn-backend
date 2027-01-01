import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { load } from '../../../../tools/load.mjs';
const { EmailTakenError, createUserRepo } = await load(import.meta.url);

function repo() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL)');
  return { db, users: createUserRepo(db) };
}

test('create then find by id and email (case-insensitive)', () => {
  const { users } = repo();
  const ann = users.create({ email: 'Ann@Example.com', name: 'Ann' });
  assert.deepEqual(ann, { id: 1, email: 'Ann@Example.com', name: 'Ann' });
  assert.deepEqual(users.findById(1), ann);
  assert.deepEqual(users.findByEmail('ann@example.com'), ann);
  assert.equal(users.findByEmail('nobody@example.com'), undefined);
  assert.equal(users.findById(42), undefined);
});

test('duplicate emails become EmailTakenError; other errors propagate', () => {
  const { users } = repo();
  users.create({ email: 'a@x.co', name: 'A' });
  assert.throws(() => users.create({ email: 'A@X.CO', name: 'Again' }), (e) => e instanceof EmailTakenError && e.code === 'EMAIL_TAKEN');
  assert.throws(() => users.create({ email: 'b@x.co', name: null }), (e) => !(e instanceof EmailTakenError) && /NOT NULL/.test(e.message));
});

test('injection attempts are stored and matched as plain text', () => {
  const { db, users } = repo();
  const evil = "x'); DROP TABLE users; --";
  users.create({ email: evil, name: "Robert'); DROP TABLE users;--" });
  users.create({ email: 'ok@x.co', name: 'Ok' });
  assert.equal(users.findByEmail(evil).email, evil);
  assert.equal(users.findByEmail("x' OR '1'='1"), undefined);
  assert.deepEqual(users.search("' OR '1'='1"), []);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2);
});

test('search is a literal, case-insensitive substring match on name or email', () => {
  const { users } = repo();
  users.create({ email: 'a@x.co', name: '100% Cotton' });
  users.create({ email: 'b@x.co', name: '1000 Pins' });
  users.create({ email: 'under_score@x.co', name: 'Under Score' });
  users.create({ email: 'c@x.co', name: 'Back\\slash' });
  assert.deepEqual(users.search('100%').map((u) => u.id), [1]);
  assert.deepEqual(users.search('_').map((u) => u.id), [3]);
  assert.deepEqual(users.search('\\').map((u) => u.id), [4]);
  assert.deepEqual(users.search('PINS').map((u) => u.id), [2]);
  assert.deepEqual(users.search('B@X').map((u) => u.id), [2]);
});

test('limits are clamped and list pages in id order', () => {
  const { users } = repo();
  for (let i = 1; i <= 120; i++) users.create({ email: `u${i}@x.co`, name: `User ${i}` });
  assert.equal(users.list().length, 20);
  assert.equal(users.list({ limit: 1000 }).length, 100);
  assert.equal(users.list({ limit: 0 }).length, 1);
  assert.deepEqual(users.list({ limit: 3, offset: 10 }).map((u) => u.id), [11, 12, 13]);
  assert.equal(users.list({ offset: -5 })[0].id, 1);
  assert.equal(users.search('User', { limit: 500 }).length, 100);
});

test('rows are plain objects', () => {
  const { users } = repo();
  users.create({ email: 'a@x.co', name: 'A' });
  assert.equal(Object.getPrototypeOf(users.findById(1)), Object.prototype);
  assert.equal(Object.getPrototypeOf(users.list()[0]), Object.prototype);
});

test('remove reports whether a row was deleted', () => {
  const { users } = repo();
  users.create({ email: 'a@x.co', name: 'A' });
  assert.equal(users.remove(1), true);
  assert.equal(users.remove(1), false);
  assert.equal(users.findById(1), undefined);
});
