export function parseCookies(header) {
  throw new Error('TODO: implement parseCookies');
}

export function serializeCookie(name, value, options = {}) {
  throw new Error('TODO: implement serializeCookie');
}

export function createSessionStore({ idleMs, now = Date.now }) {
  return {
    create(data) { throw new Error('TODO: create'); },
    get(id) { throw new Error('TODO: get'); },
    regenerate(id) { throw new Error('TODO: regenerate'); },
    destroy(id) { throw new Error('TODO: destroy'); },
    get size() { throw new Error('TODO: size'); },
  };
}
