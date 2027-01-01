// Run out of descriptors on purpose: lower the soft limit to 64 and open files until open() fails with EMFILE.
// Node.js has no setrlimit, so the program starts itself again under `ulimit -n 64`, as a shell script would.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

if (process.argv[2] === 'child') {
  const fds = [];
  let error;
  try { for (;;) fds.push(openSync('/dev/null', 'r')); } catch (e) { error = e; }
  console.log(`opened ${fds.length} files, then: ${error.code} (${error.message.split(',')[0]})`);
  assert.equal(error.code, 'EMFILE');
  // Closing one descriptor makes room for exactly one more.
  closeSync(fds.pop());
  fds.push(openSync('/dev/null', 'r'));
  console.log('after close(), open() works again');
} else {
  const self = fileURLToPath(import.meta.url);
  const r = spawnSync('sh', ['-c', 'ulimit -n 64 && exec "$0" --no-warnings "$1" child', process.execPath, self], { encoding: 'utf8' });
  process.stdout.write(r.stdout);
  process.stderr.write(r.stderr);
  assert.equal(r.status, 0);
}
