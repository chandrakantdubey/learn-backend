# Node.js Web Server — Complete Production Guide

> A detailed guide to building web servers directly with Node.js: runtime internals, asynchronous execution, networking, HTTP, streams, cancellation, resource management, security, testing, performance, and production operations.

This guide focuses on Node.js as a server runtime and on the low-level primitives used to build HTTP services. The objective is to understand what the server is actually doing rather than treating a web framework as magic.

> **Depth standard:** understand the mechanism → implement it → observe it → understand failure modes → secure it → measure it → operate it under load.

## Guide map

Follow the [study plan](../docs/study-plan.md) for a staged course path. Use this guide as a focused reference to Node's transport and runtime behavior.

- **Runtime and scheduling:** [runtime model](#1-what-nodejs-is), [event loop](#6-event-loop-mental-model), [async concurrency](#14-sequential-vs-concurrent-async-work), [workers and processes](#17-worker-threads), [memory](#20-memory-model).
- **I/O and networking:** [streams](#23-streams), [backpressure](#25-backpressure), [filesystem paths](#27-safe-filesystem-paths), [TCP](#28-tcp), [DNS](#30-dns).
- **HTTP fundamentals:** [HTTP model](#31-http-mental-model), [server creation](#33-creating-an-http-server), [body limits](#35-request-body-limits), [URL parsing](#38-url-parsing), [safe JSON](#41-parsing-json-safely).
- **Connections and protocols:** [streaming](#42-streaming-requests), [connection lifecycle](#46-connection-lifecycle), [timeouts and cancellation](#47-timeouts), [client disconnects](#49-client-disconnects), [HTTP/2 and TLS](#51-http2), [reverse proxies](#53-reverse-proxies), [WebSockets and SSE](#55-websockets).
- **Reliability and operations:** [pooling](#60-connection-pooling), [retry design](#62-retry-design), [deadlines](#64-request-deadlines), [shutdown](#65-graceful-shutdown), [readiness](#67-liveness-and-readiness), [observability](#69-observability).
- **Security and evidence:** [trust boundaries](#74-security-boundaries), [SSRF](#75-ssrf), [HTTP errors](#79-http-error-handling), [testing](#81-testing), [debugging latency](#84-debugging-high-latency), [capacity and deployment](#90-capacity-planning), [security checklist](#93-node-server-security-checklist).

## 1. What Node.js Is

Node.js is a JavaScript runtime built around V8 with native APIs for operating-system and networking capabilities.

For web servers, think about four layers:

```text
Your JavaScript application
          ↓
       Node.js
   ┌──────┴──────┐
   V8           Node APIs
   │              │
JS execution   fs/http/net/timers/etc.
                  ↓
            OS + network
```

Node is a runtime, not a web framework.

It gives you primitives for:

- HTTP
- TCP networking
- filesystem access
- processes
- streams
- timers
- cryptography
- DNS
- worker threads
- environment/process lifecycle

A server framework can be built on these primitives.

## 2. Why Node Works Well for Web Servers

Web servers spend significant time waiting:

```text
client request
→ database
→ external API
→ filesystem
→ queue
→ response
```

Node's event-driven model allows the JavaScript thread to continue handling other work while asynchronous I/O is in progress.

This is excellent for I/O-heavy applications.

It does **not** mean Node is automatically good at CPU-heavy JavaScript.

For example:

```js
app.get('/report', (req, res) => {
  const result = calculateHugeReport();
  res.end(JSON.stringify(result));
});
```

If `calculateHugeReport()` consumes the CPU for two seconds, the JavaScript thread cannot process other callbacks during that time.

## 3. V8

V8 is the JavaScript engine that executes JavaScript.

It performs:

- parsing
- bytecode generation
- interpretation/execution
- JIT optimization
- deoptimization
- garbage collection
- object allocation

A useful performance distinction is:

```text
V8 heap
    ≠
all process memory
```

Node processes also contain:

- native allocations
- buffers
- shared libraries
- thread stacks
- OS/kernel resources

Therefore an application can have memory problems without simply having a JavaScript object leak visible in the heap.

## 4. libuv

Node uses libuv as a major part of its cross-platform asynchronous infrastructure.

It coordinates event polling and supports asynchronous operations across platforms.

A simplified picture:

```text
JavaScript
    ↓
Node API
    ↓
libuv / operating system
    ↓
I/O completion/readiness
    ↓
event loop
    ↓
JavaScript callback/continuation
```

Do not use the inaccurate mental model that "all async work goes to one thread pool." Network I/O commonly uses OS readiness mechanisms, while some operations such as filesystem work use libuv's worker pool.

## 5. Process Model

A Node application normally begins as one OS process.

That process has:

- its own address space
- V8 heap
- file descriptors
- sockets
- environment
- timers
- event loop

If you start three Node processes:

```text
process A memory
process B memory
process C memory
```

these are not one shared JavaScript heap.

This matters for:

- caches
- sessions
- rate limits
- in-memory queues
- locks
- feature state

Shared state generally belongs in an external system when multiple instances must observe the same state.

## 6. Event Loop Mental Model

The event loop allows JavaScript to coordinate asynchronous work.

Conceptually:

```text
execute synchronous JavaScript
        ↓
start async operation
        ↓
continue executing
        ↓
I/O/timer becomes ready
        ↓
callback/continuation becomes runnable
        ↓
execute JavaScript
```

The event loop is not magic concurrency. There is still a finite amount of JavaScript execution capacity.

The key operational question is:

> How much work are we putting on the JavaScript thread per unit of time?

## 7. Call Stack

Synchronous function calls use the JavaScript call stack:

```js
function one() {
  two();
}

function two() {
  console.log('hello');
}

one();
```

Execution is:

```text
one()
 ↓
two()
 ↓
console.log()
 ↓
return
 ↓
return
```

A long synchronous operation keeps the stack busy and prevents other JavaScript work from running.

## 8. Microtasks

Promises schedule continuation work through the microtask mechanism.

Example:

```js
console.log('A');

Promise.resolve().then(() => console.log('B'));

console.log('C');
```

The observable order is:

```text
A
C
B
```

Microtasks are important because excessive microtask work can delay timers and I/O-related processing.

Do not build huge recursive Promise chains or unbounded microtask workloads in latency-sensitive paths.

## 9. Timers

```js
setTimeout(() => {
  console.log('later');
}, 100);
```

The `100` is a minimum delay threshold, not a promise that the callback executes exactly 100ms later.

If the event loop is busy:

```text
CPU-heavy callback
      ↓
100ms timer becomes eligible
      ↓
callback cannot execute yet
```

This is why event-loop delay is a useful production metric.

## 10. `setImmediate` and Scheduling

Node provides scheduling primitives such as:

```js
setTimeout(fn, 0);
setImmediate(fn);
queueMicrotask(fn);
Promise.resolve().then(fn);
```

They do not all mean "run immediately."

Their ordering depends on the current execution context and event-loop state.

When exact ordering matters, write a small reproducible program and verify it rather than relying on intuition.

## 11. Event-Loop Phases

The event loop has phases associated with timers, pending callbacks, polling for I/O, checking immediate callbacks, and close callbacks.

You should understand the phases well enough to reason about:

- delayed timers
- I/O callback ordering
- `setImmediate`
- socket lifecycle callbacks
- event-loop starvation

Do not memorize implementation trivia without understanding the operational consequence.

## 12. Blocking Code

This blocks the JavaScript thread:

```js
const start = Date.now();

while (Date.now() - start < 5000) {
  // CPU busy for ~5 seconds
}
```

During that period, unrelated request handlers cannot execute on that thread.

Synchronous filesystem calls can have the same issue:

```js
fs.readFileSync('/very-large-file');
```

Use asynchronous I/O and move CPU-heavy work to workers or separate processes when necessary.

## 13. Async Functions and Promises

```js
async function getUser(id) {
  const response = await fetch(`https://api.example.com/users/${id}`);
  return response.json();
}
```

`await` pauses the current async function's continuation; it does not block the entire Node process waiting for network I/O.

That distinction is fundamental.

Bad mental model:

```text
await = freeze Node
```

Better mental model:

```text
await
 ↓
async function yields
 ↓
other work can execute
 ↓
Promise settles
 ↓
function continuation resumes
```

## 14. Sequential vs Concurrent Async Work

Sequential:

```js
const user = await getUser(id);
const permissions = await getPermissions(id);
```

If the operations are independent, concurrency may be better:

```js
const [user, permissions] = await Promise.all([
  getUser(id),
  getPermissions(id),
]);
```

But unbounded concurrency is dangerous:

```js
await Promise.all(
  millionItems.map(item => process(item)),
);
```

That can create enormous memory usage and downstream pressure.

Use bounded concurrency for large fan-out.

## 15. Error Propagation

Always define the rejection path.

```js
try {
  const result = await operation();
  return result;
} catch (err) {
  logger.error({ err }, 'operation failed');
  throw err;
}
```

Do not silently swallow errors:

```js
try {
  await operation();
} catch {
  // nothing
}
```

If failure is intentionally ignored, document why and measure the effect where relevant.

## 16. EventEmitter

Node uses EventEmitters for many APIs.

```js
import { EventEmitter } from 'node:events';

const emitter = new EventEmitter();

emitter.on('user.created', user => {
  console.log(user.id);
});

emitter.emit('user.created', { id: '123' });
```

This is process-local communication.

It is not equivalent to Kafka, SQS, or another durable messaging system.

Important concerns:

- listener lifecycle
- memory leaks
- error events
- ordering
- synchronous listener execution
- hidden coupling

## 17. Worker Threads

Worker threads are useful when CPU-heavy JavaScript would otherwise block the main event loop.

Conceptual architecture:

```text
HTTP event loop
      ↓
submit CPU task
      ↓
worker thread
      ↓
result
      ↓
HTTP response
```

Example:

```js
// worker.js
import { parentPort } from 'node:worker_threads';

parentPort.on('message', ({ value }) => {
  const result = expensiveCalculation(value);
  parentPort.postMessage(result);
});
```

Do not create one worker per request without a bounded strategy. Worker creation, memory, scheduling, and communication all have costs.

## 18. Child Processes

Child processes are useful for running other programs:

```js
import { spawn } from 'node:child_process';

const child = spawn('ffmpeg', [
  '-i', inputPath,
  outputPath,
], { shell: false });
```

Prefer argument arrays and `shell: false` when possible.

Never do this with untrusted input:

```js
exec(`ffmpeg ${req.body.filename}`);
```

That can become command injection.

## 19. Multi-Process Scaling

A single Node process is limited by the JavaScript execution capacity of its event loop.

To use multiple CPU cores, run multiple processes/containers:

```text
           load balancer
          /      |      \
       Node    Node    Node
```

This improves aggregate capacity but requires:

- externalized shared state
- centralized observability
- graceful draining
- health checks
- coordinated deployment

## 20. Memory Model

Memory pressure can come from:

```text
V8 heap
Buffers
native allocations
large response bodies
large request bodies
caches
streams
worker threads
child processes
```

A common leak pattern is accidental retention:

```js
const cache = new Map();

app.get('/data/:id', async (req, res) => {
  const value = await load(req.params.id);
  cache.set(req.params.id, value);
  res.json(value);
});
```

Without eviction, this cache grows forever.

## 21. Garbage Collection

Garbage collection reclaims unreachable JavaScript objects.

It does not fix application design problems such as:

- unbounded caches
- global arrays
- retained closures
- listener leaks
- request data stored forever

Monitor heap growth over time.

A heap that repeatedly grows after traffic returns to normal is a strong signal to investigate retention.

## 22. Buffers

Buffers represent binary data.

```js
const buffer = Buffer.from('hello', 'utf8');
console.log(buffer);
```

Convert carefully:

```js
buffer.toString('utf8');
```

Do not assume arbitrary network bytes are valid UTF-8.

Buffers are useful for:

- file I/O
- network protocols
- cryptographic material
- binary formats

For very large payloads, use streams rather than building huge buffers.

## 23. Streams

Node streams model incremental data processing.

Four major categories:

```text
Readable
Writable
Duplex
Transform
```

Example:

```js
import fs from 'node:fs';

const input = fs.createReadStream('large.log');
const output = fs.createWriteStream('copy.log');

input.pipe(output);
```

The file does not need to be loaded entirely into memory.

## 24. Transform Streams

Transform streams read one representation and produce another.

Conceptually:

```text
Readable
   ↓
Transform
   ↓
Writable
```

Examples:

- compression
- encryption pipelines
- CSV transformation
- log processing

Keep transformations bounded and handle stream errors.

## 25. Backpressure

Suppose:

```text
producer = 1 GB/sec
consumer = 10 MB/sec
```

If the producer continuously generates data without respecting the consumer, memory usage eventually explodes.

Streams provide mechanisms for backpressure.

Prefer pipeline-oriented APIs:

```js
import { pipeline } from 'node:stream/promises';

await pipeline(
  source,
  transform,
  destination,
);
```

A production stream pipeline must define what happens on errors and cancellation.

*Figure: backpressure: when the consumer is slower than the producer, `write` returns false and the producer pauses until `drain`. `pipeline` does this for you.*

```mermaid
sequenceDiagram
    participant R as Readable (file)
    participant W as Writable (slow socket)
    R->>W: write(chunk)
    W-->>R: true
    R->>W: write(chunk)
    W-->>R: false (buffer above highWaterMark)
    R->>R: pause()
    W-->>R: 'drain'
    R->>R: resume()
```

## 26. Filesystem and File Descriptors

Node exposes filesystem APIs:

```js
import { readFile, writeFile } from 'node:fs/promises';

const data = await readFile('config.json', 'utf8');
await writeFile('output.txt', data);
```

For high-volume operations, understand file descriptors and resource limits.

A process can run out of file descriptors because of:

- sockets
- open files
- pipes
- database connections
- leaked resources

Always close resources or use APIs that manage lifecycle safely.

## 27. Safe Filesystem Paths

This is unsafe:

```js
const file = `/uploads/${req.params.name}`;
```

An attacker may attempt path traversal.

Use controlled directories and verify resolved paths:

```text
untrusted name
→ normalize/resolve
→ verify inside allowed root
→ open
```

Also consider symlinks, permissions, race conditions, and private/public file boundaries.

## 28. TCP

TCP provides a reliable ordered byte stream.

It does not provide message boundaries.

If an application sends:

```text
HELLO
WORLD
```

one read is not guaranteed to return exactly one logical message.

Protocols built over TCP therefore need framing:

```text
length prefix
or delimiter
or fixed-size frames
```

HTTP is one example of a higher-level protocol with its own message structure.

## 29. Node TCP Server

Node's `net` module can create a TCP server:

```js
import net from 'node:net';

const server = net.createServer(socket => {
  socket.on('data', chunk => {
    console.log('received', chunk);
    socket.write('ACK');
  });

  socket.on('error', console.error);
});

server.listen(4000);
```

Production TCP services need:

- framing
- connection limits
- idle timeouts
- backpressure
- error handling
- graceful shutdown

## 30. DNS

DNS resolves names to network addresses.

```js
import dns from 'node:dns/promises';

const result = await dns.lookup('example.com');
console.log(result.address);
```

DNS can fail independently from HTTP and TCP.

Production implications include:

- lookup latency
- resolver availability
- TTL/caching
- multiple addresses
- IPv4/IPv6
- changing service endpoints

Do not assume one hostname permanently maps to one IP.

## 31. HTTP Mental Model

HTTP messages have:

```text
request
├── method
├── target
├── headers
└── body

response
├── status
├── headers
└── body
```

HTTP is an application protocol. TCP/TLS/networking provide lower layers.

A useful request lifecycle is:

```text
DNS
→ TCP
→ TLS
→ HTTP
→ application
→ response
```

## 32. `node:http`

The `node:http` module provides low-level HTTP server/client primitives.

It exposes:

- `http.createServer()`
- `IncomingMessage`
- `ServerResponse`
- request/client APIs

The request and response bodies are stream-oriented.

That means Node can process large payloads incrementally instead of requiring the entire body in memory.

## 33. Creating an HTTP Server

```js
import http from 'node:http';

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, {
      'content-type': 'application/json',
    });

    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  res.writeHead(404, {
    'content-type': 'application/json',
  });

  res.end(JSON.stringify({ error: 'not_found' }));
});

server.listen(3000, '0.0.0.0');
```

This is the foundation on which higher-level HTTP frameworks build routing and middleware abstractions.

*Figure: a request through `node:http`: the server parses the head, gives your handler a readable request and a writable response, and the body streams in after the handler starts.*

```mermaid
sequenceDiagram
    participant C as Client
    participant S as http.Server
    participant H as Your handler
    C->>S: TCP connect, request head
    S->>H: 'request' (req: IncomingMessage, res: ServerResponse)
    C->>S: body chunks
    S->>H: req 'data' events, then 'end'
    H->>S: res.writeHead(201, headers)
    H->>S: res.end(body)
    S-->>C: response, keep-alive
```

## 34. `IncomingMessage`

The request object contains information such as:

```js
req.method
req.url
req.headers
req.httpVersion
req.socket
```

The request body is a readable stream.

Read it incrementally:

```js
let body = '';

for await (const chunk of req) {
  body += chunk;
}

const data = JSON.parse(body);
```

This example is educational; production code must enforce a maximum body size before accumulating untrusted data.

## 35. Request Body Limits

Never blindly buffer arbitrary HTTP bodies.

A safer pattern is:

```js
const MAX_BODY = 1_000_000;
let size = 0;
const chunks = [];

for await (const chunk of req) {
  size += chunk.length;

  if (size > MAX_BODY) {
    // This closes the request stream/socket; the client may not receive a 413.
    req.destroy();
    throw new Error('request body too large');
  }

  chunks.push(chunk);
}

const body = Buffer.concat(chunks).toString('utf8');
```

This is a bounded-buffer teaching example, not a complete HTTP rejection policy. Node destroys a readable stream when a `for await...of` loop exits early through `throw`, `break` or `return`. Do not assume you can catch the error afterward and still send a clean response on that connection. A production handler must coordinate the limit response and connection cleanup with its framework or HTTP server, and the proxy should enforce a compatible limit. Count bytes actually read; `Content-Length` can be checked early but is not a substitute for streaming enforcement. Keep request timeouts finite as well.

For very large data, stream directly to the destination instead of buffering.

## 36. `ServerResponse`

A response can be built incrementally:

```js
res.statusCode = 200;
res.setHeader('content-type', 'text/plain');
res.write('hello ');
res.write('world');
res.end();
```

Or use:

```js
res.end('hello world');
```

Once response headers/body have been committed, changing headers is no longer generally possible.

## 37. HTTP Methods

Understand:

- GET
- POST
- PUT
- PATCH
- DELETE
- HEAD
- OPTIONS

Also understand:

- safe methods
- idempotent methods
- cacheability
- conditional requests

For example, `PUT` is defined around replacement semantics and is idempotent by HTTP semantics, while `POST` is commonly used for commands/resource creation and is not inherently idempotent.

Application-level idempotency can still be designed for POST operations.

## 38. URL Parsing

Do not manually split URL strings.

Use the standard URL parser:

```js
const url = new URL(
  req.url ?? '/',
  `http://${req.headers.host}`,
);

console.log(url.pathname);
console.log(url.searchParams.get('limit'));
```

In production, be careful with untrusted `Host` headers when constructing absolute URLs. Prefer a known external origin from configuration when generating security-sensitive URLs.

## 39. Headers

Set headers deliberately:

```js
res.setHeader('content-type', 'application/json');
res.setHeader('cache-control', 'no-store');
```

Common categories:

```text
Content-Type
Content-Length
Cache-Control
Authorization
Cookie
Set-Cookie
ETag
If-None-Match
Location
Accept
```

Headers influence caches, browsers, proxies, authentication, and representation semantics.

## 40. Status Codes

Use status codes consistently:

```text
200 OK
201 Created
202 Accepted
204 No Content
400 Bad Request
401 Unauthorized
403 Forbidden
404 Not Found
409 Conflict
413 Content Too Large
429 Too Many Requests
500 Internal Server Error
502 Bad Gateway
503 Service Unavailable
504 Gateway Timeout
```

The exact code should represent the operation's semantics rather than being chosen randomly.

## 41. Parsing JSON Safely

A low-level server might do:

```js
async function readJson(req, maxBytes = 1_000_000) {
  const chunks = [];
  let total = 0;

  for await (const chunk of req) {
    total += chunk.length;

    if (total > maxBytes) {
      throw Object.assign(new Error('payload too large'), {
        statusCode: 413,
      });
    }

    chunks.push(chunk);
  }

  const text = Buffer.concat(chunks).toString('utf8');
  return JSON.parse(text);
}
```

This helper has the same early-stream-destruction behavior when the limit is exceeded. It also leaves HTTP error mapping and malformed-JSON handling to its caller. Use a framework parser with a configured limit or a deliberately designed bounded parser in a real handler; define how it rejects an oversized request and closes or drains the connection.

This solves parsing, not validation.

After parsing:

```text
JSON
→ schema validation
→ application DTO
```

## 42. Streaming Requests

For uploads, process the request as a stream:

```js
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';

await pipeline(
  req,
  createWriteStream('/safe/upload/path/file.bin'),
);
```

A production implementation must add:

- authentication
- authorization
- size limits
- filename/path controls
- content validation
- cancellation
- storage cleanup

## 43. Streaming Responses

Example:

```js
import { createReadStream } from 'node:fs';

const stream = createReadStream('/safe/path/report.csv');

stream.on('error', err => {
  if (!res.headersSent) {
    res.writeHead(500);
    res.end('internal error');
  } else {
    res.destroy(err);
  }
});

stream.pipe(res);
```

This avoids loading the entire file into memory.

## 44. Chunked Transfer

HTTP/1.1 supports chunked transfer encoding when the final body length is not known ahead of time.

Application code generally should not manually construct chunk framing. Use Node's HTTP/stream APIs and let the HTTP implementation manage framing.

The useful application-level concept is simply:

```text
produce response incrementally
→ HTTP layer sends chunks
→ client consumes stream
```

## 45. Keep-Alive

Persistent HTTP connections reduce repeated TCP/TLS setup.

But every open connection consumes resources.

A production server therefore needs sensible limits for:

- idle connections
- headers
- request processing
- socket lifetime

Slow clients can consume resources for long periods if connection policies are too permissive.

## 46. Connection Lifecycle

A connection can experience:

```text
accept
→ request
→ response
→ keep alive
→ another request
→ close
```

Or:

```text
accept
→ partial request
→ client disconnect
```

Or:

```text
accept
→ request
→ server timeout
→ connection close
```

Production code must treat disconnects and timeouts as normal outcomes, not extraordinary events.

## 47. Timeouts

Timeouts protect finite resources.

Different timeout classes solve different problems:

```text
header timeout
request timeout
idle socket timeout
upstream timeout
database timeout
shutdown timeout
```

A single 30-second number does not necessarily solve all of these. On Node's HTTP server, `headersTimeout` bounds receipt of complete headers, `requestTimeout` bounds receipt of the full incoming request, and `keepAliveTimeout` bounds idle time after a response while waiting for another request. These are different from deadlines for database or outbound HTTP work.

Set non-zero inbound limits and downstream deadlines according to the operation and overall request budget. Node defaults and behavior can change between releases, so check the [HTTP server API documentation](https://nodejs.org/api/http.html) for the runtime you deploy. A proxy timeout should be compatible with the application's request budget.

## 48. AbortController

Node supports `AbortController` for cancellation-aware APIs.

```js
const controller = new AbortController();

const timeout = setTimeout(() => {
  controller.abort();
}, 3000);

try {
  const response = await fetch(url, {
    signal: controller.signal,
  });

  if (!response.ok) {
    throw new Error(`upstream returned ${response.status}`);
  }

  return await response.json();
} finally {
  clearTimeout(timeout);
}
```

`fetch()` can fulfill after response headers arrive, before the body has been consumed. Keep the timeout active through the body read when that read is part of the operation's deadline. This small example buffers JSON; production code should also bound the response size or stream large bodies. Cancellation prevents work from continuing after its result is no longer useful.

## 49. Client Disconnects

A browser can close a connection while the server is still processing.

For long-running work, connect request lifecycle to cancellation when possible.

Conceptually:

```text
client disconnect
      ↓
request cancellation
      ↓
abort upstream HTTP
      ↓
stop stream
      ↓
release resources
```

Not every operation is cancellable, but ignoring cancellation everywhere wastes capacity.

## 50. HTTP/1.1

HTTP/1.1 provides request/response semantics over persistent connections.

Important concepts:

- headers
- content length
- chunked transfer
- keep-alive
- caching
- conditional requests
- proxies

Understanding HTTP/1.1 makes debugging web servers substantially easier.

## 51. HTTP/2

HTTP/2 introduces binary framing and multiplexed streams while retaining HTTP semantics.

Important ideas include:

```text
one connection
→ multiple concurrent streams
```

This can reduce connection overhead, but does not eliminate application bottlenecks such as:

- CPU
- database latency
- connection limits
- dependency failures
- application serialization

## 52. TLS / HTTPS

TLS provides encrypted transport and server authentication when correctly configured.

A Node HTTPS server can be created with:

```js
import https from 'node:https';
import fs from 'node:fs';

const server = https.createServer({
  key: fs.readFileSync('/run/secrets/tls.key'),
  cert: fs.readFileSync('/run/secrets/tls.crt'),
}, handler);
```

In many production deployments TLS terminates at a load balancer or ingress instead.

Never disable certificate verification as a generic fix for TLS problems.

## 53. Reverse Proxies

Typical production topology:

```text
Internet
   ↓
CDN / Load Balancer / Ingress
   ↓
Node servers
```

The proxy may handle:

- TLS
- routing
- compression
- connection management
- static assets
- health checks

The Node application must know which forwarded headers are trusted.

## 54. Load Balancing

With multiple instances:

```text
              Load Balancer
              /     |     \
          Node A  Node B  Node C
```

Avoid relying on local mutable state for shared correctness.

If sessions are stored in memory, request routing can break after a user moves to another instance.

Prefer external session/state storage or an architecture where the application is truly stateless.

## 55. WebSockets

WebSockets maintain a persistent bidirectional connection.

They require a different resource model from ordinary HTTP requests.

A server must account for:

- long-lived connections
- authentication
- authorization
- message validation
- heartbeat
- connection limits
- backpressure
- reconnect behavior
- draining

A server with 100,000 WebSocket connections has a very different capacity profile from one handling 100,000 short HTTP requests.

## 56. Server-Sent Events

SSE keeps an HTTP response open and sends events incrementally.

Example:

```js
server.on('request', (req, res) => {
  if (req.url !== '/events') return;

  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });

  const timer = setInterval(() => {
    res.write(`event: ping\ndata: ${Date.now()}\n\n`);
  }, 15000);

  req.on('close', () => {
    clearInterval(timer);
  });
});
```

Production SSE needs:

- heartbeat
- reconnect behavior
- event IDs
- authorization
- connection limits
- proxy compatibility
- disconnect cleanup

## 57. Large Downloads

For a large file:

```text
filesystem
   ↓ stream
