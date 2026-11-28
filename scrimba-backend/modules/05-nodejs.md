# 05 — Node

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md) · [Module projects](../projects/05-nodejs.md)

46 lessons. Each lesson includes its explanation, worked example, result, deeper understanding, a practice problem with solution, and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 068

**Intro**

**Explanation.** Node.js runs JavaScript outside the browser using V8 and event-driven I/O. CPU-intensive synchronous work can block other requests.

**Practice / apply.** Inspect node --version and process.versions; explain why asynchronous file reads improve concurrency.

#### Worked example

```bash
node --version; node -p "JSON.stringify(process.versions)"
```

**Expected result / takeaway:** Node runs JavaScript outside a browser; its runtime supplies filesystem, HTTP and process APIs.

#### Deeper understanding

Node processes use libuv for many asynchronous operations; CPU-heavy JavaScript still occupies the event loop.

#### Practice problem and solution

**Problem:** How would you handle CPU-intensive image processing?

<details>
<summary>Show solution</summary>

Use a bounded worker pool or external job worker; measure latency and queue depth.

</details>

**My notes:**

## Build a REST API

### Lesson 069

**Wild Horizons Intro**

**Explanation.** A REST API exposes resource representations through predictable HTTP methods and status codes.

**Practice / apply.** Design GET /destinations and GET /destinations/:continent before coding the Wild Horizons practice API.

#### Worked example

```text
Wildlife catalog API: GET /animals returns a list; GET /animals/7 returns an animal or 404; GET /animals?habitat=forest filters the list.
```

**Expected result / takeaway:** Define the resource contract before implementing the server.

#### Deeper understanding

A resource contract should identify stable IDs and supported filters before storage is chosen.

#### Practice problem and solution

**Problem:** Design a wildlife lookup for an absent ID.

<details>
<summary>Show solution</summary>

GET /animals/99 returns 404; an empty collection returns 200 with [].

</details>

**My notes:**

### Lesson 070

**The package.json file**

**Explanation.** package.json records scripts, dependencies, metadata and module configuration. The lockfile fixes the resolved dependency graph.

**Practice / apply.** Compare npm install with npm ci; use "type":"module" for ESM when appropriate.

#### Worked example

```json
{"name":"raw-api","type":"module","scripts":{"start":"node server.js","dev":"node --watch server.js"}}
```

**Expected result / takeaway:** npm start runs the entry point; type:module enables ES module syntax in .js.

#### 1. Runtime, packages and modules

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

#### Deeper understanding

The lockfile records resolved dependencies; npm ci fails when it disagrees with package.json.

#### Practice problem and solution

**Problem:** Which command should CI use?

<details>
<summary>Show solution</summary>

npm ci; commit both manifests and review dependency changes.

</details>

**My notes:**

### Lesson 071

**Aside: The HTTP module**

**Explanation.** node:http exposes the low-level HTTP server API; requests and responses are streams.

**Practice / apply.** import {createServer} from 'node:http'; createServer((req,res)=>res.end('ok')).listen(3000).

#### Worked example

```js
import {createServer} from 'node:http';
createServer((req,res)=>res.end('Hello')).listen(3000);
```

**Expected result / takeaway:** curl http://localhost:3000 prints Hello. Node's HTTP module is built in.

#### 2. HTTP routing and the request/response lifecycle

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

#### Deeper understanding

The HTTP module exposes streams rather than parsed JSON objects.

#### Practice problem and solution

**Problem:** What happens if res.end is omitted?

<details>
<summary>Show solution</summary>

The response may remain open until timeout; complete exactly once.

</details>

**My notes:**

### Lesson 072

**Recreate the server**

**Explanation.** A minimal server binds an address/port and calls a request handler for every request.

**Practice / apply.** Recreate it without copying; curl localhost:3000 and verify the process owns the port.

#### Worked example

```js
import {createServer} from 'node:http';
const server=createServer((req,res)=>{res.writeHead(200);res.end('API ready');});
server.listen(3000,'127.0.0.1');
```

**Expected result / takeaway:** A local GET returns API ready; only loopback clients can connect.

#### Deeper understanding

Bind address controls reachability and is independent of port.

#### Practice problem and solution

**Problem:** Bind a practice server locally.

<details>
<summary>Show solution</summary>

server.listen(3000,'127.0.0.1'); use 0.0.0.0 only when intentionally exposing it.

</details>

**My notes:**

### Lesson 073

**Recap the current code**

**Explanation.** Separate server initialization, routing and response logic. res.end completes a response.

**Practice / apply.** Explain the lifecycle from listen to request callback to res.end; test what happens if end is omitted.

#### Worked example

```text
createServer(handler) → listen(port) → incoming request → handler(req,res) → res.end(body).
```

**Expected result / takeaway:** The handler runs per request, not just during startup; end completes the response.

