import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { load } from '../../../../tools/load.mjs';
const { escapeHtml, escapeAttr, escapeJsString, safeUrl, renderTemplate, generateNonce, buildCsp } = await load(import.meta.url);

const real = (e) => e instanceof Error && !e.message.startsWith('TODO');

const PAYLOADS = [
  '<script>alert(1)</script>',
  '"><script>alert(1)</script>',
  "'><img src=x onerror=alert(1)>",
  '<svg/onload=alert(1)>',
  '" onmouseover="alert(1)',
  "' onfocus='alert(1)' autofocus='",
  '</script><script>alert(1)</script>',
  '<!--<script>',
  '</textarea><script>alert(1)</script>',
  '\\"; alert(1); //',
  '${alert(1)}',
  '`-alert(1)-`',
  '<img src=x onerror=alert(1)//',
  'a\u2028b\u2029c\nd\re',
];

test('escapeHtml escapes the five significant characters', () => {
  assert.equal(escapeHtml(`<a href="x" title='y'>&</a>`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  assert.equal(escapeHtml('plain text 123'), 'plain text 123');
  assert.equal(escapeHtml('&lt;'), '&amp;lt;', 'already-escaped text is escaped again');
  assert.equal(escapeHtml('héllo ✓'), 'héllo ✓');
});

test('escapeHtml converts non-strings and treats null and undefined as empty', () => {
  assert.equal(escapeHtml(42), '42');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('escapeHtml leaves no markup characters for any known payload', () => {
  for (const p of PAYLOADS) {
    const out = escapeHtml(p);
    const rest = out.replace(/&(amp|lt|gt|quot|#39);/g, '');
    assert.doesNotMatch(rest, /[&<>"']/, p);
  }
});

test('escapeAttr encodes everything but letters, digits and ",._-"', () => {
  assert.equal(escapeAttr('abcXYZ019,._-'), 'abcXYZ019,._-');
  assert.equal(escapeAttr('a b'), 'a&#x20;b');
  assert.equal(escapeAttr('" onmouseover="x'), '&#x22;&#x20;onmouseover&#x3D;&#x22;x');
  assert.equal(escapeAttr("'`=<>&/:"), '&#x27;&#x60;&#x3D;&#x3C;&#x3E;&#x26;&#x2F;&#x3A;');
  assert.equal(escapeAttr('a\tb\nc'), 'a&#x9;b&#xA;c');
  assert.equal(escapeAttr('héllo ✓'), 'héllo&#x20;✓');
  assert.equal(escapeAttr(null), '');
});

test('escapeAttr output is safe in an unquoted attribute for every payload', () => {
  for (const p of PAYLOADS) {
    const rest = escapeAttr(p).replace(/&#x[0-9A-F]+;/g, '');
    assert.match(rest, /^[A-Za-z0-9,._\-\u0080-\uffff]*$/, p);
  }
});

test('escapeJsString escapes quotes, backslash, angle brackets and ampersand as \\uXXXX', () => {
  assert.equal(escapeJsString(`a'b"c\`d`), 'a\\u0027b\\u0022c\\u0060d');
  assert.equal(escapeJsString('a\\b'), 'a\\\\b');
  assert.equal(escapeJsString('<&>'), '\\u003C\\u0026\\u003E');
  assert.equal(escapeJsString('${x}'), '\\u0024{x}');
  assert.equal(escapeJsString('plain / text'), 'plain / text');
});

test('escapeJsString cannot close or nest a script element', () => {
  assert.equal(escapeJsString('</script><script>alert(1)</script>'), '\\u003C/script\\u003E\\u003Cscript\\u003Ealert(1)\\u003C/script\\u003E');
  assert.equal(escapeJsString('<!--'), '\\u003C!--');
  assert.ok(!/<\/script/i.test(escapeJsString('</SCRIPT >')));
});

test('escapeJsString escapes control characters, U+2028 and U+2029', () => {
  assert.equal(escapeJsString('a\nb\rc\td'), 'a\\u000Ab\\u000Dc\\u0009d');
  assert.equal(escapeJsString('\u2028\u2029'), '\\u2028\\u2029');
  assert.equal(escapeJsString('\u0000\u007f'), '\\u0000\\u007F');
});

test('escapeJsString round-trips through a real JavaScript parser and never breaks out', () => {
  for (const p of PAYLOADS) {
    const escaped = escapeJsString(p);
    assert.doesNotMatch(escaped, /[<>&$'"`\n\r\u2028\u2029]/, p);
    assert.equal(vm.runInNewContext(`"${escaped}"`), p);
    assert.equal(vm.runInNewContext(`'${escaped}'`), p);
    assert.equal(vm.runInNewContext(`\`${escaped}\``), p);
  }
});

test('safeUrl accepts http, https, mailto and relative references', () => {
  for (const u of [
    'https://example.com/a?b=1&c=2#x',
    'http://example.com',
    'HTTPS://EXAMPLE.COM',
    'mailto:user@example.com',
    'MailTo:user@example.com?subject=Hi',
    '/path/to/page',
    '../up',
    './here',
    '?q=1',
    '#section',
    'page.html',
    'a/b:c',
    '//cdn.example.com/x.js',
  ]) {
    assert.equal(safeUrl(u), u, u);
  }
});

test('safeUrl trims and removes characters that browsers ignore, and returns the cleaned URL', () => {
  assert.equal(safeUrl('  https://example.com  '), 'https://example.com');
  assert.equal(safeUrl('\u0001 https://example.com'), 'https://example.com');
  assert.equal(safeUrl('ht\ttps://exa\nmple.com'), 'https://example.com');
  assert.equal(safeUrl('https://example.com/a\r\nb'), 'https://example.com/ab');
});

test('safeUrl rejects javascript: in every known obfuscated form', () => {
  for (const u of [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    '\tjavascript:alert(1)',
    '\u0001javascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'java\r\nscript:alert(1)',
    'javascript\t:alert(1)',
    'jav&#x09;ascript:alert(1)',
    'jav&#9;ascript:alert(1)',
    '&#106;avascript:alert(1)',
    '&#x6A;avascript:alert(1)',
    '&#0000106avascript:alert(1)',
    'javascript&colon;alert(1)',
    'javascript&#58;alert(1)',
    'java&Tab;script:alert(1)',
    'java&NewLine;script:alert(1)',
    'javascript:/*https://example.com*/alert(1)',
    'javascript://%0aalert(1)',
    '\u00a0javascript:alert(1)',
    'java\u0000script:alert(1)',
  ]) {
    assert.equal(safeUrl(u), null, JSON.stringify(u));
  }
});

test('safeUrl rejects every other scheme and unusable input', () => {
  for (const u of [
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'ftp://example.com',
    'blob:https://example.com/x',
    'about:blank',
    'tel:+123',
    'x:y',
    '',
    '   ',
    '\t\n',
    'https://exa\u0001mple.com',
  ]) {
    assert.equal(safeUrl(u), null, JSON.stringify(u));
  }
  assert.equal(safeUrl(null), null);
  assert.equal(safeUrl(undefined), null);
});

test('renderTemplate escapes by context', () => {
  const data = { name: `<b>"O'Neil"</b>`, url: 'https://example.com/?a=1&b=2', n: 7 };
  assert.equal(renderTemplate('<p>{{name}}</p>', data), '<p>&lt;b&gt;&quot;O&#39;Neil&quot;&lt;/b&gt;</p>');
  assert.equal(renderTemplate('<p>{{ html : name }}</p>', data), '<p>&lt;b&gt;&quot;O&#39;Neil&quot;&lt;/b&gt;</p>');
  assert.equal(renderTemplate('<input value="{{attr:name}}">', data), '<input value="&#x3C;b&#x3E;&#x22;O&#x27;Neil&#x22;&#x3C;&#x2F;b&#x3E;">');
  assert.equal(renderTemplate(`<script>var n = "{{js:name}}";</script>`, data), '<script>var n = "\\u003Cb\\u003E\\u0022O\\u0027Neil\\u0022\\u003C/b\\u003E";</script>');
  assert.equal(renderTemplate('<a href="{{url:url}}">x</a>', data), '<a href="https&#x3A;&#x2F;&#x2F;example.com&#x2F;&#x3F;a&#x3D;1&#x26;b&#x3D;2">x</a>');
  assert.equal(renderTemplate('{{n}}', data), '7');
});

test('renderTemplate replaces unsafe urls with # and resolves dotted paths', () => {
  assert.equal(renderTemplate('<a href="{{url:u}}">', { u: 'javascript:alert(1)' }), '<a href="&#x23;">');
  assert.equal(renderTemplate('<a href="{{url:u}}">', { u: 'java\tscript:alert(1)' }), '<a href="&#x23;">');
  assert.equal(renderTemplate('<a href="{{url:missing}}">', {}), '<a href="&#x23;">');
  assert.equal(renderTemplate('{{user.profile.name}}', { user: { profile: { name: 'A&B' } } }), 'A&amp;B');
});

test('renderTemplate renders missing values as empty and ignores inherited properties', () => {
  assert.equal(renderTemplate('[{{a}}][{{a.b}}][{{x.y.z}}]', { a: null, x: { y: 1 } }), '[][][]');
  assert.equal(renderTemplate('[{{constructor}}][{{toString}}][{{__proto__}}]', {}), '[][][]');
  assert.equal(renderTemplate('[{{a.length}}]', { a: 'abc' }), '[]');
});

test('renderTemplate does not re-expand tags inside values and keeps literal text verbatim', () => {
  assert.equal(renderTemplate('<i>{{a}}</i> & "{ok}"', { a: '{{b}}', b: 'X' }), '<i>{{b}}</i> & "{ok}"');
  assert.equal(renderTemplate('no tags', {}), 'no tags');
  assert.equal(renderTemplate('{{a}}{{a}}', { a: '<' }), '&lt;&lt;');
});

test('renderTemplate neutralizes every known payload in every context', () => {
  for (const p of PAYLOADS) {
    const data = { p };
    const html = renderTemplate('<div>{{p}}</div>', data);
    assert.equal(html.slice(5, -6).match(/[<>"']/), null, p);
    const attr = renderTemplate('<div title={{attr:p}}>', data);
    assert.match(attr.slice('<div title='.length, -1), /^[A-Za-z0-9,._\-&#;\u0080-\uffff]*$/, p);
    const script = renderTemplate('<script>x = "{{js:p}}"</script>', data);
    assert.equal(script.match(/<\/?script/gi).length, 2, p);
    assert.equal(vm.runInNewContext(script.slice('<script>'.length, -'</script>'.length) + '; x'), p);
    const url = renderTemplate('<a href={{url:p}}>', data);
    assert.doesNotMatch(url, /javascript/i, p);
  }
});

test('renderTemplate rejects malformed templates', () => {
  assert.throws(() => renderTemplate('{{a', { a: 1 }), real);
  assert.throws(() => renderTemplate('{{raw:a}}', { a: 1 }), /unknown context/);
  assert.throws(() => renderTemplate('{{ }}', {}), /invalid path/);
  assert.throws(() => renderTemplate('{{a b}}', {}), /invalid path/);
  assert.throws(() => renderTemplate('{{a..b}}', {}), /invalid path/);
  assert.throws(() => renderTemplate('{{js:a:b}}', {}), /invalid path/);
  assert.throws(() => renderTemplate('{{constructor:a}}', {}), /unknown context/);
});

test('generateNonce returns 16 random bytes as base64', () => {
  const seen = [];
  const fixed = (n) => {
    seen.push(n);
    return Buffer.from(Array.from({ length: n }, (_, i) => i));
  };
  assert.equal(generateNonce(fixed), 'AAECAwQFBgcICQoLDA0ODw==');
  assert.deepEqual(seen, [16]);
});

test('generateNonce rejects a random source that returns the wrong length and differs per call by default', () => {
  assert.throws(() => generateNonce(() => Buffer.alloc(8)), real);
  assert.throws(() => generateNonce(() => Buffer.alloc(0)), real);
  const a = generateNonce();
  const b = generateNonce();
  assert.match(a, /^[A-Za-z0-9+/]{22}==$/);
  assert.notEqual(a, b);
});

const NONCE = 'AAECAwQFBgcICQoLDA0ODw==';

test('buildCsp builds the strict policy in a fixed directive order', () => {
  assert.equal(
    buildCsp({ nonce: NONCE }),
    "default-src 'self'; script-src 'nonce-AAECAwQFBgcICQoLDA0ODw==' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  );
});

test('buildCsp adds img-src, connect-src and report-uri only when given', () => {
  assert.equal(
    buildCsp({ nonce: NONCE, imgSrc: ['https://img.example.com', 'data:'], connectSrc: ['https://api.example.com'], reportUri: '/csp-report' }),
    "default-src 'self'; script-src 'nonce-AAECAwQFBgcICQoLDA0ODw==' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; img-src 'self' https://img.example.com data:; connect-src 'self' https://api.example.com; report-uri /csp-report",
  );
  assert.ok(!buildCsp({ nonce: NONCE, imgSrc: [], connectSrc: [] }).includes('img-src'));
});

test('buildCsp rejects a missing, short or malformed nonce', () => {
  assert.throws(() => buildCsp({}), real);
  assert.throws(() => buildCsp(), real);
  assert.throws(() => buildCsp({ nonce: '' }), real);
  assert.throws(() => buildCsp({ nonce: 'abc' }), real);
  assert.throws(() => buildCsp({ nonce: "AAECAwQFBgcICQoLDA0ODw'; script-src *" }), real);
  assert.throws(() => buildCsp({ nonce: 'AAECAwQFBgcICQoLDA0ODw==\n' }), real);
});

test('buildCsp rejects sources that would inject directives or headers', () => {
  for (const bad of ['https://a.com; script-src *', 'a,b', 'a b', 'a\r\nSet-Cookie: x=1', '']) {
    assert.throws(() => buildCsp({ nonce: NONCE, imgSrc: [bad] }), real, JSON.stringify(bad));
    assert.throws(() => buildCsp({ nonce: NONCE, connectSrc: [bad] }), real, JSON.stringify(bad));
    assert.throws(() => buildCsp({ nonce: NONCE, reportUri: bad }), real, JSON.stringify(bad));
  }
});

test('a generated nonce works in a template and matches the header', () => {
  const nonce = generateNonce();
  const page = renderTemplate('<script nonce="{{attr:nonce}}">run()</script>', { nonce });
  const csp = buildCsp({ nonce });
  const attrValue = /nonce="([^"]*)"/.exec(page)[1].replace(/&#x([0-9A-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  assert.equal(attrValue, nonce);
  assert.ok(csp.includes(`'nonce-${nonce}'`));
});
