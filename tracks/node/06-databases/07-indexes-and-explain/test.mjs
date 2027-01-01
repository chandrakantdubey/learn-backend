import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { load } from '../../../../tools/load.mjs';
const { indexes } = await load(import.meta.url);

function build(withIndexes) {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE events (id INTEGER PRIMARY KEY, user_id INTEGER, type TEXT, actor_email TEXT, created_at TEXT)');
  const ins = db.prepare('INSERT INTO events (user_id, type, actor_email, created_at) VALUES (?, ?, ?, ?)');
  db.exec('BEGIN');
  for (let i = 0; i < 20_000; i++) {
    ins.run(i % 500, ['login', 'view', 'buy'][i % 3], `User${i % 700}@Example.com`, new Date(1_700_000_000_000 + i * 1000).toISOString());
  }
  db.exec('COMMIT');
  if (withIndexes) db.exec(indexes);
  db.exec('ANALYZE');
  return db;
}

const plan = (db, sql, ...params) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params).map((r) => r.detail).join(' | ');

test('user_id lookups use an index', () => {
  const p = plan(build(true), 'SELECT * FROM events WHERE user_id = ?', 7);
  assert.match(p, /SEARCH events USING (COVERING )?INDEX/, p);
});

test('per-user, per-type feed is served in order without a sort', () => {
  const p = plan(build(true), 'SELECT id FROM events WHERE user_id = ? AND type = ? ORDER BY created_at DESC LIMIT 10', 7, 'buy');
  assert.match(p, /SEARCH events USING (COVERING )?INDEX/, p);
  assert.doesNotMatch(p, /TEMP B-TREE/, `sorting step remains: ${p}`);
});

test('case-insensitive email lookup uses an expression index', () => {
  const p = plan(build(true), 'SELECT id FROM events WHERE lower(actor_email) = ?', 'user5@example.com');
  assert.match(p, /SEARCH events USING (COVERING )?INDEX/, p);
});

test('the queries return correct rows', () => {
  const db = build(true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events WHERE user_id = 7').get().n, 40);
  const feed = db.prepare("SELECT id FROM events WHERE user_id = 7 AND type = 'buy' ORDER BY created_at DESC LIMIT 10").all();
  assert.equal(feed.length, 10);
  assert.ok(feed[0].id > feed[9].id);
});

test('at most two indexes are created (writes pay for every index)', () => {
  const db = build(true);
  const n = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND tbl_name = 'events' AND name NOT LIKE 'sqlite_%'").get().n;
  assert.ok(n >= 1 && n <= 2, `found ${n} indexes`);
});

test('without indexes the same lookups scan the table (why the indexes exist)', () => {
  const p = plan(build(false), 'SELECT * FROM events WHERE user_id = ?', 7);
  assert.match(p, /SCAN events/);
});