#### Deeper understanding

The same callback can serve many requests; shared mutable state can leak across requests.

#### Practice problem and solution

**Problem:** Where should request-specific values live?

<details>
<summary>Show solution</summary>

Inside the handler or explicit context, not global mutable variables.

</details>

**My notes:**

### Lesson 074

**Aside: The Request/Response Cycle**

**Explanation.** The request/response cycle includes connection, parsing, handler execution and response serialization; keep-alive can reuse connections.

**Practice / apply.** Inspect curl -v localhost:3000 and distinguish request headers from response headers.

#### Worked example

```js
console.log(req.method,req.url,req.headers.host);
res.statusCode=200; res.end('ok');
```

**Expected result / takeaway:** For GET /animals the log contains GET and /animals; the response has status 200.

#### Deeper understanding

Headers must be written before body bytes; res.headersSent indicates the boundary.

#### Practice problem and solution

**Problem:** An exception occurs after partial body output; can you send a fresh JSON 500?

<details>
<summary>Show solution</summary>

No; close/destroy the response and log the error.

</details>

**My notes:**

### Lesson 075

**Routing and the req object**

**Explanation.** req.method and req.url determine routing. Parse the URL before comparing pathname; query strings are not part of the path.

**Practice / apply.** new URL(req.url, 'http://localhost').pathname; return 404 for unknown routes.

#### Worked example

```js
const url=new URL(req.url,'http://localhost');
if(req.method==='GET' && url.pathname==='/animals') res.end('animals');
else {res.statusCode=404;res.end('Not found');}
```

**Expected result / takeaway:** GET /animals?x=1 matches; POST /animals and other paths return 404 in this minimal example.

#### Deeper understanding

Routing is method plus parsed path, not raw URL equality.

#### Practice problem and solution

**Problem:** Why does req.url === '/animals' fail with ?q=fox?

<details>
<summary>Show solution</summary>

Query text is included; use new URL(req.url,'http://localhost').pathname.

</details>

**My notes:**

### Lesson 076

**Aside: JSON and APIs (new)**

**Explanation.** JSON is a wire representation, not a JavaScript object; clients parse bytes according to the content type.

**Practice / apply.** Compare JSON.stringify({id:1}) with String({id:1}).

#### Worked example

```js
const animal={id:1,name:'Fox',habitats:['forest']};
const json=JSON.stringify(animal); console.log(JSON.parse(json).name);
```

**Expected result / takeaway:** Fox; JSON transports data, not methods or class instances.

#### Deeper understanding

JSON serialization can throw on cyclic references or BigInt.

#### Practice problem and solution

**Problem:** Serialize a database bigint ID safely.

<details>
<summary>Show solution</summary>

Use a string DTO or explicit replacer; avoid precision loss converting blindly to Number.

</details>

**My notes:**

### Lesson 077

**Serve stringified JSON**

**Explanation.** Serialize objects before sending through res.end. Circular references and BigInt require explicit handling.

**Practice / apply.** res.end(JSON.stringify([{id:1,name:'demo'}])); inspect the raw response.

#### Worked example

```js
res.end(JSON.stringify([{id:1,name:'Fox'},{id:2,name:'Otter'}]));
```

**Expected result / takeaway:** The response body is a JSON array; the next lesson adds its media type.

#### Deeper understanding

Serializing a collection with thousands of items can block CPU and grow memory.

#### Practice problem and solution

**Problem:** How bound the response?

<details>
<summary>Show solution</summary>

Use a validated page size and cursor; select only needed fields.

</details>

**My notes:**

### Lesson 078

**Adding Content-Type**

**Explanation.** Set Content-Type: application/json; charset=utf-8 so clients can interpret the representation. Headers must be sent before body bytes.

**Practice / apply.** res.setHeader('Content-Type','application/json; charset=utf-8'); then res.end(...).

#### Worked example

```js
res.setHeader('Content-Type','application/json; charset=utf-8');
res.end(JSON.stringify({ok:true}));
```

**Expected result / takeaway:** Clients can reliably identify the body as JSON; set headers before sending bytes.

#### Deeper understanding

Content-Type describes representation; Accept describes preferred response format.

#### Practice problem and solution

**Problem:** Set JSON media type on a Node response.

<details>
<summary>Show solution</summary>

res.setHeader('Content-Type','application/json; charset=utf-8'); set before end.

</details>

**My notes:**

### Lesson 079

**Route Not Found**

**Explanation.** Unknown resources require a 404 with a consistent error body. Distinguish unsupported method (405) and invalid input (400).

**Practice / apply.** Request /missing and verify status and JSON rather than returning 200 for errors.

#### Worked example

```js
res.statusCode=404;res.setHeader('Content-Type','application/json');
res.end(JSON.stringify({error:'Not found'}));
```

