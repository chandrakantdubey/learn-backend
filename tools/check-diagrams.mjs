#!/usr/bin/env node
// Renders every page of the built site that contains a diagram in headless Chromium and fails if
// any diagram did not render (Mermaid syntax error, missing script, or a diagram left as text).
//
//   node tools/build-site.mjs && node tools/check-diagrams.mjs [--out _site] [--theme dark]
//
// Needs Chrome or Chromium (google-chrome, chromium, chromium-browser, or CHROME=/path). Without one it
// prints a notice and exits 0, so it never blocks a contributor who only has the language toolchains.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.indexOf('--out');
const site = join(root, outArg > -1 ? process.argv[outArg + 1] : '_site');
const dark = process.argv.includes('--theme') && process.argv[process.argv.indexOf('--theme') + 1] === 'dark';

const candidates = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean);
const chrome = candidates.find((c) => !spawnSync(c, ['--version'], { encoding: 'utf8' }).error);
if (!chrome) {
  console.log('SKIP diagram rendering check: no Chrome or Chromium found (set CHROME=/path/to/chrome)');
  process.exit(0);
}
if (!existsSync(site)) {
  console.error(`No built site at ${relative(root, site)}. Run node tools/build-site.mjs first.`);
  process.exit(2);
}

function pages(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) pages(full, out);
    else if (e.name.endsWith('.html') && readFileSync(full, 'utf8').includes('class="mermaid"')) out.push(full);
  }
  return out;
}

function render(file) {
  return new Promise((resolve) => {
    const url = pathToFileURL(file).href + (dark ? '#theme-dark' : '');
    const args = ['--headless=new', '--no-sandbox', '--disable-gpu', '--allow-file-access-from-files', '--virtual-time-budget=15000', '--dump-dom', url];
    const child = spawn(chrome, args, { stdio: ['ignore', 'pipe', 'ignore'] });
    let dom = '';
    child.stdout.on('data', (d) => (dom += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), 60_000);
    child.on('close', () => { clearTimeout(timer); resolve(dom); });
  });
}

async function pool(items, size, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i]); }
  }));
  return results;
}

const list = pages(site);
const problems = [];
let diagrams = 0;
await pool(list, 6, async (file) => {
  const dom = await render(file);
  const where = relative(site, file);
  const expected = (readFileSync(file, 'utf8').match(/<pre class="mermaid">/g) || []).length;
  const rendered = (dom.match(/<pre class="mermaid"[^>]*data-processed="true"[^>]*>\s*<svg/g) || []).length;
  diagrams += expected;
  if (!dom) problems.push(`${where}: the browser produced no output`);
  else if (/Syntax error in text|aria-roledescription="error"/.test(dom)) {
    const m = /<pre class="mermaid"[^>]*data-src="([^"]{0,80})/.exec(dom.slice(dom.indexOf('aria-roledescription="error"') - 4000));
    problems.push(`${where}: a diagram has a syntax error${m ? ` (starts with: ${m[1].replace(/&#10;|\n/g, ' ')})` : ''}`);
  } else if (rendered !== expected) problems.push(`${where}: ${rendered} of ${expected} diagrams rendered`);
});

if (problems.length) {
  console.error(problems.sort().join('\n'));
  console.error(`\n${problems.length} page(s) with diagram problems`);
  process.exit(1);
}
console.log(`Diagrams render: ${diagrams} diagrams on ${list.length} pages (${dark ? 'dark' : 'light'} theme, ${chrome}).`);
