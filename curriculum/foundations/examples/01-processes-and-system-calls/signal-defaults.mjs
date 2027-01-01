// What does this runtime do with each signal before the program asks for anything?
// Linux reports it in /proc/self/status: SigIgn is the mask of ignored signals, SigCgt the mask of
// signals with a handler installed. A signal in neither mask has the kernel default (terminate).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

if (!existsSync('/proc/self/status')) {
  console.log('skipped: needs /proc (Linux)');
  process.exit(0);
}
const NUMBERS = { SIGHUP: 1, SIGINT: 2, SIGPIPE: 13, SIGTERM: 15, SIGUSR1: 10 };
const status = readFileSync('/proc/self/status', 'utf8');
const mask = (name) => BigInt('0x' + status.match(new RegExp(`^${name}:\\s*([0-9a-f]+)`, 'm'))[1]);
const ign = mask('SigIgn'), cgt = mask('SigCgt');

const disposition = {};
for (const [name, n] of Object.entries(NUMBERS)) {
  const bit = 1n << BigInt(n - 1);
  disposition[name] = ign & bit ? 'ignored' : cgt & bit ? 'handler' : 'default';
}
console.log('Node.js', process.version, disposition);

assert.equal(disposition.SIGPIPE, 'ignored', 'Node ignores SIGPIPE, so a broken pipe is an EPIPE error');
// Node installs its own handlers for SIGINT and SIGTERM (to restore the terminal), then re-raises
// the signal with the default action. The process still dies from the signal. SIGUSR1 starts the inspector.
assert.equal(disposition.SIGINT, 'handler');
assert.equal(disposition.SIGTERM, 'handler');
assert.equal(disposition.SIGUSR1, 'handler');
assert.equal(disposition.SIGHUP, 'default');
