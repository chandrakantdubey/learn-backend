// Send SIGHUP, SIGINT and SIGTERM to a copy of this same runtime that installed no handlers,
// and report how each copy ended. The child is this file started again with the argument "child".
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

if (process.argv[2] === 'child') {
  console.log('ready');
  setInterval(() => {}, 1000); // stay alive, no handlers
} else {
  const results = {};
  for (const sig of ['SIGHUP', 'SIGINT', 'SIGTERM']) {
    const child = spawn(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), 'child'], { stdio: ['ignore', 'pipe', 'inherit'] });
    await once(child.stdout, 'data'); // wait for "ready": handlers and loop are set up
    child.kill(sig);
    const [code, signal] = await once(child, 'exit');
    results[sig] = { code, signal };
  }
  console.log(results);
  for (const sig of Object.keys(results)) {
    assert.equal(results[sig].signal, sig, `${sig} ends Node.js by the same signal`);
    assert.equal(results[sig].code, null);
  }
}
