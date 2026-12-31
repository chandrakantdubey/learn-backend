#!/usr/bin/env node
// Runner for the Python and Go tracks: list, check, verify.
// Usage: node tools/track.mjs <python|go> <list | check <id> | solution <id> | verify>
import { existsSync, mkdtempSync, readdirSync, readFileSync, copyFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [track, cmd, arg] = process.argv.slice(2);

const TRACKS = {
  python: {
    dir: join(root, 'tracks/python'),
    tool: 'python3',
    version: ['--version'],
    files: ['README.md', 'exercise.py', 'solution.py', 'test_lesson.py'],
    run(lesson, { solutions, inherit }) {
      return spawnSync('python3', ['-m', 'unittest', 'test_lesson.py'], {
        cwd: lesson.dir,
        env: { ...process.env, SOLUTIONS: solutions ? '1' : '0', PYTHONDONTWRITEBYTECODE: '1' },
        encoding: 'utf8',
        stdio: inherit ? 'inherit' : 'pipe',
        timeout: 60_000,
      });
    },
    edit: 'exercise.py',
    solution: 'solution.py',
  },
  go: {
    dir: join(root, 'tracks/go'),
    tool: 'go',
    version: ['version'],
    files: ['README.md', 'exercise.go', 'solution.go.txt', 'lesson_test.go'],
    run(lesson, { solutions, inherit }) {
      let cwd = lesson.dir;
      let temp;
      if (solutions) {
        // Compile the solution in a scratch package inside the module.
        temp = mkdtempSync(join(this.dir, '.tmp-'));
        copyFileSync(join(lesson.dir, 'lesson_test.go'), join(temp, 'lesson_test.go'));
        copyFileSync(join(lesson.dir, 'solution.go.txt'), join(temp, 'exercise.go'));
        cwd = temp;
      }
      try {
        return spawnSync('go', ['test', '-race', '-count=1', '-timeout', '30s', '.'], {
          cwd, encoding: 'utf8', stdio: inherit ? 'inherit' : 'pipe', timeout: 120_000,
        });
      } finally {
        if (temp) rmSync(temp, { recursive: true, force: true });
      }
    },
    edit: 'exercise.go',
    solution: 'solution.go.txt',
  },
};

const t = TRACKS[track];
if (!t) {
  console.error('Usage: node tools/track.mjs <python|go> <list | check <id> | solution <id> | verify>');
  process.exit(2);
}

const lessons = readdirSync(t.dir)
  .filter((n) => /^\d\d-/.test(n))
  .sort()
  .map((name) => {
    const dir = join(t.dir, name);
    const title = (readFileSync(join(dir, 'README.md'), 'utf8').match(/^#\s+(.+)$/m) || [, name])[1];
    return { id: name.slice(0, 2), name, dir, title };
  });
const rel = (p) => relative(root, p);

function toolchain() {
  const r = spawnSync(t.tool, t.version, { encoding: 'utf8' });
  return r.error ? null : (r.stdout || r.stderr).trim();
}

function find(id) {
  const key = String(id ?? '').padStart(2, '0');
  const hit = lessons.find((l) => l.id === key);
  if (!hit) { console.error(`No ${track} lesson "${id ?? ''}". Run: npm run ${track === 'python' ? 'py' : 'go'} -- list`); process.exit(2); }
  return hit;
}

if (cmd === 'list') {
  for (const l of lessons) console.log(`  ${l.id}  ${l.title}`);
  console.log(`\nStart one with: npm run ${track === 'python' ? 'py' : 'go'} -- check 01`);
} else if (cmd === 'check') {
  if (!toolchain()) { console.error(`${t.tool} is not installed.`); process.exit(2); }
  const l = find(arg);
  console.log(`\n${l.id}  ${l.title}\nLesson:  ${rel(join(l.dir, 'README.md'))}\nEdit:    ${rel(join(l.dir, t.edit))}\n`);
  const r = t.run(l, { solutions: false, inherit: true });
  console.log(r.status === 0 ? '\nPASSED. Next lesson.' : '\nNot yet. Read the failing assertion, fix the exercise, run again.');
  process.exit(r.status === 0 ? 0 : 1);
} else if (cmd === 'solution') {
  console.log(rel(join(find(arg).dir, t.solution)));
} else if (cmd === 'verify') {
  const version = toolchain();
  if (!version) {
    console.log(`SKIP ${track}: ${t.tool} not installed`);
    process.exit(0);
  }
  const problems = [];
  for (const l of lessons) {
    const missing = t.files.filter((f) => !existsSync(join(l.dir, f)));
    if (missing.length) { problems.push(`${track} ${l.id}: missing ${missing.join(', ')}`); continue; }
    const sol = t.run(l, { solutions: true, inherit: false });
    if (sol.status !== 0) problems.push(`${track} ${l.id}: solution fails\n${(sol.stdout + sol.stderr).split('\n').slice(-15).join('\n')}`);
    const start = t.run(l, { solutions: false, inherit: false });
    if (start.status === 0) problems.push(`${track} ${l.id}: starter already passes`);
  }
  if (problems.length) { console.error(problems.join('\n\n')); process.exit(1); }
  console.log(`OK: ${lessons.length} ${track} lessons (${version})`);
} else {
  console.error('Usage: node tools/track.mjs <python|go> <list | check <id> | solution <id> | verify>');
  process.exit(cmd ? 2 : 0);
}
