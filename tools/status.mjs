#!/usr/bin/env node
// Prints which projects are complete (reference passes, starter fails) and which are still to build.
import { existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const planned = [];
const dirs = readdirSync(join(root, 'projects'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);

function run(name, target) {
  const test = join(root, 'projects', name, 'test/acceptance.test.mjs');
  const r = spawnSync(process.execPath, ['--no-warnings', '--test', '--test-timeout=20000', test], {
    env: { ...process.env, PROJECT_TARGET: target }, encoding: 'utf8', timeout: 120_000,
  });
  return r.status;
}

console.log('Project status');
for (const name of [...new Set([...dirs, ...planned])].sort()) {
  const dir = join(root, 'projects', name);
  if (!existsSync(join(dir, 'test/acceptance.test.mjs'))) {
    console.log(`  [ ] ${name.padEnd(20)} ${existsSync(dir) ? 'in progress (no tests yet)' : 'not started'}`);
    continue;
  }
  const hasReadme = existsSync(join(dir, 'README.md'));
  const ref = run(name, 'reference') === 0;
  const starter = run(name, 'starter') !== 0;
  const ok = hasReadme && ref && starter;
  console.log(`  [${ok ? 'x' : ' '}] ${name.padEnd(20)} ${ok ? 'done' : `reference ${ref ? 'passes' : 'FAILS'}, starter ${starter ? 'fails (good)' : 'PASSES (bad)'}, README ${hasReadme ? 'present' : 'missing'}`}`);
}
console.log('\nSee .kiro/steering/build-plan.md for the plan and the final checklist.');
