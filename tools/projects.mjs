// Project discovery and test runner, shared by tools/cli.mjs and tools/status.mjs.
//
// Layout of one project:
//   projects/<name>/README.md                 language-neutral specification
//   projects/<name>/<lang>/README.md          the API in that language, how to run it
//   projects/<name>/<lang>/starter/           what the learner edits (fails the suite)
//   projects/<name>/<lang>/reference/         a complete solution (passes the suite)
//   projects/<name>/<lang>/test/              the acceptance suite
//
// PROJECT_TARGET=reference selects the reference solution, anything else the starter.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const LANGUAGES = [
  {
    name: 'node', title: 'Node.js', tool: process.execPath, versionArgs: ['--version'], marker: 'test/acceptance.test.mjs',
    command: (dir) => ({ cmd: process.execPath, args: ['--no-warnings', '--test', '--test-timeout=30000', join(dir, 'test/acceptance.test.mjs')], cwd: dir }),
  },
  {
    name: 'python', title: 'Python', tool: 'python3', versionArgs: ['--version'], marker: 'test/test_acceptance.py',
    command: (dir) => ({ cmd: 'python3', args: ['-m', 'unittest', 'test_acceptance'], cwd: join(dir, 'test'), env: { PYTHONDONTWRITEBYTECODE: '1' } }),
  },
  {
    // Go cannot pick a package at run time, so the runner assembles a scratch module:
    // the target's .go files plus the test files, in one package directory.
    name: 'go', title: 'Go', tool: 'go', versionArgs: ['version'], marker: 'test/project_test.go',
    command: (dir, target) => {
      const temp = mkdtempSync(join(tmpdir(), 'learn-backend-go-'));
      for (const from of [join(dir, target), join(dir, 'test')]) cpSync(from, temp, { recursive: true });
      for (const f of readdirSync(temp)) if (f.endsWith('.md')) rmSync(join(temp, f));
      writeFileSync(join(temp, 'go.mod'), 'module project\n\ngo 1.22\n');
      return { cmd: 'go', args: ['test', '-race', '-count=1', '-timeout', '90s', '.'], cwd: temp, cleanup: () => rmSync(temp, { recursive: true, force: true }) };
    },
  },
];

const toolchains = new Map();
export function toolchain(lang) {
  if (!toolchains.has(lang.name)) {
    const r = spawnSync(lang.tool, lang.versionArgs, { encoding: 'utf8' });
    toolchains.set(lang.name, r.error ? null : (r.stdout || r.stderr).trim().split('\n')[0]);
  }
  return toolchains.get(lang.name);
}

export function discoverProjects() {
  const dir = join(root, 'projects');
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'README.md')))
    .map((e) => {
      const readme = readFileSync(join(dir, e.name, 'README.md'), 'utf8');
      const languages = LANGUAGES.filter((l) => existsSync(join(dir, e.name, l.name, l.marker)));
      return { name: e.name, dir: join(dir, e.name), title: (readme.match(/^#\s+(.+)$/m) || [, e.name])[1], languages };
    })
    .filter((p) => p.languages.length)
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Runs one project's suite in one language. Resolves with { code, output }.
export function runProject(project, lang, target, { inherit = false } = {}) {
  const dir = join(project.dir, lang.name);
  const { cmd, args, cwd, env = {}, cleanup } = lang.command(dir, target);
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env, PROJECT_TARGET: target }, stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout?.on('data', (d) => (output += d));
    child.stderr?.on('data', (d) => (output += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), 180_000);
    const done = (code) => { clearTimeout(timer); cleanup?.(); resolve({ code, output }); };
    child.on('error', () => done(127));
    child.on('close', done);
  });
}
