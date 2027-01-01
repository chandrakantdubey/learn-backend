// A child that exits stays in the process table as a zombie until its parent calls wait().
// Node.js differs: libuv waits for every child as soon as SIGCHLD arrives, so no zombie is visible.
// Also shows the two ways a process ends: an exit code, or a signal.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { once } from 'node:events';

// 1. Killed by a signal: there is no exit code, only a signal name.
const sleeper = spawn('sleep', ['30']);
sleeper.kill('SIGKILL');
const [code, signal] = await once(sleeper, 'exit');
console.log(`killed child: code=${code} signal=${signal}`);
assert.equal(code, null);
assert.equal(signal, 'SIGKILL');

// 2. Exited normally: after the 'exit' event the kernel no longer has an entry for the pid.
const quick = spawn('sh', ['-c', 'exit 7']);
const [code2] = await once(quick, 'exit');
console.log(`exited child: code=${code2}`);
assert.equal(code2, 7);
if (existsSync('/proc/self/stat')) {
  assert.equal(existsSync(`/proc/${quick.pid}`), false, 'libuv already reaped the child, so no zombie remains');
  console.log(`/proc/${quick.pid} exists: false (reaped)`);
}
