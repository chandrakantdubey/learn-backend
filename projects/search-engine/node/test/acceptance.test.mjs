import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../../tools/project.mjs';
const { tokenize, createIndex, loadIndex } = await loadProject(import.meta.url);

const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const ids = (results) => results.map((r) => r.id);

// ------------------------------------------------------------------ tokenizer

test('tokenize: lower-cases, splits on non-alphanumerics, keeps digits, tracks character offsets', () => {
  const text = 'Hello, World-42! It\'s café time.';
  const tokens = tokenize(text);
  assert.deepEqual(tokens.map((t) => t.term), ['hello', 'world', '42', 's', 'café', 'time']);
  for (const t of tokens) assert.equal(text.slice(t.start, t.end).toLowerCase(), t.term);
  assert.equal(text.slice(tokens[0].start, tokens[0].end), 'Hello');
});

test('tokenize: stop words are dropped but positions still count them', () => {
  const tokens = tokenize('The state of the art');
  assert.deepEqual(tokens.map((t) => [t.term, t.position]), [['state', 1], ['art', 4]]);
  assert.deepEqual(tokenize('and or the'), []);
  assert.deepEqual(tokenize(''), []);
  assert.deepEqual(tokenize('...!!!'), []);
});

test('tokenize: unicode letters and scripts', () => {
  assert.deepEqual(tokenize('ÉCOLE Straße 日本語 привет').map((t) => t.term), ['école', 'straße', '日本語', 'привет']);
  assert.deepEqual(tokenize('naïve 🙂 emoji').map((t) => t.term), ['naïve', 'emoji']);
});

// ------------------------------------------------------------------ indexing

function corpus() {
  const index = createIndex();
  index.add('d1', 'the quick brown fox');
  index.add('d2', 'the lazy dog');
  index.add('d3', 'quick quick fox jumps');
  return index;
}

test('add / stats / remove / replace', () => {
  const index = corpus();
  assert.deepEqual(index.stats(), { documents: 3, terms: 6, avgDocLength: 3 });
  assert.equal(index.remove('d2'), true);
  assert.equal(index.remove('d2'), false);
  assert.deepEqual(index.stats(), { documents: 2, terms: 4, avgDocLength: 3.5 });
  assert.deepEqual(ids(index.search('lazy dog')), []);
  index.add('d1', 'completely different words');
  assert.deepEqual(ids(index.search('brown')), []);
  assert.deepEqual(ids(index.search('different')), ['d1']);
  assert.equal(index.stats().documents, 2);
});

test('an empty index returns nothing', () => {
  assert.deepEqual(createIndex().search('anything'), []);
  assert.deepEqual(createIndex().stats(), { documents: 0, terms: 0, avgDocLength: 0 });
});

// ------------------------------------------------------------------ ranking

function bm25(index, { N, n, tf, dl, avgdl, k1 = 1.2, b = 0.75 }) {
  const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
  return idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * dl) / avgdl)));
}

test('scores follow the BM25 formula exactly', () => {
  const r = corpus().search('quick');
  assert.deepEqual(ids(r), ['d3', 'd1']);
  assert.ok(near(r[0].score, bm25(null, { N: 3, n: 2, tf: 2, dl: 4, avgdl: 3 })), `d3 ${r[0].score}`);
  assert.ok(near(r[1].score, bm25(null, { N: 3, n: 2, tf: 1, dl: 3, avgdl: 3 })), `d1 ${r[1].score}`);
});

test('multi-term queries sum the per-term scores; rare terms count for more', () => {
  const r = corpus().search('quick fox');
  const expectedD1 = bm25(null, { N: 3, n: 2, tf: 1, dl: 3, avgdl: 3 }) + bm25(null, { N: 3, n: 2, tf: 1, dl: 3, avgdl: 3 });
  const expectedD3 = bm25(null, { N: 3, n: 2, tf: 2, dl: 4, avgdl: 3 }) + bm25(null, { N: 3, n: 2, tf: 1, dl: 4, avgdl: 3 });
  assert.ok(near(r.find((x) => x.id === 'd1').score, expectedD1));
  assert.ok(near(r.find((x) => x.id === 'd3').score, expectedD3));
  const rare = corpus().search('quick jumps');
  assert.equal(rare[0].id, 'd3');
  assert.deepEqual(ids(corpus().search('lazy fox')).sort(), ['d1', 'd2', 'd3']);
  assert.equal(corpus().search('lazy fox')[0].id, 'd2', 'lazy is rarer than fox');
});

