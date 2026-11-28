# 05 — Node

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

46 lessons. Study the course chapter, then use the numbered lesson explanations and exercises as a detailed topic reference. Only **My notes** is reserved for your additions.

## Course chapter: Node.js from runtime to a working HTTP API

### 1. Runtime, packages and modules

Node.js combines the V8 JavaScript engine with host APIs for files, sockets, timers and processes. The event loop schedules JavaScript callbacks; asynchronous I/O lets one process manage many connections without one JavaScript thread per connection. Expensive CPU work, synchronous file access and unbounded serialization can block every request on that thread. Worker threads or separate workers are useful for appropriate CPU-bound jobs.

Create a new lab directory, initialize package metadata, and add a development command. Use a supported Node LTS version. Native modules require no npm install.

```bash
mkdir -p raw-api
cd raw-api
npm init -y
npm pkg set type=module
npm pkg set 'scripts.start=node server.js' 'scripts.dev=node --watch server.js'
```

package.json describes dependencies and scripts, package-lock.json pins the resolved graph, and npm ci installs the locked graph in clean CI environments. ESM uses import/export; CommonJS uses require/module.exports. Pick one system consistently.

```js
// data.js
export const products = [
  { id: 1, name: 'Notebook', category: 'stationery' },
  { id: 2, name: 'Pen', category: 'stationery' },
  { id: 3, name: 'Mug', category: 'home' }
];
// server.js
import { products } from './data.js';
console.log(process.version, process.cwd(), products.length);
```

### 2. HTTP routing and the request/response lifecycle

A Node HTTP request is a readable stream with method, URL and headers. The response is a writable stream. Set status and headers before writing the body. Calling res.end finalizes the response. Route on method and parsed pathname; path parameters identify a resource while query parameters select/filter a collection.

```js
import { createServer } from 'node:http';
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ method: req.method, path: url.pathname }));
});
server.listen(3000, '127.0.0.1');
```

Run `curl -i 'http://127.0.0.1:3000/products?q=pen'`. The response path is /products, not the query string. Replace the echo server with the full implementation below.

### 3. Worked project: product API, validation and live events

The following complete educational API uses in-memory storage intentionally, so restarting it loses data. Module 6 covers durable state. The API supports GET collection with category/query filters, GET by numeric ID, POST creation, and an SSE stream. It uses bounded JSON parsing, explicit validation and consistent errors. It is a local lab without authentication; do not expose it publicly.

