import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';
import { load } from '../../../../tools/load.mjs';
const {
  deadlineAfter, createReader, writeAll, connectWithin, request,
  DeadlineError, ClosedError, ResetError, LineTooLongError,
} = await load(import.meta.url);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const HOST = '127.0.0.1';

// A server on port 0 that remembers every accepted socket. `conn` resolves with the first one.
async function serve(t) {
  const sockets = new Set();
  let accepted = 0;
  let resolveConn;
  const conn = new Promise((resolve) => { resolveConn = resolve; });
  const server = net.createServer((socket) => {
    accepted++;
    sockets.add(socket);
    socket.on('error', () => {});
    socket.resume();
    socket.on('close', () => sockets.delete(socket));
    resolveConn(socket);
  });
  server.listen(0, HOST);
  await once(server, 'listening');
  t.after(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });
  return { port: server.address().port, conn, accepted: () => accepted };
}

// Connects a plain client and a reader; returns the server-side socket as `peer`.
async function pair(t) {
  const server = await serve(t);
  const socket = net.connect({ host: HOST, port: server.port });
  socket.on('error', () => {});
  t.after(() => socket.destroy());
  const peer = await server.conn;
  return { socket, peer, reader: createReader(socket), server };
}

const within = (ms) => deadlineAfter(ms);
const isKind = (Class) => (err) => err instanceof Class;

test('deadline: counts down on the injected clock and never goes negative', () => {
  let t = 1000;
  const d = deadlineAfter(100, () => t);
  assert.equal(d.at, 1100);
  assert.equal(d.remaining(), 100);
  assert.equal(d.expired(), false);
  t += 60;
  assert.equal(d.remaining(), 40);
  t += 40;
  assert.equal(d.remaining(), 0);
  assert.equal(d.expired(), true);
  t += 500;
  assert.equal(d.remaining(), 0);
});

test('deadline: child never outlives its parent', () => {
  let t = 0;
  const parent = deadlineAfter(100, () => t);
  assert.equal(parent.child(30).remaining(), 30);
  assert.equal(parent.child(500).remaining(), 100);
  t = 80;
  assert.equal(parent.child(500).remaining(), 20);
  assert.equal(parent.child(10).remaining(), 10);
  t = 200;
  assert.equal(parent.child(10).expired(), true);
  // the child shares the parent's clock
  t = 0;
  const child = parent.child(50);
  t = 50;
  assert.equal(child.expired(), true);
  assert.equal(parent.expired(), false);
});

test('readExactly assembles n bytes from several chunks', async (t) => {
  const { peer, reader } = await pair(t);
  const pending = reader.readExactly(5, within(500));
  peer.write('ab');
  await sleep(5);
  peer.write('cde');
  const data = await pending;
  assert.ok(Buffer.isBuffer(data));
  assert.equal(data.toString(), 'abcde');
});

test('readExactly keeps extra bytes for the next read', async (t) => {
  const { peer, reader } = await pair(t);
  peer.write('hello world');
  assert.equal((await reader.readExactly(5, within(500))).toString(), 'hello');
  assert.equal((await reader.readExactly(6, within(500))).toString(), ' world');
  assert.equal((await reader.readExactly(0, within(500))).length, 0);
});

test('readLine strips LF and CRLF and handles several lines per chunk', async (t) => {
  const { peer, reader } = await pair(t);
  peer.write('one\ntwo\r\nthr');
  assert.equal(await reader.readLine(within(500)), 'one');
  assert.equal(await reader.readLine(within(500)), 'two');
  const pending = reader.readLine(within(500));
  await sleep(5);
  peer.write('ee\n\n');
  assert.equal(await pending, 'three');
  assert.equal(await reader.readLine(within(500)), '');
});

test('readLine and readExactly share one buffer', async (t) => {
  const { peer, reader } = await pair(t);
  peer.write('LEN 4\nabcdNEXT\n');
  assert.equal(await reader.readLine(within(500)), 'LEN 4');
  assert.equal((await reader.readExactly(4, within(500))).toString(), 'abcd');
  assert.equal(await reader.readLine(within(500)), 'NEXT');
});

