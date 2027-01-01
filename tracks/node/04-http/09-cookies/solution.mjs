const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const COOKIE_OCTETS = /^[\x21\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]*$/;
const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
const PATH_CHARS = /^[\x20-\x3a\x3c-\x7e]*$/;
const MAX_PAIR = 4096;
const MAX_ATTR = 1024;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SAME_SITE = { strict: 'Strict', lax: 'Lax', none: 'None' };

function isQuoted(v) {
  return v.length >= 2 && v.startsWith('"') && v.endsWith('"');
}

function validValue(v) {
  return COOKIE_OCTETS.test(isQuoted(v) ? v.slice(1, -1) : v);
}

function fail(message) {
  throw new TypeError(message);
}

function imfFixdate(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) fail('expires must be a valid Date');
  const year = d.getUTCFullYear();
  if (year < 1601 || year > 9999) fail('expires year out of range');
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${DAYS[d.getUTCDay()]}, ${p(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${p(year, 4)} ` +
    `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} GMT`;
}

function checkDomain(domain) {
  if (typeof domain !== 'string') fail('domain must be a string');
  const host = domain.startsWith('.') ? domain.slice(1) : domain;
  if (host.length === 0 || host.length > MAX_ATTR) fail('invalid domain length');
  if (!host.split('.').every((label) => LABEL.test(label))) fail('invalid domain');
  return host;
}

function checkPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/')) fail('path must start with /');
  if (path.length > MAX_ATTR || !PATH_CHARS.test(path)) fail('invalid path');
  return path;
}

export function serializeSetCookie(name, value, options = {}) {
  const o = options ?? {};
  if (typeof name !== 'string' || !TOKEN.test(name)) fail('invalid cookie name');
  if (typeof value !== 'string' || !validValue(value)) fail('invalid cookie value');
  if (name.length + value.length > MAX_PAIR) fail('cookie too large');

  const secure = o.secure === true;
  const lower = name.toLowerCase();
  if (lower.startsWith('__secure-') && !secure) fail('__Secure- requires Secure');
  if (lower.startsWith('__host-')) {
    if (!secure) fail('__Host- requires Secure');
    if (o.path !== '/') fail('__Host- requires Path=/');
    if (o.domain !== undefined) fail('__Host- forbids Domain');
  }

  const parts = [`${name}=${value}`];
  if (o.expires !== undefined) parts.push(`Expires=${imfFixdate(o.expires)}`);
  if (o.maxAge !== undefined) {
    if (!Number.isSafeInteger(o.maxAge)) fail('maxAge must be an integer');
    parts.push(`Max-Age=${o.maxAge}`);
  }
  if (o.domain !== undefined) parts.push(`Domain=${checkDomain(o.domain)}`);
  if (o.path !== undefined) parts.push(`Path=${checkPath(o.path)}`);
  if (secure) parts.push('Secure');
  if (o.httpOnly === true) parts.push('HttpOnly');
  if (o.sameSite !== undefined) {
    const canonical = typeof o.sameSite === 'string' ? SAME_SITE[o.sameSite.toLowerCase()] : undefined;
    if (!canonical) fail('invalid sameSite');
    if (canonical === 'None' && !secure) fail('SameSite=None requires Secure');
    parts.push(`SameSite=${canonical}`);
  }
  if (o.partitioned === true) {
    if (!secure) fail('Partitioned requires Secure');
    parts.push('Partitioned');
  }
  return parts.join('; ');
}

const trimOws = (s) => s.replace(/^[ \t]+|[ \t]+$/g, '');

export function parseCookieHeader(header) {
  if (typeof header !== 'string' || header === '') return [];
  const pairs = [];
  for (const piece of header.split(';')) {
    const eq = piece.indexOf('=');
    if (eq === -1) continue;
    const name = trimOws(piece.slice(0, eq));
    const raw = trimOws(piece.slice(eq + 1));
    if (!TOKEN.test(name) || !validValue(raw)) continue;
    if (name.length + raw.length > MAX_PAIR) continue;
    pairs.push({ name, value: isQuoted(raw) ? raw.slice(1, -1) : raw });
  }
  return pairs;
}
