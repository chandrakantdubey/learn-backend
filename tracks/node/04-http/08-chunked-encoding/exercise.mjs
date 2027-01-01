export class FramingError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'FramingError';
    this.code = code;
  }
}

export function createBodyDecoder(headers, { maxBodySize = 1048576, maxLineLength = 1024, maxTrailerBytes = 8192 } = {}) {
  throw new Error('TODO: implement createBodyDecoder');
}
