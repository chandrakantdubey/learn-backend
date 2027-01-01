export const CSS = `
:root {
  --bg: #ffffff; --fg: #1b1f24; --muted: #5b6672; --line: #e4e8ec; --soft: #f5f7f9; --accent: #2457d6; --accent-soft: #e8efff;
  --code-bg: #f3f5f8; --ok: #1a7f4b; --radius: 10px; --sidebar: 290px;
  --tok-k: #a626a4; --tok-s: #2a7a3b; --tok-c: #8a94a0; --tok-n: #b4540a;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #0f1318; --fg: #e6eaee; --muted: #9aa5b1; --line: #252c35; --soft: #161b22; --accent: #7aa2ff; --accent-soft: #1b2740;
    --code-bg: #161b22; --ok: #4cc38a; --tok-k: #c792ea; --tok-s: #8fd18f; --tok-c: #6b7785; --tok-n: #f0a35e;
  }
}
:root[data-theme="dark"] {
  --bg: #0f1318; --fg: #e6eaee; --muted: #9aa5b1; --line: #252c35; --soft: #161b22; --accent: #7aa2ff; --accent-soft: #1b2740;
  --code-bg: #161b22; --ok: #4cc38a; --tok-k: #c792ea; --tok-s: #8fd18f; --tok-c: #6b7785; --tok-n: #f0a35e;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; scroll-padding-top: 76px; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.65 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
header.top { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: 14px; padding: 10px 20px; background: color-mix(in srgb, var(--bg) 92%, transparent); backdrop-filter: blur(8px); border-bottom: 1px solid var(--line); }
header.top .brand { font-weight: 700; color: var(--fg); letter-spacing: -0.01em; }
header.top .brand span { color: var(--accent); }
header.top nav.links { display: flex; gap: 16px; margin-left: 8px; font-size: 14px; }
header.top nav.links a { color: var(--muted); }
header.top nav.links a:hover { color: var(--fg); text-decoration: none; }
.search { margin-left: auto; position: relative; }
.search input { width: 260px; max-width: 42vw; padding: 7px 12px; border-radius: 8px; border: 1px solid var(--line); background: var(--soft); color: var(--fg); font: inherit; font-size: 14px; }
.search .results { position: absolute; right: 0; top: 40px; width: min(520px, 92vw); max-height: 70vh; overflow: auto; background: var(--bg); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: 0 12px 40px rgba(0,0,0,.18); display: none; }
.search .results a { display: block; padding: 10px 14px; border-bottom: 1px solid var(--line); color: var(--fg); }
.search .results a:last-child { border-bottom: 0; }
.search .results a:hover, .search .results a.active { background: var(--accent-soft); text-decoration: none; }
.search .results small { display: block; color: var(--muted); font-size: 12.5px; }
button.icon { border: 1px solid var(--line); background: var(--soft); color: var(--fg); border-radius: 8px; padding: 6px 10px; cursor: pointer; font: inherit; font-size: 14px; }
#menu-toggle { display: none; }
.layout { display: grid; grid-template-columns: var(--sidebar) minmax(0, 1fr); max-width: 1500px; margin: 0 auto; }
aside.sidebar { position: sticky; top: 57px; align-self: start; height: calc(100vh - 57px); overflow-y: auto; padding: 18px 14px 40px 20px; border-right: 1px solid var(--line); font-size: 14.5px; }
aside.sidebar h4 { margin: 18px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
aside.sidebar h4:first-child { margin-top: 0; }
aside.sidebar ul { list-style: none; margin: 0; padding: 0; }
aside.sidebar li a { display: block; padding: 3px 8px; border-radius: 6px; color: var(--fg); }
aside.sidebar li a:hover { background: var(--soft); text-decoration: none; }
aside.sidebar li a.current { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
aside.sidebar details { margin: 2px 0; }
aside.sidebar summary { cursor: pointer; padding: 3px 8px; border-radius: 6px; font-weight: 600; }
aside.sidebar summary:hover { background: var(--soft); }
aside.sidebar details ul { margin-left: 10px; border-left: 1px solid var(--line); padding-left: 6px; }
main { padding: 28px clamp(18px, 4vw, 56px) 80px; min-width: 0; display: grid; grid-template-columns: minmax(0, 820px) 220px; gap: 40px; justify-content: center; }
article { min-width: 0; }
article h1 { font-size: 2rem; line-height: 1.2; margin: 0 0 .6em; letter-spacing: -0.02em; }
article h2 { font-size: 1.45rem; margin: 2em 0 .6em; padding-bottom: .25em; border-bottom: 1px solid var(--line); letter-spacing: -0.01em; }
article h3 { font-size: 1.15rem; margin: 1.6em 0 .5em; }
article h4 { margin: 1.4em 0 .4em; }
article .anchor { margin-left: .4em; opacity: 0; color: var(--muted); font-weight: 400; }
article :is(h1,h2,h3,h4):hover .anchor { opacity: 1; }
article p, article li { overflow-wrap: anywhere; }
article ul, article ol { padding-left: 1.4em; }
article li { margin: .25em 0; }
article code { background: var(--code-bg); padding: .12em .38em; border-radius: 5px; font: .88em ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
article pre { position: relative; background: var(--code-bg); border: 1px solid var(--line); border-radius: var(--radius); padding: 14px 16px; overflow-x: auto; line-height: 1.5; }
article pre code { background: none; padding: 0; font-size: 13.5px; white-space: pre; }
article pre button.copy { position: absolute; top: 8px; right: 8px; opacity: 0; transition: opacity .15s; border: 1px solid var(--line); background: var(--bg); color: var(--muted); border-radius: 6px; padding: 2px 8px; font-size: 12px; cursor: pointer; }
article pre:hover button.copy { opacity: 1; }
figure.diagram { margin: 18px 0 22px; padding: 14px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--soft); overflow-x: auto; }
article pre.mermaid { background: none; border: 0; padding: 0; margin: 0; text-align: center; font-size: 13px; white-space: pre; color: var(--muted); }
article pre.mermaid[data-processed] { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
article pre.mermaid[data-processed] { white-space: normal; color: var(--fg); }
article pre.mermaid svg { max-width: 100%; height: auto; }
figure.diagram + p > em:only-child, p > em:only-child { color: var(--muted); }
.tok-k { color: var(--tok-k); } .tok-s { color: var(--tok-s); } .tok-c { color: var(--tok-c); font-style: italic; } .tok-n { color: var(--tok-n); }
article blockquote { margin: 1em 0; padding: .1em 1em; border-left: 4px solid var(--accent); background: var(--accent-soft); border-radius: 0 var(--radius) var(--radius) 0; }
.table-wrap { overflow-x: auto; margin: 1em 0; border: 1px solid var(--line); border-radius: var(--radius); }
table { border-collapse: collapse; width: 100%; font-size: 14.5px; }
th, td { padding: 8px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--line); }
thead th { background: var(--soft); font-weight: 600; white-space: nowrap; }
tbody tr:last-child td { border-bottom: 0; }
article img { max-width: 100%; }
hr { border: 0; border-top: 1px solid var(--line); margin: 2em 0; }
nav.toc { position: sticky; top: 82px; align-self: start; max-height: calc(100vh - 100px); overflow: auto; font-size: 13.5px; }
nav.toc strong { display: block; margin-bottom: 6px; color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: .06em; }
nav.toc a { display: block; padding: 2px 0 2px 10px; color: var(--muted); border-left: 2px solid var(--line); }
nav.toc a.l3 { padding-left: 22px; }
nav.toc a:hover, nav.toc a.active { color: var(--accent); border-left-color: var(--accent); text-decoration: none; }
.pager { display: flex; justify-content: space-between; gap: 16px; margin-top: 3em; padding-top: 1.2em; border-top: 1px solid var(--line); }
.pager a { display: block; padding: 12px 16px; border: 1px solid var(--line); border-radius: var(--radius); min-width: 40%; }
.pager a small { display: block; color: var(--muted); font-size: 12.5px; }
.pager a:hover { border-color: var(--accent); text-decoration: none; }
.pager .next { text-align: right; margin-left: auto; }
.meta-bar { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: -.2em 0 1.4em; font-size: 13.5px; color: var(--muted); }
.meta-bar a { color: var(--muted); text-decoration: underline; text-underline-offset: 3px; }
.lesson-box { border: 1px solid var(--line); border-radius: var(--radius); background: var(--soft); padding: 12px 16px; margin: 0 0 1.6em; font-size: 14.5px; }
.lesson-box code { background: var(--bg); }
.lesson-box p { margin: .3em 0; }
details.source { margin: 1.4em 0; border: 1px solid var(--line); border-radius: var(--radius); }
details.source > summary { cursor: pointer; padding: 10px 14px; font-weight: 600; background: var(--soft); border-radius: var(--radius); }
details.source[open] > summary { border-bottom: 1px solid var(--line); border-radius: var(--radius) var(--radius) 0 0; }
details.source pre { margin: 0; border: 0; border-radius: 0 0 var(--radius) var(--radius); }
.hero { padding: 54px clamp(18px, 4vw, 56px) 34px; background: radial-gradient(1100px 380px at 20% -10%, var(--accent-soft), transparent 70%); border-bottom: 1px solid var(--line); }
.hero-inner { max-width: 1100px; margin: 0 auto; }
.hero h1 { font-size: clamp(2.1rem, 5vw, 3.3rem); line-height: 1.1; letter-spacing: -0.03em; margin: 0 0 .35em; }
.hero p.lead { font-size: 1.2rem; color: var(--muted); max-width: 46em; margin: 0 0 1.2em; }
.hero .cta { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 1.6em; }
.hero .cta a { padding: 10px 18px; border-radius: 9px; border: 1px solid var(--line); background: var(--bg); color: var(--fg); font-weight: 600; }
.hero .cta a.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.hero .cta a:hover { text-decoration: none; filter: brightness(1.05); }
.stats { display: flex; gap: 28px; flex-wrap: wrap; color: var(--muted); font-size: 14px; }
.stats b { display: block; font-size: 1.8rem; color: var(--fg); letter-spacing: -0.02em; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; margin: 1.2em 0; }
.card { display: block; padding: 16px 18px; border: 1px solid var(--line); border-radius: var(--radius); color: var(--fg); background: var(--bg); }
.card:hover { border-color: var(--accent); text-decoration: none; transform: translateY(-1px); }
.card h3 { margin: 0 0 .25em; font-size: 1.02rem; }
.card p { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.5; }
.card small { color: var(--muted); }
footer.site { border-top: 1px solid var(--line); padding: 22px; text-align: center; color: var(--muted); font-size: 13.5px; }
@media (max-width: 1180px) { main { grid-template-columns: minmax(0, 820px); } nav.toc { display: none; } }
@media (max-width: 860px) {
  .layout { grid-template-columns: 1fr; }
  aside.sidebar { position: fixed; z-index: 15; top: 57px; left: 0; width: min(320px, 88vw); background: var(--bg); transform: translateX(-100%); transition: transform .2s; box-shadow: 0 0 40px rgba(0,0,0,.25); }
  body.menu-open aside.sidebar { transform: none; }
  #menu-toggle { display: inline-block; }
  header.top nav.links { display: none; }
}
@media print { header.top, aside.sidebar, nav.toc, .pager, footer.site { display: none; } .layout, main { display: block; } }

.tabs { margin: 1.2em 0; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
.tab-bar { display: flex; gap: 2px; border-bottom: 1px solid var(--line); background: var(--code-bg); padding: 0 6px; }
.tab-bar button { border: 0; background: none; color: var(--muted); padding: 8px 12px; font: inherit; font-size: 14px; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; }
.tab-bar button[aria-selected="true"] { color: var(--fg); border-bottom-color: var(--accent); font-weight: 600; }
.tab-panel pre { margin: 0; border: 0; border-radius: 0; }
.tab-file { font-size: 12px; color: var(--muted); padding: 6px 14px 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.chapter-nav { display: flex; justify-content: space-between; gap: 16px; margin: 3em 0 1em; padding-top: 1.2em; border-top: 1px solid var(--line); }
.chapter-nav a { display: block; max-width: 48%; text-decoration: none; border: 1px solid var(--line); border-radius: 10px; padding: 10px 14px; }
.chapter-nav a small { display: block; color: var(--muted); font-size: 12px; }
.chapter-nav .next { margin-left: auto; text-align: right; }
.chapter-meta { color: var(--muted); font-size: 14px; margin: -0.4em 0 1.4em; }
article details { border: 1px solid var(--line); border-radius: 8px; padding: 8px 14px; margin: 0.8em 0; }
article details summary { cursor: pointer; font-weight: 600; }
`;

