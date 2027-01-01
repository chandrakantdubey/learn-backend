import http from 'node:http';
import { createHash } from 'node:crypto';

const MAX_BODY = 16 * 1024;

const MIGRATIONS = [
  `
  CREATE TABLE items (
    sku TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    total INTEGER NOT NULL CHECK (total >= 0),
    available INTEGER NOT NULL,
    CHECK (available >= 0 AND available <= total)
  );
  CREATE TABLE reservations (
    id INTEGER PRIMARY KEY,
    user_id TEXT NOT NULL,
    sku TEXT NOT NULL REFERENCES items(sku),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled'))
  );
  CREATE INDEX reservations_user ON reservations (user_id, id);
  CREATE TABLE idempotency_keys (
    user_id TEXT NOT NULL,
    key TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    reservation_id INTEGER NOT NULL REFERENCES reservations(id),
    PRIMARY KEY (user_id, key)
  );
  `,
];

function migrate(db) {
  const current = db.prepare('PRAGMA user_version').get().user_version;
  MIGRATIONS.slice(current).forEach((sql, i) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${current + i + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });
}

class HttpError extends Error {
  constructor(status, code, message, headers = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

const encodeCursor = (v) => Buffer.from(JSON.stringify({ v })).toString('base64url');
function decodeCursor(cursor) {
  try {
    const { v } = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (typeof v === 'string' || Number.isFinite(v)) return v;
  } catch { /* fall through */ }
  throw new HttpError(400, 'invalid_query', 'after is not a valid cursor');
}

function pageParams(url) {
  const raw = url.searchParams.get('limit');
  const limit = raw === null ? 20 : /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new HttpError(400, 'invalid_query', 'limit must be an integer between 1 and 100');
  const after = url.searchParams.get('after');
  return { limit, after: after === null ? null : decodeCursor(after) };
}

async function readJson(req) {
  if (!/^application\/json(\s*;|$)/i.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'unsupported_media_type', 'Content-Type must be application/json');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'payload_too_large', 'Request body too large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'validation_failed', 'Body must be valid JSON');
  }
}

const present = (r) => ({ id: r.id, sku: r.sku, quantity: r.quantity, status: r.status });

export function createApp({ db, tokens }) {
  migrate(db);

  const stmt = {
    addItem: db.prepare('INSERT INTO items (sku, name, total, available) VALUES (?, ?, ?, ?)'),
    items: db.prepare('SELECT sku, name, available FROM items WHERE sku > ? ORDER BY sku LIMIT ?'),
    take: db.prepare('UPDATE items SET available = available - ? WHERE sku = ? AND available >= ?'),
    give: db.prepare('UPDATE items SET available = available + ? WHERE sku = ?'),
    itemExists: db.prepare('SELECT 1 FROM items WHERE sku = ?'),
    insertRes: db.prepare('INSERT INTO reservations (user_id, sku, quantity) VALUES (?, ?, ?)'),
    resById: db.prepare('SELECT id, sku, quantity, status FROM reservations WHERE id = ? AND user_id = ?'),
    resList: db.prepare('SELECT id, sku, quantity, status FROM reservations WHERE user_id = ? AND id > ? ORDER BY id LIMIT ?'),
    cancel: db.prepare("UPDATE reservations SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status = 'active'"),
    getKey: db.prepare('SELECT fingerprint, reservation_id FROM idempotency_keys WHERE user_id = ? AND key = ?'),
    putKey: db.prepare('INSERT INTO idempotency_keys (user_id, key, fingerprint, reservation_id) VALUES (?, ?, ?, ?)'),
  };

  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  const routes = [
    ['GET', /^\/healthz$/, { auth: false }, () => ({ status: 200, body: { status: 'ok' } })],

    ['GET', /^\/v1\/items$/, {}, (ctx) => {
      const { limit, after } = pageParams(ctx.url);
      const rows = stmt.items.all(after ?? '', limit + 1).map((r) => ({ ...r }));
      const data = rows.slice(0, limit);
      return { status: 200, body: { data, nextCursor: rows.length > limit ? encodeCursor(data.at(-1).sku) : null } };
    }],

    ['POST', /^\/v1\/reservations$/, { body: true }, (ctx) => {
      const key = ctx.req.headers['idempotency-key'];
      if (!key || key.length > 200) throw new HttpError(400, 'idempotency_key_required', 'Idempotency-Key header is required');
      const { sku, quantity } = ctx.body ?? {};
      if (typeof sku !== 'string' || sku === '' || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        throw new HttpError(400, 'validation_failed', 'sku must be a non-empty string and quantity an integer between 1 and 10');
      }
      const fingerprint = createHash('sha256').update(JSON.stringify([sku, quantity])).digest('hex');

      return transaction(() => {
        const prior = stmt.getKey.get(ctx.user, key);
        if (prior) {
          if (prior.fingerprint !== fingerprint) throw new HttpError(422, 'idempotency_key_reuse', 'Idempotency-Key was used with a different request');
          const r = stmt.resById.get(prior.reservation_id, ctx.user);
          return { status: 201, body: present(r), headers: { 'Idempotent-Replay': 'true', Location: `/v1/reservations/${r.id}` } };
        }
        if (!stmt.itemExists.get(sku)) throw new HttpError(404, 'item_not_found', `No item ${sku}`);
        if (stmt.take.run(quantity, sku, quantity).changes === 0) throw new HttpError(409, 'insufficient_stock', 'Not enough stock');
        const id = Number(stmt.insertRes.run(ctx.user, sku, quantity).lastInsertRowid);
        stmt.putKey.run(ctx.user, key, fingerprint, id);
        return { status: 201, body: { id, sku, quantity, status: 'active' }, headers: { Location: `/v1/reservations/${id}` } };
      });
    }],

    ['GET', /^\/v1\/reservations$/, {}, (ctx) => {
      const { limit, after } = pageParams(ctx.url);
      const rows = stmt.resList.all(ctx.user, after ?? 0, limit + 1).map(present);
      const data = rows.slice(0, limit);
      return { status: 200, body: { data, nextCursor: rows.length > limit ? encodeCursor(data.at(-1).id) : null } };
    }],

    ['GET', /^\/v1\/reservations\/(\d+)$/, {}, (ctx, id) => {
      const r = stmt.resById.get(Number(id), ctx.user);
      if (!r) throw new HttpError(404, 'not_found', 'Reservation not found');
      return { status: 200, body: present(r) };
    }],

    ['POST', /^\/v1\/reservations\/(\d+)\/cancel$/, {}, (ctx, id) => transaction(() => {
      const current = stmt.resById.get(Number(id), ctx.user);
      if (!current) throw new HttpError(404, 'not_found', 'Reservation not found');
      if (stmt.cancel.run(Number(id), ctx.user).changes === 1) stmt.give.run(current.quantity, current.sku);
      return { status: 200, body: present(stmt.resById.get(Number(id), ctx.user)) };
    })],
  ];

  function authenticate(req) {
    const match = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '');
    const user = match && Object.hasOwn(tokens, match[1]) ? tokens[match[1]] : null;
    if (!user) throw new HttpError(401, 'unauthenticated', 'Missing or invalid bearer token');
    return user;
  }

