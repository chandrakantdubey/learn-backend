import net from 'node:net';

export const DEFAULT_MAX_FRAME_SIZE = 1024 * 1024;
const HEADER = 4;

export class FrameTooLargeError extends Error {
  constructor(size, max) {
    super(`frame of ${size} bytes exceeds the limit of ${max}`);
    this.name = 'FrameTooLargeError';
    this.code = 'FRAME_TOO_LARGE';
    this.frames = [];
  }
}

export class TruncatedFrameError extends Error {
  constructor(pending) {
    super(`stream ended inside a frame (${pending} bytes buffered)`);
    this.name = 'TruncatedFrameError';
    this.code = 'FRAME_TRUNCATED';
  }
}

export function encodeFrame(payload, { maxFrameSize = DEFAULT_MAX_FRAME_SIZE } = {}) {
  if (!(payload instanceof Uint8Array)) throw new TypeError('payload must be a Buffer or Uint8Array');
  if (payload.length > maxFrameSize) throw new FrameTooLargeError(payload.length, maxFrameSize);
  const out = Buffer.allocUnsafe(HEADER + payload.length);
  out.writeUInt32BE(payload.length, 0);
  out.set(payload, HEADER);
  return out;
}

export function createFrameDecoder({ maxFrameSize = DEFAULT_MAX_FRAME_SIZE } = {}) {
  let buffered = Buffer.alloc(0);
  let failure = null;

  return {
    push(chunk) {
      if (failure) throw failure;
      buffered = buffered.length === 0 ? Buffer.from(chunk) : Buffer.concat([buffered, chunk]);
      const frames = [];
      while (buffered.length >= HEADER) {
        const size = buffered.readUInt32BE(0);
        if (size > maxFrameSize) {
          failure = new FrameTooLargeError(size, maxFrameSize);
          failure.frames = frames;
          throw failure;
        }
        if (buffered.length < HEADER + size) break;
        frames.push(Buffer.from(buffered.subarray(HEADER, HEADER + size)));
        buffered = buffered.subarray(HEADER + size);
      }
      return frames;
    },
    end() {
      if (failure) throw failure;
      if (buffered.length > 0) throw new TruncatedFrameError(buffered.length);
    },
    get pending() {
      return buffered.length;
    },
  };
}

export async function startEchoServer({ host = '127.0.0.1', port = 0, maxFrameSize = DEFAULT_MAX_FRAME_SIZE } = {}) {
  const sockets = new Set();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    const decoder = createFrameDecoder({ maxFrameSize });
    socket.on('data', (chunk) => {
      try {
        for (const frame of decoder.push(chunk)) socket.write(encodeFrame(frame, { maxFrameSize }));
      } catch (err) {
        for (const frame of err.frames ?? []) socket.write(encodeFrame(frame, { maxFrameSize }));
        socket.destroy();
      }
    });
    socket.on('end', () => {
      try { decoder.end(); } catch { /* truncated input: nothing more to echo */ }
      socket.end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  return {
    port: server.address().port,
    close() {
      return new Promise((resolve) => {
        server.close(() => resolve());
        for (const socket of sockets) socket.destroy();
      });
    },
  };
}

export function sendFrames({ host = '127.0.0.1', port, maxFrameSize = DEFAULT_MAX_FRAME_SIZE }, payloads) {
  return new Promise((resolve, reject) => {
    let wire;
    try {
      wire = Buffer.concat(payloads.map((p) => encodeFrame(p, { maxFrameSize })));
    } catch (err) {
      return reject(err);
    }
    if (payloads.length === 0) return resolve([]);
    const decoder = createFrameDecoder({ maxFrameSize });
    const replies = [];
    let settled = false;
    const socket = net.connect({ host, port });
    const finish = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err); else resolve(replies);
    };
    socket.write(wire);
    socket.on('data', (chunk) => {
      try {
        replies.push(...decoder.push(chunk));
      } catch (err) {
        return finish(err);
      }
      if (replies.length >= payloads.length) finish();
    });
    socket.on('error', finish);
    socket.on('close', () => finish(new Error(`connection closed after ${replies.length} of ${payloads.length} replies`)));
  });
}
