// Write-write-read with small writes, Nagle's algorithm on and off (TCP_NODELAY).
// The client sends a 5-byte header and a 5-byte body with two writes, then waits for a reply.
// With Nagle on, the second write waits for the ACK of the first, and the server delays that ACK.
// Whether the stall shows depends on the kernel, so the example asserts the data and prints the timings.
// Node.js can set TCP_NODELAY (setNoDelay) but has no call to read it back.
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';

const ROUNDS = 5;

async function measure(nodelay) {
  const server = net.createServer((conn) => {
    let got = 0;
    conn.on('data', (d) => {
      got += d.length;
      if (got >= 10) { got -= 10; conn.write('ok'); }
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const client = net.connect({ port: server.address().port, host: '127.0.0.1' });
  await once(client, 'connect');
  client.setNoDelay(nodelay);
  const times = [];
  for (let i = 0; i < ROUNDS; i++) {
    const start = process.hrtime.bigint();
    const reply = once(client, 'data');
    client.write('hdr-1');
    client.write('body1');
    const [data] = await reply;
    assert.equal(data.toString(), 'ok');
    times.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  client.destroy();
  server.close();
  return times;
}

for (const nodelay of [false, true]) {
  const times = await measure(nodelay);
  console.log(`TCP_NODELAY ${nodelay ? 'on ' : 'off'}: ${times.map((t) => t.toFixed(2).padStart(6)).join(' ')} ms per round trip`);
}
console.log('ok');