export const JS = `
(function () {
  var root = document.documentElement;
  var stored = location.hash === '#theme-dark' ? 'dark' : location.hash === '#theme-light' ? 'light' : localStorage.getItem('theme');
  if (stored) root.setAttribute('data-theme', stored);
  var toggle = document.getElementById('theme-toggle');
  if (toggle) toggle.addEventListener('click', function () {
    var dark = root.getAttribute('data-theme') ? root.getAttribute('data-theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    var next = dark ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    renderDiagrams();
  });

  // Diagrams: render with a theme that matches the page, and re-render when the theme changes.
  function diagramTheme() {
    var t = root.getAttribute('data-theme');
    var dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    return dark ? 'dark' : 'default';
  }
  function renderDiagrams() {
    var nodes = document.querySelectorAll('pre.mermaid');
    if (!nodes.length || !window.mermaid) return;
    nodes.forEach(function (n) {
      if (n.dataset.src === undefined) n.dataset.src = n.textContent;
      else { n.removeAttribute('data-processed'); n.textContent = n.dataset.src; }
    });
    window.mermaid.initialize({ startOnLoad: false, theme: diagramTheme(), securityLevel: 'strict', fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', fontSize: 14, flowchart: { htmlLabels: true, curve: 'basis' }, sequence: { mirrorActors: false } });
    window.mermaid.run({ nodes: nodes }).then(function () {
      var bad = document.querySelectorAll('pre.mermaid [aria-roledescription="error"], pre.mermaid .error-icon').length;
      root.setAttribute('data-diagrams', bad ? 'error' : 'ok');
    }).catch(function (e) { root.setAttribute('data-diagrams', 'error'); console.error(e); });
  }
  renderDiagrams();
  var menu = document.getElementById('menu-toggle');
  if (menu) menu.addEventListener('click', function () { document.body.classList.toggle('menu-open'); });

  document.querySelectorAll('article pre:not(.mermaid)').forEach(function (pre) {
    var b = document.createElement('button');
    b.className = 'copy'; b.type = 'button'; b.textContent = 'Copy';
    b.addEventListener('click', function () {
      navigator.clipboard.writeText(pre.querySelector('code').innerText).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1200); });
    });
    pre.appendChild(b);
  });

  var current = document.querySelector('aside.sidebar a.current');
  if (current) current.scrollIntoView({ block: 'center' });

  var tocLinks = document.querySelectorAll('nav.toc a');
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var map = {};
    tocLinks.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && map[e.target.id]) { tocLinks.forEach(function (a) { a.classList.remove('active'); }); map[e.target.id].classList.add('active'); }
      });
    }, { rootMargin: '-80px 0px -70% 0px' });
    document.querySelectorAll('article h2[id], article h3[id]').forEach(function (h) { io.observe(h); });
  }

  var input = document.getElementById('search-input');
  var box = document.getElementById('search-results');
  var base = document.documentElement.getAttribute('data-base') || '';
  var index = null;
  function load() {
    if (index) return Promise.resolve(index);
    return fetch(base + 'search-index.json').then(function (r) { return r.json(); }).then(function (d) { index = d; return d; });
  }
  function run() {
    var q = input.value.trim().toLowerCase();
    if (!q) { box.style.display = 'none'; return; }
    load().then(function (docs) {
      var terms = q.split(/\\s+/);
      var scored = [];
      docs.forEach(function (d) {
        var title = d.t.toLowerCase(), text = d.x.toLowerCase(), s = 0;
        for (var i = 0; i < terms.length; i++) {
          var t = terms[i];
          var inTitle = title.indexOf(t) !== -1, inText = text.indexOf(t) !== -1;
          if (!inTitle && !inText) { s = -1; break; }
          s += (inTitle ? 10 : 0) + (inText ? 1 : 0) + (title.indexOf(t) === 0 ? 5 : 0);
        }
        if (s > 0) scored.push([s, d]);
      });
      scored.sort(function (a, b) { return b[0] - a[0]; });
      box.innerHTML = scored.slice(0, 12).map(function (p) {
        var d = p[1], pos = d.x.toLowerCase().indexOf(terms[0]);
        var snippet = pos > -1 ? d.x.slice(Math.max(0, pos - 40), pos + 90).replace(/</g, '&lt;') : '';
        return '<a href="' + base + d.u + '">' + d.t.replace(/</g, '&lt;') + '<small>' + d.s + (snippet ? ' · ' + snippet : '') + '</small></a>';
      }).join('') || '<a href="#"><small>No results</small></a>';
      box.style.display = 'block';
    });
  }
  if (input) {
    input.addEventListener('input', run);
    input.addEventListener('focus', run);
    document.addEventListener('click', function (e) { if (!e.target.closest('.search')) box.style.display = 'none'; });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== input && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); input.focus(); }
      if (e.key === 'Escape') { box.style.display = 'none'; input.blur(); }
    });
  }

  // Language tabs: one choice applies to every tab group on every page.
  (function () {
    var groups = document.querySelectorAll('.tabs');
    if (!groups.length) return;
    function select(label, remember) {
      groups.forEach(function (g) {
        var has = g.querySelector('.tab-bar button[data-tab="' + label + '"]');
        if (!has) return;
        g.querySelectorAll('.tab-bar button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === label)); });
        g.querySelectorAll('.tab-panel').forEach(function (p) { p.hidden = p.dataset.tab !== label; });
      });
      if (remember) try { localStorage.setItem('lb-lang', label); } catch (e) {}
    }
    groups.forEach(function (g) {
      g.querySelector('.tab-bar').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-tab]');
        if (b) select(b.dataset.tab, true);
      });
    });
    var saved = null;
    try { saved = localStorage.getItem('lb-lang'); } catch (e) {}
    if (saved) select(saved, false);
  })();
})();
`;
