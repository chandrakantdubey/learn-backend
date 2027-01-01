export class FramingError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'FramingError';
    this.code = code;
  }
}

const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const CHUNK_SIZE_LINE = /^([0-9a-f]+)(?:[ \t]*;.*)?$/i;
const MAX_HEX_DIGITS = 15;
const CR = 13;
const LF = 10;

// Decides the framing from the headers: { kind: 'none' | 'length' | 'chunked', length }.
function chooseFraming(headers, maxBodySize) {
  const transferEncoding = [];
  const contentLength = [];
  for (const [name, value] of headers) {
    const lower = name.toLowerCase();
    if (lower === 'transfer-encoding') transferEncoding.push(value);
    else if (lower === 'content-length') contentLength.push(value);
  }

  if (transferEncoding.length > 0 && contentLength.length > 0) {
    throw new FramingError('conflicting_framing', 'both Transfer-Encoding and Content-Length');
  }

  if (transferEncoding.length > 0) {
    const codings = transferEncoding.join(',').split(',').map((s) => s.trim().toLowerCase());
    if (codings.length !== 1 || codings[0] !== 'chunked') {
      throw new FramingError('unsupported_transfer_encoding');
    }
    return { kind: 'chunked' };
  }

  if (contentLength.length > 0) {
    const values = contentLength.join(',').split(',').map((s) => s.replace(/^[ \t]+|[ \t]+$/g, ''));
    for (const v of values) {
      if (!/^[0-9]+$/.test(v) || !Number.isSafeInteger(Number(v))) {
        throw new FramingError('invalid_content_length');
      }
    }
    if (new Set(values).size > 1) throw new FramingError('conflicting_content_length');
    const length = Number(values[0]);
    if (length > maxBodySize) throw new FramingError('body_too_large');
    return { kind: 'length', length };
  }

  return { kind: 'none' };
}

class BodyDecoder {
  #maxBodySize;
  #maxLineLength;
  #maxTrailerBytes;
  #state;
  #remaining = 0; // data bytes left in the current chunk, or in a Content-Length body
  #total = 0; // decoded chunked bytes so far
  #line = []; // bytes of the current chunk size or trailer line
  #crlfSeen = 0; // how many bytes of the CRLF after chunk data have been seen
  #trailerBytes = 0;
  #trailers = [];
  #error = null;

  constructor(framing, maxBodySize, maxLineLength, maxTrailerBytes) {
    this.#maxBodySize = maxBodySize;
    this.#maxLineLength = maxLineLength;
    this.#maxTrailerBytes = maxTrailerBytes;
    if (framing.kind === 'chunked') {
      this.#state = 'size';
    } else if (framing.kind === 'length' && framing.length > 0) {
      this.#state = 'length';
      this.#remaining = framing.length;
    } else {
      this.#state = 'done';
    }
  }

  get done() { return this.#state === 'done'; }
  get trailers() { return this.#trailers.map((t) => [...t]); }

  write(input) {
    if (this.#error) throw this.#error;
    const buf = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
    try {
      return this.#consume(buf);
    } catch (err) {
      this.#error = err;
      throw err;
    }
  }

  end() {
    if (this.#state !== 'done') throw new FramingError('incomplete_body');
  }

  #consume(buf) {
    const out = [];
    let i = 0;
    while (i < buf.length && this.#state !== 'done') {
      switch (this.#state) {
        case 'length':
        case 'data': {
          const n = Math.min(this.#remaining, buf.length - i);
          out.push(buf.subarray(i, i + n));
          i += n;
          this.#remaining -= n;
          if (this.#remaining === 0) this.#state = this.#state === 'length' ? 'done' : 'data-end';
          break;
        }
        case 'data-end': {
          const expected = this.#crlfSeen === 0 ? CR : LF;
          if (buf[i] !== expected) throw new FramingError('missing_chunk_crlf');
          i += 1;
          this.#crlfSeen += 1;
          if (this.#crlfSeen === 2) {
            this.#crlfSeen = 0;
            this.#state = 'size';
          }
          break;
        }
        default: { // 'size' or 'trailer': accumulate one line
          const byte = buf[i++];
          if (this.#state === 'trailer') {
            this.#trailerBytes += 1;
            if (this.#trailerBytes > this.#maxTrailerBytes) throw new FramingError('trailers_too_large');
          }
          if (byte === LF) {
            this.#finishLine();
          } else {
            this.#line.push(byte);
            if (this.#line.length > this.#maxLineLength) throw new FramingError('line_too_long');
          }
        }
      }
    }
    return { data: Buffer.concat(out), done: this.#state === 'done', rest: buf.subarray(i) };
  }

  // Called with the line bytes (LF not included) once an LF has arrived.
  #finishLine() {
    const bytes = this.#line;
    this.#line = [];
    const code = this.#state === 'size' ? 'invalid_chunk_size' : 'invalid_trailer';
    if (bytes.at(-1) !== CR) throw new FramingError(code, 'line must end with CRLF');
    const text = Buffer.from(bytes.slice(0, -1)).toString('latin1');
    if (text.includes('\r') || text.includes('\n')) throw new FramingError(code, 'stray CR or LF');
    if (this.#state === 'size') this.#chunkSize(text);
    else this.#trailerLine(text);
  }

  #chunkSize(text) {
    const match = CHUNK_SIZE_LINE.exec(text);
    if (!match || match[1].length > MAX_HEX_DIGITS) throw new FramingError('invalid_chunk_size');
    const size = parseInt(match[1], 16);
    if (this.#total + size > this.#maxBodySize) throw new FramingError('body_too_large');
    this.#total += size;
    if (size === 0) {
      this.#state = 'trailer';
    } else {
      this.#remaining = size;
      this.#state = 'data';
    }
  }

  #trailerLine(text) {
    if (text === '') {
      this.#state = 'done';
      return;
    }
    const colon = text.indexOf(':');
    const name = colon < 0 ? '' : text.slice(0, colon);
    if (!TOKEN.test(name)) throw new FramingError('invalid_trailer');
    const lower = name.toLowerCase();
    if (lower === 'content-length' || lower === 'transfer-encoding') throw new FramingError('invalid_trailer');
    this.#trailers.push([lower, text.slice(colon + 1).replace(/^[ \t]+|[ \t]+$/g, '')]);
  }
}

export function createBodyDecoder(headers, { maxBodySize = 1048576, maxLineLength = 1024, maxTrailerBytes = 8192 } = {}) {
  const framing = chooseFraming(headers, maxBodySize);
  return new BodyDecoder(framing, maxBodySize, maxLineLength, maxTrailerBytes);
}
