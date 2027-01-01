import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { loadProject } from '../../../../tools/project.mjs';
const { base32Encode, base32Decode, hotp, totp, createApp } = await loadProject(import.meta.url);

const SECRET = 'test-secret-0123456789abcdef';
const PASSWORD = 'correct-horse-1';
const START = Date.UTC(2024, 0, 1, 12, 0, 0);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const servers = [];
after(() => { for (const s of servers) { s.closeAllConnections?.(); s.close(); } });

// ---- independent TOTP for the tests
function refBase32Decode(text) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of text.replace(/=+$/, '')) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}
function refTotp(secretBase32, timeMs) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(timeMs / 30_000)));
  const mac = createHmac('sha1', refBase32Decode(secretBase32)).update(counter).digest();
  const o = mac[19] & 15;
  return String((mac.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

// ------------------------------------------------------------------ crypto helpers

test('base32: RFC 4648 vectors without padding, tolerant decoding', () => {
  const vectors = [['', ''], ['f', 'MY'], ['fo', 'MZXQ'], ['foo', 'MZXW6'], ['foob', 'MZXW6YQ'], ['fooba', 'MZXW6YTB'], ['foobar', 'MZXW6YTBOI']];
  for (const [plain, encoded] of vectors) {
    assert.equal(base32Encode(Buffer.from(plain)), encoded, plain);
    assert.equal(base32Decode(encoded).toString(), plain);
  }
  assert.equal(base32Decode('mzxw 6ytb oi======').toString(), 'foobar');
  assert.throws(() => base32Decode('MZXW1'), Error);
  const random = Buffer.from(Array.from({ length: 100 }, (_, i) => (i * 37) % 256));
  assert.ok(base32Decode(base32Encode(random)).equals(random));
});

test('hotp: RFC 4226 test vectors', () => {
  const secret = Buffer.from('12345678901234567890');
  const expected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
  expected.forEach((code, counter) => assert.equal(hotp(secret, counter), code, `counter ${counter}`));
  assert.equal(hotp(secret, 0, 8), '84755224');
  assert.equal(hotp(secret, 0, 4).length, 4);
});

test('totp: RFC 6238 test vectors (SHA-1, last six digits of the 8-digit values)', () => {
  const secret = Buffer.from('12345678901234567890');
  assert.equal(totp(secret, 59_000), '287082');
  assert.equal(totp(secret, 1_111_111_109_000), '081804');
  assert.equal(totp(secret, 1_234_567_890_000), '005924');
  assert.equal(totp(secret, 59_000, { digits: 8 }), '94287082');
  assert.equal(totp(secret, 59_000), totp(secret, 30_000), 'same 30 second step');
  assert.notEqual(totp(secret, 59_000), totp(secret, 60_000));
});

// ------------------------------------------------------------------ harness

async function boot(t, options = {}) {
  const db = new DatabaseSync(':memory:');
  const outbox = [];
  const clock = { t: START };
  const app = createApp({ db, mailer: { send: async (m) => { outbox.push(m); } }, now: () => clock.t, secret: SECRET, passwordCost: 1024, ...options });
  servers.push(app.server);
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;

  async function call(method, path, { body, token, headers = {} } = {}) {
    const h = { ...headers };
    if (token) h.authorization = `Bearer ${token}`;
    let payload;
    if (body !== undefined) { h['content-type'] = 'application/json'; payload = typeof body === 'string' ? body : JSON.stringify(body); }
    const res = await fetch(base + path, { method, headers: h, body: payload });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = undefined; }
    return { status: res.status, headers: res.headers, json, text };
  }
  const tokenFor = (to, kind = '') => {
    const mails = outbox.filter((m) => m.to === to && (kind === '' || m.text.includes(kind)));
    const m = mails.at(-1);
    assert.ok(m, `no ${kind} mail for ${to}`);
    return /token=([A-Za-z0-9_-]+)/.exec(m.text)[1];
  };
  async function register(email, { password = PASSWORD, verify = true, orgName } = {}) {
    const r = await call('POST', '/signup', { body: { email, password, ...(orgName ? { orgName } : {}) } });
    assert.equal(r.status, 201, r.text);
    if (verify) assert.equal((await call('POST', '/verify-email', { body: { token: tokenFor(email.toLowerCase().trim(), 'verify-email') } })).status, 200);
    return r.json;
  }
  async function login(email, { password = PASSWORD, ...extra } = {}) {
    const r = await call('POST', '/login', { body: { email, password, ...extra } });
    return r;
  }
  async function user(email, options) {
    const ids = await register(email, options);
    const r = await login(email);
    assert.equal(r.status, 200, r.text);
    return { email, ...ids, ...r.json, call: (m, p, o = {}) => call(m, p, { token: r.json.accessToken, ...o }) };
  }
  const advance = (ms) => { clock.t += ms; };
  return { call, db, outbox, clock, advance, tokenFor, register, login, user };
}

const dump = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(({ name }) => `${name}: ${JSON.stringify(db.prepare(`SELECT * FROM "${name}"`).all(), (k, v) => (typeof v === 'bigint' ? String(v) : v))}`).join('\n');

// ------------------------------------------------------------------ sign-up and verification

test('signup creates a user and an owned organization and mails a verification link', async (t) => {
  const { call, outbox } = await boot(t);
  const r = await call('POST', '/signup', { body: { email: '  Alice@Example.COM ', password: PASSWORD } });
  assert.equal(r.status, 201);
  assert.ok(r.json.userId && r.json.orgId);
  assert.doesNotMatch(r.text, /password|hash/i);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].to, 'alice@example.com');
  assert.match(outbox[0].text, /^.*https:\/\/app\.example\.com\/verify-email\?token=[A-Za-z0-9_-]{43}/s);
  assert.ok(outbox[0].subject);
});

