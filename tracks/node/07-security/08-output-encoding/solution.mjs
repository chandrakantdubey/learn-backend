import { randomBytes } from 'node:crypto';

const text = (value) => (value === null || value === undefined ? '' : String(value));

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return text(value).replace(/[&<>"']/g, (c) => HTML_ENTITIES[c]);
}

// Everything except letters, digits and ", . _ -" becomes a numeric entity,
// so the result is safe in quoted and unquoted attribute values. Non-ASCII is kept.
export function escapeAttr(value) {
  return text(value).replace(/[\u0000-\u002b\u002f\u003a-\u0040\u005b-\u005e\u0060\u007b-\u007f]/g, (c) => {
    return `&#x${c.charCodeAt(0).toString(16).toUpperCase()};`;
  });
}

function unicodeEscape(c) {
  return `\\u${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
}

export function escapeJsString(value) {
  return text(value).replace(/[\\'"`<>&$\u0000-\u001f\u007f\u2028\u2029]/g, (c) => {
    return c === '\\' ? '\\\\' : unicodeEscape(c);
  });
}

const ALLOWED_SCHEMES = new Set(['http', 'https', 'mailto']);

export function safeUrl(url) {
  // Browsers ignore tab, CR and LF anywhere in a URL and trim leading/trailing controls and spaces.
  let s = text(url).replace(/[\t\n\r]/g, '');
  s = s.replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, '');
  if (s === '' || /[\u0000-\u001f\u007f]/.test(s)) return null;
  const end = s.search(/[/?#]/);
  const prefix = end === -1 ? s : s.slice(0, end);
  if (prefix.includes('&')) return null; // possible character reference in the scheme
  const colon = prefix.indexOf(':');
  if (colon === -1) return s; // relative reference
  return ALLOWED_SCHEMES.has(prefix.slice(0, colon).toLowerCase()) ? s : null;
}

const CONTEXTS = {
  html: escapeHtml,
  attr: escapeAttr,
  js: escapeJsString,
  url: (value) => escapeAttr(safeUrl(value) ?? '#'),
};
const PATH = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;

function lookup(data, path) {
  let value = data;
  for (const key of path.split('.')) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) return '';
    value = value[key];
  }
  return value;
}

export function renderTemplate(template, data) {
  let out = '';
  let pos = 0;
  for (;;) {
    const open = template.indexOf('{{', pos);
    if (open === -1) return out + template.slice(pos);
    const close = template.indexOf('}}', open + 2);
    if (close === -1) throw new Error('unclosed {{');
    out += template.slice(pos, open);
    const tag = template.slice(open + 2, close).trim();
    const colon = tag.indexOf(':');
    const context = colon === -1 ? 'html' : tag.slice(0, colon).trim();
    const path = colon === -1 ? tag : tag.slice(colon + 1).trim();
    if (!Object.hasOwn(CONTEXTS, context)) throw new Error(`unknown context: ${context}`);
    if (!PATH.test(path)) throw new Error(`invalid path: ${path}`);
    out += CONTEXTS[context](lookup(data, path));
    pos = close + 2;
  }
}

export function generateNonce(random = (n) => randomBytes(n)) {
  const bytes = Buffer.from(random(16));
  if (bytes.length !== 16) throw new Error('random source returned the wrong number of bytes');
  return bytes.toString('base64');
}

const NONCE = /^[A-Za-z0-9+/]{22,}={0,2}$/;
const SOURCE = /^[^\s;,\u0000-\u001f\u007f]+$/;

function sources(name, list) {
  for (const item of list) {
    if (typeof item !== 'string' || !SOURCE.test(item)) throw new Error(`invalid ${name} source: ${item}`);
  }
  return list;
}

export function buildCsp({ nonce, imgSrc = [], connectSrc = [], reportUri } = {}) {
  if (typeof nonce !== 'string' || !NONCE.test(nonce)) throw new Error('invalid nonce');
  const directives = [
    "default-src 'self'",
    `script-src 'nonce-${nonce}' 'strict-dynamic'`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ];
  if (sources('img-src', imgSrc).length > 0) directives.push(['img-src', "'self'", ...imgSrc].join(' '));
  if (sources('connect-src', connectSrc).length > 0) directives.push(['connect-src', "'self'", ...connectSrc].join(' '));
  if (reportUri !== undefined) directives.push(`report-uri ${sources('report-uri', [reportUri])[0]}`);
  return directives.join('; ');
}
