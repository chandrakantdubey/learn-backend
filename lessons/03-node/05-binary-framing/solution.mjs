export function encodeFrame(payload) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const header = Buffer.alloc(4);
  header.writeUInt32BE(body.length, 0);
  return Buffer.concat([header, body]);
}

export class FrameDecoder {
  #buffer = Buffer.alloc(0);
  #max;

  constructor({ maxFrameBytes = 1048576 } = {}) {
    this.#max = maxFrameBytes;
  }

  push(chunk) {
    this.#buffer = this.#buffer.length ? Buffer.concat([this.#buffer, chunk]) : chunk;
    const frames = [];
    while (this.#buffer.length >= 4) {
      const length = this.#buffer.readUInt32BE(0);
      if (length > this.#max) {
        throw Object.assign(new Error(`frame of ${length} bytes exceeds limit ${this.#max}`), { code: 'EFRAMETOOBIG' });
      }
      if (this.#buffer.length < 4 + length) break;
      frames.push(Buffer.from(this.#buffer.subarray(4, 4 + length)));
      this.#buffer = this.#buffer.subarray(4 + length);
    }
    return frames;
  }

  get pending() {
    return this.#buffer.length;
  }
}