test('shorter documents win on equal term frequency (length normalization)', () => {
  const index = createIndex();
  index.add('short', 'search engine');
  index.add('long', 'search engine plus lots of other words that are not relevant to the query at all');
  index.add('filler', 'unrelated');
  assert.deepEqual(ids(index.search('search')), ['short', 'long']);
});

test('ties are broken by document id', () => {
  const index = createIndex();
  for (const id of ['c', 'a', 'b']) index.add(id, 'same text');
  assert.deepEqual(ids(index.search('same')), ['a', 'b', 'c']);
});

test('limit is honored and validated', () => {
  const index = createIndex();
  for (let i = 0; i < 30; i++) index.add(`d${String(i).padStart(2, '0')}`, 'common word');
  assert.equal(index.search('common').length, 10);
  assert.equal(index.search('common', { limit: 3 }).length, 3);
  assert.equal(index.search('common', { limit: 100 }).length, 30);
  for (const bad of [0, -1, 1.5, '3', NaN]) assert.throws(() => index.search('common', { limit: bad }), RangeError);
});

test('queries are analyzed like documents: case, punctuation, unicode, stop words', () => {
  const index = createIndex();
  index.add('fr', "L'ÉCOLE est fermée");
  index.add('en', 'The School is open');
  assert.deepEqual(ids(index.search('école')), ['fr']);
  assert.deepEqual(ids(index.search('ÉCOLE!!!')), ['fr']);
  assert.deepEqual(ids(index.search('SCHOOL')), ['en']);
  assert.deepEqual(index.search('the'), []);
  assert.deepEqual(index.search(''), []);
  assert.deepEqual(index.search('   '), []);
  assert.deepEqual(index.search('zzz-unknown'), []);
});

// ------------------------------------------------------------------ query language

test('+required terms', () => {
  const index = corpus();
  assert.deepEqual(ids(index.search('+quick +fox')).sort(), ['d1', 'd3']);
  assert.deepEqual(ids(index.search('+lazy fox')), ['d2']);
  assert.deepEqual(ids(index.search('+quick +lazy')), []);
  assert.deepEqual(ids(index.search('+nothing quick')), []);
});

test('-excluded terms and phrases', () => {
  const index = corpus();
  assert.deepEqual(ids(index.search('quick -brown')), ['d3']);
  assert.deepEqual(ids(index.search('quick fox -jumps')), ['d1']);
  assert.deepEqual(index.search('-brown'), []);
  assert.deepEqual(index.search('-brown -lazy'), []);
  assert.deepEqual(ids(index.search('fox -"lazy dog"')).sort(), ['d1', 'd3']);
  assert.deepEqual(ids(index.search('fox -"quick brown"')), ['d3']);
});

test('phrases need adjacency and order', () => {
  const index = corpus();
  assert.deepEqual(ids(index.search('"quick brown"')), ['d1']);
  assert.deepEqual(ids(index.search('"brown quick"')), []);
  assert.deepEqual(ids(index.search('"quick fox"')), ['d3']);
  assert.deepEqual(ids(index.search('"quick quick"')), ['d3']);
  assert.deepEqual(ids(index.search('"brown fox jumps"')), []);
});

test('phrases see through stop words at the right distance', () => {
  const index = createIndex();
  index.add('a', 'a masterpiece of the state of the art design');
  index.add('b', 'art of the state');
  index.add('c', 'state art');
  index.add('d', 'state-of-the-art engine');
  assert.deepEqual(ids(index.search('"state of the art"')).sort(), ['a', 'd']);
  assert.deepEqual(ids(index.search('state-of-the-art')).sort(), ['a', 'd']);
  assert.deepEqual(ids(index.search('"state art"')), ['c']);
});

test('phrase scoring uses phrase frequency', () => {
  const index = createIndex();
  index.add('once', 'big red car and some other words around it');
  index.add('twice', 'big red car and another big red car');
  index.add('none', 'red big car');
  const r = index.search('"big red"');
  assert.deepEqual(ids(r), ['twice', 'once']);
  const N = 3;
  const expected = bm25(null, { N, n: 2, tf: 2, dl: 7, avgdl: (7 + 7 + 3) / 3 });
  assert.ok(near(r[0].score, expected), `${r[0].score} vs ${expected}`);
});

test('required and excluded phrases', () => {
  const index = createIndex();
  index.add('1', 'machine learning is fun');
  index.add('2', 'learning machine tools');
  index.add('3', 'machine learning and deep learning');
  assert.deepEqual(ids(index.search('+"machine learning"')).sort(), ['1', '3']);
  assert.deepEqual(ids(index.search('learning -"machine learning"')), ['2']);
});