  async function handle(req, res) {
    let result;
    try {
      const url = new URL(req.url, 'http://localhost');
      const candidates = routes.filter((r) => r[1].test(url.pathname));
      if (!candidates.length) throw new HttpError(404, 'not_found', 'No such route');
      const route = candidates.find((r) => r[0] === req.method);
      if (!route) {
        throw new HttpError(405, 'method_not_allowed', `${req.method} not allowed`, { Allow: candidates.map((r) => r[0]).join(', ') });
      }
      const [, pattern, options, fn] = route;
      const ctx = { req, url, user: null, body: undefined };
      if (options.auth !== false) ctx.user = authenticate(req);
      if (options.body) ctx.body = await readJson(req);
      result = fn(ctx, ...pattern.exec(url.pathname).slice(1));
    } catch (err) {
      result = err instanceof HttpError
        ? { status: err.status, headers: err.headers, body: { error: { code: err.code, message: err.message } } }
        : { status: 500, body: { error: { code: 'internal', message: 'Internal Server Error' } } };
      if (!(err instanceof HttpError)) console.error(err);
    }
    const payload = JSON.stringify(result.body);
    res.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(payload), ...result.headers });
    res.end(payload);
  }

  return {
    server: http.createServer(handle),
    addItem({ sku, name, quantity }) {
      stmt.addItem.run(sku, name, quantity, quantity);
    },
  };
}
