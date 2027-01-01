export const DEFAULT_MAX_FRAME_SIZE = 1024 * 1024;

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
  throw new Error('TODO: implement encodeFrame');
}

export function createFrameDecoder({ maxFrameSize = DEFAULT_MAX_FRAME_SIZE } = {}) {
  return {
    push(chunk) {
      throw new Error('TODO: implement push');
    },
    end() {
      throw new Error('TODO: implement end');
    },
    get pending() {
      throw new Error('TODO: implement pending');
    },
  };
}

export async function startEchoServer({ host = '127.0.0.1', port = 0, maxFrameSize = DEFAULT_MAX_FRAME_SIZE } = {}) {
  throw new Error('TODO: implement startEchoServer');
}

export async function sendFrames({ host = '127.0.0.1', port, maxFrameSize = DEFAULT_MAX_FRAME_SIZE }, payloads) {
  throw new Error('TODO: implement sendFrames');
}
