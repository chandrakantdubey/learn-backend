// Install handlers for SIGHUP, SIGINT and SIGTERM, send each to this process, and check delivery.
// In Node.js a handler is an ordinary callback on the event loop, not code running inside the signal.
import assert from 'node:assert/strict';

const received = [];
for (const sig of ['SIGHUP', 'SIGINT', 'SIGTERM']) process.on(sig, (name) => received.push(name));

for (const sig of ['SIGHUP', 'SIGINT', 'SIGTERM']) {
  process.kill(process.pid, sig); // kill(2) to ourselves
  await new Promise((r) => setTimeout(r, 20)); // the callback runs on a later turn of the loop
}
console.log('received in order:', received);
assert.deepEqual(received, ['SIGHUP', 'SIGINT', 'SIGTERM']);

// SIGKILL and SIGSTOP cannot be caught, so Node refuses to listen for them.
assert.throws(() => process.on('SIGKILL', () => {}), /EINVAL/);
