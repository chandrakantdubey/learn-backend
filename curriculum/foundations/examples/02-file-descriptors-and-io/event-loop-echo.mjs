// One thread serves 300 concurrent connections. The server and the 300 clients are all in this process,
// and JavaScript runs them on a single thread: libuv waits in epoll_wait and calls back when sockets are ready.
import assert from 'node:assert/strict';
import net from 'node:net';

const CLIENTS = 300;
let accepted = 0;
const server = net.createServer((socket) => {
  accepted++;
  socket.on('data', (d) => socket.end(d)); // echo, then close our side
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();

const t0 = process.hrtime.bigint();
const replies = await Promise.all(Array.from({ length: CLIENTS }, (_, i) => new Promise((resolve, reject) => {
  const c = net.connect(port, '127.0.0.1');
  let got = '';
  c.setEncoding('utf8').on('data', (d) => (got += d)).on('end', () => resolve(got)).on('error', reject);
  c.write(`client-${i}`);
})));
const ms = Number(process.hrtime.bigint() - t0) / 1e6;

console.log(`${replies.length} echoes in ${ms.toFixed(0)} ms, ${accepted} connections accepted`);
replies.forEach((r, i) => assert.equal(r, `client-${i}`));
assert.equal(accepted, CLIENTS);
server.close();