```js
// server.js
import { createServer } from 'node:http';
import { EventEmitter } from 'node:events';
import { products as seed } from './data.js';

const products = seed.map(p => ({ ...p }));
let nextId = Math.max(0, ...products.map(p => p.id)) + 1;
const bus = new EventEmitter();
const clients = new Set();
const MAX_BODY = 16 * 1024;
const MAX_CLIENTS = 50;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function json(res, status, value, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(JSON.stringify(value));
}
async function readJson(req) {
  const media = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (media !== 'application/json') throw new HttpError(415, 'Expected JSON');
  let bytes = 0;
  const chunks = [];
  // Do not destroy the socket just because the iterator exits early.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > MAX_BODY) throw new HttpError(413, 'Body too large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new HttpError(400, 'Invalid JSON'); }
}
function validateProduct(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new HttpError(400, 'Expected object');
  const keys = Object.keys(input);
  if (keys.some(k => !['name', 'category'].includes(k)))
    throw new HttpError(400, 'Unexpected field');
  const { name, category } = input;
  if (typeof name !== 'string' || !name.trim() || name.length > 100 ||
      typeof category !== 'string' || !category.trim() || category.length > 50)
    throw new HttpError(400, 'Invalid product');
  return { name: name.trim(), category: category.trim() };
}
function sendEvent(res, event, payload) {
  const ok = res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  if (!ok) res.destroy(); // simple bounded slow-client policy
}
bus.on('created', product => {
  for (const res of clients) {
    if (!res.destroyed) sendEvent(res, 'product', product);
  }
});

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  if (req.method === 'GET' && path === '/health')
    return json(res, 200, { ok: true });

  if (path === '/products' && req.method === 'GET') {
    for (const key of url.searchParams.keys()) {
      if (!['q', 'category'].includes(key) || url.searchParams.getAll(key).length > 1)
        throw new HttpError(400, 'Invalid filter');
    }
    const q = (url.searchParams.get('q') ?? '').toLowerCase();
    const category = url.searchParams.get('category');
    if (q.length > 100) throw new HttpError(400, 'Query too long');
    const items = products.filter(p =>
      (!category || p.category === category) && p.name.toLowerCase().includes(q)
    ).slice(0, 100);
    return json(res, 200, { items });
  }

  if (path === '/products' && req.method === 'POST') {
    const fields = validateProduct(await readJson(req));
    if (products.length >= 1000) throw new HttpError(503, 'Lab capacity reached');
    const product = { id: nextId++, ...fields };
    products.push(product);
    json(res, 201, product, { Location: '/products/' + product.id });
    bus.emit('created', product);
    return;
  }

  const match = /^\/products\/([^/]+)$/.exec(path);
  if (match && req.method === 'GET') {
    if (!/^\d+$/.test(match[1]) || !Number.isSafeInteger(Number(match[1])))
      throw new HttpError(400, 'Invalid ID');
    const product = products.find(p => p.id === Number(match[1]));
    return product ? json(res, 200, product) : json(res, 404, { error: 'Not found' });
  }

  if (path === '/events' && req.method === 'GET') {
    if (clients.size >= MAX_CLIENTS) throw new HttpError(503, 'Too many streams');
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive'
    });
    res.write(': connected\n\n');
    clients.add(res);
    const timer = setInterval(() => {
      if (!res.write(': heartbeat\n\n')) res.destroy();
    }, 15000);
    res.on('close', () => { clearInterval(timer); clients.delete(res); });
    return;
  }

  if (path === '/products' || path === '/events' || path === '/health' || match)
    return json(res, 405, { error: 'Method not allowed' },
      { Allow: path === '/products' ? 'GET, POST' : 'GET' });
  return json(res, 404, { error: 'Not found' });
}
const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
  route(req, res).catch(error => {
    if (res.headersSent) { res.destroy(); return; }
    if (!(error instanceof HttpError)) console.error(error);
    // Close the connection when rejecting an unconsumed body.
    json(res, error.status ?? 500, {
      error: error instanceof HttpError ? error.message : 'Internal error'
    }, { Connection: 'close' });
  });
});
server.listen(3000, '127.0.0.1');
process.once('SIGTERM', () => {
  for (const res of clients) res.end();
  server.close();
});
```

Run `npm start`, then these requests from another terminal:

```bash
curl -i http://127.0.0.1:3000/health
curl -i 'http://127.0.0.1:3000/products?category=home'
curl -i http://127.0.0.1:3000/products/3
curl -i http://127.0.0.1:3000/products/999
curl -i -X POST http://127.0.0.1:3000/products \
  -H 'Content-Type: application/json' \
  -d '{"name":"Pencil","category":"stationery"}'
curl -i -X POST http://127.0.0.1:3000/products \
  -H 'Content-Type: application/json' -d '{"name":""}'
curl -N http://127.0.0.1:3000/events
```

Expected results: health 200, home filter returns Mug, ID 3 returns Mug, ID 999 returns 404, valid creation returns 201 and a Location, invalid creation returns 400. Keep the events request open and create another product to observe a product event. SSE is one-way server-to-client communication, not a WebSocket. Slow clients need bounded buffering, and in-process events are lost on restart and do not reach other replicas. Production systems commonly use a durable event log or broker and replay IDs when delivery semantics require them.

### 4. Files and static assets

Use node:fs/promises for small asynchronous reads and createReadStream for large files. Build paths from a known public root, never from a raw URL alone. URL decoding, path normalization, symlinks and filesystem races matter. An allowlist of fixed files is a simple robust choice for a small lab.

```js
// A fixed-path static handler, to call before the API routes.
import { readFile } from 'node:fs/promises';
const allowed = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']]
]);
async function serveStatic(req, res, pathname) {
  const file = allowed.get(pathname);
  if (req.method !== 'GET' || !file) return false;
  const bytes = await readFile(new URL('./public/' + file[0], import.meta.url));
  res.writeHead(200, { 'Content-Type': file[1] });
  res.end(bytes);
  return true;
}
```

Create public/index.html with an element having id="items", then public/app.js:

```js
const list = document.querySelector('#items');
async function refresh() {
  try {
    const response = await fetch('/products');
    if (!response.ok) throw Error(String(response.status));
    const { items } = await response.json();
    list.replaceChildren(...items.map(p => {
      const li = document.createElement('li');
      li.textContent = p.name;
      return li;
    }));
  } catch { list.textContent = 'Could not load products'; }
}
refresh();
const events = new EventSource('/events');
events.addEventListener('product', refresh);
window.addEventListener('pagehide', () => events.close());
```

