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

const RESET_CODES = new Set(['ECONNRESET', 'EPIPE']);

function classify(err) {
  return RESET_CODES.has(err?.code) ? new ResetError(err) : err;
}

export function deadlineAfter(ms, now = Date.now) {
  const at = now() + ms;
  return {
    at,
    remaining: () => Math.max(0, at - now()),
    expired: () => at - now() <= 0,
    // A sub-budget that never outlives this deadline.
    child: (childMs) => deadlineAfter(Math.min(childMs, Math.max(0, at - now())), now),
  };
}

// Resolves when `register` says so, or rejects with DeadlineError when the deadline passes.
function waitUntil(deadline, register) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new DeadlineError());
    }, deadline.remaining());
    const cleanup = register(() => {
      clearTimeout(timer);
      cleanup();
      resolve();
    }, (err) => {
      clearTimeout(timer);
      cleanup();
      reject(err);
    });
  });
}

export function createReader(socket) {
  let buffer = Buffer.alloc(0);
  let ended = false;
  let failure = null;
  let wake = null;

  const notify = () => {
    const fn = wake;
    wake = null;
    if (fn) fn();
  };
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    notify();
  });
  socket.on('end', () => { ended = true; notify(); });
  socket.on('close', () => { ended = true; notify(); });
  socket.on('error', (err) => { failure ??= classify(err); notify(); });

  const take = (length) => {
    const out = buffer.subarray(0, length);
    buffer = buffer.subarray(length);
    return out;
  };

  // Loops until `ready()` returns a result; decides what a stalled wait means.
  async function fill(deadline, ready) {
    for (;;) {
      const result = ready();
      if (result !== undefined) return result;
      if (failure) throw failure;
      if (ended) throw new ClosedError(take(buffer.length));
      if (deadline.expired()) throw new DeadlineError();
      await waitUntil(deadline, (done) => {
        wake = done;
        return () => { if (wake === done) wake = null; };
      });
    }
  }

  return {
    readExactly(n, deadline) {
      return fill(deadline, () => (buffer.length >= n ? Buffer.from(take(n)) : undefined));
    },
    readLine(deadline, { maxLength = 1024 } = {}) {
      return fill(deadline, () => {
        const i = buffer.indexOf(0x0a);
        const length = i === -1 ? buffer.length : i;
        if (length > maxLength) throw new LineTooLongError(maxLength);
        if (i === -1) return undefined;
        const line = take(i + 1).subarray(0, i);
        return line.toString('utf8').replace(/\r$/, '');
      });
    },
  };
}

export async function writeAll(socket, data, deadline) {
  if (deadline.expired()) throw new DeadlineError();
  const written = new Promise((resolve, reject) => {
    socket.write(data, (err) => (err ? reject(classify(err)) : resolve()));
  });
  written.catch(() => {});
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new DeadlineError()), deadline.remaining());
  });
  try {
    await Promise.race([written, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function connectWithin(host, port, deadline) {
  if (deadline.expired()) return Promise.reject(new DeadlineError());
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new DeadlineError());
    }, deadline.remaining());
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    const onError = (err) => {
      clearTimeout(timer);
      socket.destroy();
      reject(classify(err));
    };
    socket.once('error', onError);
  });
}

export async function request(host, port, payload, deadline) {
  const socket = await connectWithin(host, port, deadline);
  try {
    const reader = createReader(socket);
    await writeAll(socket, payload, deadline);
    return await reader.readLine(deadline);
  } finally {
    socket.destroy();
  }
}
