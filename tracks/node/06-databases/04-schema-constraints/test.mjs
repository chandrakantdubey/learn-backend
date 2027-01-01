import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { load } from '../../../../tools/load.mjs';
const { schema } = await load(import.meta.url);

function fresh() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(schema);
  return db;
}

const rejects = (fn, pattern, label) => {
  assert.throws(fn, (err) => {
    assert.match(String(err.message), pattern, label);
    return true;
  }, label);
};

test('valid rows are accepted and defaults apply', () => {
  const db = fresh();
  db.prepare("INSERT INTO users (email, name) VALUES ('ann@example.com', 'Ann')").run();
  const u = db.prepare('SELECT * FROM users').get();
  assert.equal(u.role, 'member');
  assert.match(u.created_at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  db.prepare("INSERT INTO posts (user_id, title) VALUES (1, 'Hello')").run();
  const p = db.prepare('SELECT * FROM posts').get();
  assert.equal(p.status, 'draft');
  assert.equal(p.body, '');
  assert.equal(p.published_at, null);
});

test('users: email is required, unique and case-insensitive', () => {
  const db = fresh();
  db.prepare("INSERT INTO users (email, name) VALUES ('Ann@Example.com', 'Ann')").run();
  rejects(() => db.prepare("INSERT INTO users (email, name) VALUES ('ann@example.com', 'Other')").run(), /UNIQUE/i, 'case-insensitive unique');
  rejects(() => db.prepare("INSERT INTO users (name) VALUES ('NoEmail')").run(), /NOT NULL/i, 'email required');
});

test('users: blank names and unknown roles are rejected', () => {
  const db = fresh();
  rejects(() => db.prepare("INSERT INTO users (email, name) VALUES ('a@x.co', '   ')").run(), /CHECK/i, 'blank name');
  rejects(() => db.prepare("INSERT INTO users (email, name, role) VALUES ('a@x.co', 'A', 'root')").run(), /CHECK/i, 'role');
  db.prepare("INSERT INTO users (email, name, role) VALUES ('b@x.co', 'B', 'admin')").run();
});

test('posts: foreign key, title length, status and publish date', () => {
  const db = fresh();
  db.prepare("INSERT INTO users (email, name) VALUES ('a@x.co', 'A')").run();
  rejects(() => db.prepare("INSERT INTO posts (user_id, title) VALUES (99, 'x')").run(), /FOREIGN KEY/i, 'orphan');
  rejects(() => db.prepare("INSERT INTO posts (user_id, title) VALUES (1, '')").run(), /CHECK/i, 'empty title');
  rejects(() => db.prepare('INSERT INTO posts (user_id, title) VALUES (1, ?)').run('x'.repeat(201)), /CHECK/i, 'long title');
  rejects(() => db.prepare("INSERT INTO posts (user_id, title) VALUES (NULL, 'x')").run(), /NOT NULL/i, 'user required');
  rejects(() => db.prepare("INSERT INTO posts (user_id, title, status) VALUES (1, 'x', 'archived')").run(), /CHECK/i, 'status');
  rejects(() => db.prepare("INSERT INTO posts (user_id, title, status) VALUES (1, 'x', 'published')").run(), /CHECK/i, 'published needs a date');
  db.prepare("INSERT INTO posts (user_id, title, status, published_at) VALUES (1, 'x', 'published', '2024-01-01')").run();
  db.prepare('INSERT INTO posts (user_id, title) VALUES (1, ?)').run('y'.repeat(200));
});

test('the publish rule also holds on UPDATE', () => {
  const db = fresh();
  db.prepare("INSERT INTO users (email, name) VALUES ('a@x.co', 'A')").run();
  db.prepare("INSERT INTO posts (user_id, title) VALUES (1, 'x')").run();
  rejects(() => db.prepare("UPDATE posts SET status = 'published' WHERE id = 1").run(), /CHECK/i, 'update');
});

test('deleting a user cascades to posts and links', () => {
  const db = fresh();
  db.prepare("INSERT INTO users (email, name) VALUES ('a@x.co', 'A')").run();
  db.prepare("INSERT INTO posts (user_id, title) VALUES (1, 'x')").run();
  db.prepare("INSERT INTO tags (name) VALUES ('js')").run();
  db.prepare('INSERT INTO post_tags VALUES (1, 1)').run();
  db.prepare('DELETE FROM users WHERE id = 1').run();
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM posts').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM post_tags').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tags').get().n, 1);
});

test('tags are unique; post_tags pairs are unique and reference real rows', () => {
  const db = fresh();
  db.prepare("INSERT INTO users (email, name) VALUES ('a@x.co', 'A')").run();
  db.prepare("INSERT INTO posts (user_id, title) VALUES (1, 'x')").run();
  db.prepare("INSERT INTO tags (name) VALUES ('js')").run();
  rejects(() => db.prepare("INSERT INTO tags (name) VALUES ('js')").run(), /UNIQUE/i, 'tag unique');
  rejects(() => db.prepare("INSERT INTO tags (name) VALUES (NULL)").run(), /NOT NULL/i, 'tag name required');
  db.prepare('INSERT INTO post_tags VALUES (1, 1)').run();
  rejects(() => db.prepare('INSERT INTO post_tags VALUES (1, 1)').run(), /UNIQUE|PRIMARY KEY/i, 'pair unique');
  rejects(() => db.prepare('INSERT INTO post_tags VALUES (1, 9)').run(), /FOREIGN KEY/i, 'tag must exist');
  rejects(() => db.prepare('INSERT INTO post_tags VALUES (9, 1)').run(), /FOREIGN KEY/i, 'post must exist');
});
