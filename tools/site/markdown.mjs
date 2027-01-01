// A small, dependency-free Markdown to HTML converter, sufficient for this repository's documents.
// Supported: headings, paragraphs, fenced code, inline code, emphasis, links, images, tables, nested lists,
// block quotes, horizontal rules, line breaks. Raw HTML in the source is escaped, not passed through.

export const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function slugify(text) {
  return text.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');
}

// ------------------------------------------------------------------ syntax highlighting

const JS_KEYWORDS = new Set('async await break case catch class const continue default delete do else export extends finally for from function if import in instanceof let new null of return static super switch this throw true false try typeof undefined var void while yield get set'.split(' '));
const SQL_KEYWORDS = new Set('select from where group by having order limit offset join left right inner outer full cross on as and or not in is null like between exists union all distinct insert into values update set delete create table index unique primary key foreign references check default constraint alter drop begin commit rollback savepoint release with over partition case when then else end asc desc returning conflict do'.split(' '));

function highlightWith(code, rules) {
  let out = '';
  let i = 0;
  outer: while (i < code.length) {
    for (const [re, cls] of rules) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (m && m.index === i && m[0].length) {
        const text = escapeHtml(m[0]);
        out += cls ? `<span class="${cls}">${text}</span>` : text;
        i += m[0].length;
        continue outer;
      }
    }
    out += escapeHtml(code[i]);
    i++;
  }
  return out;
}

function highlightJs(code) {
  const rules = [
    [/\/\/[^\n]*/y, 'tok-c'], [/\/\*[\s\S]*?\*\//y, 'tok-c'],
    [/`(?:\\[\s\S]|[^`\\])*`/y, 'tok-s'], [/'(?:\\.|[^'\\\n])*'/y, 'tok-s'], [/"(?:\\.|[^"\\\n])*"/y, 'tok-s'],
    [/\b\d[\d_]*(?:\.\d+)?(?:n|e[+-]?\d+)?\b|0x[\da-fA-F]+/y, 'tok-n'],
  ];
  return highlightWithWords(code, rules, JS_KEYWORDS, false);
}

function highlightWithWords(code, rules, keywords, ci) {
  const wordRe = /[A-Za-z_$][\w$]*/y;
  let out = '';
  let i = 0;
  outer: while (i < code.length) {
    for (const [re, cls] of rules) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (m && m.index === i && m[0].length) {
        out += `<span class="${cls}">${escapeHtml(m[0])}</span>`;
        i += m[0].length;
        continue outer;
      }
    }
    wordRe.lastIndex = i;
    const w = wordRe.exec(code);
    if (w && w.index === i) {
      const text = w[0];
      out += keywords.has(ci ? text.toLowerCase() : text) ? `<span class="tok-k">${escapeHtml(text)}</span>` : escapeHtml(text);
      i += text.length;
      continue;
    }
    out += escapeHtml(code[i]);
    i++;
  }
  return out;
}

function highlightJson(code) {
  return highlightWith(code, [[/"(?:\\.|[^"\\\n])*"(?=\s*:)/y, 'tok-k'], [/"(?:\\.|[^"\\\n])*"/y, 'tok-s'], [/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y, 'tok-n'], [/\b(?:true|false|null)\b/y, 'tok-k']]);
}

function highlightBash(code) {
  return highlightWith(code, [[/#[^\n]*/y, 'tok-c'], [/"(?:\\.|[^"\\])*"/y, 'tok-s'], [/'[^']*'/y, 'tok-s'], [/\$\{?\w+\}?/y, 'tok-n'], [/(?<=\s)--?[A-Za-z][\w-]*/y, 'tok-k']]);
}

function highlightSql(code) {
  return highlightWithWords(code, [[/--[^\n]*/y, 'tok-c'], [/'(?:''|[^'])*'/y, 'tok-s'], [/\b\d+(?:\.\d+)?\b/y, 'tok-n']], SQL_KEYWORDS, true);
}

const PY_KEYWORDS = new Set('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield match case self'.split(' '));
const GO_KEYWORDS = new Set('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false any error string int int64 float64 bool byte'.split(' '));

function highlightPython(code) {
  return highlightWithWords(code, [
    [/#[^\n]*/y, 'tok-c'], [/(?:[rbfRBF]{0,2})"""[\s\S]*?"""/y, 'tok-s'], [/(?:[rbfRBF]{0,2})'''[\s\S]*?'''/y, 'tok-s'],
    [/(?:[rbfRBF]{0,2})"(?:\\.|[^"\\\n])*"/y, 'tok-s'], [/(?:[rbfRBF]{0,2})'(?:\\.|[^'\\\n])*'/y, 'tok-s'],
    [/\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b/y, 'tok-n'],
  ], PY_KEYWORDS, false);
}

function highlightGo(code) {
  return highlightWithWords(code, [
    [/\/\/[^\n]*/y, 'tok-c'], [/\/\*[\s\S]*?\*\//y, 'tok-c'], [/`[^`]*`/y, 'tok-s'],
    [/"(?:\\.|[^"\\\n])*"/y, 'tok-s'], [/'(?:\\.|[^'\\\n])*'/y, 'tok-s'], [/\b\d[\d_]*(?:\.\d+)?\b|0x[\da-fA-F]+/y, 'tok-n'],
  ], GO_KEYWORDS, false);
}

