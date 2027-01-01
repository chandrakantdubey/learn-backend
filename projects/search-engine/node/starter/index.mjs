export const STOP_WORDS = new Set('a an and are as at be but by for if in into is it no not of on or such that the their then there these they this to was will with'.split(' '));

export function tokenize(text) {
  throw new Error('TODO: tokenize');
}

export function createIndex({ k1 = 1.2, b = 0.75 } = {}) {
  return {
    add(id, text) { throw new Error('TODO: add'); },
    remove(id) { throw new Error('TODO: remove'); },
    search(query, options = {}) { throw new Error('TODO: search'); },
    suggest(prefix, limit = 5) { throw new Error('TODO: suggest'); },
    stats() { throw new Error('TODO: stats'); },
    serialize() { throw new Error('TODO: serialize'); },
  };
}

export function loadIndex(json) {
  throw new Error('TODO: loadIndex');
}
