// A child does not get our descriptors unless we pass them: runtimes open files with close-on-exec set.
// 1. A file we opened is invisible to a child started normally.
// 2. Passing it explicitly (here as fd 3) is how a parent hands a listening socket to a child.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'inherit-'));
const path = join(dir, 'secret-file.txt');
writeFileSync(path, 'contents of the file\n');
const fd = openSync(path, 'r');

const listing = spawnSync('sh', ['-c', 'ls -l /proc/self/fd'], { encoding: 'utf8' }).stdout;
console.log(`child sees secret-file.txt by default: ${listing.includes('secret-file.txt')}`);
assert.equal(listing.includes('secret-file.txt'), false);

const passed = spawnSync('sh', ['-c', 'cat <&3'], { stdio: ['ignore', 'pipe', 'inherit', fd], encoding: 'utf8' });
console.log(`child read through the passed descriptor: ${JSON.stringify(passed.stdout)}`);
assert.equal(passed.stdout, 'contents of the file\n');

closeSync(fd);
rmSync(dir, { recursive: true });