**Expected result / takeaway:** Unknown resources return a machine-readable error with status 404, not 200.

#### Deeper understanding

404 differs from 405: known resource path but unsupported method can return Allow.

#### Practice problem and solution

**Problem:** POST to a GET-only route: what status?

<details>
<summary>Show solution</summary>

405 with Allow: GET, subject to routing policy.

</details>

**My notes:**

### Lesson 080

**Add Path Parameters**

**Explanation.** Path parameters identify a particular resource or hierarchy; decode and validate captured values.

**Practice / apply.** Match /^\/items\/([^/]+)$/ against pathname; test malformed and nonexistent IDs.

#### Worked example

```js
const match=/^\/animals\/(\d+)$/.exec(new URL(req.url,'http://localhost').pathname);
const id=match?Number(match[1]):null;
```

**Expected result / takeaway:** /animals/42 gives 42; /animals/fox does not match. A valid ID still needs a lookup.

#### Deeper understanding

Path parameters are untrusted; decoding and validation are separate from lookup.

#### Practice problem and solution

**Problem:** Reject IDs like 12abc.

<details>
<summary>Show solution</summary>

Use anchored digits regex then Number.isSafeInteger and positive range check.

</details>

**My notes:**

### Lesson 081

**Modularise the Code 1**

**Explanation.** Keep data, request handlers and server bootstrap in distinct modules. Explicit imports make dependency direction visible.

**Practice / apply.** Extract destinations into data.js and import it from the request handler.

#### Worked example

```js
// animals.js
export const animals=[{id:1,name:'Fox'}];
// server.js
import {animals} from './animals.js';
```

**Expected result / takeaway:** Data is exported from one module and reused by the HTTP layer.

#### Deeper understanding

Module boundaries should avoid import side effects such as starting listeners during tests.

#### Practice problem and solution

**Problem:** How test a data module?

<details>
<summary>Show solution</summary>

Export fixtures/functions without calling listen; import them from a separate test.

</details>

**My notes:**

### Lesson 082

**Modularise the Code 2**

**Explanation.** Separate filtering and serialization from HTTP orchestration. Pure functions are easier to unit test.

**Practice / apply.** Write filterByContinent(items, continent) and verify empty results and case policy.

#### Worked example

```js
// filter.js
export function filterAnimals(items,habitat){return habitat?items.filter(x=>x.habitat===habitat):items;}
```

**Expected result / takeaway:** The filtering rule is independent of req/res, so it can be tested without opening a socket.

#### Deeper understanding

Pure filters return derived data without mutating source state.

#### Practice problem and solution

**Problem:** Filter habitat='river' and preserve original array.

<details>
<summary>Show solution</summary>

items.filter(x=>x.habitat==='river'); assert original length remains unchanged.

</details>

**My notes:**

### Lesson 083

**Aside: Query Parameters**

**Explanation.** Query parameters express filters, pagination or options; they are strings and can repeat.

**Practice / apply.** Inspect new URL('/items?tag=a&tag=b','http://localhost').searchParams.getAll('tag').

#### Worked example

```js
const u=new URL('http://localhost/animals?habitat=forest&tag=a&tag=b');
console.log(u.searchParams.get('habitat'),u.searchParams.getAll('tag'));
```

**Expected result / takeaway:** forest and ['a','b']; query parameters may repeat.

#### Deeper understanding

Query parameters represent filters/options and may have ambiguous repeated values.

#### Practice problem and solution

**Problem:** Decide behavior for ?limit=1&limit=2.

<details>
<summary>Show solution</summary>

Reject ambiguous repeated scalar parameters with 400; use getAll to detect.

</details>

**My notes:**

### Lesson 084

**Get the Query Parameters**

**Explanation.** URLSearchParams parses encoding and repeated keys correctly; avoid hand-splitting on & or =.

**Practice / apply.** Test ?q=a%20b and missing vs empty query values.

#### Worked example

```js
const params=new URL(req.url,'http://localhost').searchParams;
const habitat=params.get('habitat');
```

**Expected result / takeaway:** Absent parameter returns null; ?habitat= returns an empty string. Decide which is valid.

#### Deeper understanding

Empty values and absent keys differ.

#### Practice problem and solution

**Problem:** How distinguish ?q= from missing q?

<details>
<summary>Show solution</summary>

searchParams.has('q') plus get('q'); define whether empty means no filter.

</details>

**My notes:**

### Lesson 085

**Filter by Query Parameters**

**Explanation.** Apply only recognized filters and validate accepted values. Combine criteria deliberately and bound result size.

**Practice / apply.** Filter an array by two optional parameters; test no matches, missing and repeated filters.

#### Worked example

```js
const animals=[{name:'Fox',habitat:'forest'},{name:'Otter',habitat:'river'}];
console.log(animals.filter(x=>x.habitat==='river'));
```

