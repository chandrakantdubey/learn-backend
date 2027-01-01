export class DecodeError extends Error {
  constructor(offset) {
    super(`invalid UTF-8 at byte ${offset}`);
    this.name = 'DecodeError';
    this.offset = offset;
  }
}

const REPLACEMENT = 0xfffd;

export function encode(codePoints) {
  const out = [];
  for (const cp of codePoints) {
    if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
      throw new RangeError(`not a Unicode scalar value: ${cp}`);
    }
    if (cp < 0x80) {
      out.push(cp);
    } else if (cp < 0x800) {
      out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
  }
  return Uint8Array.from(out);
}

// The state machine from the WHATWG Encoding Standard. The allowed range of the
// next continuation byte is narrowed after E0, ED, F0 and F4, which is what
// rejects overlong forms, surrogates and values above U+10FFFF.
export class Utf8Decoder {
  #fatal;
  #offset = 0; // stream offset of the next byte to read
  #start = 0; // stream offset of the first byte of the sequence in progress
  #needed = 0;
  #seen = 0;
  #cp = 0;
  #lower = 0x80;
  #upper = 0xbf;

  constructor({ fatal = false } = {}) {
    this.#fatal = fatal;
  }

  #reset() {
    this.#needed = 0;
    this.#seen = 0;
    this.#cp = 0;
    this.#lower = 0x80;
    this.#upper = 0xbf;
  }

  #fail(out, offset) {
    this.#reset();
    if (this.#fatal) {
      this.#offset = 0;
      throw new DecodeError(offset);
    }
    out.push(REPLACEMENT);
  }

  write(chunk) {
    const out = [];
    for (let i = 0; i < chunk.length; ) {
      const b = chunk[i];
      if (this.#needed === 0) {
        this.#start = this.#offset;
        if (b <= 0x7f) {
          out.push(b);
        } else if (b >= 0xc2 && b <= 0xdf) {
          this.#needed = 1;
          this.#cp = b & 0x1f;
        } else if (b >= 0xe0 && b <= 0xef) {
          if (b === 0xe0) this.#lower = 0xa0;
          if (b === 0xed) this.#upper = 0x9f;
          this.#needed = 2;
          this.#cp = b & 0x0f;
        } else if (b >= 0xf0 && b <= 0xf4) {
          if (b === 0xf0) this.#lower = 0x90;
          if (b === 0xf4) this.#upper = 0x8f;
          this.#needed = 3;
          this.#cp = b & 0x07;
        } else {
          this.#fail(out, this.#start);
        }
      } else if (b < this.#lower || b > this.#upper) {
        // End of the maximal subpart: replace it, then read b again as a new start.
        this.#fail(out, this.#start);
        continue;
      } else {
        this.#lower = 0x80;
        this.#upper = 0xbf;
        this.#cp = (this.#cp << 6) | (b & 0x3f);
        if (++this.#seen === this.#needed) {
          out.push(this.#cp);
          this.#reset();
        }
      }
      i++;
      this.#offset++;
    }
    return out;
  }

  end() {
    const out = [];
    const pending = this.#needed !== 0;
    const start = this.#start;
    this.#offset = 0;
    if (pending) {
      this.#fail(out, start);
    }
    this.#reset();
    return out;
  }
}

export function decodeCodePoints(bytes, { fatal = false } = {}) {
  const decoder = new Utf8Decoder({ fatal });
  return [...decoder.write(bytes), ...decoder.end()];
}