HTTP response
   ↓
client
```

Do not do:

```js
const file = await readFile(hugeFile);
res.end(file);
```

unless the size is deliberately bounded and memory usage is acceptable.

Streaming keeps memory usage much more predictable.

## 58. Large Uploads

For uploads:

```text
client
 ↓
HTTP request stream
 ↓
validation/transform
 ↓
object storage/filesystem
```

The server should reject payloads exceeding configured limits as early as practical.

For very large uploads, direct browser-to-object-storage uploads can remove the application server from the data path.

## 59. Backpressure Across the Whole System

Backpressure is not only a stream concept.

It exists at:

```text
client → server
server → database
server → external API
producer → queue
queue → worker
AI provider → browser
```

If a downstream system can handle only 100 operations concurrently, allowing 10,000 active operations simply moves the bottleneck into memory and latency.

Use:

- queues
- bounded concurrency
- rate limits
- connection pools
- admission control
- load shedding

## 60. Connection Pooling

Database and HTTP connections are finite resources.

A pool can look like:

```text
requests
   ↓
connection pool
 ┌─┬─┬─┬─┐
 │ │ │ │ │
 DB DB DB DB
```

If the pool has 20 connections and 1,000 requests need the database, the remaining requests wait.

Monitor:

- pool utilization
- queue/wait time
- timeout count
- active/idle connections

Do not set pool size arbitrarily. It must account for downstream capacity and number of server instances.

## 61. External HTTP Clients

Every outbound request should have a policy:

```text
URL
→ timeout
→ cancellation
→ response-size limit
→ parsing
→ error classification
→ retry policy
→ telemetry
```

Example:

```js
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 2000);