export function highlight(code, lang) {
  switch ((lang || '').toLowerCase()) {
    case 'js': case 'mjs': case 'javascript': case 'ts': case 'typescript': return highlightJs(code);
    case 'json': return highlightJson(code);
    case 'bash': case 'sh': case 'shell': return highlightBash(code);
    case 'sql': return highlightSql(code);
    case 'py': case 'python': return highlightPython(code);
    case 'go': case 'golang': return highlightGo(code);
    default: return escapeHtml(code);
  }
}

// ------------------------------------------------------------------ inline

function renderInline(text, ctx) {
  const stash = [];
  const hold = (html) => { stash.push(html); return `\u0000${stash.length - 1}\u0000`; };

  // code spans (any number of backticks)
  text = text.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) => hold(`<code>${escapeHtml(code.replace(/^ (.*) $/s, '$1'))}</code>`));
  // autolinks
  text = text.replace(/<(https?:\/\/[^\s>]+)>/g, (_, url) => hold(`<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`));
  text = escapeHtml(text);
  // images and links
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => hold(`<img src="${ctx.resolveAsset(src.replace(/&amp;/g, '&'))}" alt="${alt}">`));
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, label, href) => hold(`<a href="${ctx.resolveLink(href.replace(/&amp;/g, '&'))}"${/^https?:/.test(href) ? ' rel="noopener"' : ''}>${label}</a>`));
  // emphasis
  text = text.replace(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/(^|[^\w*])\*([^\s*](?:[^*]*[^\s*])?)\*(?![\w*])/g, '$1<em>$2</em>');
  text = text.replace(/(^|[^\w])_([^\s_](?:[^_]*[^\s_])?)_(?![\w])/g, '$1<em>$2</em>');
  text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  text = text.replace(/ {2,}\n/g, '<br>\n').replace(/\\\n/g, '<br>\n');
  // restore (may be nested inside link labels)
  for (let pass = 0; pass < 3; pass++) text = text.replace(/\u0000(\d+)\u0000/g, (_, n) => stash[Number(n)]);
  return text;
}

// ------------------------------------------------------------------ blocks

