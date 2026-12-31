#!/usr/bin/env node
// Builds the static documentation site into ./_site (dependency-free).
// Usage: node tools/build-site.mjs [--out _site]
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeHtml, highlight, renderMarkdown } from './site/markdown.mjs';
import { CSS, JS } from './site/theme.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.indexOf('--out');
const OUT = join(ROOT, outArg > -1 ? process.argv[outArg + 1] : '_site');
const REPO = 'chandrakantdubey/learn-backend';
const GH = `https://github.com/${REPO}`;
const SITE_NAME = 'Learn Backend';

const toPosix = (p) => p.split(sep).join('/');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

// ------------------------------------------------------------------ collect sources

const SKIP_DIRS = new Set(['node_modules', '.git', '_site', '.kiro', '.github']);
function walk(dir, files = []) {
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(rel, files);
    else if (entry.name.endsWith('.md')) files.push(rel);
  }
  return files;
}

const INCLUDED = (f) => f === 'README.md' || f === 'CONTRIBUTING.md' || f.startsWith('docs/') || f.startsWith('guides/')
  || (f.startsWith('lessons/') && f.endsWith('/README.md')) || (f.startsWith('projects/') && f.endsWith('/README.md'))
  || f === 'tracks/README.md' || (f.startsWith('tracks/') && f.endsWith('/README.md'));

function outPathFor(src) {
  if (src === 'README.md') return 'index.html';
  if (src.endsWith('/README.md')) return `${src.slice(0, -'README.md'.length)}index.html`;
  return src.replace(/\.md$/, '.html');
}

function sectionOf(src) {
  if (src === 'README.md') return 'Home';
  if (src.startsWith('lessons/')) return 'Lessons';
  if (src.startsWith('projects/')) return 'Projects';
  if (src.startsWith('tracks/')) return 'Python and Go';
  if (src.startsWith('docs/architecture/')) return 'Architecture';
  if (src.startsWith('docs/learning-resources/') || src === 'docs/resources.md') return 'Learning resources';
  if (src.startsWith('docs/cheatsheets/')) return 'Cheat sheets';
  if (src.startsWith('docs/templates/')) return 'Templates';
  if (src.startsWith('guides/')) return 'Guides';
  return 'Start here';
}

const sources = walk('').filter(INCLUDED).sort();
const pages = sources.map((src) => ({ src, out: outPathFor(src), section: sectionOf(src) }));
const pageBySrc = new Map(pages.map((p) => [p.src, p]));

// directories that will have an index.html (pages and generated listings)
const dirIndex = new Set();
for (const p of pages) if (p.out.endsWith('/index.html')) dirIndex.add(p.out.slice(0, -'/index.html'.length));
const MODULE_NAMES = { javascript: 'JavaScript', node: 'Node.js', http: 'HTTP', 'api-design': 'API design', distributed: 'Distributed systems', performance: 'Performance', ai: 'AI backends' };
function moduleLabel(m) {
  const name = m.slice(3);
  return `${m.slice(0, 2)} ${MODULE_NAMES[name] ?? name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())}`;
}
const lessonModules = existsSync(join(ROOT, 'lessons')) ? readdirSync(join(ROOT, 'lessons')).filter((d) => /^\d\d-/.test(d)).sort() : [];
dirIndex.add('lessons');
for (const m of lessonModules) dirIndex.add(`lessons/${m}`);
dirIndex.add('projects');

// ------------------------------------------------------------------ rendering

const errors = [];
const relFrom = (fromOut, toOut) => {
  const r = posix.relative(posix.dirname(fromOut), toOut);
  return r === '' ? posix.basename(toOut) : r;
};