try {
  const response = await fetch(url, {
    signal: controller.signal,
  });

  if (!response.ok) {
    throw new Error(`upstream returned ${response.status}`);
  }

  return await response.json();
} finally {
  clearTimeout(timeout);
}
```

The timeout remains active while `response.json()` reads the body. Because this buffers the complete response, enforce a response-size limit or use a bounded stream for large or untrusted upstream payloads.

Do not let a dependency silently determine your server's maximum request duration.

## 62. Retry Design

Retries should be bounded.

A useful conceptual policy:

```text
attempt 1
  ↓ failure
wait + jitter
  ↓
attempt 2
  ↓ failure
wait + jitter
  ↓
attempt 3
  ↓
give up
```

Retry only when:

- failure is plausibly transient
- operation is safe/idempotent
- deadline remains
- dependency is not being overloaded

A retry storm can turn a partial outage into a total outage.

## 63. Rate Limiting

A Node server should protect expensive endpoints.

Dimensions can include:

```text
IP
user
API key
tenant
route
operation
```

Rate limiting controls arrival rate. Concurrency limits control active work.

Both may be needed.

## 64. Request Deadlines

A distributed request has a finite useful lifetime.

Example:

```text
client deadline = 5s
      ↓
Node service = 4s budget
      ↓
DB = 1.5s
external API = 2s
```

Without a deadline model, downstream operations can continue long after the client has given up.

Propagate cancellation and deadlines where supported.

## 65. Graceful Shutdown

Production Node servers must handle termination.

```js
const server = httpServer.listen(PORT);

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`received ${signal}`);

  server.close(async () => {
    try {
      await db.end();
      await redis.quit();
      await telemetry.shutdown();
      process.exit(0);
    } catch (err) {
      console.error(err);
      process.exit(1);
    }
  });

  setTimeout(() => process.exit(1), 30_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
```

The important sequence is:

```text
stop admission
→ drain work
→ close resources
→ exit
```

## 66. Signals

Common signals:

- `SIGTERM`: request to terminate
- `SIGINT`: interrupt, often from a terminal
- `SIGKILL`: immediate termination; cannot be handled

Never assume cleanup always runs. The system should tolerate crashes and hard termination.

## 67. Liveness and Readiness

Separate:

```text
liveness = process is alive
readiness = process should receive traffic
```

Example endpoints:

```http
GET /health/live
GET /health/ready
```

Do not make liveness depend on every downstream dependency. A temporary database failure can otherwise create restart storms.

Readiness can legitimately become false when the service cannot perform useful work.

## 68. Resource Limits

Finite resources include:

- CPU
- memory
- sockets
- file descriptors
- DB connections
- Redis connections
- worker threads
- downstream quotas

A production service should define maximums rather than accepting unlimited work.

This is especially important for:

- uploads
- WebSockets
- SSE
- concurrent jobs
- request fan-out
- large JSON bodies

## 69. Observability

A production Node service should answer:

```text
How many requests?
How slow?
How many errors?
Where is the time spent?
What resource is saturated?
Which dependency is failing?
```

Use:

- structured logs
- metrics
- distributed traces
- request IDs
- event-loop measurements
- dependency timing

## 70. Structured Logging

Prefer:

```js
logger.info({
  requestId,
  method: req.method,
  path: req.url,
  statusCode: res.statusCode,
  durationMs,
}, 'request completed');
```

Avoid:

```js
console.log(`request ${token} ${userPassword}`);
```

Logs can become a security incident if they contain credentials or sensitive user data.

## 71. Event-Loop Monitoring

A useful Node production signal is event-loop delay.

If the event loop is consistently delayed:

```text
CPU-heavy code
or
synchronous I/O
or
excessive callbacks/microtasks
```

may be consuming the JavaScript execution budget.

The right response is to identify the blocking workload, not simply increase server count without understanding the bottleneck.

## 72. Metrics

Useful server metrics:

```text
request rate
p50/p95/p99 latency
error rate
active connections
request/response sizes
event-loop delay
CPU
memory
GC activity
file descriptors
DB pool utilization
```

Tail latency matters. A service with 50ms average latency can still have unacceptable p99 latency.

## 73. Distributed Tracing

A request might traverse:

```text
client
→ load balancer
→ Node
→ PostgreSQL
→ Redis
→ external API
→ queue
```

Tracing can represent this as:

```text
HTTP span
├── DB span
├── Redis span
└── upstream HTTP span
```

Use trace IDs consistently and avoid recording sensitive payloads in trace attributes.

## 74. Security Boundaries

A Node web server should treat these as untrusted:

```text
URL
headers
query
body
cookies
file uploads
DNS-derived destinations
webhook payloads
external API responses
```

Security controls include:

- TLS
- authentication
- authorization
- input validation
- size limits
- SSRF defenses
- path traversal defenses
- command injection defenses
- safe serialization
- dependency scanning
- secrets management

## 75. SSRF

A server-side fetch feature can become SSRF:

```http
POST /preview
{
  "url": "http://127.0.0.1:8080/admin"
}
```

Defenses need to consider:

- allowed schemes
- hostname policy
- DNS resolution
- private IP ranges
- redirects
- IPv4/IPv6
- egress filtering
- response limits
- timeouts

Checking only the URL prefix is not enough.

## 76. Command Injection

Never interpolate user data into shell commands.

Bad:

```js
exec(`convert ${req.query.file}`);
```

Prefer:

```js
spawn('convert', [safeInput, safeOutput], {
  shell: false,
});
```

Then still validate the paths and authorization.

## 77. Prototype Pollution and Unsafe Object Handling

Untrusted JSON can contain unexpected keys and structures.

Do not blindly merge request objects into sensitive configuration/state:

```js
Object.assign(user, req.body);
```

Prefer explicit field selection:

```js
const update = {
  displayName: body.displayName,
  timezone: body.timezone,
};
```

This also prevents clients from modifying fields they were never meant to control.

## 78. Serialization and Encoding

Be explicit about:

- UTF-8
- binary bytes
- JSON
- base64
- URL encoding
- multipart/form-data

Do not use base64 as encryption. It is an encoding.

Do not assume JSON can represent every application type without loss. Dates, large integers, binary data, and undefined values require deliberate representation choices.

## 79. HTTP Error Handling

A low-level Node server needs a centralized strategy.

```js
const server = http.createServer(async (req, res) => {
  try {
    await handleRequest(req, res);
  } catch (err) {
    console.error(err);

    if (!res.headersSent) {
      res.writeHead(500, {
        'content-type': 'application/json',
      });
      res.end(JSON.stringify({ error: 'internal_error' }));
    } else {
      res.destroy(err);
    }
  }
});
```

Do not expose internal exception messages to clients by default.

## 80. Handling Client Disconnects

When a client disconnects, the server may receive a close/abort event depending on the API and lifecycle.

For long operations:

```text
client closes connection
       ↓
request no longer useful
       ↓
cancel downstream work
       ↓
release resources
```

Ignoring disconnects can waste database queries, worker capacity, network bandwidth, and external API quota.

## 81. Testing

Test at several levels.

### Unit

Pure functions and domain logic.

### HTTP integration

Start the actual Node HTTP server and send real requests.

### Contract

Verify expected status codes, headers, schemas, and compatibility.

### Load testing

Measure behavior at realistic concurrency.

### Failure testing

Simulate:

- slow dependencies
- DNS failures
- connection resets
- oversized payloads
- client disconnects
- process termination
- database exhaustion
- external API timeouts

## 82. HTTP Integration Test Example

A server can bind to an ephemeral loopback port during tests:

```js
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

const server = createServer(handler);
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => {
    server.off('error', reject);
    resolve();
  });
});