const TAB_LABEL = /^\*\*([^*]+)\*\* \(`([^`]+)`\)\s*$/;
const FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([\w+-]*)[^`]*$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
    if (c === '`') inCode = !inCode;
    if (c === '|' && !inCode) { cells.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

export function renderBlocks(lines, ctx, collect) {
  let html = '';
  let i = 0;
  const startsBlock = (line, next) => FENCE.test(line) || HEADING.test(line) || /^\s{0,3}>/.test(line) || HR.test(line)
    || (/^\s{0,3}([-*+]|1[.)])\s+\S/.test(line)) || (line.includes('|') && next !== undefined && TABLE_SEP.test(next) && next.includes('-'));

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') { i++; continue; }

    // <details> and <summary> lines pass through, so "Check yourself" answers can be folded. The inside is Markdown.
    if (/^\s*<\/?details( open)?>\s*$/.test(line)) { html += `${line.trim()}\n`; i++; continue; }
    const summary = /^\s*<summary>(.*)<\/summary>\s*$/.exec(line);
    if (summary) { html += `<summary>${renderInline(summary[1].replace(/<code>(.*?)<\/code>/g, (_, c) => `\`${c.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')}\``), ctx)}</summary>\n`; i++; continue; }

    // Tab group: two or more "**Label** (`file`)" lines, each followed by a fenced block (written by tools/examples.mjs).
    if (TAB_LABEL.test(line)) {
      const tabs = [];
      let j = i;
      while (j < lines.length) {
        let k = j;
        while (k < lines.length && lines[k].trim() === '') k++;
        const lm = TAB_LABEL.exec(lines[k] ?? '');
        if (!lm) break;
        let f = k + 1;
        while (f < lines.length && lines[f].trim() === '') f++;
        const fm = FENCE.exec(lines[f] ?? '');
        if (!fm) break;
        const body = [];
        let e = f + 1;
        while (e < lines.length && !(lines[e].trim().startsWith(fm[1][0].repeat(fm[1].length)) && /^\s*[`~]+\s*$/.test(lines[e]))) body.push(lines[e++]);
        tabs.push({ label: lm[1], file: lm[2], lang: fm[2], code: body.join('\n') });
        j = e + 1;
      }
      if (tabs.length >= 2) {
        html += `<div class="tabs">\n<div class="tab-bar" role="tablist">${tabs.map((t, n) => `<button type="button" role="tab" data-tab="${escapeHtml(t.label)}" aria-selected="${n === 0}">${escapeHtml(t.label)}</button>`).join('')}</div>\n`;
        html += tabs.map((t, n) => `<div class="tab-panel" role="tabpanel" data-tab="${escapeHtml(t.label)}"${n === 0 ? '' : ' hidden'}>${t.file ? `<div class="tab-file">${escapeHtml(t.file)}</div>` : ''}<pre><code${t.lang ? ` class="language-${escapeHtml(t.lang)}"` : ''}>${highlight(t.code, t.lang)}</code></pre></div>`).join('\n');
        html += '\n</div>\n';
        i = j;
        continue;
      }
    }

    let m = FENCE.exec(line);
    if (m) {
      const [, fence, lang] = m;
      const body = [];
      i++;
      while (i < lines.length && !(lines[i].trim().startsWith(fence[0].repeat(fence.length)) && /^\s*[`~]+\s*$/.test(lines[i]))) body.push(lines[i++]);
      i++;
      const code = body.join('\n');
      if (lang === 'mermaid') {
        // Drawn in the browser by the vendored Mermaid (tools/site/vendor). The source stays readable without JavaScript.
        html += `<figure class="diagram"><pre class="mermaid">${escapeHtml(code)}</pre></figure>\n`;
        continue;
      }
      html += `<pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ''}>${highlight(code, lang)}</code></pre>\n`;
      continue;
    }

    m = HEADING.exec(line);
    if (m) {
      const level = m[1].length;
      const raw = m[2];
      const plain = raw.replace(/`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
      const id = ctx.uniqueId(slugify(plain));
      collect?.push({ level, text: plain, id });
      html += `<h${level} id="${id}">${renderInline(raw, ctx)}<a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${level}>\n`;
      i++;
      continue;
    }

    if (HR.test(line) && !(lines[i + 1] && TABLE_SEP.test(lines[i + 1]) && line.includes('|'))) { html += '<hr>\n'; i++; continue; }

    if (/^\s{0,3}>/.test(line)) {
      const inner = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i])) inner.push(lines[i++].replace(/^\s{0,3}>\s?/, ''));
      html += `<blockquote>\n${renderBlocks(inner, ctx, collect)}</blockquote>\n`;
      continue;
    }

    if (line.includes('|') && lines[i + 1] !== undefined && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const head = splitRow(line);
      const aligns = splitRow(lines[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''));
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() !== '' && lines[i].includes('|')) rows.push(splitRow(lines[i++]));
      const cell = (tag, text, idx) => `<${tag}${aligns[idx] ? ` style="text-align:${aligns[idx]}"` : ''}>${renderInline(text, ctx)}</${tag}>`;
      html += `<div class="table-wrap"><table>\n<thead><tr>${head.map((c, idx) => cell('th', c, idx)).join('')}</tr></thead>\n<tbody>\n${rows.map((r) => `<tr>${head.map((_, idx) => cell('td', r[idx] ?? '', idx)).join('')}</tr>`).join('\n')}\n</tbody></table></div>\n`;
      continue;
    }

    m = LIST_ITEM.exec(line);
    if (m && !HR.test(line)) {
      const baseIndent = m[1].length;
      const ordered = /\d/.test(m[2]);
      const items = [];
      let loose = false;
      while (i < lines.length) {
        const mm = LIST_ITEM.exec(lines[i]);
        if (!mm || mm[1].length !== baseIndent || (/\d/.test(mm[2]) !== ordered) || HR.test(lines[i])) break;
        const contentIndent = mm[1].length + mm[2].length + 1;
        const body = [mm[3]];
        i++;
        while (i < lines.length) {
          const l = lines[i];
          if (l.trim() === '') {
            // a blank line continues the item only if the next non-blank line is indented more than the marker
            let j = i;
            while (j < lines.length && lines[j].trim() === '') j++;
            if (j < lines.length && /^\s+/.test(lines[j]) && lines[j].search(/\S/) > baseIndent) { body.push(''); i++; loose = loose || false; continue; }
            if (j < lines.length && LIST_ITEM.test(lines[j]) && LIST_ITEM.exec(lines[j])[1].length === baseIndent) loose = true;
            break;
          }
          const indent = l.search(/\S/);
          if (indent <= baseIndent && (LIST_ITEM.test(l) || startsBlock(l, lines[i + 1]))) break;
          body.push(l.slice(Math.min(indent, contentIndent)));
          i++;
        }
        items.push(body);
      }
      const tag = ordered ? 'ol' : 'ul';
      html += `<${tag}>\n${items.map((body) => {
        const inner = renderBlocks(body, ctx, collect);
        const content = loose ? inner : inner.replace(/^<p>([\s\S]*?)<\/p>\n/, '$1\n');
        return `<li>${content.trim()}</li>`;
      }).join('\n')}\n</${tag}>\n`;
      continue;
    }

    // paragraph
    const para = [line];
    i++;
    while (i < lines.length && lines[i].trim() !== '' && !startsBlock(lines[i], lines[i + 1])) para.push(lines[i++]);
    html += `<p>${renderInline(para.join('\n'), ctx)}</p>\n`;
  }
  return html;
}

export function renderMarkdown(source, ctx) {
  const headings = [];
  const seen = new Map();
  const wrapped = {
    ...ctx,
    uniqueId(id) {
      const n = seen.get(id) ?? 0;
      seen.set(id, n + 1);
      return n === 0 ? id : `${id}-${n}`;
    },
  };
  // HTML comments (for example the <!-- generated:... --> markers) are hidden, as on GitHub. Code blocks keep them.
  const text = source.replace(/\r\n/g, '\n').split(/(^```[\s\S]*?^```)/m)
    .map((part) => (part.startsWith('```') ? part : part.replace(/<!--[\s\S]*?-->\n?/g, '')))
    .join('');
  const html = renderBlocks(text.split('\n'), wrapped, headings);
  const title = headings.find((h) => h.level === 1)?.text ?? '';
  return { html, headings, title };
}
