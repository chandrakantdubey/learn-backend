import { createHash } from 'node:crypto';

const specificity = (type) => (type === '*/*' ? 0 : type.endsWith('/*') ? 1 : 2);

export function parseAccept(header) {
  if (!header || !header.trim()) return [{ type: '*/*', q: 1 }];
  const items = header.split(',').map((part, index) => {
    const [rawType, ...params] = part.trim().split(';');
    let q = 1;
    for (const p of params) {
      const [k, v] = p.split('=').map((s) => s.trim());
      if (k === 'q') {
        const n = Number(v);
        q = Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
      }
    }
    return { type: rawType.trim().toLowerCase(), q, index };
  }).filter((x) => x.type);
  items.sort((a, b) => b.q - a.q || specificity(b.type) - specificity(a.type) || a.index - b.index);
  return items.map(({ type, q }) => ({ type, q }));
}

function effectiveQ(ranges, type) {
  let best = null;
  for (const r of ranges) {
    const matches = r.type === type || r.type === '*/*' || (r.type.endsWith('/*') && type.startsWith(r.type.slice(0, -1)));
    if (matches && (best === null || specificity(r.type) > specificity(best.type))) best = r;
  }
  return best ? best.q : 0;
}

export function negotiate(header, available) {
  const ranges = parseAccept(header);
  let winner = null;
  let winnerQ = 0;
  for (const type of available) {
    const q = effectiveQ(ranges, type.toLowerCase());
    if (q > winnerQ) {
      winner = type;
      winnerQ = q;
    }
  }
  return winner;
}

export function etagFor(body, { weak = false } = {}) {
  const digest = createHash('sha256').update(body).digest().subarray(0, 16).toString('base64url');
  return `${weak ? 'W/' : ''}"${digest}"`;
}

const stripWeak = (tag) => tag.trim().replace(/^W\//, '');
const parseTags = (header) => header.split(',').map((s) => s.trim()).filter(Boolean);

export function isNotModified(ifNoneMatch, currentEtag) {
  if (!ifNoneMatch) return false;
  const tags = parseTags(ifNoneMatch);
  if (tags.includes('*')) return true;
  return tags.some((t) => stripWeak(t) === stripWeak(currentEtag));
}

export function isPreconditionMet(ifMatch, currentEtag) {
  if (ifMatch === undefined || ifMatch === null) return true;
  const tags = parseTags(ifMatch);
  if (tags.includes('*')) return true;
  if (currentEtag.startsWith('W/')) return false;
  return tags.some((t) => !t.startsWith('W/') && t === currentEtag);
}

export function cacheControl({ maxAge, scope, noStore, noCache, immutable, staleWhileRevalidate } = {}) {
  if (noStore) return 'no-store';
  const parts = [];
  if (scope === 'public' || scope === 'private') parts.push(scope);
  if (noCache) parts.push('no-cache');
  if (maxAge !== undefined) parts.push(`max-age=${maxAge}`);
  if (staleWhileRevalidate !== undefined) parts.push(`stale-while-revalidate=${staleWhileRevalidate}`);
  if (immutable) parts.push('immutable');
  return parts.join(', ');
}
