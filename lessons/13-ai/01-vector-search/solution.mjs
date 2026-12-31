export function cosineSimilarity(a, b) {
  if (a.length !== b.length) throw new RangeError('vectors must have the same length');
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function createIndex(dimensions) {
  const rows = new Map();
  return {
    add(id, vector, metadata = {}) {
      if (vector.length !== dimensions) throw new RangeError(`expected ${dimensions} dimensions`);
      rows.set(id, { vector: Array.from(vector), metadata });
    },
    remove(id) {
      return rows.delete(id);
    },
    search(query, k, { filter } = {}) {
      if (query.length !== dimensions) throw new RangeError(`expected ${dimensions} dimensions`);
      if (k < 1) return [];
      const scored = [];
      for (const [id, row] of rows) {
        if (filter && !filter(row.metadata)) continue;
        scored.push({ id, score: cosineSimilarity(query, row.vector), metadata: row.metadata });
      }
      scored.sort((x, y) => y.score - x.score || (String(x.id) < String(y.id) ? -1 : String(x.id) > String(y.id) ? 1 : 0));
      return scored.slice(0, k);
    },
    get size() {
      return rows.size;
    },
  };
}
