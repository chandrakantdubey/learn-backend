# 05 — Node.js: runtime, HTTP, core modules and general-purpose programming

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md) · [Module projects](../projects/05-nodejs.md) · [Runnable Node.js labs](../labs/nodejs/README.md)

46 original lessons, plus two supplemental learning sections. Each lesson includes its explanation, worked example, result, deeper understanding, a practice problem with solution, and any associated project material. Use a disposable lab; **My notes** is for your own observations.

## Expanded learning path

- Original lessons 068–113: runtime, HTTP, REST, static assets and SSE.
- [Section A — Node.js core modules](#section-a--nodejs-core-modules): built-in APIs, module systems and runtime mechanics.
- [Section B — Node.js for general-purpose programming](#section-b--nodejs-for-general-purpose-programming): CLI, automation, files, jobs and data processing.
- [Runnable lab workspace](../labs/nodejs/README.md): source files, tests and project walkthroughs.

### Lesson 068

**Node.js runtime: V8, libuv and the event loop**

_Original syllabus: Intro._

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

#### In depth: mechanics and design trade-offs

V8 executes JavaScript and manages its heap. Node exposes native bindings and libuv's event loop; socket readiness is usually handled by the OS, while selected filesystem, DNS lookup, crypto and compression operations use the libuv thread pool. This is not a thread-per-request architecture. CPU-heavy JavaScript and long synchronous loops block all callbacks on that isolate. Use an event-loop delay histogram and CPU profile before adding workers. A worker thread helps CPU work, not necessarily ordinary I/O.

#### Event loop mechanics

The event loop progresses through phases including timers, pending callbacks, poll, check and close callbacks. setImmediate schedules work in the check phase; setTimeout schedules a timer after its threshold. Promise reactions and queueMicrotask run at microtask checkpoints, while process.nextTick has a Node-specific queue. Avoid memorizing a universal ordering between zero-delay timers and setImmediate: the surrounding context and runtime matter. ESM top-level evaluation itself uses asynchronous machinery, so nextTick ordering can differ from a CommonJS top-level example. Recursive nextTick or microtask scheduling can starve I/O.

```js
console.log('sync A');
queueMicrotask(()=>console.log('microtask B'));
Promise.resolve().then(()=>console.log('promise C'));
console.log('sync D');
```

Expected for this isolated example: sync A, sync D, microtask B, promise C. The synchronous stack runs to completion, then the two microtasks execute in enqueue order. For real performance, monitor event-loop delay, heap usage, CPU and downstream saturation; don't use the event loop as an unbounded job queue.

#### Additional hands-on exercise

Predict the output of synchronous logs around queueMicrotask and a resolved promise. Then compare a busy loop with a nonblocking timer. See the runtime lab.

**My notes:**

## Build a REST API

### Lesson 069

**Wild Horizons: define the wildlife API contract**

_Original syllabus: Wild Horizons Intro._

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

#### In depth: mechanics and design trade-offs

Define resource shape, stable identifier, list filters and ordering before writing handlers. A destination record could contain id, name, continent and habitat. A collection filter is not the same as a resource identity. If the filter matches nothing return 200 with an empty array; missing identity returns 404. Keep the transport shape independent of internal storage.

#### Additional hands-on exercise

Write three fixtures and specify expected results for list, single ID, no matches and invalid query.

**My notes:**

### Lesson 070

**Package metadata, npm scripts, dependencies and lockfiles**

_Original syllabus: The package.json file._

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

#### In depth: mechanics and design trade-offs

package.json is metadata and a contract with the package manager. dependencies are runtime requirements; devDependencies are build/test tooling. A version range is not a resolved dependency; commit package-lock.json and use npm ci for reproducibility. npm scripts resolve local binaries on PATH. Avoid blindly running dependency lifecycle scripts from untrusted packages. Specify engines and module format; document the supported runtime.

#### Additional hands-on exercise

Create a package with start, dev and test scripts; explain why a clean CI install should use npm ci.

**My notes:**

### Lesson 071

**The built-in HTTP module and server lifecycle**

_Original syllabus: Aside: The HTTP module._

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

#### In depth: mechanics and design trade-offs

createServer returns a server; listen binds a socket asynchronously. Listen errors include EADDRINUSE. Bind loopback for local practice; containers generally listen on 0.0.0.0 intentionally. HTTP requests/responses are streams. Configure header/request timeouts and handle connection errors without exposing stack traces. Close server during graceful shutdown.

#### Additional hands-on exercise

Start on port 0 and inspect the allocated port. Start two servers on the same fixed port to observe EADDRINUSE in a local lab.

**My notes:**

### Lesson 072

**Implement a minimal HTTP server from scratch**

_Original syllabus: Recreate the server._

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

#### In depth: mechanics and design trade-offs

A request handler is invoked for each request, not at server startup. Separate createApp/createServer from listen so tests can start ephemeral ports. Always complete a response exactly once. Listen asynchronously and surface startup failures. Return a health response with a clear media type.

#### Additional hands-on exercise

Use curl -i to inspect status, Content-Type and body. Test two requests against the same server.

**My notes:**

### Lesson 073

**Recap: separate startup, request handler and application state**

_Original syllabus: Recap the current code._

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

#### In depth: mechanics and design trade-offs

Keep startup configuration at the composition root and request-specific state inside handlers. Importing a module should not start a server unexpectedly; export a factory and use an entrypoint. Avoid mutable global currentUser/currentRequest variables because overlapping requests may overwrite them.

#### Additional hands-on exercise

Refactor a single server.js into a handler module, startup module and fixture module. Import handler in a test without opening a socket.

**My notes:**

### Lesson 074

**HTTP request and response streams, headers and lifecycle**

_Original syllabus: Aside: The Request/Response Cycle._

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

#### In depth: mechanics and design trade-offs

IncomingMessage exposes method, url, headers and a readable body. ServerResponse provides status, headers and writable output. Once headers are sent, status/header changes are no longer possible. If an exception occurs after streaming begins, close the response rather than attempt a second response. Incoming and outgoing streams have separate completion and close behavior.

#### Additional hands-on exercise

Trace a request from first header to end. Describe what to do if a stream fails after a partial response.

**My notes:**

### Lesson 075

**Route requests by HTTP method and parsed pathname**

_Original syllabus: Routing and the req object._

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

#### In depth: mechanics and design trade-offs

A router matches method and normalized route pattern; parse URL with a fixed base, not a client-supplied Host. Query parameters are separate. A known path with unsupported method can return 405 plus Allow; unknown path returns 404. HEAD behavior should be explicit.

#### Additional hands-on exercise

Compare GET /items?limit=1, POST /items and GET /missing against a small route table.

**My notes:**

### Lesson 076

**JSON serialization and API representations**

_Original syllabus: Aside: JSON and APIs (new)._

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

#### In depth: mechanics and design trade-offs

JSON represents strings, numbers, booleans, null, arrays and objects; it does not preserve functions, prototypes, undefined properties, BigInt or Date types. JSON.stringify can fail on cycles and BigInt. Use explicit DTOs, not arbitrary database objects. Validate external JSON separately and keep monetary amounts in minor units.

#### Additional hands-on exercise

Serialize a record containing Date, undefined and bigint; handle bigint as a documented string.

**My notes:**

### Lesson 077

**Serve JSON collections and bounded responses**

_Original syllabus: Serve stringified JSON._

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

#### In depth: mechanics and design trade-offs

Serialization consumes CPU and memory; a large response can stall the event loop. Prefer explicit field projection, pagination and stable ordering. A list envelope {items,nextCursor} is easier to evolve than a raw array, but don't silently change an existing API contract.

#### Additional hands-on exercise

Add a default limit 20 and maximum 100. Test no matches, exactly one page and oversized limit.

**My notes:**

### Lesson 078

**HTTP Content-Type, Accept and character encoding**

_Original syllabus: Adding Content-Type._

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

#### In depth: mechanics and design trade-offs

Content-Type declares body representation and charset; Accept describes requested response representations. JSON normally uses UTF-8. Set media type before writing response bytes. Unsupported input media type can produce 415; unacceptable output representation can produce 406 when negotiation is implemented.

#### Additional hands-on exercise

Use curl -i and verify application/json. Distinguish 415 from 400 malformed JSON.

**My notes:**

### Lesson 079

**Handle unknown routes, unsupported methods and safe errors**

_Original syllabus: Route Not Found._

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

#### In depth: mechanics and design trade-offs

Design a consistent error DTO with a short code and safe message. Do not expose filesystem paths, raw SQL or stack traces. Log internal context separately with a correlation ID. Explicitly distinguish invalid request, not found, unsupported method and unexpected failure.

#### Additional hands-on exercise

Test /missing, POST to GET-only route, malformed ID and unexpected error; check status and public body.

**My notes:**

### Lesson 080

**Path parameters: parsing, validation and resource identity**

_Original syllabus: Add Path Parameters._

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

#### In depth: mechanics and design trade-offs

Path segments are strings. Validate anchored decimal syntax, positive safe integer range, then look up. Distinguish missing route pattern from invalid matched resource identifier. Percent-decoding can throw on malformed input; handle deliberately. Never use raw path segments as file paths or SQL syntax.

#### Additional hands-on exercise

Test 0, -1, 12abc, 9007199254740993 and a missing valid ID.

**My notes:**

### Lesson 081

**Modularization I: ESM imports, exports and data modules**

_Original syllabus: Modularise the Code 1._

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

#### In depth: mechanics and design trade-offs

ESM uses static import/export and file extensions in relative imports. CommonJS uses require/module.exports. Module evaluation and caching mean mutable exports may be shared across importers. Avoid cyclic dependencies and side effects at import time. Use named exports for testable domain functions.

#### Additional hands-on exercise

Extract data.js and verify two imports refer to the same module state; then avoid accidental shared mutation by returning copies.

**My notes:**

### Lesson 082

**Modularization II: routing, services, repositories and pure filters**

_Original syllabus: Modularise the Code 2._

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

#### In depth: mechanics and design trade-offs

Transport adapters convert HTTP to domain inputs; service owns use cases; repository owns persistence. Don't create layers only to mirror trivial operations, but keep validation and filtering independently testable. Inject dependencies to make tests deterministic.

#### Additional hands-on exercise

Extract filterAnimals(items, filters) and assert source array unchanged.

**My notes:**

### Lesson 083

**Query parameters, repeated values and URLSearchParams**

_Original syllabus: Aside: Query Parameters._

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

#### In depth: mechanics and design trade-offs

URLSearchParams decodes encoded values and supports repeated keys. get returns first match or null; getAll exposes repetitions; has distinguishes empty value from absence. Define an allowlist, scalar vs repeated semantics and limit validation. Query parameters may affect cache identity.

#### Additional hands-on exercise

Inspect ?q=a%26b&tag=x&tag=y and reject repeated scalar limit.

**My notes:**

### Lesson 084

**Extract and validate query parameters**

_Original syllabus: Get the Query Parameters._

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

#### In depth: mechanics and design trade-offs

Treat parsed query as input, not a domain object. Reject unknown keys if contract is strict. Convert decimal numeric text explicitly; Boolean('false') is true, so parse boolean literals. Missing optional filter and empty filter may have different meanings.

#### Additional hands-on exercise

Implement parseFilters that rejects unknown/repeated keys and returns typed values.

**My notes:**

### Lesson 085

**Filter collections, sort deterministically and paginate**

_Original syllabus: Filter by Query Parameters._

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

#### In depth: mechanics and design trade-offs

Apply owner/tenant constraints before optional filters. A pure in-memory filter is fine for small fixtures; DB-backed queries should use bound predicates and indexes. Sorting before slicing ensures stable pages; a cursor needs a unique tie-breaker.

#### Additional hands-on exercise

Filter forest, sort by id and limit 1. Test invalid limit and repeated habitat.

**My notes:**

### Lesson 086

**CORS, same-origin policy and preflight**

_Original syllabus: CORS._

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

#### In depth: mechanics and design trade-offs

Browsers enforce origin boundaries; origin combines scheme, host and port. Some requests require OPTIONS preflight. For credentials, return explicit allowed origin and appropriate headers; avoid wildcard credentials. Vary: Origin prevents mixing cached variants. CORS does not authorize callers and does not constrain curl.

#### Additional hands-on exercise

Use two local origins and compare preflight response. Verify denied origin still cannot bypass server authorization.

**My notes:**

### Lesson 087

**REST API checkpoint: contract and integration testing**

_Original syllabus: Wrapping Things Up._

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

#### In depth: mechanics and design trade-offs

Test route behavior using node:test and fetch against port 0, and pure filter functions separately. Cover success, not found, malformed inputs, repeated parameters, unsupported methods, media type and shutdown. Fixtures must reset between tests.

#### Additional hands-on exercise

Build the wildlife lab and test all status branches; see projects and executable labs.

**My notes:**

## Routes & Paths

### Lesson 088

**Static frontend plus API: architecture and public assets**

_Original syllabus: Intro._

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

#### In depth: mechanics and design trade-offs

A same-origin app can serve HTML, CSS and JS under a public root while exposing JSON under /api. Static assets and API requests have different cache and authorization needs. Use allowlisted paths in the small raw server and avoid exposing source or configuration.

#### Additional hands-on exercise

Draw browser HTML→JS→fetch→API→response and identify each Content-Type.

**My notes:**

### Lesson 089

**Set up a Node.js full-stack project workspace**

_Original syllabus: Setting up the project._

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

#### In depth: mechanics and design trade-offs

Separate server source, public assets, test fixtures and private storage. Put configuration in environment or explicit CLI arguments, not committed secrets. Use a package script for startup and tests. Ensure module-relative paths work from arbitrary working directories.

#### Additional hands-on exercise

Create public/index.html and public/app.js; start from parent cwd and verify assets still resolve.

**My notes:**

### Lesson 090

**Response status and headers with writeHead and setHeader**

_Original syllabus: A Diversion into writeHead()._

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

#### In depth: mechanics and design trade-offs

setHeader accumulates response headers; writeHead sets status and sends/commits headers. Do not call both with contradictory values. res.end completes output; streaming writes can start implicit headers. Set cache and MIME policy before body.

#### Additional hands-on exercise

Write a 201 response with Location and JSON; observe headers with curl -i.

**My notes:**

### Lesson 091

**Routing static assets and API paths**

_Original syllabus: Routing and Paths._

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

#### In depth: mechanics and design trade-offs

Route by method plus pathname; API namespace should never fall through to HTML fallback. A small fixed asset map avoids many traversal issues. For larger applications use a vetted static middleware, explicit public root and appropriate caching.

#### Additional hands-on exercise

Verify /api/unknown returns JSON 404 rather than index.html.

**My notes:**

### Lesson 092

**node:path: platform-aware paths and path operations**

_Original syllabus: Aside: Path Module._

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

#### In depth: mechanics and design trade-offs

path.join combines and normalizes; resolve creates absolute paths from cwd; relative computes path differences; basename/extname split names. Use path.win32/path.posix for foreign path conventions. Normalization is not authorization; symlinks may escape lexical containment.

#### Additional hands-on exercise

Compare path.join('public','../secret') and path.resolve; explain why neither alone makes it safe.

**My notes:**

### Lesson 093

**Resolve requested resources safely and consistently**

_Original syllabus: Get Path to Resource._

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

#### In depth: mechanics and design trade-offs

For fixed assets use a URL-to-file map. For dynamic paths, validate decoded segments, resolve against a known root, check relative containment and symlink policy; lexical checks alone do not stop filesystem races. Don't expose arbitrary directory listings.

#### Additional hands-on exercise

Try a harmless ../outside.txt request in your local lab; assert the response is denied or not found.

**My notes:**

### Lesson 094

**node:fs and fs/promises: file reads, writes and errors**

_Original syllabus: Aside: FS Module._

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

#### In depth: mechanics and design trade-offs

Synchronous filesystem calls block the event loop; asynchronous reads still allocate the entire result. Use readFile for bounded small files, streams for large files. Handle ENOENT/EACCES explicitly; avoid access-then-read races. Use temporary files plus rename for replacement where applicable, not as a transaction substitute.

#### Additional hands-on exercise

Read a fixture and handle missing file; compare output Buffer vs UTF-8 string.

**My notes:**

### Lesson 095

**Serve HTML with correct MIME type and file errors**

_Original syllabus: Serve index.html._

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

#### In depth: mechanics and design trade-offs

Read a fixed index.html via module-relative URL or stream it. Send text/html; add nosniff where appropriate. A missing required deployment asset is a configuration error; map public unknown paths to 404. No request should read a secret file.

#### Additional hands-on exercise

Remove a disposable copy of index.html and test safe failure; restore fixture.

**My notes:**

### Lesson 096

**Node globals: process, Buffer, globalThis and module locations**

_Original syllabus: global vars in node._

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

#### In depth: mechanics and design trade-offs

Node has globals such as process, Buffer, timers, URL and fetch; browser DOM APIs are absent. ESM provides import.meta.url; CommonJS has __dirname, __filename, require, module. These are module-scoped conveniences, not universal globals. cwd is where the process was started.

#### Additional hands-on exercise

Run from two directories and compare process.cwd() with import.meta.url.

**My notes:**

### Lesson 097

**Serve multiple assets with MIME mappings and caching**

_Original syllabus: Aside: Serve Multiple Assets._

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

#### In depth: mechanics and design trade-offs

Map each approved URL to a file and correct content type. Cache versioned immutable assets longer than HTML; avoid caching private API responses in shared caches. Add X-Content-Type-Options: nosniff as defense in depth. Use streams for large assets and handle errors.

#### Additional hands-on exercise

Map /style.css and /app.js; request an unmapped extension and verify 404.

**My notes:**

### Lesson 098

**Connect the frontend to the Node server**

_Original syllabus: serve the frontend._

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

#### In depth: mechanics and design trade-offs

Use fetch with response.ok, explicit loading/empty/error states and safe DOM text sinks. Same-origin requests simplify CORS. When search input changes rapidly, abort stale calls and guard against out-of-order results.

#### Additional hands-on exercise

Render data from /api/items safely and show empty and failure states separately.

**My notes:**

### Lesson 099

**Read and parse JSON fixture data from disk**

_Original syllabus: Getting the JSON Data._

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

#### In depth: mechanics and design trade-offs

Reading fixture JSON requires error handling and runtime shape validation. JSON files are useful for seeds and offline CLI tools but concurrent writes are not ACID. Use readFile with utf8 for bounded data; don't repeatedly parse huge files per request.

#### Additional hands-on exercise

Handle malformed JSON and nonexistent fixture without silently treating either as an empty collection.

**My notes:**

### Lesson 100

**Wire data access into the HTTP API**

_Original syllabus: Wire up the API._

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

#### In depth: mechanics and design trade-offs

Inject a data access function into the route handler so tests can use deterministic fixtures. Distinguish storage errors from empty results. Return documented envelope and status; paginate rather than return arbitrary dataset size.

#### Additional hands-on exercise

Simulate repository failure and ensure 500/503 rather than 200 with [].

**My notes:**

### Lesson 101

**POST requests, creation semantics and idempotency**

_Original syllabus: Explainer: Adding POST._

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

#### In depth: mechanics and design trade-offs

POST usually creates subordinate resources or invokes actions; retries can duplicate side effects. Return 201 and Location on creation. Use an idempotency key scoped to caller and request fingerprint for operations requiring safe retry; store outcome atomically with write.

#### Additional hands-on exercise

Design retry behavior if client times out after a successful insert.

**My notes:**

### Lesson 102

**Read incoming request bodies as bounded streams**

_Original syllabus: Incoming Body Parse._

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

#### In depth: mechanics and design trade-offs

IncomingMessage is a readable byte stream. Chunk boundaries do not correspond to JSON tokens or characters. Enforce byte limit while reading, not just Content-Length which can be missing or dishonest. Handle abort/timeout and avoid collecting unbounded data.

#### Additional hands-on exercise

Send small valid JSON and a body exceeding configured limit; verify 413 and cleanup.

**My notes:**

### Lesson 103

**Parse JSON bodies and distinguish transport from validation errors**

_Original syllabus: parseJSONBody._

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

#### In depth: mechanics and design trade-offs

Check Content-Type, read bounded bytes, decode once, parse JSON and validate expected object shape. Reject arrays, null or unknown fields if contract requires object. Map unsupported media type to 415, parse failure to 400, oversized body to 413.

#### Additional hands-on exercise

Test malformed JSON, JSON null, valid object and text/plain.

**My notes:**

### Lesson 104

**POST handling I: validate payload and enforce domain rules**

_Original syllabus: Handling POST Part 1._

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

#### In depth: mechanics and design trade-offs

Only persist explicit allowed fields. Avoid mass assignment from request body. Generate IDs server-side; validate type, required fields, length, range and business rules separately. A syntactically valid payload may still conflict with current state.

#### Additional hands-on exercise

Reject an unexpected id or ownerId even if other fields are valid.

**My notes:**

### Lesson 105

**POST handling II: persist, respond and handle concurrency**

_Original syllabus: Handling POST part 2._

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

#### In depth: mechanics and design trade-offs

Persist successful change before returning 201 or publishing event. In-memory arrays are local and reset on restart; a database transaction is required for durable multi-step invariants. Use affected row counts, unique constraints and explicit conflict responses.

#### Additional hands-on exercise

Simulate failed persistence and assert no created event is emitted.

**My notes:**

### Lesson 106

**Input validation, normalization and context-specific encoding**

_Original syllabus: Aside: Sanitization._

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

#### In depth: mechanics and design trade-offs

Validation decides acceptance, normalization canonicalizes permitted data, and output encoding protects specific contexts. Avoid blanket removal of punctuation or relying on input sanitization for SQL/XSS. Parameterize SQL and render text safely; reject excessive length or unexpected shape.

#### Additional hands-on exercise

Preserve a name containing apostrophe; display literal markup safely without interpreting it.

**My notes:**

### Lesson 107

**Implement reusable input validation and sanitization**

_Original syllabus: sanitizeInput._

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

#### In depth: mechanics and design trade-offs

Prefer explicit parsers with predictable errors; trim where domain permits, enforce byte/character policy and select known properties. Avoid coercing unknown objects into strings. Test whitespace-only, multibyte input, unknown keys and valid text.

#### Additional hands-on exercise

Write validateProduct and table-driven tests for 6 boundary cases.

**My notes:**

### Lesson 108

**node:events: EventEmitter and listener lifecycle**

_Original syllabus: Aside: EventEmitter._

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

#### In depth: mechanics and design trade-offs

EventEmitter invokes registered listeners synchronously in registration order. once removes listener after first call; off removes a specific callback. Unhandled error events can throw. Do not rely on EventEmitter for durable delivery across restarts or replicas. Watch listener lifecycle to avoid leaks.

#### Additional hands-on exercise

Register on and once listeners, emit twice and assert counts 2 and 1.

**My notes:**

### Lesson 109

**Publish application events after successful state changes**

_Original syllabus: Add an Event Emitter._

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

#### In depth: mechanics and design trade-offs

Events decouple in-process components, but subscriber failures can affect the publisher. Emit after successful mutation; for database and messaging atomicity, use transactional outbox and idempotent consumers. Document delivery guarantees and avoid logging sensitive payloads.

#### Additional hands-on exercise

Make a storage function throw; confirm no created event is emitted.

**My notes:**

### Lesson 110

**Server-sent events: framing, reconnection and streaming behavior**

_Original syllabus: Aside: Server-Sent Events._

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

#### In depth: mechanics and design trade-offs

SSE uses text/event-stream and UTF-8 messages separated by blank lines; event, data, id and retry fields define framing. It is one-way server-to-client; EventSource reconnects automatically. Heartbeats help detect dead connections. A durable replay log is required if missed events matter.

#### Additional hands-on exercise

Write a product event and observe with curl -N; distinguish SSE from WebSocket.

**My notes:**

### Lesson 111

**Build and test a live SSE event stream**

_Original syllabus: Server-Sent Events Challenge._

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

#### In depth: mechanics and design trade-offs

Long-lived responses require maximum clients, heartbeat timer cleanup, backpressure policy and graceful shutdown. res.write(false) means downstream buffer filled; wait for drain or disconnect according to policy. Keep shared events consistent with successful writes. Avoid unbounded event history.

#### Additional hands-on exercise

Open two clients, create event, disconnect one, verify cleanup and shutdown behavior.

**My notes:**

### Lesson 112

**Development server reload: node --watch and Nodemon**

_Original syllabus: Intro to Nodemon._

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

#### In depth: mechanics and design trade-offs

Modern Node supports watch mode; Nodemon provides configurable file watching. Use them only in development. Production supervises immutable processes, reports health and handles signals. Avoid writing generated data into watched source directories to prevent restart loops.

#### Additional hands-on exercise

Compare node --watch server.js with npm run dev. Edit fixture and observe restart/reset.

**My notes:**

### Lesson 113

**Node.js checkpoint: architecture, security and reliability**

_Original syllabus: outro._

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

#### In depth: mechanics and design trade-offs

Review process model, module format, streams, parsing, validation, error contracts, testing and shutdown. Choose a framework only after understanding what it abstracts. Additional Node core and general-purpose programming sections below cover system APIs beyond HTTP.

#### Additional hands-on exercise

Explain why event loop, database, worker pool, queue and cache protect different resources.

**My notes:**

## Section A — Node.js core modules

These 17 supplemental lessons introduce the built-in standard library. No npm dependency is needed. Examples use ESM and Node 22 or 24; use a supported LTS patch release. Run snippets in separate .mjs files unless marked as multi-file. The [runnable lab](../labs/nodejs/README.md) groups the longer implementations and tests. The API reference is [Node.js 22 documentation](https://nodejs.org/docs/latest-v22.x/api/).

### CORE-01

**Module systems: CommonJS, ESM, resolution and exports**

A module has its own scope, a resolved identity and an evaluation lifecycle. ESM uses static import/export, live bindings and supports top-level await. CommonJS uses require and module.exports; it resolves and evaluates synchronously under normal CommonJS loading. Use .mjs/.cjs to make format explicit or package.json type for .js. A bare specifier resolves a package, ./ resolves relative to the importing file, and node: selects a built-in. Package exports can define public entry points; internal files need not be public. Avoid relying on cross-format edge behavior, which depends on runtime version.

#### Worked example

```js
// math.mjs
export const add = (a,b) => a+b;
// main.mjs (separate file)
// import { add } from './math.mjs';
// console.log(add(2,3)); // 5
// legacy.cjs (separate file)
// module.exports = { add: (a,b) => a+b };
```

#### Explore the built-in module registry

```js
import {builtinModules,isBuiltin,createRequire} from 'node:module';
console.log(isBuiltin('node:fs')); // true
console.log(builtinModules.filter(name=>name.startsWith('fs')));
const require=createRequire(import.meta.url);
const legacy=require('./legacy.cjs'); // use the lab's examples/legacy.cjs beside this script
console.log(legacy.multiply(2,3)); // 6
```

Use createRequire only where interoperability is genuinely needed. For most ESM applications ordinary import is simpler. Package exports, file extension and module format determine how local and published modules are resolved. See [node:module](https://nodejs.org/docs/latest-v22.x/api/module.html).

#### Practice problem

Split a utility into ESM and CommonJS variants. Import both from a .mjs entrypoint, using the default import for the CJS object. Verify add(2,3) equals 5. Explain module caching and side effects.

<details>
<summary>Solution / expected behavior</summary>

A shared mutable exported object is not automatically isolated per importer; return fresh objects or freeze immutable config. Use one module system per package where practical.

</details>

**Reference:** [CommonJS](https://nodejs.org/docs/latest-v22.x/api/modules.html) · [ESM](https://nodejs.org/docs/latest-v22.x/api/esm.html) · [Packages](https://nodejs.org/docs/latest-v22.x/api/packages.html)

**My notes:**

### CORE-02

**node:fs and node:fs/promises — filesystem operations**

Use readFile/writeFile for small bounded files, readdir with withFileTypes for traversal, mkdir with recursive for idempotent setup, stat for metadata, and streams for large files. readFile returns Buffer unless encoding is set. Filesystem calls fail for permissions, missing paths and races; catch specific error codes when recovery is intended. Async FS avoids synchronous event loop blocking but consumes thread-pool capacity and memory. Don't pre-check access before opening. Handle cleanup in finally.

#### Worked example

```js
import {mkdtemp,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'node-course-'));
try {
  await writeFile(join(dir,'note.txt'),'hello\n','utf8');
  console.log(await readFile(join(dir,'note.txt'),'utf8'));
  console.log(await readdir(dir)); // ['note.txt']
} finally { await rm(dir,{recursive:true,force:true}); }
```

#### Practice problem

Create a temporary directory, write two JSON records, list file names and sizes, then safely handle a missing file. Add a test using a temporary directory.

<details>
<summary>Solution / expected behavior</summary>

Handle ENOENT only when the contract permits absence; propagate other errors. Test cleanup after both success and failure.

</details>

**Reference:** [fs](https://nodejs.org/docs/latest-v22.x/api/fs.html)

**My notes:**

### CORE-03

**node:path and node:url — portable paths and URLs**

Filesystem paths and URLs are different domains. join combines segments and normalizes; resolve builds an absolute path; relative describes movement between paths. URL resolves references, percent-encodes values and offers searchParams. fileURLToPath converts file URLs to OS paths. For module-relative assets use new URL('./fixture.json', import.meta.url). Lexical containment does not prove filesystem containment against symlinks or concurrent path replacement.

#### Worked example

```js
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const file=fileURLToPath(new URL('./fixture.json',import.meta.url));
console.log(path.basename(file)); // fixture.json
const u=new URL('/items','https://example.test');
u.searchParams.set('q','a & b');
console.log(u.searchParams.get('q')); // a & b
```

#### Practice problem

Compare path.posix and path.win32 parsing for C:\\work\\data.json. Construct a URL with a literal & query value.

<details>
<summary>Solution / expected behavior</summary>

Use path.win32.basename for a Windows path even on Linux; URLSearchParams preserves the query value without treating & as a delimiter.

</details>

**Reference:** [path](https://nodejs.org/docs/latest-v22.x/api/path.html) · [url](https://nodejs.org/docs/latest-v22.x/api/url.html)

**My notes:**

### CORE-04

**node:os and node:process — runtime environment**

process is the current process interface: argv, env, cwd, pid, exitCode, stdout/stderr and signals. Environment variables are strings or undefined. os provides platform, architecture, tmpdir and CPU information. os.availableParallelism gives a better CPU parallelism estimate than blindly sizing by logical CPUs, but container limits and workload still matter. Don't print all environment values; they may contain credentials.

#### Worked example

```js
import os from 'node:os';
import process from 'node:process';
console.log({platform:os.platform(),cwd:process.cwd(),
  node:process.version,parallelism:os.availableParallelism()});
const port=Number(process.env.PORT??3000);
if(!Number.isInteger(port)||port<1||port>65535)
  throw Error('Invalid PORT');
```

#### Practice problem

Write a diagnostics command that prints Node version, platform, uptime and selected non-secret config. Invalid PORT exits nonzero.

<details>
<summary>Solution / expected behavior</summary>

Use process.exitCode rather than forcing process.exit before stdout flushes; output only allowlisted environment fields.

</details>

**Reference:** [os](https://nodejs.org/docs/latest-v22.x/api/os.html) · [process](https://nodejs.org/docs/latest-v22.x/api/process.html)

**My notes:**

### CORE-05

**node:buffer — binary data, encodings and byte limits**

Buffer is a Uint8Array subclass used for raw bytes. JavaScript strings use UTF-16 code units; Buffer.byteLength(text,'utf8') measures encoded bytes. Buffer.from copies strings to bytes; toString decodes. Buffer.alloc initializes memory; avoid allocUnsafe unless every byte is overwritten before reading. Base64 and hex encode bytes; neither encrypts or authenticates them. Chunk boundaries can split UTF-8 sequences; use StringDecoder or decode after concatenation for bounded input.

#### Worked example

```js
import {Buffer} from 'node:buffer';
const text='A🌷';
const bytes=Buffer.from(text,'utf8');
console.log(text.length,bytes.length); // 3 5
console.log(bytes.toString('base64'));
console.log(Buffer.from(bytes.toString('base64'),'base64').toString()); // A🌷
```

#### Practice problem

Enforce a 4-byte UTF-8 input limit and test 'abc', '🌷' and 'A🌷'.

<details>
<summary>Solution / expected behavior</summary>

abc and 🌷 fit; A🌷 is 5 bytes and fails. Never enforce a byte limit with string.length alone.

</details>

**Reference:** [buffer](https://nodejs.org/docs/latest-v22.x/api/buffer.html) · [string_decoder](https://nodejs.org/docs/latest-v22.x/api/string_decoder.html)

**My notes:**

### CORE-06

**node:events — event-driven components**

EventEmitter is synchronous unless listener schedules asynchronous work. A listener's return value isn't a general request/response channel. once and off manage subscriptions; an unhandled error event can throw. Events are useful for local progress or notifications, not durable messages. Async listeners can reject independently; catch failures explicitly and decide failure isolation. Prefer explicit function calls when there is one known consumer and no decoupling benefit.

#### Worked example

```js
import {EventEmitter} from 'node:events';
const bus=new EventEmitter();
let all=0,first=0;
bus.on('job',()=>all++);
bus.once('job',()=>first++);
bus.emit('job');bus.emit('job');
console.log(all,first); // 2 1
```

#### Practice problem

Attach a named handler, emit twice, remove it, emit again and assert only two calls. Add a handled error listener.

<details>
<summary>Solution / expected behavior</summary>

Remove the same function reference with off. Listener-count growth in a long-lived service can indicate leaked subscriptions.

</details>

**Reference:** [events](https://nodejs.org/docs/latest-v22.x/api/events.html)

**My notes:**

### CORE-07

**node:stream — readable, writable, duplex and transform**

Streams process chunks incrementally. Readable produces data; Writable consumes; Duplex supports both; Transform changes data passing through. A write returning false signals that the producer should stop until drain. pipeline handles backpressure and error propagation across a chain, and destroys streams on failure where appropriate. highWaterMark is a buffering threshold, not an absolute memory ceiling. Object mode counts objects rather than bytes.

#### Worked example

```js
import {Readable,Transform,Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
let result='';
await pipeline(
  Readable.from(['hello',' ','world']),
  new Transform({transform(chunk,_enc,cb){cb(null,chunk.toString().toUpperCase());}}),
  new Writable({write(chunk,_enc,cb){result+=chunk.toString();cb();}})
);
console.log(result); // HELLO WORLD
```

#### Practice problem

Build a file copy and gzip pipeline that never loads the entire file. Inject a transform error and assert pipeline rejects.

<details>
<summary>Solution / expected behavior</summary>

Use createReadStream → createGzip → createWriteStream with await pipeline. Avoid manually combining data events and unchecked write calls.

</details>

**Reference:** [stream](https://nodejs.org/docs/latest-v22.x/api/stream.html)

**My notes:**

### CORE-08

**node:zlib — gzip, compression and resource trade-offs**

Compression saves transfer/storage at the expense of CPU. zlib exposes gzip, deflate and Brotli APIs; choose streaming interfaces for large inputs. Compressed bytes must be decoded with the matching format. Never decompress untrusted input without bounding expanded size and time. HTTP Content-Encoding describes compression, whereas Content-Type describes the representation.

#### Worked example

```js
import {gzip,gunzip} from 'node:zlib';
import {promisify} from 'node:util';
const source=Buffer.from('hello '.repeat(100));
const zipped=await promisify(gzip)(source);
const restored=await promisify(gunzip)(zipped);
console.log(restored.equals(source)); // true
```

#### Practice problem

Compress a local text fixture and decompress it to a different file. Compare hashes rather than trusting filename suffix.

<details>
<summary>Solution / expected behavior</summary>

For large files use streaming pipeline. Test corrupt compressed bytes and report failure; don't overwrite original data on failed decompression.

</details>

**Reference:** [zlib](https://nodejs.org/docs/latest-v22.x/api/zlib.html)

**My notes:**

### CORE-09

**node:crypto — hashing, randomness and integrity**

A hash fingerprints bytes; HMAC authenticates bytes using a shared secret; encryption protects confidentiality and should use authenticated schemes through vetted protocols. randomBytes and randomUUID provide cryptographically strong randomness. Password storage needs a dedicated slow salted KDF (e.g. Argon2id or scrypt), not plain SHA-256. timingSafeEqual requires equal-length inputs and does not make surrounding code constant-time.

#### Worked example

```js
import {createHash,randomUUID,createHmac,timingSafeEqual} from 'node:crypto';
const content=Buffer.from('hello');
console.log(createHash('sha256').update(content).digest('hex'));
const secret=Buffer.from('local-demonstration-only');
const mac=createHmac('sha256',secret).update(content).digest();
console.log(timingSafeEqual(mac,createHmac('sha256',secret).update(content).digest()));
console.log(randomUUID());
```

#### Practice problem

Hash a fixture, change one byte, hash again. Compare the results and explain why a hash without a trusted reference is not authenticity.

<details>
<summary>Solution / expected behavior</summary>

A modified file has a different digest with overwhelming probability. A trusted signed digest or HMAC is needed to authenticate it.

</details>

**Reference:** [crypto](https://nodejs.org/docs/latest-v22.x/api/crypto.html)

**My notes:**

### CORE-10

**node:util and node:assert — argument parsing, helpers and invariants**

util.parseArgs provides explicit CLI option definitions, strict parsing and positional control. promisify adapts compatible error-first callbacks; prefer native promise APIs when available. assert/strict is appropriate for developer invariants and tests, not user-facing input validation. util.inspect is for diagnostic presentation, not stable machine serialization.

#### Worked example

```js
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
const {values}=parseArgs({args:['--limit','3'],options:{limit:{type:'string'}},strict:true});
const limit=Number(values.limit);
assert.equal(limit,3);
console.log(limit);
```

#### Practice problem

Add --json boolean and --limit string options. Reject unknown options and validate limit as 1–100.

<details>
<summary>Solution / expected behavior</summary>

parseArgs validates option syntax/type, not numeric range. An assertion is not a substitute for returning a useful user-facing error.

</details>

**Reference:** [util](https://nodejs.org/docs/latest-v22.x/api/util.html) · [assert](https://nodejs.org/docs/latest-v22.x/api/assert.html)

**My notes:**

### CORE-11

**node:timers/promises and AbortController — deadlines and cancellation**

Timer delays are minimum scheduling thresholds, not precise execution times. Use promises timers for awaitable delay and AbortSignal for cooperative cancellation. Timeouts must propagate into operations that support abort; Promise.race by itself does not stop the losing operation. Clear recurring timers and remove listeners on shutdown. For retries, cap attempts and total deadline; retry only transient failures of safe operations.

#### Worked example

```js
import {setTimeout as delay} from 'node:timers/promises';
const controller=new AbortController();
const pending=delay(1000,'done',{signal:controller.signal});
controller.abort();
try{await pending;}catch(e){console.log(e.name);} // AbortError
```

#### Practice problem

Implement abortable retry for a mock task failing twice and succeeding on third. Add maximum attempts and deadline.

<details>
<summary>Solution / expected behavior</summary>

Stop retries on abort, avoid retrying validation/auth errors, use injected delays for deterministic tests.

</details>

**Reference:** [timers](https://nodejs.org/docs/latest-v22.x/api/timers.html)

**My notes:**

### CORE-12

**node:http, node:https, node:net and node:dns — network foundations**

http supplies HTTP server/client primitives; https uses TLS; net supplies TCP sockets and servers; dns.lookup uses OS resolution while dns.resolve functions query DNS records. For most HTTP client calls use fetch with deadlines, status checking and bounded response handling. Raw TCP needs application framing and backpressure. Do not send probes to arbitrary hosts; practice with local listeners. TLS trust must not be disabled to work around certificates.

#### Worked example

```js
import {createServer} from 'node:net';
import {once} from 'node:events';
const server=createServer(socket=>socket.end('hello\n'));
server.listen(0,'127.0.0.1');
await once(server,'listening');
console.log(server.address().port); // ephemeral port
server.close();
```

#### Practice problem

Implement a local TCP client that reads until EOF and checks hello. Contrast with HTTP status/header framing.

<details>
<summary>Solution / expected behavior</summary>

A TCP stream has no built-in message boundaries; newline or length prefix must be defined by protocol.

</details>

**Reference:** [http](https://nodejs.org/docs/latest-v22.x/api/http.html) · [https](https://nodejs.org/docs/latest-v22.x/api/https.html) · [net](https://nodejs.org/docs/latest-v22.x/api/net.html) · [dns](https://nodejs.org/docs/latest-v22.x/api/dns.html)

**My notes:**

### CORE-13

**node:readline — interactive and line-oriented I/O**

readline supports an async iterator over lines from readable input and terminal prompts through readline/promises. Use crlfDelay: Infinity for text logs with CRLF. Close interactive interface in finally. For machine-readable CLI use stdout for result and stderr for prompts/errors; noninteractive pipelines should not hang waiting for terminal input. A single exceptionally long line can still allocate substantial memory; bound input in production.

#### Worked example

```js
import {createInterface} from 'node:readline';
import {Readable} from 'node:stream';
const lines=createInterface({input:Readable.from(['a\nb\n']),crlfDelay:Infinity});
let count=0;
for await(const line of lines){console.log(line);count++;}
console.log(count); // 2
```

#### Practice problem

Count INFO and ERROR lines from a local file with readline. Test empty file and CRLF.

<details>
<summary>Solution / expected behavior</summary>

Avoid reading the whole file into memory; keep only counts and a bounded set of reasons.

</details>

**Reference:** [readline](https://nodejs.org/docs/latest-v22.x/api/readline.html)

**My notes:**

### CORE-14

**node:child_process — subprocess automation**

spawn streams stdout/stderr and receives exit/close events; execFile buffers output and runs an executable without a shell by default; exec uses shell interpretation and is unsafe for untrusted shell command construction. Use a fixed executable and separate arguments; validate even arguments because options can change behavior. Set deadlines, output limits and cleanup. Child process has separate memory; IPC with fork is optional for Node children.

#### Worked example

```js
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
const {stdout}=await run(process.execPath,['-e','console.log(2+3)'],{timeout:2000,maxBuffer:16384});
console.log(stdout.trim()); // 5
```

#### Practice problem

Run a fixed child script that returns nonzero; distinguish exit failure from spawn failure. Never execute arbitrary user-supplied commands.

<details>
<summary>Solution / expected behavior</summary>

Catch rejected execFile, inspect safe error.code and stderr when relevant; avoid leaking secrets and set resource bounds.

</details>

**Reference:** [child_process](https://nodejs.org/docs/latest-v22.x/api/child_process.html)

**My notes:**

### CORE-15

**node:worker_threads and cluster — parallel execution**

Worker threads execute JavaScript in separate V8 isolates and can transfer ArrayBuffers or share SharedArrayBuffer deliberately. Use them for CPU-bound jobs; startup/serialization overhead means a bounded reusable pool is better than a worker per request. Child processes isolate memory; cluster can run server processes, but modern deployments often scale separate container replicas instead. Ordinary asynchronous I/O normally does not need workers.

#### Worked example

```js
// worker.mjs
import {parentPort,workerData} from 'node:worker_threads';
let sum=0;
for(let i=0;i<=workerData;i++)sum+=i;
parentPort.postMessage(sum);
// In a separate main.mjs, create a Worker using new URL('./worker.mjs',import.meta.url),
// pass workerData:1000 and handle message, error and exit.
```

#### Practice problem

Run a bounded CPU job in a worker and compare event-loop responsiveness with a synchronous loop. Handle failure/exit and terminate after deadline.

<details>
<summary>Solution / expected behavior</summary>

Expect result 500500 for n=1000; validate n before spawning. CPU parallelism doesn't make a database query faster automatically.

</details>

**Reference:** [worker_threads](https://nodejs.org/docs/latest-v22.x/api/worker_threads.html) · [cluster](https://nodejs.org/docs/latest-v22.x/api/cluster.html)

**My notes:**

### CORE-16

**node:perf_hooks and node:async_hooks — observability context**

performance.now measures monotonic elapsed time; monitorEventLoopDelay measures scheduling delay (histogram values in nanoseconds); eventLoopUtilization estimates time spent active. AsyncLocalStorage carries request context across supported asynchronous chains without a global current request variable. It does not replace explicit security context/authorization. Measure percentiles and avoid high-cardinality metric labels.

#### Worked example

```js
import {performance} from 'node:perf_hooks';
import {AsyncLocalStorage} from 'node:async_hooks';
const context=new AsyncLocalStorage();
await context.run({requestId:'demo-1'},async()=>{
  const start=performance.now();
  await Promise.resolve();
  console.log(context.getStore().requestId,performance.now()-start);
});
```

#### Practice problem

Run two overlapping async chains with distinct IDs and assert each sees its own context. Compare duration with a wall-clock timestamp.

<details>
<summary>Solution / expected behavior</summary>

AsyncLocalStorage isolates the stores for these chains; use performance.now for duration and Date for timestamp.

</details>

**Reference:** [perf_hooks](https://nodejs.org/docs/latest-v22.x/api/perf_hooks.html) · [async_hooks](https://nodejs.org/docs/latest-v22.x/api/async_hooks.html)

**My notes:**

### CORE-17

**node:test — automated tests and test isolation**

Node includes a test runner and strict assertions, so basic unit/integration tests need no npm packages. Separate pure functions from side effects; inject clocks, fixtures and dependencies. Use ephemeral ports for HTTP tests and temporary directories for file tests. Use t.after or finally for cleanup. Test failure semantics, boundaries and nondeterministic ordering rather than only happy paths.

#### Worked example

```js
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('integer quantity',()=>{
  assert.equal(Number.isInteger(2),true);
  assert.equal(Number.isInteger(2.5),false);
});
```

#### Practice problem

Save as quantity.test.mjs and run node --test. Add a rejection test with assert.rejects and cleanup hook for temp files.

<details>
<summary>Solution / expected behavior</summary>

A failing assertion makes the test command exit nonzero. Tests should not depend on fixed ports, personal files or internet access.

</details>

**Reference:** [test](https://nodejs.org/docs/latest-v22.x/api/test.html) · [assert](https://nodejs.org/docs/latest-v22.x/api/assert.html)

**My notes:**

### Standard library map: modules to explore next

The 17 lessons cover the most frequently used Node APIs. Use this index for more specialized work; it is not an exhaustive list of every API or a claim that all are stable on every Node release. Check the documentation for your installed version.

| Built-in API | Use case and important considerations |
| --- | --- |
| [node:module](https://nodejs.org/docs/latest-v22.x/api/module.html) | Module metadata, built-in detection and interoperability; prefer ordinary import unless you need loader functionality. |
| [node:string_decoder](https://nodejs.org/docs/latest-v22.x/api/string_decoder.html) | Decode split multibyte chunks without corrupting UTF-8; used in the lab log parser. |
| [node:console](https://nodejs.org/docs/latest-v22.x/api/console.html), [node:tty](https://nodejs.org/docs/latest-v22.x/api/tty.html), [node:repl](https://nodejs.org/docs/latest-v22.x/api/repl.html) | Developer diagnostics, terminal capability detection and interactive shells; avoid assuming all stdout is a terminal. |
| [node:dgram](https://nodejs.org/docs/latest-v22.x/api/dgram.html) | UDP datagrams; applications must handle loss, ordering and message boundaries according to protocol. |
| [node:tls](https://nodejs.org/docs/latest-v22.x/api/tls.html), [node:http2](https://nodejs.org/docs/latest-v22.x/api/http2.html) | Secure transport and HTTP/2; prefer vetted TLS configuration and verify peers. |
| [node:v8](https://nodejs.org/docs/latest-v22.x/api/v8.html), [node:inspector](https://nodejs.org/docs/latest-v22.x/api/inspector.html) | Heap snapshots, profiling and diagnostics; snapshots can contain secrets and consume significant resources. |
| [node:diagnostics_channel](https://nodejs.org/docs/latest-v22.x/api/diagnostics_channel.html) | Instrumentation channels for libraries and observability; avoid expensive work in hot-path subscribers. |
| [node:vm](https://nodejs.org/docs/latest-v22.x/api/vm.html) | JavaScript contexts and evaluation; the VM module is not a security sandbox for untrusted code. |
| [node:sqlite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html) | Embedded database APIs; availability and stability depend on Node release/patch. Synchronous database APIs can block the event loop. Prefer a deliberately chosen DB driver/architecture for production. |
| [node:querystring](https://nodejs.org/docs/latest-v22.x/api/querystring.html) | Legacy-compatible query-string utilities; URLSearchParams is generally more portable for new code. |

**Practice:** choose three modules from this map, read their version-specific documentation, implement a tiny local example and document when you would *not* choose that API.

## Section B — Node.js for general-purpose programming

These 12 supplemental lessons treat Node as a general-purpose runtime, not just a web framework host. Start with small libraries, compose them into command-line programs, and then add persistence, concurrency and operational controls. Use [runnable examples and project exercises](../labs/nodejs/README.md) for the complete implementations.

### GEN-01

**JavaScript as a general-purpose language on Node.js**

Node.js is the runtime; JavaScript is the language. You can use it for file processing, CLIs, build tools, local data pipelines, schedulers, network clients, developer tools, desktop backends and servers. Browser UI APIs are not present by default. Start with pure functions and use Node APIs only at the system boundary. Use strict equality and explicit contracts; separate domain values from text/JSON inputs.

#### Worked example

```js
const items=[{priceCents:150,quantity:2},{priceCents:500,quantity:1}];
const total=items.reduce((s,i)=>s+i.priceCents*i.quantity,0);
console.log(total); // 800
```

#### Practice problem

Create a pure invoice total function. Reject negative, fractional or unsafe integer quantities; test empty invoice and rounding policy.

<details>
<summary>Solution / expected behavior</summary>

Empty invoice totals zero. For safe integer arithmetic validate line totals and cumulative amount too; production money may require decimal arithmetic.

</details>

**My notes:**

### GEN-02

**CLI commands, flags, exit codes and Unix composition**

A good CLI has a stable invocation contract, --help, predictable stdout, diagnostic stderr, exit codes and no hidden destructive defaults. parseArgs handles flags; validate domain values explicitly. Use a shebang for an installed executable and package.json bin only if distributing. Prefer JSON output for scripts and human output for interactive use. Never prompt unexpectedly in a pipeline.

#### Worked example

```js
import {parseArgs} from 'node:util';
const {values,positionals}=parseArgs({options:{json:{type:'boolean'}},allowPositionals:true});
const result={count:positionals.length};
console.log(values.json?JSON.stringify(result):'Count: '+result.count);
```

#### Practice problem

Save as count.mjs; run node count.mjs --json a b. Add --help and reject unsupported options.

<details>
<summary>Solution / expected behavior</summary>

Expected {"count":2}; invalid usage should print stderr and exit 2 by convention. Keep JSON stdout uncontaminated.

</details>

**My notes:**

### GEN-03

**File automation and safe batch operations**

For filesystem automation, separate discovery, planning and execution. A dry-run should show source/destination and conflicts without mutation. Use a known root and never accept raw paths as unrestricted filesystem authority. Use exclusive creation for new destinations when overwrite is unsafe. For large trees use async iteration and bounded concurrency; decide symlink behavior explicitly.

#### Worked example

```js
import {readdir} from 'node:fs/promises';
import {extname} from 'node:path';
const entries=await readdir('.',{withFileTypes:true});
const names=entries.filter(e=>e.isFile()&&extname(e.name)==='.txt').map(e=>e.name).sort();
console.log(names);
```

#### Practice problem

Create a file organizer that reports proposed extension groups without moving any input by default. Test name collisions.

<details>
<summary>Solution / expected behavior</summary>

Dry run is default. Never overwrite silently; a later apply mode must revalidate source/destination and use a dedicated sandbox.

</details>

**My notes:**

### GEN-04

**Text processing: logs, regular expressions and streaming**

Text pipelines should define their record delimiter, encoding and malformed-line policy. Use readline for line-oriented formats, JSON.parse per NDJSON line, and counters keyed by bounded categories. Regex can be costly on adversarial input; avoid nested ambiguous repetition and bound record size. Stream input, keep only necessary aggregate state, and print machine-readable output.

#### Worked example

```js
const lines=['INFO boot','ERROR timeout','ERROR db','ERROR timeout'];
const counts=new Map();
for(const line of lines){
  if(line.startsWith('ERROR ')){
    const reason=line.slice(6);
    counts.set(reason,(counts.get(reason)??0)+1);
  }
}
console.log([...counts].sort((a,b)=>b[1]-a[1]));
```

#### Practice problem

Implement log-report CLI from the lab. Test empty file, malformed line and repeated reason.

<details>
<summary>Solution / expected behavior</summary>

timeout 2, db 1; deterministic tie-breaker and explicit record/unique-key limits are needed for bounded resource use.

</details>

**My notes:**

### GEN-05

**JSON, NDJSON, CSV and data transformation**

JSON is a complete document format; NDJSON stores one JSON value per line and can be processed incrementally; CSV supports quotes, commas and newlines inside quoted fields, so split(',') is not a general parser. Validate each row at the boundary, track rejected records separately, and preserve source data. Choose output ordering and idempotent transformation contract.

#### Worked example

```js
const lines=['{"id":1,"priceCents":150}','{"id":2,"priceCents":500}'];
const rows=lines.map(JSON.parse);
console.log(rows.map(r=>({id:r.id,priceCents:r.priceCents})));
```

#### Practice problem

Build a local NDJSON filter that keeps valid positive integer IDs and reports invalid rows with line numbers.

<details>
<summary>Solution / expected behavior</summary>

Process line by line, validate shape, separate output/errors. Use a real CSV parser for general CSV instead of hand splitting.

</details>

**My notes:**

### GEN-06

**Batch work and bounded concurrency**

Launching every job at once can exceed file descriptors, memory or upstream quotas. Use a worker pool with a maximum active count and explicit per-job outcomes. Promise.all fails early but doesn't cancel peers. Bounded concurrency controls in-flight work; rate limiting controls starts per time window. Inject task and clock for tests. Avoid endless retries.

#### Worked example

```js
const jobs=[()=>Promise.resolve(1),()=>Promise.resolve(2)];
const results=await Promise.allSettled(jobs.map(job=>job()));
console.log(results.map(r=>r.status)); // ['fulfilled','fulfilled']
```

#### Practice problem

Extend to a pool of 3 active jobs. Test maximum concurrency, ordering and one rejected job using the lab's mapLimit.

<details>
<summary>Solution / expected behavior</summary>

Allocate result slots by input index, run at most min(limit,n) workers, and decide whether one failure cancels remaining work.

</details>

**My notes:**

### GEN-07

**Local persistent tools and atomic file replacement**

Small single-writer CLIs can store bounded JSON locally. Use schema version, validate on load, write a temporary file in same directory and rename over target only after successful write. Rename is generally atomic within same filesystem but not a durability guarantee; fsync and directory sync may be needed. Concurrent writers can lose updates; use a lock or database for multi-process consistency.

#### Worked example

```js
import {writeFile,rename} from 'node:fs/promises';
// Dedicated disposable directory only.
await writeFile('state.tmp',JSON.stringify({version:1,items:[]}),{flag:'wx'});
await rename('state.tmp','state.json');
```

#### Practice problem

Build a task CLI with add/list/done and versioned JSON storage in a supplied lab directory. Test malformed stored data.

<details>
<summary>Solution / expected behavior</summary>

Never silently reset corrupted state. Use a unique temp filename and cleanup on failure; document single-writer limitation.

</details>

**My notes:**

### GEN-08

**HTTP clients, downloading and API automation**

Node's fetch allows automation without a browser. Use explicit trusted destinations, timeout, response.ok, response size limit and schema validation. Avoid following arbitrary redirects when accepting user-supplied URLs; SSRF controls require network-aware design. Streaming downloads should write to a temporary destination and validate integrity before publishing. Don't log bearer tokens.

#### Worked example

```js
// With your local test server running:
const response=await fetch('http://127.0.0.1:3000/health',{signal:AbortSignal.timeout(2000)});
if(!response.ok)throw Error('HTTP '+response.status);
console.log(await response.json());
```

#### Practice problem

Build a local service checker with success, non-2xx and timeout cases. No external network required.

<details>
<summary>Solution / expected behavior</summary>

Use a local fixture server, bounded body handling and separate HTTP failure from transport failure.

</details>

**My notes:**

### GEN-09

**Scheduling, background jobs and cooperative shutdown**

Timers are not durable schedulers. A periodic async setInterval may overlap jobs if execution exceeds interval. A self-scheduling loop awaits each job, delays between runs and observes AbortSignal. Real durable jobs need persistence, ownership/lease, retry policy and idempotency. Handle SIGINT/SIGTERM; stop accepting work, cancel or drain within deadline, record final outcome.

#### Worked example

```js
import {setTimeout as delay} from 'node:timers/promises';
for(let i=0;i<3;i++){
  await Promise.resolve(); // one bounded job
  await delay(20);
}
console.log('finished');
```

#### Practice problem

Implement a non-overlapping poller with injected task, delay and AbortSignal. Verify stop prevents further starts.

<details>
<summary>Solution / expected behavior</summary>

Wait for task to settle before next delay; cancellation is cooperative and must be supported by task itself.

</details>

**My notes:**

### GEN-10

**System tools: subprocesses and cross-platform automation**

Shell scripts are excellent for simple Unix composition; Node is useful when logic requires structured data, cross-platform paths, tests and reusable libraries. Use fixed executable arguments, shell:false and time/output bounds. Prefer native Node filesystem APIs for routine file operations rather than spawning ls/rm. subprocess stdout is bytes and exit status is separate.

#### Worked example

```js
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const result=await promisify(execFile)(process.execPath,['--version'],{timeout:2000,maxBuffer:4096});
console.log(result.stdout.trim());
```

#### Practice problem

Create a prerequisite checker for Node and a fixed locally installed executable. Handle ENOENT and nonzero exit.

<details>
<summary>Solution / expected behavior</summary>

Return a useful structured report; no shell interpolation or arbitrary command execution.

</details>

**My notes:**

### GEN-11

**Reusable libraries, packages and distribution**

Design public APIs with explicit inputs/outputs, no import-time I/O and predictable errors. package.json exports can define importable public subpaths; bin exposes executable commands. Document version, supported runtime, tests and examples. Use semantic versioning for compatibility decisions. Avoid publishing secrets, private fixtures or unnecessary files; inspect npm pack --dry-run in a local practice package.

#### Worked example

```json
{
  "name":"local-course-tools",
  "private":true,
  "type":"module",
  "exports":{".":"./src/index.mjs"},
  "scripts":{"test":"node --test"}
}
```

#### Practice problem

Separate a log parser library from its CLI adapter. Import it from tests without starting CLI, and inspect package contents.

<details>
<summary>Solution / expected behavior</summary>

The library should be side-effect free on import; CLI chooses exit code and prints output.

</details>

**My notes:**

### GEN-12

**General-purpose capstone: developer toolbox**

Combine independent tools behind a single CLI with subcommands for log-report, manifest, health-check and task management. Core functions are testable libraries; CLI parses and dispatches, storage is an adapter. Design small tools with bounded resource use and explicit failure outcomes. Add a README, examples, tests and versioned data format. Do not require an HTTP server for file-only workflows.

#### Worked example

```text
toolbox log-report ./fixture.log --json
toolbox manifest ./fixtures
toolbox task add "Learn streams"
toolbox task list
toolbox health http://127.0.0.1:3000/health
```

#### Practice problem

Implement at least two commands using the runnable lab, then add an independent command. Test usage failure, missing files and malformed data.

<details>
<summary>Solution / expected behavior</summary>

Acceptance: deterministic machine output, no accidental overwrites, bounded input, isolated tests, documented limitations and clean nonzero exit on failure.

</details>

**My notes:**