test('signup validation and duplicates', async (t) => {
  const { call, register } = await boot(t);
  for (const body of [{}, { email: 'nope', password: PASSWORD }, { email: 'a@b', password: PASSWORD }, { email: 'a@example.com', password: 'short' }, { email: 'a@example.com', password: 'x'.repeat(129) }, { email: 'a@example.com' }, { email: 5, password: PASSWORD }, { email: 'a@example.com', password: PASSWORD, orgName: '' }]) {
    const r = await call('POST', '/signup', { body });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.json.error.code, 'validation_failed');
  }
  await register('dup@example.com');
  const again = await call('POST', '/signup', { body: { email: 'DUP@example.com', password: PASSWORD } });
  assert.equal(again.status, 409);
  assert.equal(again.json.error.code, 'email_taken');
});

test('the first organization defaults its name and can be named at signup', async (t) => {
  const { user } = await boot(t);
  const a = await user('alice@example.com');
  const b = await user('bob@example.com', { orgName: 'Bobcorp' });
  const [orgA] = (await a.call('GET', '/me')).json.orgs;
  const [orgB] = (await b.call('GET', '/me')).json.orgs;
  assert.deepEqual([orgA.name, orgA.role, orgB.name, orgB.role], ["alice's workspace", 'owner', 'Bobcorp', 'owner']);
});

test('login requires a verified email; the link verifies once', async (t) => {
  const { call, register, login, tokenFor } = await boot(t);
  await register('v@example.com', { verify: false });
  const early = await login('v@example.com');
  assert.equal(early.status, 403);
  assert.equal(early.json.error.code, 'email_not_verified');
  const token = tokenFor('v@example.com');
  assert.deepEqual((await call('POST', '/verify-email', { body: { token } })).json, { verified: true });
  assert.equal((await login('v@example.com')).status, 200);
  const again = await call('POST', '/verify-email', { body: { token } });
  assert.equal(again.status, 400);
  assert.equal(again.json.error.code, 'invalid_token');
});

test('a wrong password on an unverified account is still invalid_credentials (no state leak)', async (t) => {
  const { register, login } = await boot(t);
  await register('v@example.com', { verify: false });
  const r = await login('v@example.com', { password: 'wrong-password-1' });
  assert.equal(r.json.error.code, 'invalid_credentials');
});

test('verification tokens expire after 24 hours; resend invalidates older tokens', async (t) => {
  const { call, register, tokenFor, advance } = await boot(t);
  await register('v@example.com', { verify: false });
  const first = tokenFor('v@example.com');
  advance(24 * 60 * MIN + 1000);
  assert.equal((await call('POST', '/verify-email', { body: { token: first } })).status, 400);
  assert.equal((await call('POST', '/verify-email/resend', { body: { email: 'v@example.com' } })).status, 202);
  const second = tokenFor('v@example.com');
  assert.notEqual(first, second);
  assert.equal((await call('POST', '/verify-email', { body: { token: second } })).status, 200);
  assert.equal((await call('POST', '/verify-email', { body: { token: first } })).status, 400);
});

test('resend never reveals whether an account exists and does not mail verified users', async (t) => {
  const { call, register, outbox } = await boot(t);
  await register('done@example.com');
  const before = outbox.length;
  for (const email of ['done@example.com', 'ghost@example.com']) assert.equal((await call('POST', '/verify-email/resend', { body: { email } })).status, 202);
  assert.equal(outbox.length, before);
});

// ------------------------------------------------------------------ login and lockout