function makeCtx(page) {
  const resolveLink = (href) => {
    if (/^(https?:|mailto:|tel:)/.test(href) || href.startsWith('#')) return href;
    const [pathPart, hash] = href.split('#');
    const target = posix.normalize(posix.join(posix.dirname(page.src), pathPart)).replace(/\/$/, '');
    const suffix = hash ? `#${hash}` : '';
    if (target.startsWith('..')) return href;
    if (target.endsWith('.md') && pageBySrc.has(target)) return relFrom(page.out, pageBySrc.get(target).out) + suffix;
    if (dirIndex.has(target)) return relFrom(page.out, `${target}/index.html`) + suffix;
    if (target === '' || target === '.') return relFrom(page.out, 'index.html') + suffix;
    if (existsSync(join(ROOT, target))) return `${GH}/${statSync(join(ROOT, target)).isDirectory() ? 'tree' : 'blob'}/main/${target}${suffix}`;
    errors.push(`${page.src}: broken link ${href}`);
    return href;
  };
  return { resolveLink, resolveAsset: resolveLink };
}

for (const page of pages) {
  const { html, headings, title } = renderMarkdown(read(page.src), makeCtx(page));
  page.html = html;
  page.headings = headings;
  page.title = title || page.src;
  page.text = html.replace(/<pre[\s\S]*?<\/pre>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
  page.summary = (/<p>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/\s+/g, ' ').trim().slice(0, 190);
}

// lesson and project metadata
const lessonId = (src) => { const m = /^lessons\/(\d\d)-[^/]+\/(\d\d)-[^/]+\/README\.md$/.exec(src); return m ? `${m[1]}.${m[2]}` : null; };
const lessons = pages.filter((p) => lessonId(p.src));
for (const p of lessons) { p.id = lessonId(p.src); p.navTitle = `${p.id} ${p.title}`; p.module = p.src.split('/')[1]; }
const projects = pages.filter((p) => /^projects\/[^/]+\/README\.md$/.test(p.src));
for (const p of projects) { p.name = p.src.split('/')[1]; p.navTitle = p.title; }
for (const p of pages) p.navTitle ??= p.title;

// ------------------------------------------------------------------ navigation

const ORDER = {
  'Start here': ['docs/getting-started.md', 'docs/study-plan.md', 'docs/projects.md', 'CONTRIBUTING.md'],
};
const orderedStart = ORDER['Start here'].map((s) => pageBySrc.get(s)).filter(Boolean);

function navHtml(current) {
  const link = (p, label = p.navTitle) => `<li><a href="${relFrom(current.out, p.out)}"${p === current ? ' class="current"' : ''}>${escapeHtml(label)}</a></li>`;
  const group = (title, items) => (items.length ? `<h4>${title}</h4><ul>${items.join('')}</ul>` : '');
  const moduleTitle = moduleLabel;

  let html = `<h4>Course</h4><ul><li><a href="${relFrom(current.out, 'index.html')}"${current.out === 'index.html' ? ' class="current"' : ''}>Home</a></li>${orderedStart.map((p) => link(p)).join('')}</ul>`;

  html += '<h4>Lessons</h4>';
  for (const m of lessonModules) {
    const mine = lessons.filter((l) => l.module === m);
    const open = current.module === m || current.out === `lessons/${m}/index.html`;
    html += `<details${open ? ' open' : ''}><summary>${escapeHtml(moduleTitle(m))}</summary><ul>${mine.map((l) => link(l, `${l.id} ${l.title}`)).join('')}</ul></details>`;
  }

  html += '<h4>Projects</h4><ul>';
  html += `<li><a href="${relFrom(current.out, 'projects/index.html')}"${current.out === 'projects/index.html' ? ' class="current"' : ''}>All projects</a></li>`;
  html += projects.map((p) => link(p, p.name)).join('');
  html += '</ul>';

  const tracks = pages.filter((p) => p.section === 'Python and Go' && p.src.split('/').length <= 3);
  html += group('Python and Go', tracks.sort((a, b) => a.src.localeCompare(b.src)).map((p) => link(p, p.src === 'tracks/README.md' ? 'Overview' : p.title.replace(/ track$/, ''))));
  const arch = pages.filter((p) => p.section === 'Architecture');
  const guides = pages.filter((p) => p.section === 'Guides');
  const learn = pages.filter((p) => p.section === 'Learning resources');
  const sheets = pages.filter((p) => p.section === 'Cheat sheets');
  const templates = pages.filter((p) => p.section === 'Templates');
  const sorted = (list) => [...list].sort((a, b) => (a.src.endsWith('README.md') ? -1 : b.src.endsWith('README.md') ? 1 : a.src.localeCompare(b.src)));
  html += group('Architecture', sorted(arch).map((p) => link(p, p.src.endsWith('README.md') ? 'Overview' : p.title)));
  html += group('Guides', sorted(guides).map((p) => link(p, p.src.endsWith('README.md') ? 'Overview' : p.title)));
  html += group('Learning resources', sorted(learn).map((p) => link(p, p.src.endsWith('README.md') ? 'Overview' : p.title)));
  html += group('Cheat sheets', sorted(sheets).map((p) => link(p)));
  html += group('Templates', sorted(templates).map((p) => link(p)));
  return html;
}

// ------------------------------------------------------------------ page chrome

function tocHtml(page) {
  const hs = page.headings.filter((h) => h.level >= 2 && h.level <= 3);
  if (hs.length < 3) return '';
  return `<nav class="toc" aria-label="On this page"><strong>On this page</strong>${hs.map((h) => `<a class="l${h.level}" href="#${h.id}">${escapeHtml(h.text)}</a>`).join('')}</nav>`;
}

function layout(page, { body, extraMain = '', hero = '' }) {
  const base = posix.relative(posix.dirname(page.out), '.') || '.';
  const baseSlash = base === '.' ? '' : `${base}/`;
  const desc = escapeHtml(page.summary || 'A hands-on backend engineering course in Node.js.');
  const title = page.out === 'index.html' ? `${SITE_NAME}: hands-on backend engineering` : `${page.title} · ${SITE_NAME}`;
  return `<!doctype html>
<html lang="en" data-base="${baseSlash}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${desc}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${desc}">
<link rel="stylesheet" href="${baseSlash}assets/style.css">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%232457d6'/%3E%3Cpath d='M9 10l-4 6 4 6M23 10l4 6-4 6M18 8l-4 16' stroke='white' stroke-width='2.4' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
</head>
<body>
<header class="top">
  <button id="menu-toggle" class="icon" aria-label="Menu">Menu</button>
  <a class="brand" href="${baseSlash}index.html">Learn<span>Backend</span></a>
  <nav class="links"><a href="${baseSlash}lessons/index.html">Lessons</a><a href="${baseSlash}projects/index.html">Projects</a><a href="${baseSlash}docs/architecture/index.html">Architecture</a><a href="${baseSlash}docs/learning-resources/index.html">Resources</a><a href="${GH}">GitHub</a></nav>
  <div class="search"><input id="search-input" type="search" placeholder="Search (press /)" aria-label="Search" autocomplete="off"><div id="search-results" class="results"></div></div>
  <button id="theme-toggle" class="icon" aria-label="Toggle theme">Theme</button>
</header>
${hero}
<div class="layout">
<aside class="sidebar">${navHtml(page)}</aside>
<main>
<article>
${body}
</article>
${extraMain || tocHtml(page)}
</main>
</div>
<footer class="site">Learn Backend · MIT License · <a href="${GH}">Source on GitHub</a> · <a href="${GH}/edit/main/${page.src ?? ''}">Edit this page</a></footer>
<script src="${baseSlash}assets/app.js"></script>
</body>
</html>
`;
}

const card = (page, from, text) => `<a class="card" href="${relFrom(from.out, page.out)}"><h3>${escapeHtml(page.navTitle)}</h3><p>${escapeHtml(text ?? page.summary)}</p></a>`;

function pager(page, list) {
  const i = list.indexOf(page);
  const prev = list[i - 1];
  const next = list[i + 1];
  if (!prev && !next) return '';
  const a = (p, cls, label) => (p ? `<a class="${cls}" href="${relFrom(page.out, p.out)}"><small>${label}</small>${escapeHtml(p.navTitle)}</a>` : '<span></span>');
  return `<div class="pager">${a(prev, 'prev', 'Previous')}${a(next, 'next', 'Next')}</div>`;
}

function lessonExtras(page) {
  const dir = page.src.replace(/README\.md$/, '');
  const exercise = existsSync(join(ROOT, dir, 'exercise.mjs')) ? read(`${dir}exercise.mjs`) : '';
  const id = page.id;
  return `<div class="meta-bar"><span>Lesson ${id}</span><a href="${GH}/tree/main/${dir.replace(/\/$/, '')}">Files on GitHub</a><a href="${GH}/blob/main/${dir}exercise.mjs">exercise.mjs</a><a href="${GH}/blob/main/${dir}test.mjs">test.mjs</a></div>
<div class="lesson-box"><p><strong>Try it locally:</strong></p><p><code>git clone ${GH}.git &amp;&amp; cd learn-backend</code></p><p><code>npm run check -- ${id}</code>, then edit <code>${dir}exercise.mjs</code> until the tests pass.</p></div>`
    + (exercise ? `\n<details class="source"><summary>Starter code (exercise.mjs)</summary><pre><code class="language-js">${highlight(exercise, 'js')}</code></pre></details>` : '');
}

function projectExtras(page) {
  const dir = page.src.replace(/README\.md$/, '').replace(/\/$/, '');
  return `<div class="meta-bar"><span>Project</span><a href="${GH}/tree/main/${dir}">Files on GitHub</a><a href="${GH}/tree/main/${dir}/starter">starter/</a><a href="${GH}/tree/main/${dir}/reference">reference/</a><a href="${GH}/blob/main/${dir}/test/acceptance.test.mjs">acceptance tests</a></div>
<div class="lesson-box"><p><strong>Run it:</strong> <code>npm run project -- ${page.name}</code> (edit the files in <code>${dir}/starter</code>). Compare with <code>npm run project -- ${page.name} --reference</code>.</p></div>`;
}

function emit(rel, html) {
  const file = join(OUT, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

// ------------------------------------------------------------------ write pages

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
emit('assets/style.css', CSS);
emit('assets/app.js', JS);
emit('.nojekyll', '');

const stats = { lessons: lessons.length, projects: projects.length, guides: pages.filter((p) => p.section === 'Guides' && !p.src.endsWith('README.md')).length };

for (const page of pages) {
  let body = page.html;
  let hero = '';
  let title = page.title;
  if (page.src === 'README.md') {
    body = body.replace(/<h1[^>]*>[\s\S]*?<\/h1>\n?/, '');
    hero = `<section class="hero"><div class="hero-inner"><h1>Learn backend engineering by building it</h1>
<p class="lead">${stats.lessons} lessons and ${stats.projects} projects in Node.js, from HTTP and SQL to a WebSocket server, a DNS server, an auth service and a matching engine. Every exercise is graded by tests you make pass. No dependencies.</p>
<div class="cta"><a class="primary" href="docs/getting-started.html">Start learning</a><a href="lessons/index.html">Browse lessons</a><a href="projects/index.html">Browse projects</a><a href="${GH}">View on GitHub</a></div>
<div class="stats"><div><b>${stats.lessons}</b>lessons</div><div><b>${stats.projects}</b>projects</div><div><b>${stats.guides}</b>deep-dive guides</div><div><b>0</b>dependencies</div></div></div></section>`;
  } else if (page.id) {
    body = body.replace(/(<\/h1>)/, `$1\n${lessonExtras(page)}`);
    body += pager(page, lessons);
  } else if (page.name) {
    body = body.replace(/(<\/h1>)/, `$1\n${projectExtras(page)}`);
  }

  emit(page.out, layout({ ...page, title }, { body, hero }));
}

// generated listings: lessons/, lessons/<module>/, projects/
const listingPage = (out, title, summary) => ({ src: '', out, title, navTitle: title, summary, section: '', headings: [], module: undefined });


{
  const page = listingPage('lessons/index.html', 'Lessons', 'All lessons, grouped by module.');
  const body = `<h1>Lessons</h1><p>${lessons.length} lessons in ${lessonModules.length} modules. Each has a short explanation, a starter file with TODOs and tests that grade your solution.</p>`
    + lessonModules.map((m) => `<h2>${escapeHtml(moduleLabel(m))}</h2><div class="cards">${lessons.filter((l) => l.module === m).map((l) => card(l, page, l.summary)).join('')}</div>`).join('');
  emit(page.out, layout(page, { body }));
}
for (const m of lessonModules) {
  const readme = pageBySrc.get(`lessons/${m}/README.md`);
  if (readme) continue; // module has its own README page; its index is the README
  const page = listingPage(`lessons/${m}/index.html`, moduleLabel(m), `Lessons in module ${moduleLabel(m)}.`);
  const mine = lessons.filter((l) => l.module === m);
  emit(page.out, layout(page, { body: `<h1>${escapeHtml(moduleLabel(m))}</h1><div class="cards">${mine.map((l) => card(l, page, l.summary)).join('')}</div>` }));
}
// modules with a README: append the lesson cards to that page
for (const m of lessonModules) {
  const readme = pageBySrc.get(`lessons/${m}/README.md`);
  if (!readme) continue;
  const mine = lessons.filter((l) => l.module === m);
  const body = `${readme.html}<h2>Lessons in this module</h2><div class="cards">${mine.map((l) => card(l, readme, l.summary)).join('')}</div>`;
  emit(readme.out, layout({ ...readme }, { body }));
}
{
  const page = listingPage('projects/index.html', 'Projects', 'Seventeen projects graded by acceptance tests.');
  const groups = [
    ['Protocols from raw bytes', ['websocket-server', 'redis-server', 'dns-server', 'smtp-mail', 'llm-client', 'reverse-proxy']],
    ['SaaS building blocks', ['auth-service', 'billing', 'reservation-api', 'cron-scheduler']],
    ['Data systems', ['kv-store', 'raft-consensus', 'mini-git', 'search-engine', 'order-book']],
    ['Languages and games', ['interpreter', 'multiplayer-game']],
  ];
  const known = new Set(groups.flatMap(([, n]) => n));
  const rest = projects.filter((p) => !known.has(p.name)).map((p) => p.name);
  if (rest.length) groups.push(['More', rest]);
  const body = `<h1>Projects</h1><p>Each project has a README with background and an exact contract, a starter to edit, a reference solution, and an acceptance suite. See the <a href="../docs/projects.html">project index</a> for prerequisites and time estimates.</p>`
    + groups.map(([name, list]) => {
      const items = list.map((n) => projects.find((p) => p.name === n)).filter(Boolean);
      return items.length ? `<h2>${name}</h2><div class="cards">${items.map((p) => card(p, page, p.summary)).join('')}</div>` : '';
    }).join('');
  emit(page.out, layout(page, { body }));
}

emit('404.html', layout(listingPage('404.html', 'Page not found', ''), { body: '<h1>Page not found</h1><p>That page does not exist. Try the <a href="index.html">home page</a> or search above.</p>' }));

// search index
const SECTION_LABEL = (p) => (p.id ? 'Lesson' : p.name ? 'Project' : p.section || 'Page');
const searchIndex = pages.map((p) => ({ t: p.id ? `${p.id} ${p.title}` : p.title, u: p.out, s: SECTION_LABEL(p), x: p.text.slice(0, 4000) }));
emit('search-index.json', JSON.stringify(searchIndex));

// ------------------------------------------------------------------ report

if (errors.length) {
  console.error(`${errors.length} broken link(s):\n${[...new Set(errors)].join('\n')}`);
  process.exit(1);
}
console.log(`Built ${pages.length} pages + listings into ${toPosix(relative(ROOT, OUT))}/ (${lessons.length} lessons, ${projects.length} projects)`);
