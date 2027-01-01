// Half-close: the client shuts down its write side (sends FIN) and keeps reading.
// The server cannot know the request is complete until it sees end of stream,
// so the reply can only be sent after the FIN.
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';

const serverSaw = [];
// allowHalfOpen: after the peer's FIN, keep our side writable. The default is to end it automatically.
const server = net.createServer({ allowHalfOpen: true }, (conn) => {
  const chunks = [];
  conn.on('data', (c) => chunks.push(c));
  conn.on('end', () => { // the peer's FIN arrived
    const data = Buffer.concat(chunks);
    serverSaw.push(data.toString());
    conn.end(`${data.toString().split(/\s+/).length} words, ${data.length} bytes\n`); // our direction is still open
  });
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');

const client = net.connect({ port: server.address().port, host: '127.0.0.1' });
await once(client, 'connect');
client.write('alpha beta\n');
client.end('gamma'); // data, then FIN: "I have nothing more to send"

const chunks = [];
for await (const c of client) chunks.push(c); // read until the server closes too
const reply = Buffer.concat(chunks).toString();
server.close();

console.log('server received:', JSON.stringify(serverSaw[0]));
console.log('client received:', JSON.stringify(reply));
assert.deepEqual(serverSaw, ['alpha beta\ngamma']);
assert.equal(reply, '3 words, 16 bytes\n');
console.log('ok');
