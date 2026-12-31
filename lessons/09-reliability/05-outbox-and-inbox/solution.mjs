export function setup(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, topic TEXT NOT NULL, payload TEXT NOT NULL, sent_at TEXT);
    CREATE TABLE IF NOT EXISTS processed_messages (id TEXT PRIMARY KEY, processed_at TEXT NOT NULL);
  `);
}

export function enqueue(db, topic, payload) {
  const info = db.prepare('INSERT INTO outbox (topic, payload) VALUES (?, ?)').run(topic, JSON.stringify(payload));
  return Number(info.lastInsertRowid);
}

export async function dispatch(db, send, { batchSize = 100 } = {}) {
  const rows = db.prepare('SELECT id, topic, payload FROM outbox WHERE sent_at IS NULL ORDER BY id LIMIT ?').all(batchSize);
  const mark = db.prepare("UPDATE outbox SET sent_at = datetime('now') WHERE id = ?");
  let sent = 0;
  for (const row of rows) {
    await send({ id: row.id, topic: row.topic, payload: JSON.parse(row.payload) });
    mark.run(row.id);
    sent++;
  }
  return sent;
}

export function processOnce(db, message, handler) {
  const nested = db.isTransaction;
  if (nested) db.exec('SAVEPOINT process_once');
  else db.exec('BEGIN IMMEDIATE');
  try {
    const inserted = db.prepare("INSERT OR IGNORE INTO processed_messages (id, processed_at) VALUES (?, datetime('now'))").run(message.id);
    if (inserted.changes === 0) {
      if (nested) db.exec('RELEASE process_once');
      else db.exec('COMMIT');
      return 'duplicate';
    }
    handler(db, message.payload);
    if (nested) db.exec('RELEASE process_once');
    else db.exec('COMMIT');
    return 'processed';
  } catch (err) {
    if (nested) db.exec('ROLLBACK TO process_once; RELEASE process_once');
    else db.exec('ROLLBACK');
    throw err;
  }
}
