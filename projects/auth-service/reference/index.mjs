import http from 'node:http';
import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');

// ------------------------------------------------------------------ TOTP primitives

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text) {
  const clean = text.replace(/[\s=]/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error(`invalid base32 character ${JSON.stringify(ch)}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function hotp(secret, counter, digits = 6) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac('sha1', secret).update(msg).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const code = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(code % 10 ** digits).padStart(digits, '0');
}

export function totp(secret, timeMs, { step = 30, digits = 6 } = {}) {
  return hotp(secret, Math.floor(timeMs / 1000 / step), digits);
}

// ------------------------------------------------------------------ app

const ACCESS_TTL_S = 900;
const REFRESH_TTL_MS = 30 * 24 * 3600 * 1000;
const VERIFY_TTL_MS = 24 * 3600 * 1000;
const RESET_TTL_MS = 3600 * 1000;
const LOCK_AFTER = 5;
const LOCK_MS = 15 * 60 * 1000;
const MAX_BODY = 100 * 1024;

class HttpError extends Error {
  constructor(status, code, message, headers = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}
const E = (status, code, message = code, headers) => new HttpError(status, code, message, headers);

const SCHEMA = `
CREATE TABLE users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0, failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0,
  totp_secret TEXT, totp_enabled INTEGER NOT NULL DEFAULT 0, totp_last_step INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE tokens (
  hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL CHECK (kind IN ('verify', 'reset')),
  expires_at INTEGER NOT NULL, used_at INTEGER
);
CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, revoked_at INTEGER);
CREATE TABLE refresh_tokens (
  hash TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id), expires_at INTEGER NOT NULL, used_at INTEGER
);
CREATE TABLE orgs (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE memberships (
  org_id TEXT NOT NULL REFERENCES orgs(id), user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')), PRIMARY KEY (org_id, user_id)
);
CREATE TABLE api_keys (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, prefix TEXT NOT NULL,
  hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, last_used_at INTEGER, revoked_at INTEGER
);
`;

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

export function createApp({ db, mailer, now = Date.now, secret, passwordCost = 16384, baseUrl = 'https://app.example.com', appName = 'Acme' }) {
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(SCHEMA);
  const q = (sql) => db.prepare(sql);

  // ---- passwords
  async function hashPassword(password) {
    const salt = randomBytes(16);
    const hash = await scryptAsync(password, salt, 32, { N: passwordCost, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
    return `scrypt$${passwordCost}$8$1$${salt.toString('base64')}$${hash.toString('base64')}`;
  }
  async function verifyPassword(password, stored) {
    const [, N, r, p, salt, hash] = stored.split('$');
    const expected = Buffer.from(hash, 'base64');
    const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length, { N: Number(N), r: Number(r), p: Number(p), maxmem: 256 * 1024 * 1024 });
    return timingSafeEqual(actual, expected);
  }
  const dummyHash = hashPassword(randomToken());

  // ---- jwt
  function signAccess(userId, sid) {
    const iat = Math.floor(now() / 1000);
    const head = b64({ alg: 'HS256', typ: 'JWT' });
    const body = b64({ sub: userId, sid, typ: 'access', iat, exp: iat + ACCESS_TTL_S });
    const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
    return `${head}.${body}.${sig}`;
  }
  function verifyAccess(token) {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const header = JSON.parse(Buffer.from(parts[0], 'base64url'));
      if (header.alg !== 'HS256') return null;
      const expected = createHmac('sha256', secret).update(`${parts[0]}.${parts[1]}`).digest();
      const given = Buffer.from(parts[2], 'base64url');
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
      const claims = JSON.parse(Buffer.from(parts[1], 'base64url'));
      if (claims.typ !== 'access' || typeof claims.exp !== 'number' || now() >= claims.exp * 1000) return null;
      return claims;
    } catch {
      return null;
    }
  }

  // ---- sessions
  function createSession(userId) {
    const sid = randomUUID();
    q('INSERT INTO sessions (id, user_id, created_at) VALUES (?, ?, ?)').run(sid, userId, now());
    return issuePair(userId, sid);
  }
  function issuePair(userId, sid) {
    const refresh = `rt_${randomToken()}`;
    q('INSERT INTO refresh_tokens (hash, session_id, expires_at) VALUES (?, ?, ?)').run(sha256(refresh), sid, now() + REFRESH_TTL_MS);
    return { accessToken: signAccess(userId, sid), refreshToken: refresh, tokenType: 'Bearer', expiresIn: ACCESS_TTL_S };
  }

  // ---- auth
  function authenticate(ctx, { accessOnly = false } = {}) {
    const m = /^Bearer (\S+)$/.exec(ctx.req.headers.authorization ?? '');
    if (!m) throw E(401, 'unauthenticated', 'Missing or malformed credentials');
    const credential = m[1];
    if (credential.startsWith('sk_')) {
      if (accessOnly) throw E(401, 'unauthenticated', 'This endpoint requires an access token');
      const key = q('SELECT id, user_id FROM api_keys WHERE hash = ? AND revoked_at IS NULL').get(sha256(credential));
      if (!key) throw E(401, 'unauthenticated', 'Invalid API key');
      q('UPDATE api_keys SET last_used_at = ? WHERE id = ?').run(now(), key.id);
      return { userId: key.user_id };
    }
    const claims = verifyAccess(credential);
    if (!claims) throw E(401, 'unauthenticated', 'Invalid or expired token');
    const session = q('SELECT 1 AS ok FROM sessions WHERE id = ? AND revoked_at IS NULL').get(claims.sid);
    if (!session) throw E(401, 'unauthenticated', 'Session has ended');
    return { userId: claims.sub, sid: claims.sid };
  }

  // ---- validation
  const normalizeEmail = (e) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
  const validEmail = (e) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  const checkPassword = (p) => {
    if (typeof p !== 'string' || p.length < 10 || p.length > 128) throw E(400, 'validation_failed', 'password must be 10-128 characters');
  };

  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  async function sendMail(to, subject, text) {
    try { await mailer.send({ to, subject, text }); } catch { /* delivery problems must not break the request */ }
  }

  function issueToken(userId, kind, ttl) {
    const token = randomToken();
    q('UPDATE tokens SET used_at = ? WHERE user_id = ? AND kind = ? AND used_at IS NULL').run(now(), userId, kind);
    q('INSERT INTO tokens (hash, user_id, kind, expires_at) VALUES (?, ?, ?, ?)').run(sha256(token), userId, kind, now() + ttl);
    return token;
  }
  function spendToken(token, kind) {
    if (typeof token !== 'string') return null;
    const row = q('SELECT hash, user_id FROM tokens WHERE hash = ? AND kind = ? AND used_at IS NULL AND expires_at > ?').get(sha256(token), kind, now());
    return row ?? null;
  }

  function verifyTotp(user, code) {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code) || !user.totp_secret) return null;
    const secretBytes = base32Decode(user.totp_secret);
    const current = Math.floor(now() / 1000 / 30);
    for (const delta of [0, -1, 1]) {
      const step = current + delta;
      if (step <= user.totp_last_step) continue;
      const expected = hotp(secretBytes, step);
      if (timingSafeEqual(Buffer.from(expected), Buffer.from(code))) return step;
    }
    return null;
  }

  const roleOf = (orgId, userId) => q('SELECT role FROM memberships WHERE org_id = ? AND user_id = ?').get(orgId, userId)?.role ?? null;
  const orgsOf = (userId) => q('SELECT o.id, o.name, m.role FROM memberships m JOIN orgs o ON o.id = m.org_id WHERE m.user_id = ? ORDER BY o.created_at, o.id').all(userId).map((r) => ({ ...r }));

  // ---- routes
  const routes = [];
  const route = (method, pattern, handler) => routes.push({ method, pattern: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), handler });

  route('POST', '/signup', async ({ body }) => {
    const email = normalizeEmail(body?.email);
    if (!validEmail(email)) throw E(400, 'validation_failed', 'a valid email is required');
    checkPassword(body.password);
    if (body.orgName !== undefined && (typeof body.orgName !== 'string' || body.orgName.length === 0 || body.orgName.length > 100)) throw E(400, 'validation_failed', 'orgName must be 1-100 characters');
    if (q('SELECT 1 AS x FROM users WHERE email = ?').get(email)) throw E(409, 'email_taken', 'That email is already registered');
    const passwordHash = await hashPassword(body.password);
    const userId = randomUUID();
    const orgId = randomUUID();
    const token = transaction(() => {
      q('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)').run(userId, email, passwordHash, now());
      q('INSERT INTO orgs (id, name, created_at) VALUES (?, ?, ?)').run(orgId, body.orgName ?? `${email.split('@')[0]}'s workspace`, now());
      q("INSERT INTO memberships (org_id, user_id, role) VALUES (?, ?, 'owner')").run(orgId, userId);
      return issueToken(userId, 'verify', VERIFY_TTL_MS);
    });
    await sendMail(email, 'Verify your email', `Welcome to ${appName}. Confirm your address: ${baseUrl}/verify-email?token=${token}`);
    return { status: 201, body: { userId, orgId } };
  });

  route('POST', '/verify-email', ({ body }) => {
    const row = spendToken(body?.token, 'verify');
    if (!row) throw E(400, 'invalid_token', 'The token is invalid or expired');
    transaction(() => {
      q('UPDATE tokens SET used_at = ? WHERE hash = ?').run(now(), row.hash);
      q('UPDATE users SET email_verified = 1 WHERE id = ?').run(row.user_id);
    });
    return { status: 200, body: { verified: true } };
  });

  route('POST', '/verify-email/resend', async ({ body }) => {
    const user = q('SELECT id, email, email_verified FROM users WHERE email = ?').get(normalizeEmail(body?.email));
    if (user && !user.email_verified) {
      const token = issueToken(user.id, 'verify', VERIFY_TTL_MS);
      await sendMail(user.email, 'Verify your email', `Confirm your address: ${baseUrl}/verify-email?token=${token}`);
    }
    return { status: 202, body: { status: 'ok' } };
  });

  route('POST', '/login', async ({ body }) => {
    const email = normalizeEmail(body?.email);
    const user = typeof body?.password === 'string' && email ? q('SELECT * FROM users WHERE email = ?').get(email) : undefined;
    if (user && user.locked_until > now()) {
      throw E(429, 'account_locked', 'Too many failed attempts. Try again later.', { 'Retry-After': String(Math.ceil((user.locked_until - now()) / 1000)) });
    }
    const passwordOk = typeof body?.password === 'string' && await verifyPassword(body.password, user ? user.password_hash : await dummyHash);
    const recordFailure = () => {
      if (!user) return;
      const attempts = user.failed_attempts + 1;
      if (attempts >= LOCK_AFTER) q('UPDATE users SET failed_attempts = 0, locked_until = ? WHERE id = ?').run(now() + LOCK_MS, user.id);
      else q('UPDATE users SET failed_attempts = ? WHERE id = ?').run(attempts, user.id);
    };
    if (!user || !passwordOk) {
      recordFailure();
      throw E(401, 'invalid_credentials', 'Invalid email or password');
    }
    if (!user.email_verified) throw E(403, 'email_not_verified', 'Verify your email before logging in');
    if (user.totp_enabled) {
      if (body.totp === undefined) throw E(401, 'totp_required', 'A one-time code is required');
      const step = verifyTotp(user, body.totp);
      if (step === null) {
        recordFailure();
        throw E(401, 'invalid_totp', 'Invalid one-time code');
      }
      q('UPDATE users SET totp_last_step = ? WHERE id = ?').run(step, user.id);
    }
    q('UPDATE users SET failed_attempts = 0 WHERE id = ?').run(user.id);
    return { status: 200, body: createSession(user.id) };
  });

  route('POST', '/token/refresh', ({ body }) => {
    const refresh = typeof body?.refreshToken === 'string' ? body.refreshToken : '';
    const row = q('SELECT r.hash, r.session_id, r.expires_at, r.used_at, s.user_id, s.revoked_at FROM refresh_tokens r JOIN sessions s ON s.id = r.session_id WHERE r.hash = ?').get(sha256(refresh));
    if (!row) throw E(401, 'invalid_refresh_token', 'Unknown refresh token');
    if (row.revoked_at !== null) throw E(401, 'invalid_refresh_token', 'Session has ended');
    if (row.used_at !== null) {
      q('UPDATE sessions SET revoked_at = ? WHERE id = ?').run(now(), row.session_id);
      throw E(401, 'refresh_reuse_detected', 'Refresh token reuse detected; the session was revoked');
    }
    if (row.expires_at <= now()) throw E(401, 'invalid_refresh_token', 'Refresh token expired');
    return transaction(() => {
      q('UPDATE refresh_tokens SET used_at = ? WHERE hash = ?').run(now(), row.hash);
      return { status: 200, body: issuePair(row.user_id, row.session_id) };
    });
  });

  route('POST', '/logout', (ctx) => {
    const { sid } = authenticate(ctx, { accessOnly: true });
    q('UPDATE sessions SET revoked_at = ? WHERE id = ?').run(now(), sid);
    return { status: 204 };
  });

  route('POST', '/password/forgot', async ({ body }) => {
    const user = q('SELECT id, email FROM users WHERE email = ?').get(normalizeEmail(body?.email));
    if (user) {
      const token = issueToken(user.id, 'reset', RESET_TTL_MS);
      await sendMail(user.email, 'Reset your password', `Reset it here: ${baseUrl}/reset-password?token=${token}`);
    }
    return { status: 202, body: { status: 'ok' } };
  });

  route('POST', '/password/reset', async ({ body }) => {
    checkPassword(body?.password);
    const row = spendToken(body?.token, 'reset');
    if (!row) throw E(400, 'invalid_token', 'The token is invalid or expired');
    const passwordHash = await hashPassword(body.password);
    transaction(() => {
      if (q('UPDATE tokens SET used_at = ? WHERE hash = ? AND used_at IS NULL').run(now(), row.hash).changes !== 1) throw E(400, 'invalid_token', 'The token is invalid or expired');
      q('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = 0, email_verified = 1 WHERE id = ?').run(passwordHash, row.user_id);
      q('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(now(), row.user_id);
    });
    return { status: 200, body: { reset: true } };
  });

  route('GET', '/me', (ctx) => {
    const { userId } = authenticate(ctx);
    const u = q('SELECT id, email, email_verified, totp_enabled FROM users WHERE id = ?').get(userId);
    return { status: 200, body: { id: u.id, email: u.email, emailVerified: Boolean(u.email_verified), totpEnabled: Boolean(u.totp_enabled), orgs: orgsOf(userId) } };
  });

  route('POST', '/2fa/setup', (ctx) => {
    const { userId } = authenticate(ctx, { accessOnly: true });
    const user = q('SELECT email, totp_enabled FROM users WHERE id = ?').get(userId);
    if (user.totp_enabled) throw E(409, 'already_enabled', 'Two-factor authentication is already enabled');
    const secretText = base32Encode(randomBytes(20));
    q('UPDATE users SET totp_secret = ?, totp_last_step = 0 WHERE id = ?').run(secretText, userId);
    const label = `${encodeURIComponent(appName)}:${encodeURIComponent(user.email)}`;
    return { status: 200, body: { secret: secretText, otpauthUrl: `otpauth://totp/${label}?secret=${secretText}&issuer=${encodeURIComponent(appName)}` } };
  });

  route('POST', '/2fa/enable', (ctx) => {
    const { userId } = authenticate(ctx, { accessOnly: true });
    const user = q('SELECT * FROM users WHERE id = ?').get(userId);
    const step = user.totp_enabled ? null : verifyTotp(user, ctx.body?.code);
    if (step === null) throw E(400, 'invalid_totp', 'Invalid one-time code');
    q('UPDATE users SET totp_enabled = 1, totp_last_step = ? WHERE id = ?').run(step, userId);
    return { status: 200, body: { enabled: true } };
  });

  route('POST', '/2fa/disable', async (ctx) => {
    const { userId } = authenticate(ctx, { accessOnly: true });
    const user = q('SELECT * FROM users WHERE id = ?').get(userId);
    if (typeof ctx.body?.password !== 'string' || !(await verifyPassword(ctx.body.password, user.password_hash))) throw E(401, 'invalid_credentials', 'Invalid password');
    const step = user.totp_enabled ? verifyTotp(user, ctx.body.code) : null;
    if (step === null) throw E(400, 'invalid_totp', 'Invalid one-time code');
    q('UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_last_step = 0 WHERE id = ?').run(userId);
    return { status: 200, body: { enabled: false } };
  });

  route('POST', '/api-keys', (ctx) => {
    const { userId } = authenticate(ctx, { accessOnly: true });
    const name = ctx.body?.name;
    if (typeof name !== 'string' || name.length === 0 || name.length > 100) throw E(400, 'validation_failed', 'name must be 1-100 characters');
    const prefix = randomBytes(4).toString('hex');
    const key = `sk_live_${prefix}_${randomToken()}`;
    const id = randomUUID();
    q('INSERT INTO api_keys (id, user_id, name, prefix, hash, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, userId, name, prefix, sha256(key), now());
    return { status: 201, body: { id, name, prefix, key } };
  });

  route('GET', '/api-keys', (ctx) => {
    const { userId } = authenticate(ctx, { accessOnly: true });
    const rows = q('SELECT id, name, prefix, created_at, last_used_at FROM api_keys WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at, id').all(userId);
    return { status: 200, body: { data: rows.map((r) => ({ id: r.id, name: r.name, prefix: r.prefix, createdAt: r.created_at, lastUsedAt: r.last_used_at })) } };
  });

  route('DELETE', '/api-keys/:id', (ctx) => {
    const { userId } = authenticate(ctx, { accessOnly: true });
    const res = q('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL').run(now(), ctx.params.id, userId);
    if (res.changes === 0) throw E(404, 'not_found', 'No such API key');
    return { status: 204 };
  });

  route('GET', '/orgs', (ctx) => ({ status: 200, body: { data: orgsOf(authenticate(ctx).userId) } }));

  route('POST', '/orgs', (ctx) => {
    const { userId } = authenticate(ctx);
    const name = ctx.body?.name;
    if (typeof name !== 'string' || name.length === 0 || name.length > 100) throw E(400, 'validation_failed', 'name must be 1-100 characters');
    const id = randomUUID();
    transaction(() => {
      q('INSERT INTO orgs (id, name, created_at) VALUES (?, ?, ?)').run(id, name, now());
      q("INSERT INTO memberships (org_id, user_id, role) VALUES (?, ?, 'owner')").run(id, userId);
    });
    return { status: 201, body: { id, name, role: 'owner' } };
  });

  function memberOf(ctx) {
    const { userId } = authenticate(ctx);
    const role = roleOf(ctx.params.id, userId);
    if (!role) throw E(404, 'not_found', 'No such organization');
    return { userId, role };
  }

  route('GET', '/orgs/:id/members', (ctx) => {
    memberOf(ctx);
    const rows = q('SELECT m.user_id, u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY u.email').all(ctx.params.id);
    return { status: 200, body: { data: rows.map((r) => ({ userId: r.user_id, email: r.email, role: r.role })) } };
  });

  route('POST', '/orgs/:id/members', (ctx) => {
    const { role } = memberOf(ctx);
    if (role === 'member') throw E(403, 'forbidden', 'Only owners and admins can add members');
    const wanted = ctx.body?.role ?? 'member';
    if (!['member', 'admin'].includes(wanted)) throw E(400, 'validation_failed', 'role must be member or admin');
    if (wanted === 'admin' && role !== 'owner') throw E(403, 'forbidden', 'Only the owner can add admins');
    const target = q('SELECT id FROM users WHERE email = ?').get(normalizeEmail(ctx.body?.email));
    if (!target) throw E(404, 'user_not_found', 'No user with that email');
    if (roleOf(ctx.params.id, target.id)) throw E(409, 'already_member', 'Already a member');
    q('INSERT INTO memberships (org_id, user_id, role) VALUES (?, ?, ?)').run(ctx.params.id, target.id, wanted);
    return { status: 201, body: { userId: target.id, role: wanted } };
  });

  route('PATCH', '/orgs/:id/members/:userId', (ctx) => {
    const { role } = memberOf(ctx);
    if (role !== 'owner') throw E(403, 'forbidden', 'Only the owner can change roles');
    const targetRole = roleOf(ctx.params.id, ctx.params.userId);
    if (!targetRole) throw E(404, 'not_found', 'No such member');
    if (targetRole === 'owner') throw E(400, 'cannot_change_owner', "The owner's role cannot be changed");
    if (!['member', 'admin'].includes(ctx.body?.role)) throw E(400, 'validation_failed', 'role must be member or admin');
    q('UPDATE memberships SET role = ? WHERE org_id = ? AND user_id = ?').run(ctx.body.role, ctx.params.id, ctx.params.userId);
    return { status: 200, body: { userId: ctx.params.userId, role: ctx.body.role } };
  });

  route('DELETE', '/orgs/:id/members/:userId', (ctx) => {
    const { userId, role } = memberOf(ctx);
    const targetRole = roleOf(ctx.params.id, ctx.params.userId);
    if (!targetRole) throw E(404, 'not_found', 'No such member');
    if (ctx.params.userId === userId) {
      if (role === 'owner') throw E(400, 'owner_cannot_leave', 'The owner cannot leave the organization');
    } else {
      if (role === 'member') throw E(403, 'forbidden', 'Only owners and admins can remove members');
      if (targetRole === 'owner' || (targetRole === 'admin' && role !== 'owner')) throw E(403, 'forbidden', 'Not allowed to remove that member');
    }
    q('DELETE FROM memberships WHERE org_id = ? AND user_id = ?').run(ctx.params.id, ctx.params.userId);
    return { status: 204 };
  });

  // ---- http plumbing
  async function readJson(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) throw E(413, 'payload_too_large', 'Request body too large');
      chunks.push(chunk);
    }
    if (size === 0) return undefined;
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw E(400, 'invalid_json', 'Body must be valid JSON'); }
  }

  const server = http.createServer(async (req, res) => {
    let out;
    try {
      const url = new URL(req.url, 'http://localhost');
      const candidates = routes.map((r) => ({ r, m: r.pattern.exec(url.pathname) })).filter((c) => c.m);
      if (!candidates.length) throw E(404, 'not_found', 'No such route');
      const hit = candidates.find((c) => c.r.method === req.method);
      if (!hit) throw E(405, 'method_not_allowed', 'Method not allowed', { Allow: candidates.map((c) => c.r.method).join(', ') });
      const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readJson(req) : undefined;
      out = await hit.r.handler({ req, url, body, params: { ...hit.m.groups } });
    } catch (err) {
      if (err instanceof HttpError) out = { status: err.status, headers: err.headers, body: { error: { code: err.code, message: err.message } } };
      else { out = { status: 500, body: { error: { code: 'internal', message: 'Internal Server Error' } } }; console.error(err); }
    }
    const payload = out.body === undefined ? '' : JSON.stringify(out.body);
    res.writeHead(out.status, { ...(payload ? { 'Content-Type': 'application/json; charset=utf-8' } : {}), 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(payload), ...out.headers });
    res.end(payload);
  });
  return { server };
}