test('login returns a bearer token pair; /me works with the access token', async (t) => {
  const { call, register, login } = await boot(t);
  await register('a@example.com');
  const r = await login('A@Example.com');
  assert.equal(r.status, 200);
  assert.equal(r.json.tokenType, 'Bearer');
  assert.equal(r.json.expiresIn, 900);
  assert.match(r.json.refreshToken, /^rt_[A-Za-z0-9_-]{43}$/);
  const claims = JSON.parse(Buffer.from(r.json.accessToken.split('.')[1], 'base64url'));
  assert.equal(claims.typ, 'access');
  assert.equal(claims.exp - claims.iat, 900);
  assert.equal(claims.iat, START / 1000);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const me = await call('GET', '/me', { token: r.json.accessToken });
  assert.equal(me.status, 200);
  assert.deepEqual([me.json.email, me.json.emailVerified, me.json.totpEnabled], ['a@example.com', true, false]);
});

test('bad credentials: identical responses for unknown users and wrong passwords', async (t) => {
  const { call, register, login } = await boot(t);
  await register('a@example.com');
  const wrong = await login('a@example.com', { password: 'not-the-password' });
  const unknown = await login('ghost@example.com');
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(wrong.json, unknown.json);
  assert.equal(wrong.json.error.code, 'invalid_credentials');
  for (const body of [{}, { email: 'a@example.com' }, { password: PASSWORD }, { email: 5, password: 5 }]) {
    assert.equal((await call('POST', '/login', { body })).status, 401, JSON.stringify(body));
  }
});

test('lockout: five failures lock the account for 15 minutes, even for the right password', async (t) => {
  const { register, login, advance } = await boot(t);
  await register('a@example.com');
  for (let i = 0; i < 5; i++) assert.equal((await login('a@example.com', { password: 'wrong-password-1' })).status, 401, `attempt ${i + 1}`);
  const locked = await login('a@example.com');
  assert.equal(locked.status, 429);
  assert.equal(locked.json.error.code, 'account_locked');
  assert.equal(Number(locked.headers.get('retry-after')), 900);
  advance(14 * MIN);
  const still = await login('a@example.com');
  assert.equal(still.status, 429);
  assert.equal(Number(still.headers.get('retry-after')), 60);
  advance(MIN);
  assert.equal((await login('a@example.com')).status, 200);
});

test('lockout: a success resets the counter; unknown emails never lock', async (t) => {
  const { register, login } = await boot(t);
  await register('a@example.com');
  for (let i = 0; i < 4; i++) await login('a@example.com', { password: 'wrong-password-1' });
  assert.equal((await login('a@example.com')).status, 200);
  for (let i = 0; i < 4; i++) await login('a@example.com', { password: 'wrong-password-1' });
  assert.equal((await login('a@example.com')).status, 200);
  for (let i = 0; i < 12; i++) assert.equal((await login('ghost@example.com')).status, 401);
});

// ------------------------------------------------------------------ tokens and sessions

test('access tokens expire after 15 minutes', async (t) => {
  const { call, user, advance } = await boot(t);
  const a = await user('a@example.com');
  advance(899_000);
  assert.equal((await call('GET', '/me', { token: a.accessToken })).status, 200);
  advance(1000);
  const r = await call('GET', '/me', { token: a.accessToken });
  assert.equal(r.status, 401);
  assert.equal(r.json.error.code, 'unauthenticated');
});

test('forged, tampered and foreign tokens are rejected', async (t) => {
  const { call, user } = await boot(t);
  const a = await user('a@example.com');
  const [h, p, s] = a.accessToken.split('.');
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  const sign = (head, body, key) => `${Buffer.from(JSON.stringify(head)).toString('base64url')}.${Buffer.from(JSON.stringify(body)).toString('base64url')}.${createHmac('sha256', key).update(`${Buffer.from(JSON.stringify(head)).toString('base64url')}.${Buffer.from(JSON.stringify(body)).toString('base64url')}`).digest('base64url')}`;
  const tokens = {
    'flipped signature': `${h}.${p}.${s.slice(0, -2)}${s.endsWith('AA') ? 'BB' : 'AA'}`,
    'payload swapped': `${h}.${Buffer.from(JSON.stringify({ ...claims, sub: 'someone-else' })).toString('base64url')}.${s}`,
    'alg none': `${Buffer.from('{"alg":"none"}').toString('base64url')}.${p}.`,
    'wrong secret': sign({ alg: 'HS256', typ: 'JWT' }, claims, 'another-secret'),
    'valid signature but unknown session': sign({ alg: 'HS256', typ: 'JWT' }, { ...claims, sid: 'no-such-session' }, SECRET),
    'wrong typ': sign({ alg: 'HS256', typ: 'JWT' }, { ...claims, typ: 'refresh' }, SECRET),
    'garbage': 'not.a.jwt',
    'empty': '',
  };
  for (const [label, token] of Object.entries(tokens)) assert.equal((await call('GET', '/me', { token })).status, 401, label);
  assert.equal((await call('GET', '/me')).status, 401);
  assert.equal((await call('GET', '/me', { headers: { authorization: 'Basic abc' } })).status, 401);
  assert.equal((await call('GET', '/me', { headers: { authorization: `Bearer${a.accessToken}` } })).status, 401);
});

