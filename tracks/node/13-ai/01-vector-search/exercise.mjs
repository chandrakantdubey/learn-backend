export function cosineSimilarity(a, b) {
  throw new Error('TODO: cosineSimilarity');
}

export function createIndex(dimensions) {
  return {
    add(id, vector, metadata = {}) { throw new Error('TODO: add'); },
    remove(id) { throw new Error('TODO: remove'); },
    search(query, k, options = {}) { throw new Error('TODO: search'); },
    get size() { throw new Error('TODO: size'); },
  };
}
