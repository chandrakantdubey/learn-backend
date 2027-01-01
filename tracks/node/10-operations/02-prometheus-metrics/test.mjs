import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createRegistry } = await load(import.meta.url);

test('counter with labels renders in first-seen order', () => {
  const r = createRegistry();
  const c = r.counter({ name: 'http_requests_total', help: 'Requests served', labelNames: ['method', 'status'] });
  c.inc({ method: 'GET', status: 200 });
  c.inc({ method: 'POST', status: 500 });
  c.inc({ method: 'GET', status: 200 }, 2);
  assert.equal(r.render(), [
    '# HELP http_requests_total Requests served',
    '# TYPE http_requests_total counter',
    'http_requests_total{method="GET",status="200"} 3',
    'http_requests_total{method="POST",status="500"} 1',
    '',
  ].join('\n'));
});

test('unlabeled counter and gauge start at 0', () => {
  const r = createRegistry();
  r.counter({ name: 'jobs_total', help: 'Jobs' });
  r.gauge({ name: 'queue_depth', help: 'Depth' });
  assert.equal(r.render(), '# HELP jobs_total Jobs\n# TYPE jobs_total counter\njobs_total 0\n# HELP queue_depth Depth\n# TYPE queue_depth gauge\nqueue_depth 0\n');
});

test('labeled metric with no samples prints only HELP and TYPE', () => {
  const r = createRegistry();
  r.counter({ name: 'x_total', help: 'X', labelNames: ['a'] });
  assert.equal(r.render(), '# HELP x_total X\n# TYPE x_total counter\n');
});

test('counters cannot decrease', () => {
  const c = createRegistry().counter({ name: 'x_total', help: 'X' });
  assert.throws(() => c.inc({}, -1), RangeError);
  c.inc({}, 0);
});

test('gauge set/inc/dec', () => {
  const r = createRegistry();
  const g = r.gauge({ name: 'in_flight', help: 'In flight', labelNames: ['route'] });
  g.inc({ route: '/a' });
  g.inc({ route: '/a' }, 4);
  g.dec({ route: '/a' }, 2);
  g.set({ route: '/b' }, 7.5);
  assert.match(r.render(), /in_flight\{route="\/a"\} 3\nin_flight\{route="\/b"\} 7\.5\n/);
  const plain = createRegistry();
  const pg = plain.gauge({ name: 'temp', help: 't' });
  pg.set({}, 21);
  assert.match(plain.render(), /^temp 21$/m);
});

test('histogram: cumulative buckets, +Inf, sum and count', () => {
  const r = createRegistry();
  const h = r.histogram({ name: 'latency_seconds', help: 'Latency', labelNames: ['route'], buckets: [0.1, 0.5, 1] });
  for (const v of [0.05, 0.1, 0.3, 0.7, 5]) h.observe({ route: '/a' }, v);
  h.observe({ route: '/b' }, 0.2);
  assert.equal(r.render(), [
    '# HELP latency_seconds Latency',
    '# TYPE latency_seconds histogram',
    'latency_seconds_bucket{route="/a",le="0.1"} 2',
    'latency_seconds_bucket{route="/a",le="0.5"} 3',
    'latency_seconds_bucket{route="/a",le="1"} 4',
    'latency_seconds_bucket{route="/a",le="+Inf"} 5',
    'latency_seconds_sum{route="/a"} 6.15',
    'latency_seconds_count{route="/a"} 5',
    'latency_seconds_bucket{route="/b",le="0.1"} 0',
    'latency_seconds_bucket{route="/b",le="0.5"} 1',
    'latency_seconds_bucket{route="/b",le="1"} 1',
    'latency_seconds_bucket{route="/b",le="+Inf"} 1',
    'latency_seconds_sum{route="/b"} 0.2',
    'latency_seconds_count{route="/b"} 1',
    '',
  ].join('\n'));
});

test('unlabeled histogram', () => {
  const r = createRegistry();
  r.histogram({ name: 'size_bytes', help: 'Size', buckets: [10] }).observe({}, 4);
  assert.equal(r.render(), '# HELP size_bytes Size\n# TYPE size_bytes histogram\nsize_bytes_bucket{le="10"} 1\nsize_bytes_bucket{le="+Inf"} 1\nsize_bytes_sum 4\nsize_bytes_count 1\n');
});

test('label values and help text are escaped', () => {
  const r = createRegistry();
  const c = r.counter({ name: 'e_total', help: 'line1\nline2 \\ end', labelNames: ['path'] });
  c.inc({ path: 'a"b\\c\nd' });
  assert.equal(r.render(), '# HELP e_total line1\\nline2 \\\\ end\n# TYPE e_total counter\ne_total{path="a\\"b\\\\c\\nd"} 1\n');
});

test('label sets are validated', () => {
  const c = createRegistry().counter({ name: 'v_total', help: 'v', labelNames: ['a', 'b'] });
  assert.throws(() => c.inc({ a: '1' }), Error);
  assert.throws(() => c.inc({ a: '1', b: '2', c: '3' }), Error);
  assert.throws(() => c.inc({ a: '1', z: '2' }), Error);
  assert.throws(() => c.inc(), Error);
  c.inc({ b: '2', a: '1' }); // key order of the caller does not matter
});

test('declaration validation', () => {
  const r = createRegistry();
  assert.throws(() => r.counter({ name: '1bad', help: '' }), Error);
  assert.throws(() => r.counter({ name: 'has space', help: '' }), Error);
  assert.throws(() => r.counter({ name: 'ok_total', help: '', labelNames: ['bad-label'] }), Error);
  assert.throws(() => r.histogram({ name: 'h', help: '', labelNames: ['le'], buckets: [1] }), Error);
  r.counter({ name: 'dup_total', help: '' });
  assert.throws(() => r.gauge({ name: 'dup_total', help: '' }), Error);
  for (const buckets of [[], [1, 1], [2, 1], [1, NaN], [1, Infinity], undefined]) {
    assert.throws(() => createRegistry().histogram({ name: 'h', help: '', buckets }), RangeError, String(buckets));
  }
});

test('metrics render in creation order', () => {
  const r = createRegistry();
  r.gauge({ name: 'b_gauge', help: '' });
  r.counter({ name: 'a_total', help: '' });
  const names = [...r.render().matchAll(/^# TYPE (\S+)/gm)].map((m) => m[1]);
  assert.deepEqual(names, ['b_gauge', 'a_total']);
});
