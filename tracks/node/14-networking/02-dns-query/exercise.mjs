export const TYPES = { A: 1, CNAME: 5, AAAA: 28 };

export function encodeName(name) {
  throw new Error('TODO: encodeName');
}

export function buildQuery({ id, name, type = 'A', rd = true }) {
  throw new Error('TODO: buildQuery');
}

export function decodeResponse(buf) {
  throw new Error('TODO: decodeResponse');
}

export function addressesFor(response, name, type = 'A') {
  throw new Error('TODO: addressesFor');
}

export function resolve({ host = '127.0.0.1', port, name, type = 'A', id, timeoutMs = 2000 }) {
  throw new Error('TODO: resolve');
}
