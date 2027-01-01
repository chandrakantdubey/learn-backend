// Walk one connection through LISTEN, ESTABLISHED, FIN_WAIT2, CLOSE_WAIT and TIME_WAIT
// and read each state from the kernel's table in /proc/net/tcp (Linux only).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import net from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

const NAMES = { '01': 'ESTABLISHED', '02': 'SYN_SENT', '03': 'SYN_RECV', '04': 'FIN_WAIT1', '05': 'FIN_WAIT2',
  '06': 'TIME_WAIT', '07': 'CLOSE', '08': 'CLOSE_WAIT', '09': 'LAST_ACK', '0A': 'LISTEN', '0B': 'CLOSING' };
const HAVE_PROC = existsSync('/proc/net/tcp');

// State of the socket with this local and remote port, or null if the kernel has no such row.
function state(local, remote) {
  for (const line of readFileSync('/proc/net/tcp', 'utf8').split('\n').slice(1)) {
    const cols = line.trim().split(/\s+/);
    if (cols.length < 4) continue;
    if (parseInt(cols[1].split(':')[1], 16) === local && parseInt(cols[2].split(':')[1], 16) === remote) return NAMES[cols[3]];
  }
  return null;
}

async function expectState(local, remote, want) {
  if (!HAVE_PROC) return;
  for (let i = 0; i < 200 && state(local, remote) !== want; i++) await sleep(5); // absorbs scheduling noise
  const got = state(local, remote);
  console.log(`  ${String(local).padStart(5)} -> ${String(remote).padEnd(5)} ${got ?? 'no socket'}`);
  assert.equal(got, want);
}

const accepted = Promise.withResolvers();
const server = net.createServer({ allowHalfOpen: true }, (c) => accepted.resolve(c)); // keep our side open after the peer's FIN
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const sport = server.address().port;
console.log('listening');
await expectState(sport, 0, 'LISTEN');

const client = net.connect({ port: sport, host: '127.0.0.1', allowHalfOpen: true });
await once(client, 'connect');
const conn = await accepted.promise;
const cport = client.localPort;
console.log('connected');
await expectState(cport, sport, 'ESTABLISHED');
await expectState(sport, cport, 'ESTABLISHED');

client.end(); // client sends FIN
conn.resume();
await once(conn, 'end'); // the server reads end of stream
console.log('client sent FIN, server has not closed');
await expectState(cport, sport, 'FIN_WAIT2');
await expectState(sport, cport, 'CLOSE_WAIT');

conn.end(); // server sends FIN
await once(conn, 'close');
client.resume();
console.log('server sent FIN');
await expectState(cport, sport, 'TIME_WAIT'); // the side that closed first keeps the state
await expectState(sport, cport, null); // the server's socket is gone
client.destroy();
server.close();
console.log('ok');