try {
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('expected a TCP address');
  }

  const response = await fetch(`http://127.0.0.1:${address.port}/health`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body, { status: 'ok' });
} finally {
  await new Promise(resolve => server.close(resolve));
}
```

The response body is consumed and the listener is closed even when an assertion fails. Tests that leave sockets open become flaky and can hang CI.

## 83. Load Testing

A server that works for one request can fail under concurrency.

Measure:

```text
10 users
100 users
1,000 users
10,000 connections
```

depending on the system's expected scale.

Observe:

- latency percentiles
- throughput
- errors
- CPU
- memory
- event-loop delay
- DB pool saturation

## 84. Debugging High Latency

Break the request into stages:

```text
DNS/TCP/TLS
→ proxy
→ Node parsing
→ application logic
→ DB
→ Redis
→ external API
→ serialization
→ network
```

Do not conclude "Node is slow" from one high-level measurement.

Use traces and timing data to find the actual bottleneck.

## 85. Debugging Memory Growth

Ask:

```text
Is heap growing?
Are buffers growing?
Is cache unbounded?
Are listeners retained?
Are requests retained?
Are streams closed?
Are workers accumulating?
```

Compare memory after load returns to baseline.

A healthy system should generally release request-scoped memory after requests complete.

## 86. Debugging Connection Exhaustion

Symptoms:

```text
requests waiting
DB pool exhausted
socket counts rising
timeouts increasing
```

Possible causes:

- leaked connections
- slow queries
- long transactions
- too much concurrency
- downstream outage
- missing timeouts

Increasing the pool blindly can make the database itself collapse.

## 87. Building a Small Router

Understanding routing at the low level is useful.

```js
const routes = new Map([
  ['GET /health', healthHandler],
  ['GET /users', listUsers],
]);

