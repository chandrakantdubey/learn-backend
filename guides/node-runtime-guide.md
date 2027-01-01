# Node.js — Internals, I/O, Streams, Buffers & Production Guide

> A deep Node.js guide focused on the runtime itself: V8, libuv, the event loop, asynchronous execution, modules, processes, workers, memory, buffers, streams, filesystem I/O, file descriptors, OS interaction, cancellation, diagnostics, testing, performance, security, and production lifecycle.
>
> **This document intentionally does not teach web-server construction.** HTTP servers, routing, request/response handling, reverse proxies, WebSockets, SSE, and framework-specific web APIs belong in the web-server/Express material. This file is about understanding Node.js as a runtime and systems programming platform.

## Guide map

Follow the [study plan](../docs/study-plan.md) for a paced path. Use these links to jump to a system boundary in this long reference:

- **Runtime and scheduling:** [runtime model](#1-what-nodejs-actually-is), [V8](#2-v8-the-javascript-engine), [libuv](#4-libuv), [event loop phases](#8-event-loop-phases), [microtasks](#9-microtasks-and-promise-continuations), [blocking APIs](#11-blocking-vs-non-blocking-apis).
- **Async work and errors:** [promises](#13-promises), [concurrent work](#15-sequential-vs-concurrent-work), [error propagation](#16-error-propagation), [cancellation](#52-abortcontroller-and-cancellation), [deadlines](#53-timeouts-and-deadlines).
- **Modules and application setup:** [modules](#18-modules), [CommonJS and ESM](#19-commonjs-vs-esm), [module resolution](#20-module-resolution-and-package-boundaries), [dependencies](#22-dependency-management), [configuration](#23-environment-and-configuration).
- **Processes and resources:** [process lifecycle](#24-process-identity-and-lifecycle), [graceful shutdown](#26-graceful-shutdown), [child processes and workers](#29-worker-threads-vs-child-processes), [resource leaks](#45-resource-leaks).
- **Buffers, streams and files:** [buffers](#30-buffers-binary-data-in-node), [streams](#34-streams-the-core-node-io-abstraction), [backpressure](#39-backpressure), [`pipeline()`](#40-pipeline), [safe filesystem boundaries](#47-safe-filesystem-boundaries), [streaming CLI](#51-building-a-streaming-cli).
- **Memory and performance:** [memory model](#57-memory-heap-vs-external-memory), [memory leaks](#59-diagnosing-memory-leaks), [event-loop latency](#60-event-loop-latency), [measurement](#62-performance-measurement), [profiling](#63-profiling).
- **Testing and concurrency:** [built-in test runner](#67-testing-with-the-built-in-test-runner), [real I/O tests](#69-test-real-io-when-it-matters), [race conditions](#70-concurrency-and-race-conditions), [resource limits](#71-resource-limits).
- **Security and production:** [process boundaries](#73-security-process-and-runtime-boundaries), [supply-chain security](#74-dependency-and-supply-chain-security), [failure modes](#76-common-node-failure-modes), [production architecture](#77-a-production-node-process-architecture), [labs](#79-practical-labs), [checklist](#80-production-checklist), [official references](#82-official-nodejs-references).

For HTTP server construction, use the [raw Node.js web server guide](node-http-server-guide.md) or the [Express production guide](express-production-guide.md).

---

## 1. What Node.js Actually Is

Node.js is a JavaScript runtime built around the V8 JavaScript engine plus native runtime APIs.

A useful mental model is:

```text
Your JavaScript / TypeScript
          |
          v
       Node.js
   +------+------+
   |             |
  V8          Node APIs
   |             |
 JS execution   fs, streams, timers,
                processes, crypto,
                workers, child_process
          |
          v
      OS / kernel
```

Node is not JavaScript itself. V8 executes JavaScript; Node supplies the runtime environment around it.

Node gives application code access to capabilities that browser JavaScript normally does not have:

- filesystem I/O
- processes and signals
- environment variables
- stdin/stdout/stderr
- TCP sockets
- DNS
- streams
- buffers and binary data
- worker threads
- child processes
- timers
- cryptographic primitives
- diagnostics and profiling APIs

### The key engineering idea

Node is best understood as an **event-driven runtime for coordinating JavaScript execution with operating-system resources**.

That means you should be able to answer:

1. Where does this code execute?
2. What resource is it waiting on?
3. Does it block the JavaScript thread?
4. Who owns the resource?
5. How is completion signaled?
6. What happens on cancellation or failure?
7. What happens under concurrency and load?

---

## 2. V8: The JavaScript Engine

V8 is responsible for executing JavaScript.

Conceptually:

```text
source code
   |
   v
parse
   |
   v
bytecode / execution
   |
   v
JIT optimization
   |
   v
optimized machine code
```

V8 also manages JavaScript memory and garbage collection.

### Important distinction

The V8 heap is **not the same thing as total process memory**.

A Node process can consume memory through:

- V8 heap
- external/native allocations
- `Buffer` memory
- worker-thread heaps
- native libraries
- thread stacks
- OS resources
- memory-mapped files

Therefore:

```text
heap usage looks healthy
        !=
process memory must be healthy
```

### Practical consequence

When diagnosing memory growth, inspect both JavaScript heap behavior and process-level memory.

---

## 3. The Node Runtime Architecture

A simplified architecture is:

```text
                    Node process
                         |
        +----------------+----------------+
        |                                 |
       V8                              Node APIs
        |                                 |
 JavaScript execution        +------------+------------+
                              |            |            |
                            libuv       native       OS APIs
                              |
                        event loop / I/O
```

Not every asynchronous operation works the same way.

For example:

- sockets commonly rely on OS readiness/completion facilities
- filesystem operations may use libuv's worker pool
- CPU-heavy JavaScript runs on a JavaScript execution thread unless explicitly moved to workers/processes

The important mental model is **not** "Node sends everything to a thread pool."

Instead:

```text
JavaScript starts operation
        |
        +--> OS async facility
        |
        +--> libuv worker pool where appropriate
        |
        v
completion becomes runnable
        |
        v
JavaScript continuation executes
```

---

## 4. libuv

libuv is a major native component underneath Node's asynchronous runtime.

It provides cross-platform infrastructure for:

- event polling
- asynchronous I/O integration
- filesystem operations
- DNS-related operations
- timers
- handles and resource lifecycle
- a worker pool for selected operations

You do not normally call libuv directly. You reason about its consequences through Node APIs.

### Why this matters

When an operation appears asynchronous, ask:

```text
Is the JavaScript thread blocked?
Is the operation handled by the OS?
Does it consume libuv worker-pool capacity?
Can enough concurrent work exhaust another resource?
```

That is much more useful than memorizing internals without connecting them to production behavior.

---

*Figure: Node.js runs JavaScript on one thread in V8. Slow work such as file and DNS calls goes to libuv's thread pool or the operating system, and results come back as callbacks on the event loop.*

```mermaid
flowchart LR
    JS["your JavaScript<br>(one thread, V8)"] --> B["Node.js bindings<br>fs, net, crypto"]
    B --> UV["libuv event loop"]
    UV --> OS["OS async I/O<br>sockets (epoll, kqueue)"]
    UV --> TP["thread pool (4)<br>fs, dns.lookup, crypto, zlib"]
    OS -- "ready" --> UV
    TP -- "done" --> UV
    UV -- "callback" --> JS
```

## 5. One Process, One JavaScript Execution Context

A normal Node application starts as an operating-system process.

That process owns resources such as:

- V8 heap
- event loop
- file descriptors
- environment
- timers
- streams
- child processes
- worker threads

If you run three Node processes, you have three separate JavaScript heaps:

```text
process A --> heap A
process B --> heap B
process C --> heap C
```

An in-memory object is therefore not shared across processes.

This matters for:

- caches
- locks
- rate limits
- queues
- session state
- counters

If state must be shared across instances, put it in an external system or explicitly use an IPC/shared-memory design.

---

## 6. The Call Stack

Synchronous JavaScript execution uses the call stack.

```js
function first() {
  second();
}

function second() {
  console.log('hello');
}

first();
```

Conceptually:

```text
first()
  -> second()
       -> console.log()
       <- return
  <- return
```

While synchronous JavaScript is executing, that execution context owns the JavaScript thread.

A large synchronous loop therefore affects unrelated work.

```js
function blockFor(seconds) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {}
}

blockFor(5);
```

For those five seconds, the event loop cannot execute other JavaScript callbacks on that thread.

---

## 7. The Event Loop

The event loop is the mechanism Node uses to coordinate asynchronous work with JavaScript execution.

A simplified lifecycle is:

```text
run synchronous JavaScript
        |
        v
start async operation
        |
        v
JavaScript continues
        |
        v
external operation progresses
        |
        v
completion becomes runnable
        |
        v
callback / continuation executes
```

The event loop does **not** make CPU-bound JavaScript parallel.

### The most useful mental model

There is finite JavaScript execution capacity.

If one callback spends 500 ms doing CPU work, other callbacks waiting for that JavaScript thread are delayed.

Therefore production Node systems care about:

- event-loop latency
- CPU saturation
- synchronous work
- callback duration
- microtask pressure
- queue depth

---

## 8. Event Loop Phases

Node's event loop has phases associated with timers, pending callbacks, polling for I/O, immediate callbacks, and close callbacks.

You do not need to memorize implementation trivia, but you should understand why these primitives can behave differently:

```js
setTimeout(fn, 0);
setImmediate(fn);
queueMicrotask(fn);
Promise.resolve().then(fn);
```

Their ordering depends on context and event-loop state.

### A useful experiment

```js
console.log('sync');

setTimeout(() => console.log('timeout'), 0);
setImmediate(() => console.log('immediate'));
Promise.resolve().then(() => console.log('promise'));
queueMicrotask(() => console.log('microtask'));
```

Run small experiments instead of relying on a simplistic rule such as "setImmediate always comes before setTimeout".

---

*Figure: each turn of the event loop visits its phases in order, and after every callback Node.js drains the `process.nextTick` queue and then the promise microtask queue.*

```mermaid
flowchart TD
    T["timers<br>setTimeout, setInterval"] --> PC["pending callbacks"]
    PC --> POLL["poll<br>I/O callbacks, wait for I/O"]
    POLL --> CHK["check<br>setImmediate"]
    CHK --> CL["close callbacks"]
    CL --> T
    MQ["after each callback:<br>nextTick queue, then promise microtasks"] -.-> T
    MQ -.-> POLL
    MQ -.-> CHK
```

## 9. Microtasks and Promise Continuations

Promise continuations and `queueMicrotask()` run as microtasks.

```js
console.log('A');

Promise.resolve().then(() => console.log('B'));
queueMicrotask(() => console.log('C'));

console.log('D');
```

The synchronous statements execute first:

```text
A
D
```

then microtasks are processed.

### Why this matters

Microtasks can themselves consume meaningful CPU time.

A system can therefore experience event-loop delay even when no obvious synchronous `while` loop exists.

Avoid constructing enormous microtask workloads in latency-sensitive paths.

---

## 10. Timers Are Scheduling Thresholds

```js
setTimeout(() => {
  console.log('later');
}, 100);
```

The delay is not a guarantee that the callback executes exactly at 100 ms.

If the JavaScript thread is busy:

```text
callback running for 2 seconds
        |
100ms timer becomes eligible
        |
callback still cannot run
        |
2 seconds later
        |
timer callback runs
```

This is why event-loop delay should be measured rather than inferred from timer configuration.

---

## 11. Blocking vs Non-Blocking APIs

Prefer asynchronous APIs when the operation can be slow.

Bad for a latency-sensitive path:

```js
import fs from 'node:fs';

const data = fs.readFileSync('large.json', 'utf8');
```

Asynchronous version:

```js
import { readFile } from 'node:fs/promises';

const data = await readFile('large.json', 'utf8');
```

The async version allows the JavaScript thread to continue doing other work while the filesystem operation is handled asynchronously.

### Important nuance

"Async" does not mean "free".

The operation still consumes:

- memory
- file descriptors
- OS resources
- libuv worker-pool capacity where applicable
- downstream resources

Concurrency must still be controlled.

---

## 12. Callbacks

Callbacks are the foundational Node asynchronous pattern.

Modern code usually prefers promises, but understanding callbacks is still important because many APIs and legacy systems use them.

```js
import fs from 'node:fs';

fs.readFile('data.txt', 'utf8', (error, data) => {
  if (error) {
    console.error(error);
    return;
  }

  console.log(data);
});
```

The conventional shape is:

```text
(error, result)
```

### Common callback problems

- nested control flow
- inconsistent error handling
- callback invoked more than once
- forgotten callback invocation
- resource cleanup scattered across branches

Promises provide a more composable abstraction for most application code.

---

## 13. Promises

A Promise represents a future result.

```js
const result = await doSomething();
```

The Promise itself does not perform the operation. The underlying operation and runtime determine how the work progresses.

### Composition

Sequential:

```js
const user = await loadUser(id);
const permissions = await loadPermissions(id);
```

Concurrent when independent:

```js
const [user, permissions] = await Promise.all([
  loadUser(id),
  loadPermissions(id),
]);
```

### Failure

`Promise.all()` rejects when one member rejects.

When you need every outcome:

```js
const results = await Promise.allSettled(tasks);
```

Choose the primitive based on business semantics rather than habit.

---

## 14. Async/Await

`async/await` makes asynchronous control flow readable.

```js
async function loadProfile(id) {
  const user = await loadUser(id);
  const preferences = await loadPreferences(id);

  return { user, preferences };
}
```

The critical mental model is:

```text
await Promise
      |
      v
async function yields
      |
other JavaScript can run
      |
Promise settles
      |
continuation resumes
```

`await` does not freeze the entire Node process.

---

## 15. Sequential vs Concurrent Work

Do not accidentally serialize independent operations.

```js
// unnecessarily sequential
const a = await getA();
const b = await getB();
```

If independent:

```js
const [a, b] = await Promise.all([getA(), getB()]);
```

But avoid this:

```js
await Promise.all(
  millionItems.map(item => process(item)),
);
```

This can create:

- huge memory usage
- excessive downstream connections
- CPU contention
- queue explosions
- rate-limit failures

Use bounded concurrency instead.

```js
async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;

  async function worker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );

  return results;
}
```

The important concept is not the helper itself. It is **bounded work-in-flight**.

---

## 16. Error Propagation

Define failure paths explicitly.

```js
async function run() {
  try {
    return await operation();
  } catch (error) {
    logger.error({ error }, 'operation failed');
    throw error;
  }
}
```

Do not silently swallow failures:

```js
try {
  await operation();
} catch {
  // dangerous if failure matters
}
```

If failure is intentionally ignored, make the reason explicit and observable.

---

## 17. EventEmitter

`EventEmitter` is Node's process-local event abstraction.

```js
import { EventEmitter } from 'node:events';

const bus = new EventEmitter();

bus.on('job.completed', job => {
  console.log(job.id);
});

bus.emit('job.completed', { id: 'job-123' });
```

### Important properties

Listeners are local to the process and listener execution has ordinary JavaScript consequences.

An EventEmitter is **not** a durable message broker.

It does not automatically give you:

- persistence
- replay
- distributed delivery
- consumer groups
- cross-process guarantees

### Listener lifecycle

```js
const handler = value => console.log(value);

bus.on('value', handler);
bus.off('value', handler);
```

Forgetting to remove dynamically registered listeners can cause memory leaks.

### Error events

Be deliberate with error events. An unhandled `'error'` event can terminate a process.

---

## 18. Modules

Node supports both CommonJS and ECMAScript modules.

CommonJS:

```js
const fs = require('node:fs');

module.exports = { run };
```

ES modules:

```js
import fs from 'node:fs';

export function run() {}
```

For modern TypeScript/JavaScript projects, establish one module strategy and understand the package configuration that controls it.

---

## 19. CommonJS vs ESM

### CommonJS

```js
const { readFile } = require('node:fs/promises');
module.exports = { readFile };
```

### ESM

```js
import { readFile } from 'node:fs/promises';
export { readFile };
```

Differences affect:

- loading semantics
- interoperability
- package resolution
- `import.meta`
- top-level `await`
- file extensions
- package `type`
- conditional exports

Do not mix module systems casually across a large codebase. Define a deliberate boundary.

---

## 20. Module Resolution and Package Boundaries

Node must resolve an import to a real module.

```js
import { parse } from './parser.js';
import fs from 'node:fs';
import z from 'some-package';
```

These involve different resolution paths.

For packages, modern `package.json` fields such as `exports` and `imports` can control what consumers are allowed to import.

Example:

```json
{
  "name": "my-package",
  "type": "module",
  "exports": {
    ".": "./dist/index.js"
  }
}
```

A strong package boundary prevents consumers from depending on arbitrary internal files.

---

## 21. package.json and the Node Ecosystem

A production Node package should clearly define:

- package name
- module type
- entry points
- scripts
- runtime dependencies
- development dependencies
- supported Node versions
- package manager expectations

Example:

```json
{
  "name": "example-service",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=20"
  },
  "scripts": {
    "test": "node --test",
    "start": "node dist/index.js"
  }
}
```

The exact version should match the project's supported runtime policy rather than copying a version blindly.

---

## 22. Dependency Management

A Node production build is a dependency graph, not just your source code.

Understand:

```text
application
  |
  +-- direct dependency A
  |      |
  |      +-- transitive dependency X
  |
  +-- direct dependency B
```

Important practices:

- commit the lockfile
- use reproducible installs in CI
- distinguish production and development dependencies
- audit dependencies
- remove unused packages
- pin/constraint runtime versions
- review install scripts and native dependencies

Supply-chain security is part of Node engineering, not an optional DevSecOps topic.

---

## 23. Environment and Configuration

Node exposes environment variables through `process.env`.

```js
const port = Number(process.env.PORT ?? 3000);
```

Do not treat environment variables as typed data automatically.

A better approach validates configuration at startup:

```js
const config = {
  port: Number(process.env.PORT),
  logLevel: process.env.LOG_LEVEL ?? 'info',
};

if (!Number.isInteger(config.port) || config.port <= 0) {
  throw new Error('Invalid PORT');
}
```

Configuration should fail fast when required values are missing or malformed.

Never commit secrets into source control.

---

## 24. Process Identity and Lifecycle

Node exposes process information through `process`.

```js
console.log(process.pid);
console.log(process.ppid);
console.log(process.cwd());
console.log(process.version);
```

Useful process concepts include:

- PID / parent PID
- current working directory
- environment
- exit code
- signals
- standard streams
- resource usage

A production process should have a clearly defined startup and shutdown lifecycle.

---

## 25. Signals

Operating systems can deliver signals to processes.

Node can listen for selected signals:

```js
process.on('SIGTERM', () => {
  console.log('shutdown requested');
});
```

Typical operational flow:

```text
SIGTERM
  |
  v
stop accepting new work
  |
  v
drain active work
  |
  v
close resources
  |
  v
exit
```

Do not assume every signal behaves identically across operating systems and environments.

---

## 26. Graceful Shutdown

A real service owns resources that must be released.

```js
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`received ${signal}`);

  await stopConsumers();
  await drainWork();
  await closeDatabase();
  await closeRedis();
}

process.once('SIGTERM', () => {
  shutdown('SIGTERM')
    .then(() => process.exit(0))
    .catch(error => {
      console.error(error);
      process.exit(1);
    });
});
```

### Production requirements

Shutdown should be:

- idempotent
- bounded by a deadline
- observable
- ordered by dependency
- safe if triggered twice

A useful model is:

```text
stop new work
→ finish or cancel active work
→ flush important telemetry
→ close resources
→ exit
```

---

*Figure: on SIGTERM a server stops accepting connections, finishes in-flight requests, closes pools, and exits. A timer forces the exit if draining takes too long.*

```mermaid
sequenceDiagram
    participant K as Orchestrator
    participant P as Node.js process
    participant S as http.Server
    participant DB as DB pool
    K->>P: SIGTERM
    P->>S: server.close() (stop accepting)
    P->>P: start 10 s force-exit timer
    S-->>P: last in-flight request finished
    P->>DB: pool.end()
    P->>K: process.exit(0)
```

## 27. Child Processes

Use child processes when another operating-system program should execute separately.

```js
import { spawn } from 'node:child_process';

const child = spawn('node', ['worker.js'], {
  stdio: ['ignore', 'pipe', 'pipe'],
});

child.stdout.on('data', chunk => {
  process.stdout.write(chunk);
});

child.stderr.on('data', chunk => {
  process.stderr.write(chunk);
});
```

### Why child processes are useful

They provide isolation from the parent JavaScript heap and can run:

- command-line tools
- native programs
- separate Node applications
- CPU-heavy or failure-prone workloads

### Security rule

Prefer argument arrays and avoid shell interpretation when input is untrusted.

Dangerous pattern:

```js
exec(`tool ${untrustedInput}`);
```

Safer pattern:

```js
spawn('tool', [validatedArgument], {
  shell: false,
});
```

Validation is still required.

---

## 28. Worker Threads

Worker threads run JavaScript in separate threads within the same process.

They are useful for CPU-heavy JavaScript that would otherwise block the main event loop.

Main thread:

```js
import { Worker } from 'node:worker_threads';

const worker = new Worker(new URL('./worker.js', import.meta.url), {
  workerData: { value: 42 },
});

worker.on('message', result => {
  console.log('result:', result);
});
```

Worker:

```js
import { parentPort, workerData } from 'node:worker_threads';

const result = expensiveCalculation(workerData.value);
parentPort.postMessage(result);
```

### Worker costs

Workers are not free. Account for:

- memory
- startup cost
- message serialization/copying
- scheduling
- worker lifecycle
- pool sizing

For repeated CPU work, a bounded worker pool is usually more sensible than creating unlimited workers.

---

## 29. Worker Threads vs Child Processes

Use a worker thread when:

- JavaScript CPU work is the bottleneck
- sharing some memory is useful
- process-level isolation is unnecessary

Use a child process when:

- you need to execute another program
- stronger isolation is useful
- independent process lifecycle is desirable
- the workload can crash or behave badly without taking down the parent

Use multiple processes when you need independent application instances or want to use multiple CPU cores with process-level isolation.

There is no universally best option.

---

## 30. Buffers: Binary Data in Node

`Buffer` represents raw bytes.

```js
const value = Buffer.from('hello', 'utf8');

console.log(value);
console.log(value.length);
console.log(value.toString('utf8'));
```

The bytes for a string are not the same concept as the string itself.

```text
text
 ↓ encoding
bytes
 ↓ decoding
text
```

### Why Buffers matter

Buffers appear in:

- files
- streams
- sockets
- compression
- cryptographic operations
- binary protocols
- media processing

---

## 31. Buffer Allocation

Prefer explicit allocation semantics.

```js
const zeroed = Buffer.alloc(1024);
const fromText = Buffer.from('hello');
```

Be careful with APIs that may expose previously allocated memory or have different initialization behavior.

For security-sensitive data, understand exactly what memory is initialized and what guarantees exist around clearing it.

---

## 32. Encoding

Common encodings include:

- UTF-8
- hexadecimal
- Base64
- Base64URL

Example:

```js
const bytes = Buffer.from('hello', 'utf8');

console.log(bytes.toString('hex'));
console.log(bytes.toString('base64'));
```

Encoding is not encryption.

Base64 provides representation/transport compatibility, not confidentiality.

---

## 33. Buffer Slicing and Views

Buffers can expose views over existing memory.

```js
const original = Buffer.from('abcdef');
const view = original.subarray(1, 4);

console.log(view.toString()); // bcd
```

Because views may share memory, mutation semantics matter.

```js
view[0] = 0x58;
console.log(original.toString());
```

This is important when passing slices through high-throughput pipelines: understand whether you are copying bytes or sharing memory.

---

## 34. Streams: The Core Node I/O Abstraction

Streams process data incrementally instead of requiring the entire payload in memory.

Four important categories:

```text
Readable  -> data comes out
Writable  -> data goes in
Duplex    -> both directions
Transform -> reads and transforms into writes
```

A stream is valuable when the data set is larger than convenient memory or when processing should begin before the entire input exists.

---

## 35. Readable Streams

A readable stream produces data.

```js
import { createReadStream } from 'node:fs';

const input = createReadStream('large.log');

input.on('data', chunk => {
  console.log('chunk bytes:', chunk.length);
});

input.on('end', () => {
  console.log('done');
});
```

A chunk is not guaranteed to correspond to a logical application record.

If processing lines, messages, or records, you need framing/parsing logic.

---

## 36. Writable Streams

A writable stream consumes data.

```js
import { createWriteStream } from 'node:fs';

const output = createWriteStream('output.log');

output.write('hello\n');
output.write('world\n');
output.end();
```

A writable stream may signal that the producer should slow down.

That is backpressure.

---

## 37. Duplex Streams

A duplex stream can be read from and written to.

This is useful for bidirectional data flows.

The read and write sides have independent behavior even though they belong to one abstraction.

When designing systems around duplex streams, reason about:

- independent buffering
- shutdown of each direction
- errors
- backpressure
- half-open behavior

---

## 38. Transform Streams

A transform stream consumes one form of data and produces another.

```js
import { Transform } from 'node:stream';

const upper = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  },
});
```

Typical uses include:

- compression
- encryption/decryption pipelines
- parsing
- serialization
- data cleanup
- log processing

Keep transformations incremental whenever possible.

---

## 39. Backpressure

Backpressure is one of the most important Node I/O concepts.

Suppose:

```text
producer: 500 MB/s
consumer: 20 MB/s
```

If the producer is allowed to build an unlimited queue, memory eventually grows until the process fails.

Backpressure establishes a feedback mechanism:

```text
producer
   |
   v
buffer fills
   |
   v
consumer cannot keep up
   |
   v
producer slows / pauses
```

### Writable example

```js
function writeAll(stream, chunks) {
  return new Promise((resolve, reject) => {
    let index = 0;

    const writeNext = () => {
      while (index < chunks.length) {
        const canContinue = stream.write(chunks[index++]);

        if (!canContinue) {
          stream.once('drain', writeNext);
          return;
        }
      }

      stream.end(resolve);
    };

    stream.once('error', reject);
    writeNext();
  });
}
```

The exact implementation varies, but the principle is universal: **do not create unbounded in-memory work faster than the consumer can handle**.

---

## 40. `pipeline()`

For production stream composition, `pipeline()` is safer than manually wiring many event handlers.

```js
import { pipeline } from 'node:stream/promises';
import { createReadStream, createWriteStream } from 'node:fs';

await pipeline(
  createReadStream('input.txt'),
  transform,
  createWriteStream('output.txt'),
);
```

A pipeline coordinates completion and propagates failures through the chain.

This is especially useful for:

- large files
- compression
- uploads/downloads
- ETL-style processing
- media transformations

---

## 41. Stream Cancellation

Long-running streams should have a cancellation strategy.

```js
const controller = new AbortController();

await pipeline(source, transform, destination, {
  signal: controller.signal,
});

// later
controller.abort();
```

Cancellation should release resources rather than merely stop producing application results.

Think:

```text
cancel
→ stop producer
→ stop transform
→ close destination
→ release descriptors/resources
→ report cancellation
```

---

## 42. HighWaterMark and Buffering

Streams have buffering thresholds such as `highWaterMark`.

It is not a universal "maximum memory" for the entire stream. It controls buffering behavior for individual stream internals.

Increasing it can improve throughput in some workloads but also increases memory pressure.

Tune only after measuring:

- throughput
- latency
- memory
- downstream capacity

Do not blindly maximize buffers.

---

## 43. Filesystem APIs

Node provides callback, promise, and stream-oriented filesystem APIs.

Promise example:

```js
import { readFile, writeFile } from 'node:fs/promises';

const input = await readFile('input.txt', 'utf8');
await writeFile('output.txt', input.toUpperCase());
```

For large data:

```js
import { createReadStream, createWriteStream } from 'node:fs';
```

Choose the API based on data size and lifecycle requirements.

---

## 44. File Descriptors

A file descriptor is an OS-level handle to an open resource.

Files are only one example. Processes may hold descriptors for:

- files
- sockets
- pipes
- terminals

A process with too many open descriptors can fail even when JavaScript heap memory is fine.

### Production mental model

```text
open resource
    |
    v
file descriptor allocated
    |
    v
work
    |
    v
close/release
```

Every resource needs an owner and lifecycle.

---

## 45. Resource Leaks

Typical Node resource leaks include:

- unclosed file descriptors
- sockets that never close
- timers that remain active
- EventEmitter listeners
- streams left open
- child processes
- workers
- database connections

The general pattern is:

```text
acquire
→ use
→ release
```

If release is not guaranteed on both success and failure, you have a potential leak.

---

## 46. File Paths

Use `node:path` rather than manually concatenating platform-specific paths.

```js
import path from 'node:path';

const file = path.join('data', 'users', '123.json');
```

For absolute paths:

```js
const absolute = path.resolve('data', 'users', '123.json');
```

Never assume `/` and `\\` are interchangeable on every environment.

---

## 47. Safe Filesystem Boundaries

When a path contains user-controlled input, normalization alone is not enough.

A robust pattern is:

```text
untrusted path
     |
     v
resolve against allowed root
     |
     v
verify resulting path remains inside root
     |
     v
apply authorization
     |
     v
open resource
```

Also consider:

- symlinks
- permissions
- TOCTOU/race conditions
- file ownership
- private vs public directories
- special files

Path traversal is an application security problem, not merely a string-formatting problem.

---

## 48. Directory Operations

```js
import { mkdir, readdir } from 'node:fs/promises';

await mkdir('data/cache', { recursive: true });

const entries = await readdir('data/cache', {
  withFileTypes: true,
});
```

For large directories, understand that directory operations themselves can become expensive.

Do not repeatedly scan huge directories on hot paths when an index or external store is more appropriate.

---

## 49. File Watching

Node provides filesystem watching facilities.

```js
import { watch } from 'node:fs';

const watcher = watch('./config', (eventType, filename) => {
  console.log(eventType, filename);
});
```

Do not assume one filesystem event means one semantic change.

Editors and operating systems can produce multiple events for a single logical update.

Production watchers should debounce/coalesce events and handle watcher errors.

---

## 50. Standard Input, Output, and Error

Node exposes standard streams through `process`.

```js
process.stdin;
process.stdout;
process.stderr;
```

Write output without unnecessary buffering:

```js
process.stdout.write('hello\n');
process.stderr.write('error\n');
```

### Why this matters

CLI programs often behave as Unix pipeline components:

```text
producer | node transform.js | consumer
```

A well-designed CLI respects streaming and backpressure rather than reading all input into memory.

---

## 51. Building a Streaming CLI

Example:

```js
import { Transform } from 'node:stream';

const upper = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  },
});

process.stdin.pipe(upper).pipe(process.stdout);
```

This can process arbitrarily large input without constructing one giant string in memory.

For robust production tooling, use `pipeline()` and handle cancellation/errors explicitly.

---

## 52. AbortController and Cancellation

`AbortController` provides a standard cancellation signal.

```js
const controller = new AbortController();

const timeout = setTimeout(() => {
  controller.abort(new Error('timed out'));
}, 5000);

try {
  await doAsyncWork({ signal: controller.signal });
} finally {
  clearTimeout(timeout);
}
```

Cancellation is not the same as failure.

Useful categories are:

```text
success
failure
cancellation
timeout
```

Your APIs should preserve those distinctions where they affect behavior.

---

## 53. Timeouts and Deadlines

An operation that can wait forever is a production risk.

A timeout should have an explicit owner.

```js
async function withTimeout(operation, ms) {
  const controller = new AbortController();

  const timer = setTimeout(() => {
    controller.abort(new Error('deadline exceeded'));
  }, ms);

  try {
    return await operation(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}
```

A timeout should trigger cancellation where supported rather than merely ignoring the eventual result.

---

## 54. Error Types and Error Causes

Use meaningful errors.

```js
throw new Error('Unable to load configuration');
```

When wrapping an underlying error, preserve the cause:

```js
throw new Error('Configuration load failed', {
  cause: error,
});
```

This lets logging and diagnostics retain the original failure chain.

Avoid logging and rethrowing the same error at every layer. Establish ownership of error reporting.

---

## 55. Uncaught Exceptions

An uncaught exception means normal application control flow was not able to handle the failure.

```js
process.on('uncaughtException', error => {
  console.error(error);
  process.exit(1);
});
```

Do not treat this as a normal recovery mechanism.

After an unexpected process-wide invariant failure, continuing may leave the application in an unknown state.

A safer operational pattern is usually:

```text
unexpected fatal error
→ record diagnostics
→ stop accepting work
→ exit
→ supervisor restarts process
```

---

## 56. Unhandled Promise Rejections

A rejected Promise without an appropriate handler is a correctness problem.

Bad:

```js
async function run() {
  throw new Error('boom');
}

run();
```

Better:

```js
run().catch(error => {
  console.error(error);
});
```

At application boundaries, establish a top-level failure policy.

Do not use global rejection handlers to hide programming errors.

---

## 57. Memory: Heap vs External Memory

A useful diagnostic model is:

```text
Node process memory
├── V8 heap
├── ArrayBuffer / Buffer-related memory
├── native allocations
├── worker memory
├── stacks
└── OS mappings/resources
```

A process can therefore show rising RSS while JavaScript heap appears stable.

Investigate the whole process, not only heap snapshots.

---

## 58. Garbage Collection

Garbage collection reclaims memory for objects that are no longer reachable.

It does not fix a logical retention problem.

Example leak:

```js
const cache = new Map();

function remember(key, value) {
  cache.set(key, value);
}
```

If keys grow forever, objects remain reachable and cannot be reclaimed.

Other retention sources:

- global arrays
- closures
- listeners
- caches
- timers
- pending Promises

The question is not simply "is GC running?" but "why is this object still reachable?"

---

## 59. Diagnosing Memory Leaks

A useful workflow:

```text
observe RSS / heap trend
        |
        v
reproduce under controlled load
        |
        v
capture heap snapshots
        |
        v
compare retained objects
        |
        v
find retention path
        |
        v
fix ownership/lifecycle
        |
        v
repeat test
```

Look for objects whose count or retained size increases between comparable snapshots.

Do not assume every memory increase is a leak; caches and legitimate working sets can grow by design.

---

## 60. Event-Loop Latency

Node applications can be I/O-heavy and still experience severe latency when JavaScript is blocked.

Measure event-loop delay rather than assuming the event loop is healthy.

The `node:perf_hooks` APIs can help measure runtime behavior.

Conceptually:

```text
CPU-heavy callback
      |
      v
event loop cannot advance normally
      |
      v
callbacks wait
      |
      v
latency increases
```

This is often more actionable than looking only at average CPU utilization.

---

## 61. CPU-Bound Work

CPU-heavy code blocks the JavaScript execution thread.

Example:

```js
function hashHugeDataset(data) {
  let result = 0;

  for (let i = 0; i < data.length; i++) {
    result ^= data.charCodeAt(i);
  }

  return result;
}
```

If this runs for hundreds of milliseconds or seconds, unrelated JavaScript work is delayed.

Options include:

- optimize the algorithm
- batch work
- move CPU work to worker threads
- use child processes
- use an external compute service

Measure before choosing.

---

## 62. Performance Measurement

Do not optimize from intuition.

Measure:

- throughput
- latency percentiles
- CPU
- RSS
- heap usage
- event-loop delay
- garbage collection behavior
- file descriptor counts
- worker count
- queue depth

A simple timing measurement:

```js
const start = performance.now();

await operation();

const elapsed = performance.now() - start;
console.log(`elapsed=${elapsed.toFixed(2)}ms`);
```

For production systems, use structured metrics/traces rather than ad-hoc logs alone.

---

## 63. Profiling

Profiling answers "where is time or memory going?"

Useful tools include:

- Node inspector
- CPU profiles
- heap snapshots
- flame graphs
- `node:perf_hooks`
- process resource usage

The workflow is:

```text
symptom
→ measure
→ profile
→ identify hotspot
→ change
→ benchmark
→ verify
```

Never assume the most visible function is the actual bottleneck.

---

## 64. Node Inspector

Node can expose debugging and inspection facilities.

For example:

```bash
node --inspect app.js
```

This enables inspection through compatible developer tooling.

Use inspector access carefully in production. Debugging interfaces can expose powerful process capabilities and should never be casually exposed to untrusted networks.

---

## 65. Async Context

Asynchronous work can cross many callbacks and Promise continuations.

Node provides facilities such as `AsyncLocalStorage` for associating context with asynchronous execution.

Example:

```js
import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage();

function runWithRequestId(id, fn) {
  storage.run({ id }, fn);
}

function currentRequestId() {
  return storage.getStore()?.id;
}
```

This is useful for:

- correlation IDs
- request-scoped metadata
- tracing context
- structured logging context

Do not use it as a replacement for explicit business data flow when the data is actually part of business logic.

---

## 66. Diagnostics Channels

Node provides diagnostic mechanisms for instrumentation and observability integrations.

The important architectural principle is to keep observability concerns from becoming tightly coupled to business logic.

A good system can answer:

```text
Which operation happened?
Which process handled it?
How long did it take?
What resources did it consume?
Why did it fail?
Which downstream operation caused the delay?
```

Use structured logs, metrics, and traces together.

---

## 67. Testing with the Built-In Test Runner

Modern Node includes a built-in test runner.

```js
import test from 'node:test';
import assert from 'node:assert/strict';

test('adds numbers', () => {
  assert.equal(2 + 3, 5);
});
```

Run with:

```bash
node --test
```

This is useful for testing Node primitives without automatically introducing another test framework.

---

## 68. Testing Asynchronous Code

Async tests should await the work being tested.

```js
test('loads configuration', async () => {
  const result = await loadConfig();
  assert.equal(result.environment, 'test');
});
```

A test that forgets to await asynchronous work can produce false positives.

Test failure paths too:

```js
test('rejects invalid input', async () => {
  await assert.rejects(
    () => parseConfig('bad'),
    /invalid/i,
  );
});
```

---

## 69. Test Real I/O When It Matters

Do not mock every filesystem or stream operation by default.

A useful testing pyramid includes:

```text
pure unit tests
      |
      v
component tests
      |
      v
real filesystem / process integration tests
      |
      v
end-to-end tests
```

For Node systems, real I/O tests are particularly valuable for discovering:

- file descriptor leaks
- stream lifecycle bugs
- path assumptions
- process cleanup problems
- timing/race issues

Use temporary directories and isolated resources in tests.

---

## 70. Concurrency and Race Conditions

Node's JavaScript execution is not automatically free of races.

You can still have logical races between asynchronous operations.

Example:

```js
let balance = 100;

async function spend(amount) {
  const current = balance;
  await someAsyncOperation();
  balance = current - amount;
}
```

Two concurrent calls can read the same value and overwrite each other's result.

Concurrency safety requires explicit design:

- serialization
- locks where appropriate
- atomic external operations
- transactions
- optimistic concurrency
- idempotency

Single-threaded JavaScript does not eliminate asynchronous race conditions.

---

## 71. Resource Limits

Node processes are constrained by more than CPU and heap.

Watch:

- file descriptors
- sockets
- child processes
- worker threads
- memory
- CPU
- timers
- external service connections
- database pool connections

A service can be healthy at low traffic and fail at high traffic because one resource reaches its limit.

### Capacity equation mindset

If each operation holds 2 connections and 500 operations run concurrently:

```text
required connections ≈ 1000
```

If the database pool permits 50, the rest wait.

Concurrency must be designed across the whole dependency chain.

---

## 72. Backpressure Beyond Streams

The same concept applies outside streams.

```text
incoming work
     |
     v
bounded queue
     |
     v
workers
     |
     v
downstream dependency
```

Without bounds, every queue becomes a memory-growth mechanism.

Apply limits to:

- concurrent Promises
- worker jobs
- child processes
- filesystem operations
- external calls
- internal queues

When the system is saturated, choose deliberately between:

- waiting
- rejecting
- shedding work
- retrying later
- degrading functionality

---

## 73. Security: Process and Runtime Boundaries

Node applications should follow least privilege.

Avoid running as a more privileged OS user than necessary.

Protect:

- environment variables
- secret files
- Unix sockets
- debug/inspector ports
- temporary files
- child-process interfaces
- filesystem paths

Do not expose debugging interfaces publicly.

Do not execute shell commands with untrusted input.

Do not load arbitrary modules or paths based on user input.

---

## 74. Dependency and Supply-Chain Security

A compromised dependency can execute code during installation or runtime.

Production practices include:

- lockfiles
- dependency review
- automated vulnerability scanning
- minimal dependencies
- trusted registries
- reproducible builds
- CI checks
- controlled upgrade processes

Treat `package.json` and lockfiles as part of the application's security boundary.

---

## 75. Secrets

Do not hard-code secrets:

```js
const API_KEY = 'super-secret-key'; // wrong
```

Prefer environment or a dedicated secret-management system:

```js
const apiKey = process.env.API_KEY;
```

But environment variables are still sensitive data. Avoid printing them into logs, crash reports, or diagnostics.

Secret handling should define:

```text
source
→ load
→ validate
→ use
→ avoid accidental exposure
→ rotate
```

---

## 76. Common Node Failure Modes

### Event-loop blocking

```text
CPU-heavy JavaScript
→ callbacks delayed
→ latency spike
```

### Unbounded Promise concurrency

```text
huge input
→ Promise.all(all)
→ memory/dependency exhaustion
```

### Stream backpressure ignored

```text
fast producer
→ slow consumer
→ memory growth
```

### Resource leak

```text
open resource
→ missing cleanup
→ descriptors/connections grow
```

### Memory retention

```text
cache/listener/global reference
→ objects remain reachable
→ heap grows
```

### Worker explosion

```text
one worker per task
→ too many threads
→ CPU/memory contention
```

### Child-process explosion

```text
unbounded spawn()
→ process table/resource exhaustion
```

### Graceful shutdown failure

```text
SIGTERM
→ process exits immediately
→ work/resource corruption or loss
```

---

## 77. A Production Node Process Architecture

A robust Node application should have an explicit lifecycle:

```text
startup
  |
  +--> validate configuration
  +--> initialize logging
  +--> initialize dependencies
  +--> start workers/consumers
  |
  v
ready
  |
  +--> process work
  +--> observe metrics
  +--> enforce limits
  |
  v
shutdown requested
  |
  +--> stop new work
  +--> drain/cancel active work
  +--> flush critical telemetry
  +--> close resources
  |
  v
exit
```

The exact topology depends on whether the process is:

- CLI
- worker
- queue consumer
- scheduler
- file processor
- long-running service

The runtime principles remain the same.

---

## 78. Node Internals You Should Be Able to Explain

To work confidently with Node, you should be able to explain these without hand-waving:

### Runtime

- V8
- libuv
- event loop
- call stack
- microtasks
- timers
- asynchronous callbacks

### Concurrency

- concurrency vs parallelism
- Promise scheduling
- bounded concurrency
- worker threads
- child processes
- multi-process execution
- race conditions

### I/O

- filesystem APIs
- file descriptors
- buffers
- streams
- backpressure
- `pipeline()`
- stdin/stdout/stderr
- resource lifecycle

### Memory

- V8 heap
- external memory
- garbage collection
- object retention
- RSS
- memory leaks

### Operations

- signals
- graceful shutdown
- timeouts
- cancellation
- diagnostics
- profiling
- event-loop latency

---

## 79. Practical Labs

Do not learn these topics only by reading. Build small experiments.

### Lab 1 — Event-loop ordering

Write a script containing:

- synchronous logs
- `queueMicrotask`
- resolved Promise
- `setTimeout`
- `setImmediate`

Predict the output, run it, and explain the result.

### Lab 2 — Event-loop blocking

Create a CPU loop that blocks for 1–3 seconds. Run a timer alongside it and observe the delay.

### Lab 3 — Bounded concurrency

Process 10,000 simulated asynchronous jobs with concurrency limits of 5, 20, and 100. Measure memory and elapsed time.

### Lab 4 — Buffer inspection

Create a UTF-8 string, inspect its bytes, encode it as Base64 and hex, then decode it back.

### Lab 5 — Streaming copy

Copy a multi-gigabyte file with `createReadStream()` and `createWriteStream()`. Compare memory usage against `readFile()` + `writeFile()`.

### Lab 6 — Backpressure

Create a deliberately slow writable stream and a fast producer. Observe what happens when writes ignore versus respect the `drain` signal.

### Lab 7 — Transform pipeline

Build a pipeline that reads a large log, transforms each chunk, and writes the result without loading the whole file.

### Lab 8 — Worker thread

Move an intentionally expensive calculation to a worker and compare event-loop responsiveness with and without the worker.

### Lab 9 — Child process

Spawn a child process, stream stdout/stderr, send it input, and terminate it cleanly.

### Lab 10 — Graceful shutdown

Create a process that owns a stream, timer, worker, and child process. Implement SIGTERM handling that stops new work and releases every resource.

### Lab 11 — Memory leak

Create a deliberately unbounded Map cache. Run repeated work, observe heap growth, then implement bounded eviction and verify the trend.

### Lab 12 — Async race

Create two concurrent operations that update shared state incorrectly. Reproduce the race, then fix it using a safe serialization or atomic strategy.

### Lab 13 — Node test runner

Test:

- synchronous code
- async code
- rejected Promises
- stream processing
- temporary filesystem operations

### Lab 14 — Profiling

Create a CPU-heavy function, profile it, identify the hotspot, optimize it, and compare before/after measurements.

---

## 80. Production Checklist

### Runtime

- [ ] Node runtime version is explicitly supported
- [ ] module system is deliberate
- [ ] package boundaries are clear
- [ ] dependency installation is reproducible

### Async execution

- [ ] no accidental blocking operations on hot paths
- [ ] Promise concurrency is bounded
- [ ] cancellation exists for long-running operations
- [ ] timeouts/deadlines are defined
- [ ] failures propagate correctly

### Streams and I/O

- [ ] large payloads use streaming where appropriate
- [ ] backpressure is respected
- [ ] stream errors are handled
- [ ] `pipeline()` is used where appropriate
- [ ] file descriptors/resources are released

### Processes/workers

- [ ] worker counts are bounded
- [ ] child processes are controlled
- [ ] untrusted input never becomes shell syntax
- [ ] process signals have a lifecycle policy
- [ ] graceful shutdown is tested

### Memory

- [ ] caches have limits/eviction
- [ ] heap growth is observable
- [ ] RSS is monitored
- [ ] memory-heavy paths are measured

### Diagnostics

- [ ] structured logs exist
- [ ] correlation context is available where needed
- [ ] latency/throughput metrics exist
- [ ] event-loop health is observable
- [ ] CPU and memory profiling is possible

### Security

- [ ] secrets are externalized
- [ ] debug/inspector interfaces are protected
- [ ] dependencies are scanned/reviewed
- [ ] process privileges are minimized
- [ ] filesystem and child-process boundaries are validated

### Testing

- [ ] unit tests
- [ ] async failure tests
- [ ] stream tests
- [ ] real I/O integration tests
- [ ] process/worker lifecycle tests
- [ ] shutdown tests
- [ ] load/performance tests for critical paths

---

## 81. Node.js Mental Model — The Short Version

Keep this model in your head:

```text
                         NODE PROCESS
                              |
          +-------------------+-------------------+
          |                                       |
         V8                                    Node APIs
          |                                       |
   JavaScript execution             +-------------+-------------+
          |                          |       |       |      |     |
          |                         fs    streams  timers workers child_process
          |                          |       |       |      |     |
          +--------------------------+-------+-------+------+-----+
                                             |
                                           libuv
                                             |
                                      OS / kernel resources
```

Then ask five questions for every piece of code:

```text
1. Is this JavaScript CPU work?
2. Is this waiting on I/O?
3. Where is the data buffered?
4. What resource is acquired and who releases it?
5. What happens when work is slow, cancelled, duplicated, or fails?
```

That mental model is the foundation for writing Node applications that remain understandable and reliable under production load.

---

## 82. Official Node.js References

Use the official Node.js API documentation as the reference when behavior depends on the exact runtime version.

- Node.js API documentation: https://nodejs.org/api/
- Events: https://nodejs.org/api/events.html
- Worker threads: https://nodejs.org/api/worker_threads.html
- Child processes: https://nodejs.org/api/child_process.html
- Process: https://nodejs.org/api/process.html
- Streams: https://nodejs.org/api/stream.html
- Filesystem: https://nodejs.org/api/fs.html
- Path: https://nodejs.org/api/path.html
- Buffer: https://nodejs.org/api/buffer.html
- Modules: https://nodejs.org/api/modules.html
- ECMAScript modules: https://nodejs.org/api/esm.html
- Performance hooks: https://nodejs.org/api/perf_hooks.html
- Async context: https://nodejs.org/api/async_context.html
- Async hooks: https://nodejs.org/api/async_hooks.html
- Inspector: https://nodejs.org/api/inspector.html
- Test runner: https://nodejs.org/api/test.html

---

## Definition of Done

You are not done with Node.js when you can write `async function` and `fs.readFile()`.

You are done when you can:

1. Explain V8, libuv, the event loop, call stack, microtasks, and timers.
2. Predict where JavaScript execution blocks and why.
3. Design bounded asynchronous concurrency.
4. Explain buffers, streams, backpressure, and `pipeline()`.
5. Process large files without unnecessary memory growth.
6. Reason about file descriptors and resource ownership.
7. Choose between worker threads, child processes, and multiple processes.
8. Diagnose memory retention and event-loop latency.
9. Implement cancellation, deadlines, and graceful shutdown.
10. Debug asynchronous failures and lifecycle leaks.
11. Profile CPU and memory instead of guessing.
12. Secure dependencies, child-process boundaries, filesystem access, and runtime diagnostics.
13. Test real I/O and process lifecycle behavior.
14. Explain the tradeoffs behind every concurrency and resource-management decision.

**Mastery standard:** explain the mechanism → implement it → observe it → break it intentionally → diagnose it → measure it → secure it → operate it under load.
