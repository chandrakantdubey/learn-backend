// Write to a pipe whose reader has gone away. Because Node.js ignores SIGPIPE, the write fails with EPIPE
// and the process lives on. A named pipe (FIFO) is used so all three languages can run the same test.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { closeSync, constants, mkdtempSync, openSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'fifo-'));
const path = join(dir, 'p');
execFileSync('mkfifo', [path]);
const reader = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK); // must exist before the writer opens
const writer = openSync(path, constants.O_WRONLY);
closeSync(reader); // nobody can read any more

let error;
try { writeSync(writer, 'hello'); } catch (e) { error = e; }
console.log('write error:', error?.code);
assert.equal(error?.code, 'EPIPE');
console.log('the process is still running');
closeSync(writer);
rmSync(dir, { recursive: true });
