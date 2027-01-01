import { createHash } from 'node:crypto';

export const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export class ProtocolError extends Error {
  constructor(message, code = 1002) {
    super(message);
    this.name = 'ProtocolError';
    this.code = code;
  }
}

export function acceptKey(key) {
  throw new Error('TODO: acceptKey');
}

export function encodeFrame({ fin = true, opcode, payload = Buffer.alloc(0), maskKey }) {
  throw new Error('TODO: encodeFrame');
}

export class FrameParser {
  constructor({ requireMask = true, maxPayload = 1024 * 1024 } = {}) {
    // TODO
  }

  push(chunk) {
    throw new Error('TODO: FrameParser.push');
  }
}

export function createWebSocketServer({ server, maxPayload = 1024 * 1024, onConnection }) {
  throw new Error('TODO: createWebSocketServer');
}

export function attachChat(server) {
  throw new Error('TODO: attachChat');
}
