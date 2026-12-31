import { readFile } from 'node:fs';

const tick = () => new Promise((resolve) => setImmediate(resolve));

export function snippetA() {
  // Run from a fresh macrotask so the result does not depend on how the caller was scheduled.
  return new Promise((resolve) => setImmediate(() => resolve(runA())));
}

async function runA() {
  const log = [];
  log.push('start');
  setTimeout(() => log.push('timeout'), 0);
  Promise.resolve().then(() => log.push('promise'));
  process.nextTick(() => log.push('nextTick'));
  log.push('end');
  await new Promise((r) => setTimeout(r, 20));
  return log;
}

export async function snippetB() {
  const log = [];
  async function f() {
    log.push('f start');
    await null;
    log.push('f after await');
  }
  log.push('before');
  const done = f();
  log.push('after call');
  await done;
  return log;
}

export async function snippetC() {
  const log = [];
  await new Promise((resolve) => {
    readFile(new URL(import.meta.url), () => {
      setTimeout(() => { log.push('timeout'); resolve(); }, 0);
      setImmediate(() => log.push('immediate'));
      process.nextTick(() => log.push('nextTick'));
      log.push('io callback');
    });
  });
  await tick();
  return log;
}

export async function snippetD() {
  const log = [];
  setTimeout(() => log.push('timer 5ms'), 5);
  const end = Date.now() + 30;
  while (Date.now() < end) { /* block the loop for 30ms */ }
  log.push('loop done');
  await new Promise((r) => setTimeout(r, 40));
  return log;
}