test('readLine rejects a line longer than maxLength', async (t) => {
  const { peer, reader } = await pair(t);
  peer.write('abcd\nabcde\n');
  assert.equal(await reader.readLine(within(500), { maxLength: 4 }), 'abcd');
  await assert.rejects(reader.readLine(within(500), { maxLength: 4 }), isKind(LineTooLongError));
});

test('readLine rejects an unterminated flood without waiting for a newline', async (t) => {
  const { peer, reader } = await pair(t);
  peer.write('x'.repeat(50));
  await assert.rejects(reader.readLine(within(500), { maxLength: 10 }), isKind(LineTooLongError));
});

test('a stalled peer produces DeadlineError, not a hang', async (t) => {
  const { reader } = await pair(t);
  const started = Date.now();
  await assert.rejects(reader.readExactly(4, within(40)), (e) => e instanceof DeadlineError && e.code === 'DEADLINE');
  assert.ok(Date.now() - started >= 30);
  await assert.rejects(reader.readLine(within(20)), isKind(DeadlineError));
});

test('after a timeout no bytes are lost and the reader stays usable', async (t) => {
  const { peer, reader } = await pair(t);
  peer.write('ab');
  await assert.rejects(reader.readExactly(4, within(30)), isKind(DeadlineError));
  peer.write('cdef');
  assert.equal((await reader.readExactly(4, within(500))).toString(), 'abcd');
  assert.equal((await reader.readExactly(2, within(500))).toString(), 'ef');
});

test('an expired deadline fails at once unless the data is already buffered', async (t) => {
  const { peer, reader } = await pair(t);
  const expired = () => deadlineAfter(-1);
  await assert.rejects(reader.readExactly(1, expired()), isKind(DeadlineError));
  peer.write('hello\n');
  assert.equal((await reader.readExactly(1, within(500))).toString(), 'h');
  assert.equal((await reader.readExactly(2, expired())).toString(), 'el');
  assert.equal(await reader.readLine(expired()), 'lo');
});

test('the deadline is shared across operations', async (t) => {
  const { peer, reader } = await pair(t);
  const deadline = deadlineAfter(60);
  setTimeout(() => peer.write('abcd'), 40);
  setTimeout(() => peer.write('line\n'), 80);
  assert.equal((await reader.readExactly(4, deadline)).toString(), 'abcd');
  // 40 ms into a 60 ms budget: the second wait (40 ms on its own) must not get a fresh 60 ms
  await assert.rejects(reader.readLine(deadline), isKind(DeadlineError));
});

test('EOF in the middle of a message is ClosedError with the partial bytes', async (t) => {
  const { peer, reader } = await pair(t);
  peer.end('abc');
  await assert.rejects(reader.readExactly(5, within(500)), (e) => {
    assert.ok(e instanceof ClosedError);
    assert.equal(e.code, 'PEER_CLOSED');
    assert.equal(e.partial.toString(), 'abc');
    return true;
  });
});

test('EOF in the middle of a line reports the partial line', async (t) => {
  const { peer, reader } = await pair(t);
  peer.end('par');
  await assert.rejects(reader.readLine(within(500)), (e) => e instanceof ClosedError && e.partial.toString() === 'par');
});

test('EOF between messages is ClosedError with an empty partial', async (t) => {
  const { peer, reader } = await pair(t);
  peer.end('abc');
  assert.equal((await reader.readExactly(3, within(500))).toString(), 'abc');
  await assert.rejects(reader.readExactly(1, within(500)), (e) => e instanceof ClosedError && e.partial.length === 0);
  await assert.rejects(reader.readLine(within(500)), (e) => e instanceof ClosedError && e.partial.length === 0);
});

test('a close wakes a reader that is already waiting', async (t) => {
  const { peer, reader } = await pair(t);
  const pending = reader.readExactly(4, within(500));
  await sleep(5);
  peer.end('xy');
  await assert.rejects(pending, (e) => e instanceof ClosedError && e.partial.toString() === 'xy');
});