test('refresh rotates tokens and the new access token works', async (t) => {
  const { call, user } = await boot(t);
  const a = await user('a@example.com');
  const r = await call('POST', '/token/refresh', { body: { refreshToken: a.refreshToken } });
  assert.equal(r.status, 200);
  assert.notEqual(r.json.refreshToken, a.refreshToken);
  assert.equal((await call('GET', '/me', { token: r.json.accessToken })).status, 200);
  assert.equal((await call('POST', '/token/refresh', { body: { refreshToken: r.json.refreshToken } })).status, 200);
});

test('refresh token reuse is detected and revokes the whole session', async (t) => {
  const { call, user } = await boot(t);
  const a = await user('a@example.com');
  const second = (await call('POST', '/token/refresh', { body: { refreshToken: a.refreshToken } })).json;
  const replay = await call('POST', '/token/refresh', { body: { refreshToken: a.refreshToken } });
  assert.equal(replay.status, 401);
  assert.equal(replay.json.error.code, 'refresh_reuse_detected');
  const afterwards = await call('POST', '/token/refresh', { body: { refreshToken: second.refreshToken } });
  assert.equal(afterwards.status, 401);
  assert.equal(afterwards.json.error.code, 'invalid_refresh_token');
  assert.equal((await call('GET', '/me', { token: second.accessToken })).status, 401);
  assert.equal((await call('GET', '/me', { token: a.accessToken })).status, 401);
});

test('refresh tokens expire after 30 days; unknown ones are rejected', async (t) => {
  const { call, user, advance } = await boot(t);
  const a = await user('a@example.com');
  for (const refreshToken of ['rt_unknown', '', undefined, 42]) assert.equal((await call('POST', '/token/refresh', { body: { refreshToken } })).json.error.code, 'invalid_refresh_token');
  advance(30 * DAY + 1000);
  const r = await call('POST', '/token/refresh', { body: { refreshToken: a.refreshToken } });
  assert.equal(r.status, 401);
  assert.equal(r.json.error.code, 'invalid_refresh_token');
});

test('logout ends only that session, immediately', async (t) => {
  const { call, register, login } = await boot(t);
  await register('a@example.com');
  const one = (await login('a@example.com')).json;
  const two = (await login('a@example.com')).json;
  assert.equal((await call('POST', '/logout', { token: one.accessToken })).status, 204);
  assert.equal((await call('GET', '/me', { token: one.accessToken })).status, 401);
  assert.equal((await call('POST', '/token/refresh', { body: { refreshToken: one.refreshToken } })).status, 401);
  assert.equal((await call('GET', '/me', { token: two.accessToken })).status, 200);
  assert.equal((await call('POST', '/logout')).status, 401);
});

// ------------------------------------------------------------------ password reset

test('forgot-password answers 202 for everyone and mails only real accounts', async (t) => {
  const { call, register, outbox } = await boot(t);
  await register('a@example.com');
  const before = outbox.length;
  const known = await call('POST', '/password/forgot', { body: { email: 'A@example.com' } });
  const unknown = await call('POST', '/password/forgot', { body: { email: 'ghost@example.com' } });
  assert.deepEqual([known.status, unknown.status], [202, 202]);
  assert.deepEqual(known.json, unknown.json);
  assert.equal(outbox.length, before + 1);
  assert.match(outbox.at(-1).text, /\/reset-password\?token=/);
  assert.equal((await call('POST', '/password/forgot', { body: {} })).status, 202);
});

test('reset changes the password, revokes every session, and the token works once', async (t) => {
  const { call, user, login, tokenFor } = await boot(t);
  const a = await user('a@example.com');
  await call('POST', '/password/forgot', { body: { email: 'a@example.com' } });
  const token = tokenFor('a@example.com', 'reset-password');
  const r = await call('POST', '/password/reset', { body: { token, password: 'a-brand-new-pass-2' } });
  assert.equal(r.status, 200);
  assert.equal((await login('a@example.com')).status, 401);
  assert.equal((await login('a@example.com', { password: 'a-brand-new-pass-2' })).status, 200);
  assert.equal((await call('GET', '/me', { token: a.accessToken })).status, 401, 'old sessions are revoked');
  assert.equal((await call('POST', '/token/refresh', { body: { refreshToken: a.refreshToken } })).status, 401);
  const again = await call('POST', '/password/reset', { body: { token, password: 'yet-another-pass-3' } });
  assert.equal(again.json.error.code, 'invalid_token');
});

