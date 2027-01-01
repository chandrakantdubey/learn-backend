import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { load } from '../../../../tools/load.mjs';
const { setup, enqueue, dispatch, processOnce } = await load(import.meta.url);

function fresh() {
  const db = new DatabaseSync(':memory:');
  setup(db);
  db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, total INTEGER NOT NULL)');
  db.exec('CREATE TABLE balances (id INTEGER PRIMARY KEY, cents INTEGER NOT NULL)');
  db.exec('INSERT INTO balances VALUES (1, 0)');
  return db;
}
const rows = (db, sql) => db.prepare(sql).all().map((r) => ({ ...r }));

test('enqueue stores JSON and returns increasing ids', () => {
  const db = fresh();
  assert.equal(enqueue(db, 'order.created', { id: 1 }), 1);
  assert.equal(enqueue(db, 'order.created', { id: 2 }), 2);
  assert.deepEqual(rows(db, 'SELECT id, topic, payload, sent_at FROM outbox'), [
    { id: 1, topic: 'order.created', payload: '{"id":1}', sent_at: null },
    { id: 2, topic: 'order.created', payload: '{"id":2}', sent_at: null },
  ]);
});

test('enqueue joins the caller transaction: rollback removes business row and message together', () => {
  const db = fresh();
  db.exec('BEGIN');
  db.exec('INSERT INTO orders VALUES (1, 500)');
  enqueue(db, 'order.created', { id: 1 });
  assert.equal(db.isTransaction, true, 'enqueue must not commit the caller transaction');
  db.exec('ROLLBACK');
  assert.equal(rows(db, 'SELECT * FROM orders').length, 0);
  assert.equal(rows(db, 'SELECT * FROM outbox').length, 0);
});

test('dispatch sends unsent rows in order and marks them', async () => {
  const db = fresh();
  enqueue(db, 'a', { n: 1 });
  enqueue(db, 'b', { n: 2 });
  const sent = [];
  assert.equal(await dispatch(db, async (m) => { sent.push(m); }), 2);
  assert.deepEqual(sent, [{ id: 1, topic: 'a', payload: { n: 1 } }, { id: 2, topic: 'b', payload: { n: 2 } }]);
  assert.equal(rows(db, 'SELECT * FROM outbox WHERE sent_at IS NULL').length, 0);
  assert.equal(await dispatch(db, async () => { assert.fail('nothing left to send'); }), 0);
});

test('a failed send stops the batch, keeps the failure and later rows unsent, and is retried', async () => {
  const db = fresh();
  for (let i = 1; i <= 4; i++) enqueue(db, 't', { i });
  let calls = 0;
  await assert.rejects(dispatch(db, async () => { if (++calls === 3) throw new Error('broker down'); }), /broker down/);
  assert.deepEqual(rows(db, 'SELECT id FROM outbox WHERE sent_at IS NULL ORDER BY id').map((r) => r.id), [3, 4]);
  const resent = [];
  assert.equal(await dispatch(db, async (m) => { resent.push(m.id); }), 2);
  assert.deepEqual(resent, [3, 4]);
});

test('dispatch honors batchSize', async () => {
  const db = fresh();
  for (let i = 0; i < 5; i++) enqueue(db, 't', { i });
  assert.equal(await dispatch(db, async () => {}, { batchSize: 2 }), 2);
  assert.equal(rows(db, 'SELECT * FROM outbox WHERE sent_at IS NULL').length, 3);
});

const credit = (db, payload) => db.prepare('UPDATE balances SET cents = cents + ? WHERE id = 1').run(payload.cents);
const balance = (db) => db.prepare('SELECT cents FROM balances WHERE id = 1').get().cents;

test('processOnce applies a message exactly once', () => {
  const db = fresh();
  assert.equal(processOnce(db, { id: 'evt_1', payload: { cents: 500 } }, credit), 'processed');
  assert.equal(processOnce(db, { id: 'evt_1', payload: { cents: 500 } }, credit), 'duplicate');
  assert.equal(processOnce(db, { id: 'evt_2', payload: { cents: 100 } }, credit), 'processed');
  assert.equal(balance(db), 600);
  assert.equal(db.isTransaction, false);
});

test('a duplicate never invokes the handler', () => {
  const db = fresh();
  processOnce(db, { id: 'x', payload: {} }, () => {});
  assert.equal(processOnce(db, { id: 'x', payload: {} }, () => { assert.fail('must not run'); }), 'duplicate');
});

test('a failing handler rolls back its writes and the id, so a retry succeeds', () => {
  const db = fresh();
  const failing = (d, p) => { credit(d, p); throw new Error('handler crashed'); };
  assert.throws(() => processOnce(db, { id: 'evt_1', payload: { cents: 500 } }, failing), /handler crashed/);
  assert.equal(balance(db), 0);
  assert.equal(rows(db, 'SELECT * FROM processed_messages').length, 0);
  assert.equal(db.isTransaction, false);
  assert.equal(processOnce(db, { id: 'evt_1', payload: { cents: 500 } }, credit), 'processed');
  assert.equal(balance(db), 500);
});

test('processOnce also works inside a caller transaction', () => {
  const db = fresh();
  db.exec('BEGIN');
  assert.equal(processOnce(db, { id: 'a', payload: { cents: 5 } }, credit), 'processed');
  assert.throws(() => processOnce(db, { id: 'b', payload: { cents: 7 } }, (d, p) => { credit(d, p); throw new Error('x'); }));
  assert.equal(db.isTransaction, true);
  db.exec('COMMIT');
  assert.equal(balance(db), 5);
  assert.deepEqual(rows(db, 'SELECT id FROM processed_messages').map((r) => r.id), ['a']);
});