**Expected result / takeaway:** Only Otter matches. Filter the collection without mutating it.

#### Deeper understanding

Apply authorization predicates before user-supplied filters and pagination.

#### Practice problem and solution

**Problem:** Why not filter tenant after LIMIT?

<details>
<summary>Show solution</summary>

Other tenants can displace legitimate rows and leak existence; scope in the query first.

</details>

**My notes:**

### Lesson 086

**CORS**

**Explanation.** CORS is a browser-enforced cross-origin access policy, not authentication. Preflight OPTIONS may precede non-simple requests.

**Practice / apply.** Return an allowlisted Access-Control-Allow-Origin and test allowed/denied browser origins; avoid wildcard with credentials.

#### Worked example

```js
if(req.headers.origin==='http://localhost:5173'){res.setHeader('Access-Control-Allow-Origin',req.headers.origin);res.setHeader('Vary','Origin');}
```

**Expected result / takeaway:** A browser on the approved origin can read permitted responses; preflight and credentials need explicit policy. CORS is not authorization.

#### Deeper understanding

CORS controls browser response access, not whether a request reaches the server.

#### Practice problem and solution

**Problem:** Would curl obey browser CORS?

<details>
<summary>Show solution</summary>

No; authenticate and authorize every protected request independently.

</details>

**My notes:**

### Lesson 087

**Wrapping Things Up**

**Explanation.** Review server routing, JSON contracts, filtering and CORS.

**Practice / apply.** Test happy path, malformed filter, unknown route and wrong method using curl.

#### Worked example

```bash
curl -i http://127.0.0.1:3000/animals; curl -i http://127.0.0.1:3000/missing
```

**Expected result / takeaway:** For the catalog lab, verify successful collection response and 404 for unknown routes.

#### Deeper understanding

API tests should cover malformed input, unsupported method and not-found in addition to success.

#### Practice problem and solution

**Problem:** List four smoke checks.

<details>
<summary>Show solution</summary>

GET collection 200, unknown ID 404, invalid ID 400, unsupported method 405.

</details>

**My notes:**

## Routes & Paths

### Lesson 088

**Intro**

**Explanation.** A full-stack Node project serves assets and API routes through a single HTTP server; design clear routing boundaries.

