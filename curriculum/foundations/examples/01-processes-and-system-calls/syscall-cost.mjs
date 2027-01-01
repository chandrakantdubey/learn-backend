// Measure what one system call costs next to one ordinary function call.
// getppid() is the classic probe: it does almost no work in the kernel, so the time is the cost of crossing.
import assert from 'node:assert/strict';

const N = 200_000;
const noop = (x) => x + 1;

let sink = 0;
let t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++) sink += process.ppid; // reads the parent pid through getppid(2) on every access
const syscallNs = Number(process.hrtime.bigint() - t0) / N;

t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++) sink = noop(sink);
const callNs = Number(process.hrtime.bigint() - t0) / N;

console.log(`getppid() via process.ppid: ${syscallNs.toFixed(0)} ns per call`);
console.log(`plain function call       : ${callNs.toFixed(1)} ns per call`);
assert.ok(sink !== 0);
assert.ok(syscallNs > 0 && syscallNs < 100_000, 'a system call takes well under 100 microseconds');
assert.ok(syscallNs > callNs, 'crossing into the kernel costs more than a function call');
