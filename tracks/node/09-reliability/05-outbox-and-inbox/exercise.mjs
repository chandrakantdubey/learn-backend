export function setup(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, topic TEXT NOT NULL, payload TEXT NOT NULL, sent_at TEXT);
    CREATE TABLE IF NOT EXISTS processed_messages (id TEXT PRIMARY KEY, processed_at TEXT NOT NULL);
  `);
}

export function enqueue(db, topic, payload) {
  throw new Error('TODO: implement enqueue');
}

export async function dispatch(db, send, options = {}) {
  throw new Error('TODO: implement dispatch');
}

export function processOnce(db, message, handler) {
  throw new Error('TODO: implement processOnce');
}