test('a weak new password does not spend the reset token', async (t) => {
  const { call, register, tokenFor, login } = await boot(t);
  await register('a@example.com');
  await call('POST', '/password/forgot', { body: { email: 'a@example.com' } });
  const token = tokenFor('a@example.com', 'reset-password');
  const weak = await call('POST', '/password/reset', { body: { token, password: 'short' } });
  assert.equal(weak.status, 400);
  assert.equal(weak.json.error.code, 'validation_failed');
  assert.equal((await call('POST', '/password/reset', { body: { token, password: 'long-enough-password-4' } })).status, 200);
  assert.equal((await login('a@example.com', { password: 'long-enough-password-4' })).status, 200);
});

test('reset tokens expire after an hour, and a newer request replaces the older token', async (t) => {
  const { call, register, tokenFor, advance } = await boot(t);
  await register('a@example.com');
  await call('POST', '/password/forgot', { body: { email: 'a@example.com' } });
  const first = tokenFor('a@example.com', 'reset-password');
  await call('POST', '/password/forgot', { body: { email: 'a@example.com' } });
  const second = tokenFor('a@example.com', 'reset-password');
  assert.equal((await call('POST', '/password/reset', { body: { token: first, password: 'long-enough-password-4' } })).status, 400);
  advance(61 * MIN);
  assert.equal((await call('POST', '/password/reset', { body: { token: second, password: 'long-enough-password-4' } })).status, 400);
});

test('a reset also clears a lockout', async (t) => {
  const { call, register, login, tokenFor } = await boot(t);
  await register('a@example.com');
  for (let i = 0; i < 5; i++) await login('a@example.com', { password: 'wrong-password-1' });
  assert.equal((await login('a@example.com')).status, 429);
  await call('POST', '/password/forgot', { body: { email: 'a@example.com' } });
  await call('POST', '/password/reset', { body: { token: tokenFor('a@example.com', 'reset-password'), password: 'long-enough-password-4' } });
  assert.equal((await login('a@example.com', { password: 'long-enough-password-4' })).status, 200);
});

// ------------------------------------------------------------------ two-factor authentication

async function enable2fa(a, ctx) {
  const setup = await a.call('POST', '/2fa/setup');
  assert.equal(setup.status, 200, setup.text);
  const enabled = await a.call('POST', '/2fa/enable', { body: { code: refTotp(setup.json.secret, ctx.clock.t) } });
  assert.equal(enabled.status, 200, enabled.text);
  return setup.json.secret;
}

test('2FA setup returns a base32 secret and an otpauth URL', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('alice@example.com');
  const r = await a.call('POST', '/2fa/setup');
  assert.equal(r.status, 200);
  assert.match(r.json.secret, /^[A-Z2-7]{32}$/);
  assert.equal(r.json.otpauthUrl, `otpauth://totp/Acme:alice%40example.com?secret=${r.json.secret}&issuer=Acme`);
  assert.equal((await a.call('GET', '/me')).json.totpEnabled, false);
});

test('2FA must be proven before it is enabled', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('a@example.com');
  const { json } = await a.call('POST', '/2fa/setup');
  for (const code of ['000000', '12345', 'abcdef', undefined, 123456]) {
    const r = await a.call('POST', '/2fa/enable', { body: { code } });
    assert.equal(r.status, 400, String(code));
    assert.equal(r.json.error.code, 'invalid_totp');
  }
  assert.equal((await ctx.login('a@example.com')).status, 200, 'not enabled yet');
  assert.equal((await a.call('POST', '/2fa/enable', { body: { code: refTotp(json.secret, ctx.clock.t) } })).status, 200);
  assert.equal((await a.call('GET', '/me')).json.totpEnabled, true);
  assert.equal((await a.call('POST', '/2fa/setup')).status, 409);
});

test('with 2FA enabled, login needs a valid one-time code', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('a@example.com');
  const secret = await enable2fa(a, ctx);
  const missing = await ctx.login('a@example.com');
  assert.equal(missing.status, 401);
  assert.equal(missing.json.error.code, 'totp_required');
  ctx.advance(30_000);
  const wrong = await ctx.login('a@example.com', { totp: '000000' });
  assert.equal(wrong.json.error.code, 'invalid_totp');
  assert.equal((await ctx.login('a@example.com', { totp: refTotp(secret, ctx.clock.t) })).status, 200);
});

