import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { buildCorsHeaders, securityHeaders, isSameOriginRequest } = await load(import.meta.url);

const config = { allowedOrigins: ['https://app.example.com', 'https://admin.example.com'] };

test('no Origin means no CORS headers', () => {
  assert.deepEqual(buildCorsHeaders({ method: 'GET' }, config), {});
});

test('disallowed origins get nothing but Vary', () => {
  assert.deepEqual(buildCorsHeaders({ origin: 'https://evil.com', method: 'GET' }, config), { Vary: 'Origin' });
  assert.deepEqual(buildCorsHeaders({ origin: 'https://app.example.com.evil.com', method: 'GET' }, config), { Vary: 'Origin' });
  assert.deepEqual(buildCorsHeaders({ origin: 'null', method: 'GET' }, config), { Vary: 'Origin' });
});

test('allowed origin is echoed with Vary', () => {
  assert.deepEqual(buildCorsHeaders({ origin: 'https://app.example.com', method: 'GET' }, config), {
    'Access-Control-Allow-Origin': 'https://app.example.com',
    Vary: 'Origin',
  });
});

test('credentials and exposed headers', () => {
  const h = buildCorsHeaders({ origin: 'https://app.example.com', method: 'POST' }, { ...config, allowCredentials: true, exposeHeaders: ['ETag', 'Location'] });
  assert.equal(h['Access-Control-Allow-Credentials'], 'true');
  assert.equal(h['Access-Control-Expose-Headers'], 'ETag, Location');
  assert.equal(h['Access-Control-Allow-Methods'], undefined);
});

test('preflight adds methods, headers and max-age', () => {
  const h = buildCorsHeaders({ origin: 'https://admin.example.com', method: 'OPTIONS', requestHeaders: 'content-type' }, config);
  assert.equal(h['Access-Control-Allow-Origin'], 'https://admin.example.com');
  assert.equal(h['Access-Control-Allow-Methods'], 'GET, POST, PUT, PATCH, DELETE');
  assert.equal(h['Access-Control-Allow-Headers'], 'content-type, authorization');
  assert.equal(h['Access-Control-Max-Age'], '600');
  const custom = buildCorsHeaders({ origin: 'https://app.example.com', method: 'OPTIONS' }, { ...config, allowedMethods: ['GET'], allowedHeaders: ['x-api-key'], maxAgeSec: 5 });
  assert.equal(custom['Access-Control-Allow-Methods'], 'GET');
  assert.equal(custom['Access-Control-Allow-Headers'], 'x-api-key');
  assert.equal(custom['Access-Control-Max-Age'], '5');
});

test('wildcard is allowed only without credentials', () => {
  const h = buildCorsHeaders({ origin: 'https://anyone.example', method: 'GET' }, { allowedOrigins: ['*'] });
  assert.equal(h['Access-Control-Allow-Origin'], '*');
  assert.equal(h.Vary, undefined);
  assert.throws(() => buildCorsHeaders({ origin: 'https://x.example', method: 'GET' }, { allowedOrigins: ['*'], allowCredentials: true }));
});

test('securityHeaders', () => {
  const h = securityHeaders();
  assert.equal(h['X-Content-Type-Options'], 'nosniff');
  assert.equal(h['Referrer-Policy'], 'no-referrer');
  assert.equal(h['Cross-Origin-Resource-Policy'], 'same-origin');
  assert.equal(h['Content-Security-Policy'], "default-src 'none'; frame-ancestors 'none'");
  assert.equal(h['X-Frame-Options'], 'DENY');
  assert.equal('Strict-Transport-Security' in h, false);
  assert.equal(securityHeaders({ hsts: true })['Strict-Transport-Security'], 'max-age=31536000; includeSubDomains');
});

test('isSameOriginRequest: safe methods always pass', () => {
  for (const method of ['GET', 'HEAD', 'OPTIONS']) assert.equal(isSameOriginRequest({ method, headers: { 'sec-fetch-site': 'cross-site' } }, config), true);
});

test('isSameOriginRequest: Sec-Fetch-Site decides when present', () => {
  const post = (headers) => isSameOriginRequest({ method: 'POST', headers }, config);
  assert.equal(post({ 'sec-fetch-site': 'same-origin' }), true);
  assert.equal(post({ 'sec-fetch-site': 'none' }), true);
  assert.equal(post({ 'sec-fetch-site': 'same-site' }), false);
  assert.equal(post({ 'sec-fetch-site': 'cross-site' }), false);
  assert.equal(post({ 'sec-fetch-site': 'cross-site', origin: 'https://app.example.com' }), false);
});

test('isSameOriginRequest: falls back to Origin, then denies', () => {
  const del = (headers) => isSameOriginRequest({ method: 'DELETE', headers }, config);
  assert.equal(del({ origin: 'https://app.example.com' }), true);
  assert.equal(del({ origin: 'https://evil.com' }), false);
  assert.equal(del({}), false);
});
