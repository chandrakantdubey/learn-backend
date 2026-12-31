import { createHash } from 'node:crypto';

export const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const OPCODES = new Set([0x0, 0x1, 0x2, 0x8, 0x9, 0xa]);

export class ProtocolError extends Error {
  constructor(message, code = 1002) {
    super(message);
    this.name = 'ProtocolError';
    this.code = code;
  }
}

export function acceptKey(key) {
  return createHash('sha1').update(key + GUID).digest('base64');
}

export function encodeFrame({ fin = true, opcode, payload = Buffer.alloc(0), maskKey }) {
  const len = payload.length;
  const maskBit = maskKey ? 0x80 : 0;
  let header;
  if (len < 126) {
    header = Buffer.from([(fin ? 0x80 : 0) | opcode, maskBit | len]);
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = (fin ? 0x80 : 0) | opcode;
    header[1] = maskBit | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = (fin ? 0x80 : 0) | opcode;
    header[1] = maskBit | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  if (!maskKey) return Buffer.concat([header, payload]);
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) masked[i] = payload[i] ^ maskKey[i % 4];
  return Buffer.concat([header, maskKey, masked]);
}

export class FrameParser {
  #buf = Buffer.alloc(0);
  #requireMask;
  #maxPayload;

  constructor({ requireMask = true, maxPayload = 1024 * 1024 } = {}) {
    this.#requireMask = requireMask;
    this.#maxPayload = maxPayload;
  }

  push(chunk) {
    this.#buf = this.#buf.length ? Buffer.concat([this.#buf, chunk]) : chunk;
    const frames = [];
    for (;;) {
      const b = this.#buf;
      if (b.length < 2) break;
      if (b[0] & 0x70) throw new ProtocolError('RSV bits must be 0');
      const fin = (b[0] & 0x80) !== 0;
      const opcode = b[0] & 0x0f;
      if (!OPCODES.has(opcode)) throw new ProtocolError(`unknown opcode ${opcode}`);
      const masked = (b[1] & 0x80) !== 0;
      if (this.#requireMask && !masked) throw new ProtocolError('client frames must be masked');
      let len = b[1] & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (b.length < 4) break;
        len = b.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (b.length < 10) break;
        const big = b.readBigUInt64BE(2);
        if (big >> 63n) throw new ProtocolError('64-bit length has top bit set');
        if (big > BigInt(this.#maxPayload)) throw new ProtocolError('message too big', 1009);
        len = Number(big);
        offset = 10;
      }
      if (opcode >= 0x8 && (!fin || len > 125)) throw new ProtocolError('invalid control frame');
      if (len > this.#maxPayload) throw new ProtocolError('message too big', 1009);
      const total = offset + (masked ? 4 : 0) + len;
      if (b.length < total) break;
      let payload = Buffer.from(b.subarray(offset + (masked ? 4 : 0), total));
      if (masked) {
        const key = b.subarray(offset, offset + 4);
        for (let i = 0; i < payload.length; i++) payload[i] ^= key[i % 4];
      }
      frames.push({ fin, opcode, payload });
      this.#buf = b.subarray(total);
    }
    return frames;
  }
}

const reject = (socket, status, text, headers = {}) => {
  const extra = Object.entries(headers).map(([k, v]) => `${k}: ${v}\r\n`).join('');
  socket.end(`HTTP/1.1 ${status} ${text}\r\n${extra}Connection: close\r\nContent-Length: 0\r\n\r\n`);
};

class Connection {
  constructor(socket, maxPayload) {
    this.socket = socket;
    this.onMessage = () => {};
    this.onClose = () => {};
    this.closed = false;
    this.closeSent = false;
    this.parser = new FrameParser({ requireMask: true, maxPayload });
    this.fragments = [];
    this.fragmentOpcode = 0;
    this.fragmentBytes = 0;
    this.maxPayload = maxPayload;
    socket.on('data', (chunk) => this.#onData(chunk));
    socket.on('end', () => socket.end()); // http.Server sockets are half-open: answer the peer's FIN
    socket.on('close', () => this.#finish(1006, ''));
    socket.on('error', () => socket.destroy());
  }

  #write(buf) {
    if (!this.socket.destroyed && this.socket.writable) this.socket.write(buf);
  }

  send(data) {
    const isText = typeof data === 'string';
    this.#write(encodeFrame({ opcode: isText ? 0x1 : 0x2, payload: isText ? Buffer.from(data) : data }));
  }

  ping(payload = Buffer.alloc(0)) {
    this.#write(encodeFrame({ opcode: 0x9, payload }));
  }

  close(code = 1000, reason = '') {
    if (this.closeSent) return;
    this.closeSent = true;
    const payload = Buffer.alloc(2 + Buffer.byteLength(reason));
    payload.writeUInt16BE(code, 0);
    payload.write(reason, 2);
    this.#write(encodeFrame({ opcode: 0x8, payload }));
    this.pendingCode = code;
    this.timer = setTimeout(() => this.socket.destroy(), 2000);
    this.timer.unref();
  }

  #finish(code, reason) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    this.socket.destroy();
    this.onClose(code, reason);
  }

  #onData(chunk) {
    if (this.closed) return;
    let frames;
    try {
      frames = this.parser.push(chunk);
    } catch (err) {
      if (err instanceof ProtocolError) {
        this.close(err.code, err.message);
        this.#finishSoon(err.code, err.message);
        return;
      }
      throw err;
    }
    for (const frame of frames) {
      if (this.closed) return;
      this.#onFrame(frame);
    }
  }

  #finishSoon(code, reason) {
    this.socket.end();
    this.#finish(code, reason);
  }

  #onFrame({ fin, opcode, payload }) {
    switch (opcode) {
      case 0x8: {
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1005;
        const reason = payload.subarray(2).toString('utf8');
        if (!this.closeSent) {
          this.closeSent = true;
          this.#write(encodeFrame({ opcode: 0x8, payload: payload.subarray(0, 2) }));
        }
        this.socket.end();
        this.#finish(code, reason);
        return;
      }
      case 0x9:
        this.#write(encodeFrame({ opcode: 0xa, payload }));
        return;
      case 0xa:
        return;
      case 0x0:
        if (this.fragmentOpcode === 0) return this.#fail(1002, 'unexpected continuation');
        break;
      default:
        if (this.fragmentOpcode !== 0) return this.#fail(1002, 'expected continuation');
        this.fragmentOpcode = opcode;
    }
    this.fragmentBytes += payload.length;
    if (this.fragmentBytes > this.maxPayload) return this.#fail(1009, 'message too big');
    this.fragments.push(payload);
    if (!fin) return;
    const data = Buffer.concat(this.fragments);
    const type = this.fragmentOpcode;
    this.fragments = [];
    this.fragmentOpcode = 0;
    this.fragmentBytes = 0;
    if (type === 0x2) return this.onMessage(data, true);
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch {
      return this.#fail(1007, 'invalid UTF-8');
    }
    this.onMessage(text, false);
  }

