export const STOP_WORDS = new Set('a an and are as at be but by for if in into is it no not of on or such that the their then there these they this to was will with'.split(' '));

export function tokenize(text) {
  const tokens = [];
  let position = 0;
  for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const term = m[0].toLowerCase();
    if (!STOP_WORDS.has(term)) tokens.push({ term, position, start: m.index, end: m.index + m[0].length });
    position++;
  }
  return tokens;
}

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function parseQuery(query) {
  const clauses = [];
  const seen = new Set();
  for (const m of query.matchAll(/([+-]?)(?:"([^"]*)"|(\S+))/g)) {
    const text = m[2] ?? m[3];
    const tokens = tokenize(text);
    if (tokens.length === 0) continue;
    const base = tokens[0].position;
    const mode = m[1] === '+' ? 'must' : m[1] === '-' ? 'not' : 'should';
    const terms = tokens.map((t) => ({ term: t.term, offset: t.position - base }));
    const key = `${mode}|${terms.map((t) => `${t.term}:${t.offset}`).join(' ')}`;
    if (!seen.has(key)) {
      seen.add(key);
      clauses.push({ mode, terms });
    }
  }
  return clauses;
}

export function createIndex({ k1 = 1.2, b = 0.75 } = {}) {
  const postings = new Map(); // term -> Map(id -> positions[])
  const docs = new Map(); // id -> { text, length, terms: Set }
  let totalLength = 0;

  function remove(id) {
    const doc = docs.get(id);
    if (!doc) return false;
    for (const term of doc.terms) {
      const list = postings.get(term);
      list.delete(id);
      if (list.size === 0) postings.delete(term);
    }
    totalLength -= doc.length;
    docs.delete(id);
    return true;
  }

  function add(id, text) {
    remove(id);
    const tokens = tokenize(text);
    const terms = new Set();
    for (const t of tokens) {
      if (!postings.has(t.term)) postings.set(t.term, new Map());
      const list = postings.get(t.term);
      if (!list.has(id)) list.set(id, []);
      list.get(id).push(t.position);
      terms.add(t.term);
    }
    docs.set(id, { text, length: tokens.length, terms });
    totalLength += tokens.length;
  }

  // Map(docId -> tf) for one clause
  function matches(clause) {
    const result = new Map();
    const first = postings.get(clause.terms[0].term);
    if (!first) return result;
    if (clause.terms.length === 1) {
      for (const [id, positions] of first) result.set(id, positions.length);
      return result;
    }
    const others = clause.terms.slice(1).map((t) => ({ offset: t.offset, list: postings.get(t.term) }));
    if (others.some((o) => !o.list)) return result;
    for (const [id, positions] of first) {
      if (others.some((o) => !o.list.has(id))) continue;
      const sets = others.map((o) => new Set(o.list.get(id)));
      let count = 0;
      for (const p of positions) {
        if (others.every((o, i) => sets[i].has(p + o.offset))) count++;
      }
      if (count) result.set(id, count);
    }
    return result;
  }

  function search(query, { limit = 10, snippets = false } = {}) {
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be an integer >= 1');
    const clauses = parseQuery(query);
    const positive = clauses.filter((c) => c.mode !== 'not');
    if (positive.length === 0 || docs.size === 0) return [];
    const N = docs.size;
    const avgdl = totalLength / N || 1;
    const evaluated = clauses.map((c) => ({ ...c, tf: matches(c) }));

    const excluded = new Set();
    for (const c of evaluated) if (c.mode === 'not') for (const id of c.tf.keys()) excluded.add(id);
    const musts = evaluated.filter((c) => c.mode === 'must');
    const scores = new Map();
    for (const c of evaluated.filter((x) => x.mode !== 'not')) {
      const n = c.tf.size;
      if (n === 0) continue;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      for (const [id, tf] of c.tf) {
        const dl = docs.get(id).length;
        const norm = (tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * dl) / avgdl));
        scores.set(id, (scores.get(id) ?? 0) + idf * norm);
      }
    }
    const results = [...scores]
      .filter(([id]) => !excluded.has(id) && musts.every((c) => c.tf.has(id)))
      .map(([id, score]) => ({ id, score }))
      .sort((a, b2) => b2.score - a.score || (a.id < b2.id ? -1 : a.id > b2.id ? 1 : 0))
      .slice(0, limit);
    if (snippets) {
      const wanted = new Set(positive.flatMap((c) => c.terms.map((t) => t.term)));
      for (const r of results) r.snippet = snippetFor(docs.get(r.id).text, wanted);
    }
    return results;
  }

  function snippetFor(text, wanted) {
    const tokens = tokenize(text);
    const first = tokens.find((t) => wanted.has(t.term));
    if (!first) return escapeHtml(text.slice(0, 60)) + (text.length > 60 ? '…' : '');
    const from = Math.max(0, first.start - 30);
    const to = Math.min(text.length, first.end + 30);
    let out = from > 0 ? '…' : '';
    let cursor = from;
    for (const t of tokens) {
      if (t.start < from || t.end > to || !wanted.has(t.term)) continue;
      out += escapeHtml(text.slice(cursor, t.start)) + `<b>${escapeHtml(text.slice(t.start, t.end))}</b>`;
      cursor = t.end;
    }
    out += escapeHtml(text.slice(cursor, to));
    return out + (to < text.length ? '…' : '');
  }

  return {
    add,
    remove,
    search,
    suggest(prefix, limit = 5) {
      const p = prefix.toLowerCase();
      return [...postings].filter(([term]) => term.startsWith(p)).sort((a, b2) => b2[1].size - a[1].size || (a[0] < b2[0] ? -1 : 1)).slice(0, limit).map(([term]) => term);
    },
    stats: () => ({ documents: docs.size, terms: postings.size, avgDocLength: docs.size ? totalLength / docs.size : 0 }),
    serialize: () => JSON.stringify({ k1, b, docs: [...docs].map(([id, d]) => [id, d.text]) }),
  };
}

export function loadIndex(json) {
  const data = JSON.parse(json);
  const index = createIndex({ k1: data.k1, b: data.b });
  for (const [id, text] of data.docs) index.add(id, text);
  return index;
}
