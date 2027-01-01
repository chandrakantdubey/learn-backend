import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { load } from '../../../../tools/load.mjs';
const { MigrationError, migrate } = await load(import.meta.url);

const migrations = [
  { version: 1, name: 'create users', up: 'CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL)' },
  { version: 2, name: 'add name', up: "ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT ''" },
  { version: 3, name: 'index email', up: 'CREATE UNIQUE INDEX users_email ON users (email)' },
];
const version = (db) => db.prepare('PRAGMA user_version').get().user_version;
const columns = (db) => db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);

test('applies all migrations to an empty database', () => {
  const db = new DatabaseSync(':memory:');
  assert.deepEqual(migrate(db, migrations), [1, 2, 3]);
  assert.equal(version(db), 3);
  assert.deepEqual(columns(db), ['id', 'email', 'name']);
});

test('is idempotent', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db, migrations);
  assert.deepEqual(migrate(db, migrations), []);
  assert.equal(version(db), 3);
});

test('applies only pending migrations and keeps existing data', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db, migrations.slice(0, 1));
  db.exec("INSERT INTO users (email) VALUES ('a@x.co')");
  assert.deepEqual(migrate(db, migrations), [2, 3]);
  assert.deepEqual({ ...db.prepare('SELECT * FROM users').get() }, { id: 1, email: 'a@x.co', name: '' });
});

test('a failing migration rolls back only itself and reports which one', () => {
  const db = new DatabaseSync(':memory:');
  const bad = [
    migrations[0],
    { version: 2, name: 'half applied', up: 'ALTER TABLE users ADD COLUMN nick TEXT; INSERT INTO missing_table VALUES (1);' },
    migrations[2],
  ];
  assert.throws(() => migrate(db, bad), (e) => {
    assert.ok(e instanceof MigrationError);
    assert.equal(e.version, 2);
    assert.equal(e.migrationName, 'half applied');
    assert.match(String(e.cause.message), /missing_table/);
    return true;
  });
  assert.equal(version(db), 1);
  assert.deepEqual(columns(db), ['id', 'email'], 'partial DDL of the failed migration must be rolled back');
  assert.equal(db.isTransaction, false);
});

test('a fixed migration list resumes from the failure point', () => {
  const db = new DatabaseSync(':memory:');
  assert.throws(() => migrate(db, [migrations[0], { version: 2, name: 'bad', up: 'NOT SQL' }]), MigrationError);
  assert.deepEqual(migrate(db, migrations), [2, 3]);
});

test('invalid lists are rejected before anything runs', () => {
  const lists = [
    [{ version: 2, name: 'x', up: 'SELECT 1' }],
    [migrations[0], migrations[2]],
    [migrations[0], { ...migrations[0] }],
    [{ version: 1.5, name: 'x', up: 'SELECT 1' }],
  ];
  for (const list of lists) {
    const db = new DatabaseSync(':memory:');
    assert.throws(() => migrate(db, list), (e) => e.code === 'INVALID_MIGRATIONS');
    assert.equal(version(db), 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table'").get().n, 0);
  }
});

test('refuses a database newer than the code', () => {
  const db = new DatabaseSync(':memory:');
  migrate(db, migrations);
  assert.throws(() => migrate(db, migrations.slice(0, 2)), (e) => e.code === 'DATABASE_NEWER');
  assert.deepEqual(columns(db), ['id', 'email', 'name']);
});

test('an empty migration list is a no-op', () => {
  const db = new DatabaseSync(':memory:');
  assert.deepEqual(migrate(db, []), []);
});
