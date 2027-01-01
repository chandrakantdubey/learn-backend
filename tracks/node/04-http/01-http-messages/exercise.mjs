export class HttpParseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'HttpParseError';
  }
}

export function parseRequest(raw) {
  throw new Error('TODO: implement parseRequest');
}

export function formatResponse({ status, headers = {}, body = '' }) {
  throw new Error('TODO: implement formatResponse');
}
