// A file descriptor is an index into the process's descriptor table. Open a file, a FIFO and a listening
// socket and watch what /proc/self/fd shows for each, then see the "lowest free number" rule and EBADF.
import assert from 'node:assert/strict';
import { closeSync, constants, existsSync, mkdtempSync, openSync, readdirSync, readlinkSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!existsSync('/proc/self/fd')) { console.log('skipped: needs /proc (Linux)'); process.exit(0); }

// Map of descriptor number -> what it points to, read from /proc/self/fd.
function table() {
  const out = new Map();
  for (const name of readdirSync('/proc/self/fd')) {
    try { out.set(Number(name), readlinkSync(`/proc/self/fd/${name}`)); } catch { /* the directory handle itself */ }
  }
  return out;
}
const fresh = (before, after) => [...after].filter(([n]) => !before.has(n));

const dir = mkdtempSync(join(tmpdir(), 'fd-'));
const fifo = join(dir, 'queue');
execFileSync('mkfifo', [fifo]);

let before = table();
const file = openSync(join(dir, 'data.txt'), constants.O_CREAT | constants.O_WRONLY);
const [[fileFd, fileTarget]] = fresh(before, table());
console.log(`file   -> fd ${fileFd}: ${fileTarget}`);
assert.equal(fileFd, file);
assert.ok(fileTarget.endsWith('data.txt'));

before = table();
const pipe = openSync(fifo, constants.O_RDWR | constants.O_NONBLOCK);
const [[pipeFd, pipeTarget]] = fresh(before, table());
console.log(`fifo   -> fd ${pipeFd}: ${pipeTarget}`);
assert.equal(pipeFd, pipe);

before = table();
const server = createServer();
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const sockets = fresh(before, table()).filter(([, t]) => t.startsWith('socket:'));
console.log(`socket -> fd ${sockets[0][0]}: ${sockets[0][1]}`);
assert.equal(sockets.length, 1, 'one listening socket, one descriptor');

// The kernel hands out the lowest unused number.
closeSync(file);
const again = openSync(join(dir, 'data.txt'), constants.O_RDONLY);
console.log(`closed ${file}, next open returns ${again}`);
assert.equal(again, file);
closeSync(again);

// A closed number is invalid: EBADF.
assert.throws(() => closeSync(again), { code: 'EBADF' });

closeSync(pipe);
server.close();
rmSync(dir, { recursive: true });