test('a one-time code cannot be replayed, but the next step works and one step of clock skew is tolerated', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('a@example.com');
  const secret = await enable2fa(a, ctx);
  const usedAtEnable = refTotp(secret, ctx.clock.t);
  assert.equal((await ctx.login('a@example.com', { totp: usedAtEnable })).json.error.code, 'invalid_totp', 'the code used to enable cannot log in');

  ctx.advance(30_000);
  const code = refTotp(secret, ctx.clock.t);
  assert.equal((await ctx.login('a@example.com', { totp: code })).status, 200);
  assert.equal((await ctx.login('a@example.com', { totp: code })).json.error.code, 'invalid_totp', 'replay');

  ctx.advance(30_000 * 4);
  const previous = refTotp(secret, ctx.clock.t - 30_000);
  assert.equal((await ctx.login('a@example.com', { totp: previous })).status, 200, 'previous step is within the window');
  ctx.advance(30_000 * 6);
  const stale = refTotp(secret, ctx.clock.t - 60_000);
  assert.equal((await ctx.login('a@example.com', { totp: stale })).json.error.code, 'invalid_totp', 'two steps old');
  const next = refTotp(secret, ctx.clock.t + 30_000);
  assert.equal((await ctx.login('a@example.com', { totp: next })).status, 200, 'next step is within the window');
});

test('wrong one-time codes count toward the lockout', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('a@example.com');
  await enable2fa(a, ctx);
  ctx.advance(30_000);
  for (let i = 0; i < 5; i++) assert.equal((await ctx.login('a@example.com', { totp: '000000' })).status, 401);
  assert.equal((await ctx.login('a@example.com', { totp: '000000' })).status, 429);
});

test('disabling 2FA needs the password and a valid code', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('a@example.com');
  const secret = await enable2fa(a, ctx);
  ctx.advance(30_000);
  const code = refTotp(secret, ctx.clock.t);
  assert.equal((await a.call('POST', '/2fa/disable', { body: { password: 'wrong-password-1', code } })).status, 401);
  assert.equal((await a.call('POST', '/2fa/disable', { body: { password: PASSWORD, code: '000000' } })).status, 400);
  assert.deepEqual((await a.call('POST', '/2fa/disable', { body: { password: PASSWORD, code } })).json, { enabled: false });
  assert.equal((await ctx.login('a@example.com')).status, 200);
});

// ------------------------------------------------------------------ API keys

test('API keys: shown once, usable as credentials, listed without the secret', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('a@example.com');
  const created = await a.call('POST', '/api-keys', { body: { name: 'ci' } });
  assert.equal(created.status, 201);
  assert.match(created.json.key, /^sk_live_[0-9a-f]{8}_[A-Za-z0-9_-]{43}$/);
  assert.equal(created.json.prefix, created.json.key.slice(8, 16));
  const me = await ctx.call('GET', '/me', { token: created.json.key });
  assert.equal(me.status, 200);
  assert.equal(me.json.email, 'a@example.com');
  ctx.advance(5000);
  await ctx.call('GET', '/me', { token: created.json.key });
  const list = await a.call('GET', '/api-keys');
  assert.equal(list.status, 200);
  assert.equal(list.json.data.length, 1);
  assert.deepEqual({ id: list.json.data[0].id, name: list.json.data[0].name, prefix: list.json.data[0].prefix, lastUsedAt: list.json.data[0].lastUsedAt }, { id: created.json.id, name: 'ci', prefix: created.json.prefix, lastUsedAt: ctx.clock.t });
  assert.doesNotMatch(list.text, /sk_live_[0-9a-f]{8}_[A-Za-z0-9_-]{20}/);
  assert.equal((await a.call('POST', '/api-keys', { body: {} })).status, 400);
});

test('API keys cannot manage credentials; revoked and invalid keys are rejected', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('a@example.com');
  const { json: key } = await a.call('POST', '/api-keys', { body: { name: 'ci' } });
  for (const [m, p] of [['POST', '/api-keys'], ['GET', '/api-keys'], ['POST', '/logout'], ['POST', '/2fa/setup']]) assert.equal((await ctx.call(m, p, { token: key.key, body: m === 'POST' ? { name: 'x' } : undefined })).status, 401, `${m} ${p}`);
  assert.equal((await ctx.call('GET', '/me', { token: `${key.key}x` })).status, 401);
  assert.equal((await ctx.call('GET', '/me', { token: 'sk_live_deadbeef_nothing' })).status, 401);
  assert.equal((await a.call('DELETE', `/api-keys/${key.id}`)).status, 204);
  assert.equal((await ctx.call('GET', '/me', { token: key.key })).status, 401);
  assert.equal((await a.call('DELETE', `/api-keys/${key.id}`)).status, 404);
  assert.deepEqual((await a.call('GET', '/api-keys')).json.data, []);
});