function routeKey(req) {
  return `${req.method} ${new URL(
    req.url ?? '/',
    'http://localhost',
  ).pathname}`;
}

const handler = routes.get(routeKey(req));
```

Real routers need parameter matching, method handling, precedence, decoding rules, middleware composition, and better performance characteristics.

The point of this exercise is to understand what a framework is abstracting.

## 88. Building a Minimal Middleware Pipeline

A middleware abstraction can be modeled as functions around a request:

```js
const middleware = [
  requestId,
  authenticate,
  handler,
];
```

A dispatcher conceptually performs:

```text
middleware 1
  ↓ next
middleware 2
  ↓ next
handler
```

Error handling complicates the model because failures need a separate path.

Understanding this makes middleware frameworks much easier to reason about.

## 89. Production Server Architecture

A typical service:

```text
                  Internet
                     ↓
                Load Balancer
                     ↓
          ┌──────────┼──────────┐
          ↓          ↓          ↓
       Node A     Node B     Node C
          │          │          │
          └──────┬───┴──────┬───┘
                 ↓          ↓
             PostgreSQL   Redis
                 ↓
                Queue
                 ↓
              Workers
```

The Node process should ideally be stateless with respect to durable business state.

## 90. Capacity Planning

Capacity is not simply requests per second.

Consider:

```text
RPS
concurrent connections
request CPU cost
request memory
DB queries/request
external calls/request
response size
connection pool size
```

Example:

```text
500 RPS
× 5 DB queries/request
= 2,500 DB operations/sec
```

If the database cannot support that workload, adding Node instances makes the problem worse.

## 91. Graceful Deployment

During a rolling deployment:

```text
old instance
   ↓
