import net from 'node:net';

export class DeadlineError extends Error {
  constructor(message = 'deadline exceeded') {
    super(message);
    this.name = 'DeadlineError';
    this.code = 'DEADLINE';
  }
}

export class ClosedError extends Error {
  // partial: the bytes received before the peer closed (empty if none)
  constructor(partial = Buffer.alloc(0)) {
    super(`peer closed the connection after ${partial.length} bytes`);
    this.name = 'ClosedError';
    this.code = 'PEER_CLOSED';
    this.partial = partial;
  }
}

export class ResetError extends Error {
  constructor(cause) {
    super('connection reset by peer');
    this.name = 'ResetError';
    this.code = 'RESET';
    this.cause = cause;
  }
}

export class LineTooLongError extends Error {
  constructor(maxLength) {
    super(`line longer than ${maxLength} bytes`);
    this.name = 'LineTooLongError';
    this.code = 'LINE_TOO_LONG';
  }
}

// A point in time after which work must stop. `now` is injectable.
export function deadlineAfter(ms, now = Date.now) {
  throw new Error('TODO: implement deadlineAfter');
  // returns { at, remaining(), expired(), child(ms) }
}

// Wraps a connected socket and buffers what it receives.
export function createReader(socket) {
  return {
    async readExactly(n, deadline) {
      throw new Error('TODO: implement readExactly');
    },
    async readLine(deadline, { maxLength = 1024 } = {}) {
      throw new Error('TODO: implement readLine');
    },
  };
}

export async function writeAll(socket, data, deadline) {
  throw new Error('TODO: implement writeAll');
}

export async function connectWithin(host, port, deadline) {
  throw new Error('TODO: implement connectWithin');
}

// connect, write payload, read one line, close: all within one deadline.
export async function request(host, port, payload, deadline) {
  throw new Error('TODO: implement request');
}
