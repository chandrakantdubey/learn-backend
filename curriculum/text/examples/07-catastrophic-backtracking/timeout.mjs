// Node.js has no regular expression timeout. Two ways to stop a match that runs too long.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { Worker } from 'node:worker_threads';

const hostile = 'a'.repeat(60) + 'b'; // /^(a+)+$/ needs about 2^60 steps on this input
const LIMIT_MS = 100;
const NORMAL_MS = 10_000; // a normal match gets a generous limit: a busy machine can take long to start a worker

// 1. vm: run the match inside a script with a timeout. V8 interrupts the running regular expression.
//    Same thread, so it costs a script compile per call. The vm module is not a security boundary.
function testWithVm(source, input, timeout = LIMIT_MS) {
  return vm.runInNewContext('new RegExp(source).test(input)', { source, input }, { timeout });
}
let start = performance.now();
assert.throws(() => testWithVm('^(a+)+$', hostile), { code: 'ERR_SCRIPT_EXECUTION_TIMEOUT' });
const vmMs = performance.now() - start;
assert.equal(testWithVm('^(a+)+$', 'aaa', NORMAL_MS), true); // a normal match still works
console.log(`vm timeout: stopped after ${vmMs.toFixed(0)} ms`);

// 2. Worker thread: the main thread stays responsive and terminates the worker when the time is up.
//    A worker costs tens of milliseconds to start, so keep it for rare, risky patterns (user-supplied ones).
function testWithWorker(source, input, limit = LIMIT_MS) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      `const { parentPort, workerData } = require('node:worker_threads');
       parentPort.postMessage(new RegExp(workerData.source).test(workerData.input));`,
      { eval: true, workerData: { source, input } },
    );
    const timer = setTimeout(() => worker.terminate().then(() => reject(new Error('regex timeout'))), limit);
    worker.once('message', (result) => { clearTimeout(timer); resolve(result); worker.terminate(); });
    worker.once('error', (err) => { clearTimeout(timer); reject(err); });
  });
}
start = performance.now();
await assert.rejects(testWithWorker('^(a+)+$', hostile), /regex timeout/);
const workerMs = performance.now() - start;
assert.equal(await testWithWorker('^(a+)+$', 'aaa', NORMAL_MS), true);
console.log(`worker timeout: stopped after ${workerMs.toFixed(0)} ms`);

// Both timers are lower bounds with scheduling slack, so assert only that the attack was cut off.
assert.ok(vmMs < 5000 && workerMs < 5000);
console.log('ok');
