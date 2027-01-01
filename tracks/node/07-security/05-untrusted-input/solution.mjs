import { isIP } from 'node:net';
import { resolve, sep } from 'node:path';

export function safeJoin(root, userPath) {
  const base = resolve(root);
  if (typeof userPath !== 'string' || userPath.includes('\0')) {
    throw Object.assign(new Error('invalid path'), { code: 'EPATH' });
  }
  const full = resolve(base, userPath);
  if (full !== base && !full.startsWith(base + sep)) {
    throw Object.assign(new Error('path escapes root'), { code: 'EPATH' });
  }
  return full;
}

const HTML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => HTML[c]);
}

export function isSafeRedirect(target, { allowedHosts = [] } = {}) {
  if (typeof target !== 'string' || /[\u0000-\u001f\u007f\\]/.test(target)) return false;
  if (target.startsWith('/')) return !target.startsWith('//');
  let url;
  try {
    url = new URL(target);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (url.username || url.password) return false;
  return allowedHosts.some((h) => h.toLowerCase() === url.hostname);
}

function ipv4Private(parts) {
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

function ipv6Private(host) {
  const h = host.toLowerCase();
  if (h === '::' || h === '::1') return true;
  const mapped = /^::ffff:(.+)$/.exec(h);
  if (mapped) {
    const rest = mapped[1];
    if (rest.includes('.')) return ipv4Private(rest.split('.').map(Number));
    const [hi, lo] = rest.split(':').map((x) => parseInt(x, 16));
    return ipv4Private([hi >> 8, hi & 255, lo >> 8, lo & 255]);
  }
  const first = parseInt(h.split(':')[0] || '0', 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80;
}

export function isPublicHttpUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  let host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false;
  const kind = isIP(host);
  if (kind === 4) return !ipv4Private(host.split('.').map(Number));
  if (kind === 6) return !ipv6Private(host);
  return host.length > 0;
}