mark unready
   ↓
stop new traffic
   ↓
drain active requests
   ↓
close resources
   ↓
terminate
```

A deployment that simply kills processes can produce:

- failed requests
- duplicate client retries
- partial writes
- broken streams

## 92. Failure Isolation

Do not allow one dependency to consume all server capacity.

For example:

```text
slow payment API
       ↓
2-second timeout
       ↓
bounded concurrency
       ↓
limited retries
       ↓
fallback/error
```

Without controls:

```text
slow dependency
→ requests pile up
→ sockets remain open
→ memory rises
→ event loop has more work
→ service fails
```

## 93. Node Server Security Checklist

- [ ] TLS topology is understood
- [ ] Forwarded headers are trusted only from known proxies
- [ ] Request sizes are limited
- [ ] Timeouts are configured
- [ ] Input is validated
- [ ] Filesystem paths are constrained
- [ ] Shell commands are not built from user input
- [ ] SSRF is addressed for server-side fetch features
- [ ] Secrets are outside source control
- [ ] Logs do not contain credentials
- [ ] Dependencies are scanned
- [ ] Authentication and authorization are explicit

## 94. Node Server Reliability Checklist

- [ ] Every external request has a timeout
- [ ] Cancellation exists where useful
- [ ] Retry policies are bounded
- [ ] Concurrency is bounded
- [ ] Backpressure is respected
- [ ] Database pools are sized intentionally
- [ ] Large payloads are streamed
- [ ] Graceful shutdown exists
- [ ] Liveness/readiness are defined
- [ ] Dependency failures are tested

## 95. Node Server Performance Checklist

- [ ] Event-loop delay is measured
- [ ] CPU-heavy work is isolated
- [ ] Memory growth is monitored
- [ ] Large bodies are not unnecessarily buffered
- [ ] Database queries are measured
- [ ] Connection pools are monitored
- [ ] External dependency latency is measured
- [ ] Tail latency is monitored
- [ ] Load testing is performed

## 96. Final Mental Model

A Node web server is not simply:

```text
request → handler → response
```

At production scale it is:

```text
DNS
 ↓
