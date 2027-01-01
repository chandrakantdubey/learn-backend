// Three ways for a server to end a connection, and what the client sees:
//   fin     close after reading everything: FIN, the client reads end of stream
//   linger0 close with SO_LINGER {on, 0 s}: RST, the client gets ECONNRESET
//   unread  close while received data is unread: the kernel sends RST
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

async function scenario(kind) {
  // pauseOnConnect: Node does not read from the socket, so the client's bytes stay in the kernel's receive buffer
  const server = net.createServer({ pauseOnConnect: kind === 'unread' }, async (conn) => {
    conn.on('error', () => {});
    if (kind === 'unread') { await sleep(50); conn.destroy(); return; } // close with unread data
    conn.once('data', (d) => {
      assert.equal(d.toString(), 'hello');
      if (kind === 'linger0') conn.resetAndDestroy(); // SO_LINGER {on, 0} then close
      else conn.end();
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const client = net.connect({ port: server.address().port, host: '127.0.0.1' });
  await once(client, 'connect');
  client.write('hello');
  const outcome = await new Promise((resolve) => {
    client.on('error', (e) => resolve(e.code));
    client.on('end', () => resolve('EOF'));
    client.resume();
  });
  client.destroy();
  server.close();
  return outcome;
}

const results = {};
for (const kind of ['fin', 'linger0', 'unread']) results[kind] = await scenario(kind);
for (const [kind, outcome] of Object.entries(results)) console.log(`${kind.padEnd(8)} -> client read: ${outcome}`);
assert.deepEqual(results, { fin: 'EOF', linger0: 'ECONNRESET', unread: 'ECONNRESET' });
console.log('ok');