**Practice / apply.** Sketch /, /assets/* and /api/* handlers.

#### Worked example

```text
GET / → HTML; GET /app.js → JavaScript; GET /api/items → JSON; POST /api/items → validated write.
```

**Expected result / takeaway:** Static files and API routes use distinct contracts, even on the same HTTP server.

#### Deeper understanding

Static files are public artifacts; keep secrets and database files outside the public root.

#### Practice problem and solution

**Problem:** Which directories should never be served?

<details>
<summary>Show solution</summary>

.git, configuration secrets, storage files and server-only source.

</details>

**My notes:**

### Lesson 089

**Setting up the project**

**Explanation.** Initialize package metadata and organize static assets, data and server modules.

**Practice / apply.** Add a start script and verify a clean npm install in a separate practice project.

#### Worked example

```bash
mkdir -p raw-web/public raw-web/data; cd raw-web; npm init -y; npm pkg set type=module
```

**Expected result / takeaway:** A package root, public directory and nonpublic data directory separate concerns.

#### Deeper understanding

Use a reproducible entrypoint and isolate frontend assets.

#### Practice problem and solution

**Problem:** What belongs in package scripts?

<details>
<summary>Show solution</summary>

start for runtime; dev for watch mode; test for assertions.

</details>

**My notes:**

### Lesson 090

**A Diversion into writeHead()**

**Explanation.** res.writeHead sets status and headers together and commits them; setHeader can accumulate headers before sending.

**Practice / apply.** Compare res.writeHead(200,{'Content-Type':'text/plain'}) with setting statusCode and setHeader.

#### Worked example

```js
res.writeHead(201,{'Content-Type':'application/json','Location':'/api/items/1'});
res.end(JSON.stringify({id:1}));
```

**Expected result / takeaway:** 201 Created and Location describe the newly created resource. writeHead sets status and headers together.

#### Deeper understanding

writeHead commits headers, whereas setHeader can accumulate until sending.

#### Practice problem and solution

**Problem:** Can you set another header after writeHead?

<details>
<summary>Show solution</summary>

Not reliably; prepare headers first and send exactly once.

</details>

**My notes:**

### Lesson 091

**Routing and Paths**

**Explanation.** Use pathname and method for route matching; static assets and APIs should have distinct fallback behavior.

**Practice / apply.** Test /, /api/items, /styles.css and /unknown.

#### Worked example

```js
const path=new URL(req.url,'http://localhost').pathname;
const isApi=path.startsWith('/api/');
```

**Expected result / takeaway:** /api/items is an API route; /styles.css belongs to static serving. Still check method and exact route.

#### Deeper understanding

Route order determines which handler receives a request.

#### Practice problem and solution

**Problem:** How avoid static fallback swallowing API errors?

<details>
<summary>Show solution</summary>

Handle explicit /api routes and API 404 before frontend fallback.

</details>

**My notes:**

### Lesson 092

**Aside: Path Module**

**Explanation.** node:path normalizes and joins platform-specific paths. Resolve an untrusted path beneath an explicit public root to prevent traversal.

**Practice / apply.** Compare path.join and path.resolve; reject ../ traversal and symlink escapes.

#### Worked example

```js
import path from 'node:path';
console.log(path.join('public','css','main.css'));
```

**Expected result / takeaway:** Builds a platform-appropriate path. Joining untrusted paths does not enforce containment.

#### Deeper understanding

path.join normalizes separators but is not a security boundary.

#### Practice problem and solution

**Problem:** Why does joining public with ../secret escape?

<details>
<summary>Show solution</summary>

Normalization removes the parent segment; enforce containment or use allowlisted assets.

</details>

**My notes:**

### Lesson 093

**Get Path to Resource**

**Explanation.** Convert a URL pathname to a safe file location using a fixed document root. Percent-decoding and symlinks can defeat naive prefix checks.

**Practice / apply.** Use path.relative(root,candidate) and realpath containment checks; test a harmless traversal string.

#### Worked example

```js
import path from 'node:path';
const root=path.resolve('public');const target=path.resolve(root,'../secret.txt');
const relative=path.relative(root,target);console.log(relative.startsWith('..'+path.sep));
```

**Expected result / takeaway:** true; reject escaping paths. For dynamic serving also resolve symlinks; a fixed allowlist is simpler.

#### Deeper understanding

Symlinks and percent-encoded segments complicate dynamic path containment.

#### Practice problem and solution

**Problem:** What simpler approach fits a tiny server?

<details>
<summary>Show solution</summary>

Map known URL paths to fixed files; do not resolve arbitrary user paths.

</details>

**My notes:**

### Lesson 094

**Aside: FS Module**

**Explanation.** node:fs supports sync, callback and promise APIs. Async reads avoid blocking the request thread; large files should stream.

**Practice / apply.** import {readFile} from 'node:fs/promises'; await readFile('data.json','utf8').

#### Worked example

```js
import {readFile} from 'node:fs/promises';
const body=await readFile(new URL('./public/index.html',import.meta.url),'utf8');
```

**Expected result / takeaway:** Reads UTF-8 content asynchronously. Missing file rejects and needs an error response.

#### Deeper understanding

Async file APIs release the event loop while waiting; reading entire files still uses memory.

#### Practice problem and solution

**Problem:** Choose API for a 1 GB download.

<details>
<summary>Show solution</summary>

createReadStream with pipeline/backpressure; avoid readFile of the entire file.

</details>

**My notes:**

### Lesson 095

**Serve index.html**

**Explanation.** Serve HTML using the correct Content-Type and error handling; do not expose arbitrary filesystem paths.

**Practice / apply.** Read a fixed index.html and respond 200 text/html; test missing file.

#### Worked example

```js
const html=await readFile(new URL('./public/index.html',import.meta.url));
res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);
```

**Expected result / takeaway:** The browser interprets the bytes as HTML instead of JSON or plain text.

#### Deeper understanding

HTML needs correct MIME type and a clear missing-file policy.

#### Practice problem and solution

**Problem:** What should a missing index.html return?

<details>
<summary>Show solution</summary>

404 for absent public asset or safe 500 for broken deployment, per contract.

</details>

**My notes:**

### Lesson 096

**global vars in node**

**Explanation.** Node globals include process, Buffer and timers; CommonJS __dirname differs from ESM, where import.meta.url is available.

**Practice / apply.** Compare process.cwd() with fileURLToPath(import.meta.url).

#### Worked example

```js
import {fileURLToPath} from 'node:url';
console.log(process.cwd(),fileURLToPath(import.meta.url));
```

**Expected result / takeaway:** cwd identifies invocation location; import.meta.url identifies this module, useful for stable asset paths.

#### Deeper understanding

cwd depends on invocation; module-relative URLs are stable.

#### Practice problem and solution

**Problem:** Resolve assets beside an ESM module.

<details>
<summary>Show solution</summary>

new URL('./public/index.html',import.meta.url).

</details>

**My notes:**

### Lesson 097

**Aside: Serve Multiple Assets**

**Explanation.** Static asset responses need MIME types, cache policy, safe resolution and error status.

**Practice / apply.** Map .css to text/css and .js to text/javascript; test unknown extensions and missing files.

#### Worked example

```js
const assets=new Map([['/','text/html'],['/style.css','text/css'],['/app.js','text/javascript']]);
console.log(assets.get('/style.css'),assets.has('/.env'));
```

**Expected result / takeaway:** text/css and false; only known assets may be served.

#### 4. Files and static assets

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

#### Deeper understanding

MIME selection should be explicit; unknown extension must not expose executable content unexpectedly.

#### Practice problem and solution

**Problem:** What media type for CSS?

<details>
<summary>Show solution</summary>

text/css; for JS use text/javascript; consider nosniff header.

</details>

**My notes:**

### Lesson 098

**serve the frontend**

**Explanation.** The frontend requests HTML, JS and CSS separately. Serve those assets under a public directory, then route API traffic separately.

**Practice / apply.** Inspect the browser network waterfall and verify all assets return the intended type.

#### Worked example

```html
<ul id="items"></ul>
<script type="module" src="/app.js"></script>
```

**Expected result / takeaway:** The browser requests HTML, then app.js; application data can be loaded separately.

#### Deeper understanding

Frontend fetch is asynchronous and failure states are distinct from empty data.

#### Practice problem and solution

**Problem:** How show no products vs failed request?

<details>
<summary>Show solution</summary>

Render an empty-state message for [] and an error message for non-ok/rejection.

</details>

**My notes:**

### Lesson 099

**Getting the JSON Data**

**Explanation.** Parse persisted JSON with JSON.parse and handle missing files or invalid syntax; file-backed storage is not transaction-safe under concurrent writes.

**Practice / apply.** Read a fixture asynchronously, parse it, and handle malformed content.

#### Worked example

```js
import {readFile} from 'node:fs/promises';
const items=JSON.parse(await readFile('data/items.json','utf8'));
```

**Expected result / takeaway:** A valid JSON file yields a JavaScript value; missing file or malformed JSON must be handled.

#### Deeper understanding

JSON files are not transactional databases; concurrent updates can overwrite each other.

#### Practice problem and solution

**Problem:** Two requests read same file then both write; what breaks?

<details>
<summary>Show solution</summary>

Lost updates; use DB transactions or serialized durable write mechanism.

</details>

**My notes:**

### Lesson 100

**Wire up the API**

**Explanation.** Connect API handler output to frontend fetch. Keep response schemas stable and distinguish loading, success, empty and failure states.

**Practice / apply.** Fetch /api/items and render a list only after checking response.ok.

#### Worked example

```js
const response=await fetch('/api/items');if(!response.ok)throw Error(String(response.status));
const {items}=await response.json();console.log(items);
```

**Expected result / takeaway:** The same-origin frontend receives structured items; handle failures instead of assuming success.

#### Deeper understanding

HTTP and UI contracts should agree on response shape.

#### Practice problem and solution

**Problem:** If API returns {items:[]}, can UI call data.map directly?

<details>
<summary>Show solution</summary>

No; use data.items.map after runtime shape checking.

</details>

**My notes:**

### Lesson 101

**Explainer: Adding POST**

**Explanation.** POST typically creates a resource or triggers processing; validate input and respond with appropriate status, often 201 for creation.

**Practice / apply.** Design POST /api/items with a JSON payload and Location header.

#### Worked example

```http
POST /api/items HTTP/1.1
Content-Type: application/json

{"name":"Pen"}
```

**Expected result / takeaway:** A valid request typically returns 201; unknown fields or an empty name should be rejected.

#### Deeper understanding

POST has no inherent idempotency guarantee.

#### Practice problem and solution

**Problem:** Client retries after response loss; how avoid duplicate create?

<details>
<summary>Show solution</summary>

Use idempotency key tied to authenticated caller and atomic deduplication.

</details>

**My notes:**

### Lesson 102

**Incoming Body Parse**

**Explanation.** An incoming HTTP request body is a readable stream; collect chunks with a byte limit before decoding.

**Practice / apply.** Use for await (const chunk of req) and reject oversized bodies with 413.

#### Worked example

```js
let bytes=0;const chunks=[];
for await(const chunk of req){bytes+=chunk.length;if(bytes>16384)throw Error('Too large');chunks.push(chunk);}
```

**Expected result / takeaway:** Collects stream chunks with a maximum byte count; the error path must map to 413 and handle the connection.

#### Deeper understanding

Incoming body chunks can split multibyte UTF-8 sequences.

#### Practice problem and solution

**Problem:** Why concatenate Buffers before decoding?

<details>
<summary>Show solution</summary>

Decoding separate chunks can corrupt characters at boundaries; bound total bytes first.

</details>

**My notes:**

### Lesson 103

**parseJSONBody**

**Explanation.** A JSON body parser should check media type, bound bytes, decode UTF-8 and catch JSON.parse failures.

**Practice / apply.** Test valid JSON, invalid JSON and oversized input; map errors to 400/413/415.

#### Worked example

```js
function parseJson(text){try{return JSON.parse(text);}catch{throw Error('Invalid JSON');}}
console.log(parseJson('{"name":"Pen"}'));
```

**Expected result / takeaway:** Produces an object; malformed text throws. Body size and media type are separate checks.

#### Deeper understanding

Invalid JSON and unsupported media type are different failures.

#### Practice problem and solution

**Problem:** Map malformed JSON and text/plain to statuses.

<details>
<summary>Show solution</summary>

400 and 415 respectively; oversized body 413.

</details>

**My notes:**

### Lesson 104

**Handling POST Part 1**

**Explanation.** A POST handler validates required fields before writing. Never trust client-generated ownership or privilege fields.

**Practice / apply.** Validate name as a nonempty string; derive ownership from authenticated context.

#### Worked example

```js
const fields=validateProduct(await readJson(req));
const product={id:nextId++,...fields};
```

**Expected result / takeaway:** Only validated fields enter the new resource; the server assigns identity.

#### Deeper understanding

Only explicitly selected fields should be persisted; spread untrusted input can overwrite server fields.

#### Practice problem and solution

**Problem:** How prevent client-controlled ownerId?

<details>
<summary>Show solution</summary>

Select allowed fields and derive ownership from authenticated context.

</details>

**My notes:**

### Lesson 105

**Handling POST part 2**

**Explanation.** Complete the write path with persistence, error handling and a single response. Concurrent file writes can lose updates.

**Practice / apply.** Send two concurrent creates against a disposable store; compare with a database transaction.

#### Worked example

```js
products.push(product);
res.writeHead(201,{'Content-Type':'application/json','Location':'/products/'+product.id});
res.end(JSON.stringify(product));
```

**Expected result / takeaway:** Return the created resource after the write succeeds. This array is local only; use DB transactions for durable writes.

#### Deeper understanding

Write then respond, and emit only after successful persistence.

#### Practice problem and solution

**Problem:** If DB insert fails, should API emit created?

<details>
<summary>Show solution</summary>

No; return appropriate error and avoid publishing a false state change.

</details>

**My notes:**

### Lesson 106

**Aside: Sanitization**

**Explanation.** Validation checks allowed values; sanitization transforms input; context-aware output encoding prevents many injection issues.

**Practice / apply.** Compare rejecting an invalid email with escaping HTML at render time.

#### Worked example

```js
const raw='  Alice  ';const normalized=raw.trim();console.log(normalized);
```

**Expected result / takeaway:** Alice; normalize only according to the domain, and escape/render content at its eventual sink.

#### Deeper understanding

Validation rejects, normalization canonicalizes, output encoding protects sinks.

#### Practice problem and solution

**Problem:** Should you strip all punctuation from names?

<details>
<summary>Show solution</summary>

No; preserve allowed legitimate values and encode at rendering boundary.

</details>

**My notes:**

### Lesson 107

**sanitizeInput**

**Explanation.** Normalize text only when semantics allow it, enforce lengths and use explicit schema validation. Avoid stripping arbitrary characters as a universal security fix.

**Practice / apply.** Trim a display name, reject control characters if disallowed, and render with textContent.

#### Worked example

```js
function sanitizeInput(value){if(typeof value!=='string')throw Error('Expected text');const clean=value.trim();if(!clean||clean.length>100)throw Error('Invalid length');return clean;}
```

**Expected result / takeaway:** ' Pen ' becomes 'Pen'; blank or nonstring inputs fail rather than being silently rewritten.

#### Deeper understanding

Length constraints should match storage and API semantics.

#### Practice problem and solution

**Problem:** Why validate byte length when storing bounded UTF-8?

<details>
<summary>Show solution</summary>

Characters may use multiple bytes; enforce actual storage/protocol limits.

</details>

**My notes:**

### Lesson 108

**Aside: EventEmitter**

**Explanation.** EventEmitter provides synchronous listener dispatch by default; errors thrown by listeners propagate, and an unhandled error event can terminate a process.

**Practice / apply.** const bus=new EventEmitter(); bus.on('created', console.log); bus.emit('created',{id:1}).

#### Worked example

```js
import {EventEmitter} from 'node:events';
const bus=new EventEmitter();bus.on('created',p=>console.log(p.id));bus.emit('created',{id:7});
```

**Expected result / takeaway:** Prints 7 synchronously. An event emitter is in-process, not a durable queue.

#### Deeper understanding

EventEmitter listeners execute synchronously by default.

#### Practice problem and solution

**Problem:** What if a listener throws during emit?

<details>
<summary>Show solution</summary>

Error propagates to emitter call; isolate subscriber failures when necessary.

</details>

**My notes:**

### Lesson 109

**Add an Event Emitter**

**Explanation.** Use events to decouple notifications from the write handler; publish only after successful persistence. In-process events are not durable or cross-instance.

**Practice / apply.** Emit item:created after a confirmed insert; unregister temporary listeners.

#### Worked example

```js
bus.on('created',product=>console.log('created',product.id));
// After successful persistence:
bus.emit('created',{id:1});
```

**Expected result / takeaway:** Subscribers are notified after creation. Do not emit before a transaction commits.

#### Deeper understanding

In-memory events are neither replayable nor distributed.

#### Practice problem and solution

**Problem:** What if a worker crashes after database commit but before emit?

<details>
<summary>Show solution</summary>

Event is lost; use transactional outbox and durable broker where delivery matters.

</details>

**My notes:**

### Lesson 110

**Aside: Server-Sent Events**

**Explanation.** Server-sent events use a long-lived HTTP response with text/event-stream. Messages end with a blank line; reconnect and cleanup are essential.

**Practice / apply.** Send data: {"id":1} followed by two newlines; listen using EventSource in the browser.

#### Worked example

```js
res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'});
res.write('event: product\ndata: {"id":1}\n\n');
```

**Expected result / takeaway:** The client receives a product event; a blank line terminates the message. Keep the response open.

#### Deeper understanding

SSE is one-way HTTP streaming with browser reconnect behavior.

#### Practice problem and solution

**Problem:** What separates SSE messages?

<details>
<summary>Show solution</summary>

A blank line; data lines carry payload and optional id supports replay.

</details>

**My notes:**

### Lesson 111

**Server-Sent Events Challenge**

**Explanation.** Implement a local SSE feed with heartbeat, disconnect cleanup and bounded buffering.

**Practice / apply.** Open two clients, create a resource, close one client and confirm listeners are removed.

#### Worked example

```js
const events=new EventSource('/events');events.addEventListener('product',e=>console.log(JSON.parse(e.data)));
// Close when leaving the page: events.close();
```

**Expected result / takeaway:** A product event logs parsed data. The full local API below includes heartbeat, cleanup and a client limit.

#### 3. Worked project: product API, validation and live events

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

#### Deeper understanding

Long-lived clients need bounded buffers, cleanup and heartbeats.

#### Practice problem and solution

**Problem:** What to do when res.write returns false?

<details>
<summary>Show solution</summary>

Respect backpressure or disconnect slow clients under explicit bounded policy.

</details>

**My notes:**

### Lesson 112

**Intro to Nodemon**

**Explanation.** Nodemon watches files and restarts development processes. It is not a production supervisor; Node also has a watch mode in supported versions.

**Practice / apply.** Add npm run dev using nodemon or node --watch; verify edits restart the server.

#### Worked example

```bash
npm install -D nodemon; npm pkg set 'scripts.dev=nodemon server.js'; npm run dev
```

**Expected result / takeaway:** Editing server.js restarts the local development server; do not use nodemon as a production supervisor.

#### Deeper understanding

Watchers help development but can conceal crash loops in production.

#### Practice problem and solution

**Problem:** Which production strategy replaces nodemon?

<details>
<summary>Show solution</summary>

Process/container supervisor plus health checks, logs and controlled restart.

</details>

**My notes:**

### Lesson 113

**outro**

**Explanation.** Review raw HTTP, routing, static serving, bounded body parsing, validation and SSE.

**Practice / apply.** Explain what Express abstracts and what security/correctness responsibilities remain.

#### Worked example

```text
Review: route method/path → validate request → service/persistence → send correct status → publish event → clean up resources.
```

**Expected result / takeaway:** Frameworks simplify routing and middleware, not domain validation or consistency.

#### 5. Validation, errors and production limits

Validate at boundaries and enforce business invariants in services and databases. Normalize text only when the domain allows it; render untrusted content with context-safe APIs. Add bounded requests, timeouts, a request ID, structured logs, authentication, persistent storage and tests before a public deployment. A raw server illustrates mechanisms that frameworks later package for you.

**Mastery check and answers:** Why not parse req.url with split('?')? Percent encoding and repeated values are easy to mishandle. Why not use synchronous file reads in a handler? They block the event loop. Why send 201 rather than 200 for creation? It communicates resource creation, and Location identifies the new resource. Why avoid emitting before commit? Consumers may otherwise observe a change that failed to persist.

References: [Node HTTP](https://nodejs.org/api/http.html), [streams](https://nodejs.org/api/stream.html), [filesystem](https://nodejs.org/api/fs.html), [events](https://nodejs.org/api/events.html).

#### Deeper understanding

Raw HTTP teaches protocol mechanics; frameworks do not remove resource/security constraints.

#### Practice problem and solution

**Problem:** Name three controls still needed after migrating to Express.

<details>
<summary>Show solution</summary>

Runtime validation, authorization, bounded resource use (plus persistence and observability).

</details>

**My notes:**

