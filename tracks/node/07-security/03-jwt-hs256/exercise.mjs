export class JwtError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'JwtError';
    this.code = code;
  }
}

export function signJwt(payload, secret, options) {
  throw new Error('TODO: implement signJwt');
}

export function verifyJwt(token, secret, options = {}) {
  throw new Error('TODO: implement verifyJwt');
}
