export class DecodeError extends Error {
  constructor(offset) {
    super(`invalid UTF-8 at byte ${offset}`);
    this.name = 'DecodeError';
    this.offset = offset;
  }
}

// Returns the UTF-8 bytes (Uint8Array) of an array of code points.
// Throws RangeError for anything that is not a Unicode scalar value.
export function encode(codePoints) {
  throw new Error('TODO: implement encode');
}

// Incremental decoder. write(chunk) returns the code points completed by this
// chunk, end() flushes a truncated sequence.
export class Utf8Decoder {
  constructor({ fatal = false } = {}) {
    throw new Error('TODO: implement the constructor');
  }

  write(chunk) {
    throw new Error('TODO: implement write');
  }

  end() {
    throw new Error('TODO: implement end');
  }
}

// Decodes a whole Uint8Array into an array of code points.
export function decodeCodePoints(bytes, { fatal = false } = {}) {
  throw new Error('TODO: implement decodeCodePoints');
}