TCP/TLS
 ↓
proxy/load balancer
 ↓
HTTP connection
 ↓
request stream
 ↓
Node event loop
 ↓
application code
 ↓
bounded concurrency
 ↓
database/cache/queue/external APIs
 ↓
response stream
 ↓
client
```

Around that path are:

```text
security
observability
timeouts
cancellation
backpressure
resource limits
retries
health checks
shutdown
capacity planning
```

That is the real Node.js web-server engineering problem.

## 97. Official References

- Node.js documentation: https://nodejs.org/docs/latest/api/
- HTTP: https://nodejs.org/api/http.html
- HTTPS: https://nodejs.org/api/https.html
- HTTP/2: https://nodejs.org/api/http2.html
- Net/TCP: https://nodejs.org/api/net.html
- DNS: https://nodejs.org/api/dns.html
- Streams: https://nodejs.org/api/stream.html
- Buffer: https://nodejs.org/api/buffer.html
- Worker Threads: https://nodejs.org/api/worker_threads.html
- Child Processes: https://nodejs.org/api/child_process.html
- Process: https://nodejs.org/api/process.html
- Timers: https://nodejs.org/api/timers.html

## Practice lab: bounded raw HTTP endpoint

In a separate scratch project, build a small `node:http` server with a health route and one JSON command route. Enforce a byte limit while reading the body, validate its shape, propagate an `AbortSignal` to downstream work, apply a request deadline, and drain active connections on `SIGTERM`. Add a deliberately slow client and a client that disconnects mid-request.

**Complete when:** oversized bodies are rejected without unbounded buffering, a disconnected client does not leave useful work running unnecessarily, readiness changes during drain, and every request receives at most one response. Compare the implementation with the [Express production guide](express-production-guide.md) and verify current APIs in the [Node.js documentation](https://nodejs.org/docs/latest/api/).
