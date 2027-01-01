// Non-blocking I/O on a pipe: a read with no data and a write into a full pipe both fail at once with EAGAIN
// instead of sleeping. The write test also measures the pipe's capacity. A FIFO is used so that
// all three languages can make the same test.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { closeSync, constants, mkdtempSync, openSync, readSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'fifo-'));
const path = join(dir, 'p');
execFileSync('mkfifo', [path]);
const reader = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
const writer = openSync(path, constants.O_WRONLY | constants.O_NONBLOCK);

const code = (fn) => { try { fn(); } catch (e) { return e.code; } return 'ok'; };
const buf = Buffer.alloc(4096);

// 1. Empty pipe, writer still open: a blocking read would sleep, a non-blocking read says EAGAIN.
assert.equal(code(() => readSync(reader, buf)), 'EAGAIN');
console.log('read on empty pipe  -> EAGAIN');

// 2. Fill the pipe 1 KiB at a time until the kernel says it is full.
const chunk = Buffer.alloc(1024, 'x');
let capacity = 0;
for (;;) {
  try { capacity += writeSync(writer, chunk); } catch (e) { assert.equal(e.code, 'EAGAIN'); break; }
}
console.log(`write on full pipe  -> EAGAIN after ${capacity} bytes`);
assert.ok(capacity >= 4096 && capacity % 4096 === 0, 'capacity is a whole number of 4 KiB pages');

// 3. Reading frees space, so the writer can continue: this is backpressure.
assert.equal(readSync(reader, buf), 4096);
assert.equal(code(() => writeSync(writer, chunk)), 'ok');
console.log('after one read      -> the next write succeeds');

closeSync(reader); closeSync(writer);
rmSync(dir, { recursive: true });
