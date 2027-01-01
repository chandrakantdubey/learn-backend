export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export async function readJsonBody(req, { limit = 1048576 } = {}) {
  throw new Error('TODO: implement readJsonBody');
}