test('clauses made only of stop words are ignored', () => {
  const index = corpus();
  assert.deepEqual(ids(index.search('the quick')), ids(index.search('quick')));
  assert.deepEqual(ids(index.search('+the quick')), ids(index.search('quick')));
  assert.deepEqual(index.search('-the'), []);
});

test('a repeated query term does not double its weight', () => {
  const index = corpus();
  assert.deepEqual(index.search('quick quick').map((r) => r.score), index.search('quick').map((r) => r.score));
});

// ------------------------------------------------------------------ snippets

test('snippets highlight matching tokens and keep the original spelling', () => {
  const index = createIndex();
  index.add('x', 'The Quick brown fox over the lazy dog');
  const [hit] = index.search('quick lazy', { snippets: true });
  assert.equal(hit.snippet, 'The <b>Quick</b> brown fox over the <b>lazy</b> dog');
});

test('snippets window around the first match with ellipses', () => {
  const index = createIndex();
  const text = `${'lorem ipsum dolor sit amet '.repeat(6)}NEEDLE ${'consectetur adipiscing elit '.repeat(6)}`;
  index.add('x', text);
  const [hit] = index.search('needle', { snippets: true });
  assert.ok(hit.snippet.startsWith('…'));
  assert.ok(hit.snippet.endsWith('…'));
  assert.match(hit.snippet, /<b>NEEDLE<\/b>/);
  const plain = hit.snippet.replace(/…|<\/?b>/g, '');
  assert.ok(plain.length <= 30 + 6 + 30, `window of ${plain.length}`);
  assert.ok(text.includes(plain));
});

test('snippets escape HTML in the document text', () => {
  const index = createIndex();
  index.add('x', '<script>alert("x")</script> & search me');
  const [hit] = index.search('search', { snippets: true });
  assert.doesNotMatch(hit.snippet, /<script>/);
  assert.equal(hit.snippet, '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; <b>search</b> me');
});

test('a short document at the start has no leading ellipsis; snippets are optional', () => {
  const index = createIndex();
  index.add('x', 'needle in a haystack');
  assert.equal(index.search('needle', { snippets: true })[0].snippet, '<b>needle</b> in a haystack');
  assert.equal('snippet' in index.search('needle')[0], false);
});

// ------------------------------------------------------------------ suggest, serialization, scale

test('suggest completes prefixes by document frequency, then alphabetically', () => {
  const index = createIndex();
  index.add('1', 'search engine searching');
  index.add('2', 'search sea seashell');
  index.add('3', 'seal search');
  assert.deepEqual(index.suggest('sea'), ['search', 'sea', 'seal', 'searching', 'seashell']);
  assert.deepEqual(index.suggest('sea', 2), ['search', 'sea']);
  assert.deepEqual(index.suggest('SEAL'), ['seal']);
  assert.deepEqual(index.suggest('xyz'), []);
});

test('serialize / loadIndex round trip gives identical results', () => {
  const index = createIndex({ k1: 1.5, b: 0.5 });
  index.add('a', 'Persistent indexes are useful');
  index.add('b', 'Indexes persist on disk');
  index.add('c', 'unrelated');
  const json = index.serialize();
  assert.equal(typeof json, 'string');
  const restored = loadIndex(json);
  for (const q of ['indexes', '"persistent indexes"', '+disk indexes', 'useful -disk']) assert.deepEqual(restored.search(q), index.search(q), q);
  assert.deepEqual(restored.stats(), index.stats());
});

test('performance: 5,000 documents and 200 queries', () => {
  const words = Array.from({ length: 800 }, (_, i) => `w${(i * 7919) % 800}x`);
  let seed = 1;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const index = createIndex();
  const start = performance.now();
  for (let d = 0; d < 5000; d++) index.add(`doc${d}`, Array.from({ length: 40 }, () => words[Math.floor(rand() ** 2 * words.length)]).join(' '));
  let hits = 0;
  for (let q = 0; q < 200; q++) hits += index.search(`${words[Math.floor(rand() * 800)]} ${words[Math.floor(rand() * 800)]} "${words[Math.floor(rand() * 50)]} ${words[Math.floor(rand() * 50)]}"`).length;
  const elapsed = performance.now() - start;
  assert.ok(hits > 0);
  assert.ok(elapsed < 4000, `took ${Math.round(elapsed)} ms`);
});