  #fail(code, reason) {
    this.close(code, reason);
    this.#finishSoon(code, reason);
  }
}

export function createWebSocketServer({ server, maxPayload = 1024 * 1024, onConnection }) {
  server.on('upgrade', (req, socket) => {
    const h = req.headers;
    const key = h['sec-websocket-key'];
    if (req.method !== 'GET' || (h.upgrade ?? '').toLowerCase() !== 'websocket' || !/(^|,\s*)upgrade(\s*,|$)/i.test(h.connection ?? '')) {
      return reject(socket, 400, 'Bad Request');
    }
    if (h['sec-websocket-version'] !== '13') return reject(socket, 426, 'Upgrade Required', { 'Sec-WebSocket-Version': '13' });
    if (typeof key !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(key) || Buffer.from(key, 'base64').length !== 16) {
      return reject(socket, 400, 'Bad Request');
    }
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`);
    const conn = new Connection(socket, maxPayload);
    onConnection(conn, req);
  });
}

export function attachChat(server) {
  const rooms = new Map(); // room -> Map(name -> conn)
  const send = (conn, obj) => conn.send(JSON.stringify(obj));

  createWebSocketServer({
    server,
    onConnection(conn) {
      let state = null; // { room, name }

      conn.onMessage = (text, isBinary) => {
        let msg;
        try {
          if (isBinary) throw new Error('binary');
          msg = JSON.parse(text);
        } catch {
          return send(conn, { type: 'error', message: 'invalid JSON' });
        }
        if (msg?.type === 'join') {
          if (state) return send(conn, { type: 'error', message: 'already joined' });
          if (typeof msg.room !== 'string' || !msg.room || typeof msg.name !== 'string' || !msg.name) {
            return send(conn, { type: 'error', message: 'room and name are required' });
          }
          const members = rooms.get(msg.room) ?? new Map();
          if (members.has(msg.name)) return send(conn, { type: 'error', message: 'name taken' });
          for (const other of members.values()) send(other, { type: 'joined-notice', name: msg.name });
          members.set(msg.name, conn);
          rooms.set(msg.room, members);
          state = { room: msg.room, name: msg.name };
          return send(conn, { type: 'joined', room: msg.room, members: [...members.keys()] });
        }
        if (msg?.type === 'say') {
          if (!state) return send(conn, { type: 'error', message: 'join a room first' });
          if (typeof msg.text !== 'string' || msg.text.length === 0 || msg.text.length > 500) {
            return send(conn, { type: 'error', message: 'text must be 1-500 characters' });
          }
          for (const member of rooms.get(state.room).values()) {
            send(member, { type: 'message', room: state.room, from: state.name, text: msg.text });
          }
          return;
        }
        send(conn, { type: 'error', message: 'unknown message type' });
      };

      conn.onClose = () => {
        if (!state) return;
        const members = rooms.get(state.room);
        members.delete(state.name);
        if (members.size === 0) rooms.delete(state.room);
        for (const other of members.values()) send(other, { type: 'left', name: state.name });
        state = null;
      };
    },
  });
}