test('API keys are private to their owner', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('a@example.com');
  const b = await ctx.user('b@example.com');
  const { json: key } = await a.call('POST', '/api-keys', { body: { name: 'ci' } });
  assert.equal((await b.call('DELETE', `/api-keys/${key.id}`)).status, 404);
  assert.equal((await ctx.call('GET', '/me', { token: key.key })).json.email, 'a@example.com');
  assert.deepEqual((await b.call('GET', '/api-keys')).json.data, []);
});

// ------------------------------------------------------------------ organizations and roles

test('organizations: create, list, and tenant isolation', async (t) => {
  const ctx = await boot(t);
  const a = await ctx.user('a@example.com');
  const b = await ctx.user('b@example.com');
  const created = await a.call('POST', '/orgs', { body: { name: 'Acme Inc' } });
  assert.equal(created.status, 201);
  assert.deepEqual([created.json.name, created.json.role], ['Acme Inc', 'owner']);
  assert.equal((await a.call('GET', '/orgs')).json.data.length, 2);
  assert.equal((await a.call('POST', '/orgs', { body: { name: '' } })).status, 400);
  for (const [m, p, body] of [['GET', `/orgs/${created.json.id}/members`], ['POST', `/orgs/${created.json.id}/members`, { email: 'b@example.com' }], ['PATCH', `/orgs/${created.json.id}/members/${a.userId}`, { role: 'admin' }], ['DELETE', `/orgs/${created.json.id}/members/${a.userId}`], ['GET', '/orgs/not-a-real-id/members']]) {
    assert.equal((await b.call(m, p, { body })).status, 404, `${m} ${p}`);
  }
  assert.equal((await ctx.call('GET', `/orgs/${created.json.id}/members`)).status, 401);
});

async function team(t) {
  const ctx = await boot(t);
  const owner = await ctx.user('owner@example.com', { orgName: 'Team' });
  const people = {};
  for (const n of ['admin', 'member', 'other', 'fresh']) people[n] = await ctx.user(`${n}@example.com`);
  const orgId = owner.orgId;
  const add = (who, email, role) => who.call('POST', `/orgs/${orgId}/members`, { body: role ? { email, role } : { email } });
  assert.equal((await add(owner, 'admin@example.com', 'admin')).status, 201);
  assert.equal((await add(owner, 'member@example.com')).status, 201);
  return { ctx, owner, ...people, orgId, add };
}

test('members: listing is available to every member', async (t) => {
  const { owner, member, orgId } = await team(t);
  const r = await member.call('GET', `/orgs/${orgId}/members`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.data.map((m) => [m.email, m.role]), [['admin@example.com', 'admin'], ['member@example.com', 'member'], ['owner@example.com', 'owner']]);
  assert.equal((await owner.call('GET', `/orgs/${orgId}/members`)).json.data.length, 3);
});

test('members: who may add whom', async (t) => {
  const { owner, admin, member, other, fresh, orgId, add } = await team(t);
  assert.equal((await add(member, 'other@example.com')).status, 403, 'members cannot add');
  assert.equal((await add(admin, 'other@example.com')).status, 201, 'admins add members');
  assert.equal((await add(admin, 'fresh@example.com', 'admin')).status, 403, 'only the owner adds admins');
  assert.equal((await add(owner, 'fresh@example.com', 'owner')).status, 400);
  assert.equal((await add(owner, 'fresh@example.com', 'wizard')).status, 400);
  assert.equal((await add(owner, 'ghost@example.com')).json.error.code, 'user_not_found');
  assert.equal((await add(owner, 'member@example.com')).status, 409);
  assert.equal((await add(owner, 'fresh@example.com', 'admin')).status, 201);
  assert.equal((await fresh.call('GET', `/orgs/${orgId}/members`)).status, 200);
  assert.equal((await other.call('GET', `/orgs/${orgId}/members`)).status, 200);
});

test('members: only the owner changes roles, and never the owner\'s', async (t) => {
  const { owner, admin, member, other, orgId } = await team(t);
  const patch = (who, id, role) => who.call('PATCH', `/orgs/${orgId}/members/${id}`, { body: { role } });
  assert.equal((await patch(admin, member.userId, 'admin')).status, 403);
  assert.equal((await patch(member, member.userId, 'admin')).status, 403);
  assert.deepEqual((await patch(owner, member.userId, 'admin')).json, { userId: member.userId, role: 'admin' });
  assert.equal((await patch(owner, owner.userId, 'member')).json.error.code, 'cannot_change_owner');
  assert.equal((await patch(owner, member.userId, 'owner')).status, 400);
  assert.equal((await patch(owner, other.userId, 'admin')).status, 404, 'not a member');
  assert.equal((await member.call('GET', `/orgs/${orgId}/members`)).json.data.find((m) => m.userId === member.userId).role, 'admin');
});

