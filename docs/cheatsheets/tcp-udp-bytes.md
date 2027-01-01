# Bytes, sockets and framing

## `Buffer` essentials

```js
const buf = Buffer.alloc(8);                 // zero-filled
buf.writeUInt32BE(0xdeadbeef, 0);            // big-endian ("network order")
buf.writeUInt16LE(513, 4);                   // little-endian
buf.readUInt32BE(0);   buf.readInt8(0);   buf.readBigUInt64BE(0);

Buffer.from('héllo');                        // UTF-8 bytes
Buffer.from('68656c6c6f', 'hex');            // hex <-> bytes
Buffer.from('aGk=', 'base64');   buf.toString('base64url');
Buffer.concat([a, b]);   Buffer.byteLength('€');   // 3, not 1
a.equals(b);   Buffer.compare(a, b);
buf.subarray(2, 6);                          // a view, not a copy
```

- Characters are not bytes: `'€'.length === 1`, `Buffer.byteLength('€') === 3`.
- `subarray` shares memory. Copy with `Buffer.from(view)` before mutating.
- Decode text from chunks with a streaming `TextDecoder` (`decode(chunk, { stream: true })`) so a character split across chunks is not corrupted.

## Bit tricks

```js
(byte & 0x80) !== 0     // test the top bit
byte >> 4               // high nibble        byte & 0x0f   // low nibble
(a << 8) | b            // combine two bytes
x >>> 0                 // force unsigned 32-bit
```

## TCP is a stream

One `write` can arrive as many `data` events, and many writes as one. Frame your messages:

| Technique | Used by |
|---|---|
| length prefix (`u32` length, then payload) | most binary protocols, [lesson 03.05](../../tracks/node/03-node/05-binary-framing) |
| delimiter (`\n`, `\r\n`) | HTTP headers, SMTP, RESP simple types, JSON lines |
| length announced in a header (`Content-Length`) | HTTP bodies |
| chunked (`size\r\n data \r\n`, `0\r\n\r\n`) | HTTP chunked transfer |

Parser skeleton: append the chunk to a buffer, loop "is there a complete message?", emit it, drop the consumed bytes, keep the rest. Reject absurd lengths before buffering.

## Sockets in Node

```js
import net from 'node:net';
const server = net.createServer((socket) => {
  socket.on('data', (chunk) => socket.write(chunk));   // echo
  socket.on('error', () => socket.destroy());
  socket.on('close', () => {});
});
server.listen(0, '127.0.0.1', () => console.log(server.address().port));
const client = net.connect(port, '127.0.0.1');
client.setNoDelay(true);
```

- `socket.write` returns `false` when the kernel buffer is full: wait for `'drain'` (or use `pipeline`).
- `socket.end()` sends FIN after pending data; `socket.destroy()` closes immediately.
- `http.Server` sockets are half-open: answer the peer's FIN with `socket.end()` or you never see `'close'`.
- Always handle `'error'`; an unhandled one crashes the process.

## UDP

```js
import dgram from 'node:dgram';
const socket = dgram.createSocket('udp4');
socket.on('message', (msg, rinfo) => socket.send(msg, rinfo.port, rinfo.address));
socket.bind(5353, '127.0.0.1');
```

Datagrams are whole messages: no framing needed, but they can be lost, duplicated, reordered, and are limited in size (DNS: 512 bytes without EDNS0). Never reflect large responses to unauthenticated senders (amplification).

## Inspecting

```bash
xxd file.bin | head              # hex dump
printf 'hi' | xxd -p             # 6869
echo 6869 | xxd -r -p            # back to bytes
nc -l 9000                       # listen
nc localhost 9000                # connect
nc -u localhost 5353             # UDP
ss -ltnp                         # listening TCP sockets (Linux)
tcpdump -i lo -A port 3000       # watch loopback traffic
```

```js
console.log(buf.toString('hex').match(/../g).join(' '));   // quick hex dump in a test
```

## Endianness cheat sheet

| Value | Big-endian bytes | Little-endian bytes |
|---|---|---|
| `0x0102` | `01 02` | `02 01` |
| `0x01020304` | `01 02 03 04` | `04 03 02 01` |

Network protocols (TCP/IP, DNS, WebSocket, TLS) are big-endian. Most CPUs are little-endian.