test('a reset is ResetError, distinct from a timeout and from a close', async (t) => {
  const { peer, reader } = await pair(t);
  peer.resetAndDestroy();
  await assert.rejects(reader.readExactly(5, within(500)), (e) => {
    assert.ok(e instanceof ResetError);
    assert.ok(!(e instanceof ClosedError) && !(e instanceof DeadlineError));
    assert.equal(e.code, 'RESET');
    return true;
  });
  await assert.rejects(reader.readLine(within(500)), isKind(ResetError));
});

test('writeAll delivers every byte', async (t) => {
  const { socket, peer } = await pair(t);
  const received = [];
  peer.on('data', (c) => received.push(c));
  await writeAll(socket, Buffer.from('hello '), within(500));
  await writeAll(socket, 'world', within(500));
  socket.end();
  await once(peer, 'end');
  assert.equal(Buffer.concat(received).toString(), 'hello world');
});

test('writeAll times out when the peer stops reading', async (t) => {
  const { socket, peer } = await pair(t);
  peer.pause();
  await assert.rejects(writeAll(socket, Buffer.alloc(64 * 1024 * 1024), within(50)), (e) => e instanceof DeadlineError);
});

test('writeAll with an expired deadline fails at once', async (t) => {
  const { socket } = await pair(t);
  await assert.rejects(writeAll(socket, 'x', deadlineAfter(-1)), isKind(DeadlineError));
});

test('connectWithin connects to a listening server', async (t) => {
  const server = await serve(t);
  const socket = await connectWithin(HOST, server.port, within(500));
  t.after(() => socket.destroy());
  const peer = await server.conn;
  peer.write('hi');
  assert.equal((await createReader(socket).readExactly(2, within(500))).toString(), 'hi');
});

test('connectWithin with an expired deadline does not dial', async (t) => {
  const server = await serve(t);
  await assert.rejects(connectWithin(HOST, server.port, deadlineAfter(-1)), isKind(DeadlineError));
  await sleep(20);
  assert.equal(server.accepted(), 0);
});

test('connectWithin passes a refused connection through unchanged', async () => {
  const probe = net.createServer();
  probe.listen(0, HOST);
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  await assert.rejects(connectWithin(HOST, port, within(500)), (e) => e.code === 'ECONNREFUSED' && !(e instanceof DeadlineError));
});

test('request returns the reply line', async (t) => {
  const server = await serve(t);
  const pending = request(HOST, server.port, 'PING\n', within(500));
  const peer = await server.conn;
  const [seen] = await once(peer, 'data');
  assert.equal(seen.toString(), 'PING\n');
  peer.write('PONG\r\n');
  assert.equal(await pending, 'PONG');
  await once(peer, 'close'); // the client closed its socket
});

test('request: one budget covers connect, write and a slowly arriving reply', async (t) => {
  const server = await serve(t);
  const pending = request(HOST, server.port, 'PING\n', deadlineAfter(60));
  const peer = await server.conn;
  setTimeout(() => peer.write('PO'), 40);
  setTimeout(() => peer.write('NG\n'), 80);
  await assert.rejects(pending, isKind(DeadlineError));
  await once(peer, 'close'); // the socket is not leaked on failure
});

test('request with a roomy budget accepts the same slow reply', async (t) => {
  const server = await serve(t);
  const pending = request(HOST, server.port, 'PING\n', within(1000));
  const peer = await server.conn;
  setTimeout(() => peer.write('PO'), 20);
  setTimeout(() => peer.write('NG\n'), 40);
  assert.equal(await pending, 'PONG');
});

test('request reports an early close and a reset distinctly', async (t) => {
  const a = await serve(t);
  const closed = request(HOST, a.port, 'PING\n', within(500));
  const peerA = await a.conn;
  await once(peerA, 'data'); // closing with unread data would send RST instead of FIN
  peerA.end('PO');
  await assert.rejects(closed, (e) => e instanceof ClosedError && e.partial.toString() === 'PO');

  const b = await serve(t);
  const reset = request(HOST, b.port, 'PING\n', within(500));
  const peerB = await b.conn;
  await once(peerB, 'data'); // the client has finished connecting once it writes
  peerB.resetAndDestroy();
  await assert.rejects(reset, isKind(ResetError));
});
