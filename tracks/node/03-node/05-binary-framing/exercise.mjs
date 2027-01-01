export function encodeFrame(payload) {
  throw new Error('TODO: implement encodeFrame');
}

export class FrameDecoder {
  constructor({ maxFrameBytes = 1048576 } = {}) {
    // TODO
  }
  push(chunk) {
    throw new Error('TODO: implement push');
  }
  get pending() {
    throw new Error('TODO: implement pending');
  }
}