test('members: removal rules', async (t) => {
  const { owner, admin, member, other, orgId, add } = await team(t);
  await add(owner, 'other@example.com', 'admin');
  const remove = (who, id) => who.call('DELETE', `/orgs/${orgId}/members/${id}`);
  assert.equal((await remove(member, other.userId)).status, 403, 'members cannot remove others');
  assert.equal((await remove(admin, owner.userId)).status, 403, 'nobody removes the owner');
  assert.equal((await remove(admin, other.userId)).status, 403, 'admins cannot remove admins');
  assert.equal((await remove(owner, 'nobody')).status, 404);
  assert.equal((await remove(admin, member.userId)).status, 204, 'admins remove members');
  assert.equal((await member.call('GET', `/orgs/${orgId}/members`)).status, 404, 'removed members lose access');
  assert.equal((await remove(owner, owner.userId)).json.error.code, 'owner_cannot_leave');
  assert.equal((await remove(other, other.userId)).status, 204, 'anyone may leave');
  assert.equal((await remove(owner, admin.userId)).status, 204, 'the owner removes admins');
  assert.equal((await owner.call('GET', `/orgs/${orgId}/members`)).json.data.length, 1);
});

test('API keys carry their owner\'s organization permissions', async (t) => {
  const { ctx, owner, member, orgId } = await team(t);
  const memberKey = (await member.call('POST', '/api-keys', { body: { name: 'bot' } })).json.key;
  const ownerKey = (await owner.call('POST', '/api-keys', { body: { name: 'bot' } })).json.key;
  assert.equal((await ctx.call('GET', `/orgs/${orgId}/members`, { token: memberKey })).status, 200);
  assert.equal((await ctx.call('POST', `/orgs/${orgId}/members`, { token: memberKey, body: { email: 'other@example.com' } })).status, 403);
  assert.equal((await ctx.call('POST', `/orgs/${orgId}/members`, { token: ownerKey, body: { email: 'other@example.com' } })).status, 201);
});

// ------------------------------------------------------------------ HTTP behavior and secrets at rest

test('HTTP: unknown routes, wrong methods, bad bodies', async (t) => {
  const { call } = await boot(t);
  assert.equal((await call('GET', '/nope')).status, 404);
  const wrong = await call('GET', '/login');
  assert.equal(wrong.status, 405);
  assert.match(wrong.headers.get('allow'), /POST/);
  const bad = await call('POST', '/login', { body: '{not json' });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error.code, 'invalid_json');
  const big = await call('POST', '/signup', { body: JSON.stringify({ email: 'a@example.com', password: PASSWORD, pad: 'x'.repeat(120_000) }) });
  assert.equal(big.status, 413);
  assert.equal((await call('POST', '/login')).status, 401, 'an empty body is just missing credentials');
});

test('errors never leak internals', async (t) => {
  const { call } = await boot(t);
  for (const r of [await call('POST', '/token/refresh', { body: { refreshToken: "' OR 1=1 --" } }), await call('POST', '/login', { body: { email: "x' OR '1'='1", password: PASSWORD } }), await call('GET', '/orgs/%27%22/members', { token: 'x' })]) {
    assert.ok(r.status >= 400 && r.status < 500, r.text);
    assert.doesNotMatch(r.text, /SQLITE|sqlite|stack|\.mjs/i);
  }
});

test('secrets at rest: no password, token, refresh token or API key is stored in plaintext', async (t) => {
  const ctx = await boot(t);
  const password = 'plaintext-canary-password-9';
  await ctx.register('canary@example.com', { password });
  const verifyToken = ctx.tokenFor('canary@example.com', 'verify-email');
  const tokens = (await ctx.login('canary@example.com', { password })).json;
  const key = (await ctx.call('POST', '/api-keys', { token: tokens.accessToken, body: { name: 'k' } })).json.key;
  await ctx.call('POST', '/password/forgot', { body: { email: 'canary@example.com' } });
  const resetToken = ctx.tokenFor('canary@example.com', 'reset-password');
  const rotated = (await ctx.call('POST', '/token/refresh', { body: { refreshToken: tokens.refreshToken } })).json;
  const everything = dump(ctx.db);
  for (const [label, secret] of Object.entries({ password, verifyToken, resetToken, key, refresh1: tokens.refreshToken, refresh2: rotated.refreshToken, access: tokens.accessToken, keySecretPart: key.split('_').slice(3).join('_') })) {
    assert.ok(!everything.includes(secret), `${label} found in the database`);
  }
  assert.match(everything, /canary@example\.com/);
});