Wire the handler into route using the parsed pathname. Same-origin frontend requests avoid unnecessary CORS configuration. For a separate origin, configure an explicit allowlist and handle OPTIONS preflight. CORS only controls browser cross-origin access; it is not authentication.

### 5. Validation, errors and production limits

Validate at boundaries and enforce business invariants in services and databases. Normalize text only when the domain allows it; render untrusted content with context-safe APIs. Add bounded requests, timeouts, a request ID, structured logs, authentication, persistent storage and tests before a public deployment. A raw server illustrates mechanisms that frameworks later package for you.

**Mastery check and answers:** Why not parse req.url with split('?')? Percent encoding and repeated values are easy to mishandle. Why not use synchronous file reads in a handler? They block the event loop. Why send 201 rather than 200 for creation? It communicates resource creation, and Location identifies the new resource. Why avoid emitting before commit? Consumers may otherwise observe a change that failed to persist.

References: [Node HTTP](https://nodejs.org/api/http.html), [streams](https://nodejs.org/api/stream.html), [filesystem](https://nodejs.org/api/fs.html), [events](https://nodejs.org/api/events.html).


## Numbered lesson guide

### Lesson 068

**Intro**

**Explanation.** Node.js runs JavaScript outside the browser using V8 and event-driven I/O. CPU-intensive synchronous work can block other requests.

**Example / practice.** Inspect node --version and process.versions; explain why asynchronous file reads improve concurrency.

**My notes:**

## Build a REST API

### Lesson 069

**Wild Horizons Intro**

**Explanation.** A REST API exposes resource representations through predictable HTTP methods and status codes.

**Example / practice.** Design GET /destinations and GET /destinations/:continent before coding the Wild Horizons practice API.

**My notes:**

### Lesson 070

**The package.json file**

**Explanation.** package.json records scripts, dependencies, metadata and module configuration. The lockfile fixes the resolved dependency graph.

**Example / practice.** Compare npm install with npm ci; use "type":"module" for ESM when appropriate.

**My notes:**

### Lesson 071

**Aside: The HTTP module**

**Explanation.** node:http exposes the low-level HTTP server API; requests and responses are streams.

**Example / practice.** import {createServer} from 'node:http'; createServer((req,res)=>res.end('ok')).listen(3000).

**My notes:**

### Lesson 072

**Recreate the server**

**Explanation.** A minimal server binds an address/port and calls a request handler for every request.

**Example / practice.** Recreate it without copying; curl localhost:3000 and verify the process owns the port.

**My notes:**

### Lesson 073

**Recap the current code**

**Explanation.** Separate server initialization, routing and response logic. res.end completes a response.

**Example / practice.** Explain the lifecycle from listen to request callback to res.end; test what happens if end is omitted.

**My notes:**

### Lesson 074

**Aside: The Request/Response Cycle**

**Explanation.** The request/response cycle includes connection, parsing, handler execution and response serialization; keep-alive can reuse connections.

**Example / practice.** Inspect curl -v localhost:3000 and distinguish request headers from response headers.

**My notes:**

### Lesson 075

**Routing and the req object**

**Explanation.** req.method and req.url determine routing. Parse the URL before comparing pathname; query strings are not part of the path.

**Example / practice.** new URL(req.url, 'http://localhost').pathname; return 404 for unknown routes.

**My notes:**

### Lesson 076

**Aside: JSON and APIs (new)**

**Explanation.** JSON is a wire representation, not a JavaScript object; clients parse bytes according to the content type.

**Example / practice.** Compare JSON.stringify({id:1}) with String({id:1}).

**My notes:**

### Lesson 077

**Serve stringified JSON**

**Explanation.** Serialize objects before sending through res.end. Circular references and BigInt require explicit handling.

**Example / practice.** res.end(JSON.stringify([{id:1,name:'demo'}])); inspect the raw response.

**My notes:**

### Lesson 078

**Adding Content-Type**

**Explanation.** Set Content-Type: application/json; charset=utf-8 so clients can interpret the representation. Headers must be sent before body bytes.

**Example / practice.** res.setHeader('Content-Type','application/json; charset=utf-8'); then res.end(...).

**My notes:**

### Lesson 079

**Route Not Found**

**Explanation.** Unknown resources require a 404 with a consistent error body. Distinguish unsupported method (405) and invalid input (400).

**Example / practice.** Request /missing and verify status and JSON rather than returning 200 for errors.

**My notes:**

### Lesson 080

**Add Path Parameters**

**Explanation.** Path parameters identify a particular resource or hierarchy; decode and validate captured values.

**Example / practice.** Match /^\/items\/([^/]+)$/ against pathname; test malformed and nonexistent IDs.

**My notes:**

### Lesson 081

**Modularise the Code 1**

**Explanation.** Keep data, request handlers and server bootstrap in distinct modules. Explicit imports make dependency direction visible.

**Example / practice.** Extract destinations into data.js and import it from the request handler.

**My notes:**

### Lesson 082

**Modularise the Code 2**

**Explanation.** Separate filtering and serialization from HTTP orchestration. Pure functions are easier to unit test.

**Example / practice.** Write filterByContinent(items, continent) and verify empty results and case policy.

**My notes:**

### Lesson 083

**Aside: Query Parameters**

**Explanation.** Query parameters express filters, pagination or options; they are strings and can repeat.

**Example / practice.** Inspect new URL('/items?tag=a&tag=b','http://localhost').searchParams.getAll('tag').

**My notes:**

### Lesson 084

**Get the Query Parameters**

**Explanation.** URLSearchParams parses encoding and repeated keys correctly; avoid hand-splitting on & or =.

**Example / practice.** Test ?q=a%20b and missing vs empty query values.

**My notes:**

### Lesson 085

**Filter by Query Parameters**

**Explanation.** Apply only recognized filters and validate accepted values. Combine criteria deliberately and bound result size.

**Example / practice.** Filter an array by two optional parameters; test no matches, missing and repeated filters.

**My notes:**

### Lesson 086

**CORS**

**Explanation.** CORS is a browser-enforced cross-origin access policy, not authentication. Preflight OPTIONS may precede non-simple requests.

**Example / practice.** Return an allowlisted Access-Control-Allow-Origin and test allowed/denied browser origins; avoid wildcard with credentials.

**My notes:**

### Lesson 087

**Wrapping Things Up**

**Explanation.** Review server routing, JSON contracts, filtering and CORS.

**Example / practice.** Test happy path, malformed filter, unknown route and wrong method using curl.

**My notes:**

## Routes & Paths

### Lesson 088

**Intro**

**Explanation.** A full-stack Node project serves assets and API routes through a single HTTP server; design clear routing boundaries.

**Example / practice.** Sketch /, /assets/* and /api/* handlers.

**My notes:**

### Lesson 089

**Setting up the project**

**Explanation.** Initialize package metadata and organize static assets, data and server modules.

**Example / practice.** Add a start script and verify a clean npm install in a separate practice project.

**My notes:**

### Lesson 090

**A Diversion into writeHead()**

**Explanation.** res.writeHead sets status and headers together and commits them; setHeader can accumulate headers before sending.

**Example / practice.** Compare res.writeHead(200,{'Content-Type':'text/plain'}) with setting statusCode and setHeader.

**My notes:**

### Lesson 091

**Routing and Paths**

**Explanation.** Use pathname and method for route matching; static assets and APIs should have distinct fallback behavior.

**Example / practice.** Test /, /api/items, /styles.css and /unknown.

**My notes:**

### Lesson 092

**Aside: Path Module**

**Explanation.** node:path normalizes and joins platform-specific paths. Resolve an untrusted path beneath an explicit public root to prevent traversal.

**Example / practice.** Compare path.join and path.resolve; reject ../ traversal and symlink escapes.

**My notes:**

### Lesson 093

**Get Path to Resource**

**Explanation.** Convert a URL pathname to a safe file location using a fixed document root. Percent-decoding and symlinks can defeat naive prefix checks.

**Example / practice.** Use path.relative(root,candidate) and realpath containment checks; test a harmless traversal string.

**My notes:**

### Lesson 094

**Aside: FS Module**

**Explanation.** node:fs supports sync, callback and promise APIs. Async reads avoid blocking the request thread; large files should stream.

**Example / practice.** import {readFile} from 'node:fs/promises'; await readFile('data.json','utf8').

**My notes:**

### Lesson 095

**Serve index.html**

**Explanation.** Serve HTML using the correct Content-Type and error handling; do not expose arbitrary filesystem paths.

**Example / practice.** Read a fixed index.html and respond 200 text/html; test missing file.

**My notes:**

### Lesson 096

**global vars in node**

**Explanation.** Node globals include process, Buffer and timers; CommonJS __dirname differs from ESM, where import.meta.url is available.

**Example / practice.** Compare process.cwd() with fileURLToPath(import.meta.url).

**My notes:**

### Lesson 097

**Aside: Serve Multiple Assets**

**Explanation.** Static asset responses need MIME types, cache policy, safe resolution and error status.

**Example / practice.** Map .css to text/css and .js to text/javascript; test unknown extensions and missing files.

**My notes:**

### Lesson 098

**serve the frontend**

**Explanation.** The frontend requests HTML, JS and CSS separately. Serve those assets under a public directory, then route API traffic separately.

**Example / practice.** Inspect the browser network waterfall and verify all assets return the intended type.

**My notes:**

### Lesson 099

**Getting the JSON Data**

**Explanation.** Parse persisted JSON with JSON.parse and handle missing files or invalid syntax; file-backed storage is not transaction-safe under concurrent writes.

**Example / practice.** Read a fixture asynchronously, parse it, and handle malformed content.

**My notes:**

### Lesson 100

**Wire up the API**

**Explanation.** Connect API handler output to frontend fetch. Keep response schemas stable and distinguish loading, success, empty and failure states.

**Example / practice.** Fetch /api/items and render a list only after checking response.ok.

**My notes:**

### Lesson 101

**Explainer: Adding POST**

**Explanation.** POST typically creates a resource or triggers processing; validate input and respond with appropriate status, often 201 for creation.

**Example / practice.** Design POST /api/items with a JSON payload and Location header.

**My notes:**

### Lesson 102

**Incoming Body Parse**

**Explanation.** An incoming HTTP request body is a readable stream; collect chunks with a byte limit before decoding.

**Example / practice.** Use for await (const chunk of req) and reject oversized bodies with 413.

**My notes:**

### Lesson 103

**parseJSONBody**

**Explanation.** A JSON body parser should check media type, bound bytes, decode UTF-8 and catch JSON.parse failures.

**Example / practice.** Test valid JSON, invalid JSON and oversized input; map errors to 400/413/415.

**My notes:**

### Lesson 104

**Handling POST Part 1**

**Explanation.** A POST handler validates required fields before writing. Never trust client-generated ownership or privilege fields.

**Example / practice.** Validate name as a nonempty string; derive ownership from authenticated context.

**My notes:**

### Lesson 105

**Handling POST part 2**

**Explanation.** Complete the write path with persistence, error handling and a single response. Concurrent file writes can lose updates.

**Example / practice.** Send two concurrent creates against a disposable store; compare with a database transaction.

**My notes:**

### Lesson 106

**Aside: Sanitization**

**Explanation.** Validation checks allowed values; sanitization transforms input; context-aware output encoding prevents many injection issues.

**Example / practice.** Compare rejecting an invalid email with escaping HTML at render time.

**My notes:**

### Lesson 107

**sanitizeInput**

**Explanation.** Normalize text only when semantics allow it, enforce lengths and use explicit schema validation. Avoid stripping arbitrary characters as a universal security fix.

**Example / practice.** Trim a display name, reject control characters if disallowed, and render with textContent.

**My notes:**

### Lesson 108

**Aside: EventEmitter**

**Explanation.** EventEmitter provides synchronous listener dispatch by default; errors thrown by listeners propagate, and an unhandled error event can terminate a process.

**Example / practice.** const bus=new EventEmitter(); bus.on('created', console.log); bus.emit('created',{id:1}).

**My notes:**

### Lesson 109

**Add an Event Emitter**

**Explanation.** Use events to decouple notifications from the write handler; publish only after successful persistence. In-process events are not durable or cross-instance.

**Example / practice.** Emit item:created after a confirmed insert; unregister temporary listeners.

**My notes:**

### Lesson 110

**Aside: Server-Sent Events**

**Explanation.** Server-sent events use a long-lived HTTP response with text/event-stream. Messages end with a blank line; reconnect and cleanup are essential.

**Example / practice.** Send data: {"id":1} followed by two newlines; listen using EventSource in the browser.

**My notes:**

### Lesson 111

**Server-Sent Events Challenge**

**Explanation.** Implement a local SSE feed with heartbeat, disconnect cleanup and bounded buffering.

**Example / practice.** Open two clients, create a resource, close one client and confirm listeners are removed.

**My notes:**

### Lesson 112

**Intro to Nodemon**

**Explanation.** Nodemon watches files and restarts development processes. It is not a production supervisor; Node also has a watch mode in supported versions.

**Example / practice.** Add npm run dev using nodemon or node --watch; verify edits restart the server.

**My notes:**

### Lesson 113

**outro**

**Explanation.** Review raw HTTP, routing, static serving, bounded body parsing, validation and SSE.

**Example / practice.** Explain what Express abstracts and what security/correctness responsibilities remain.

**My notes:**

