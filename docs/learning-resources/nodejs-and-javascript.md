# Node.js and JavaScript for servers

The language and runtime you are building on: the event loop, promises and `async`/`await`, modules, streams, memory, and what blocks a process. Most Node production incidents trace back to a blocked event loop, an unbounded queue, an unhandled rejection or a leaked listener.

## What to learn, in order

1. Language core: closures, `this`, prototypes and classes, iterators and generators, `Map`/`Set`, destructuring, modules (ESM versus CommonJS), error handling.
2. Asynchrony: callbacks, promises, `async`/`await`, microtasks versus macrotasks, `AbortController`, unhandled rejections.
3. The Node runtime: V8 and libuv, event loop phases, the thread pool, `process.nextTick`, `setImmediate`, worker threads, child processes.
4. Standard library: `fs`, `stream`, `http`, `net`, `crypto`, `zlib`, `events`, `util`, `node:test`.
5. Streams and backpressure: readable, writable, transform, `pipeline`, async iteration.
6. Diagnostics: CPU and heap profiles, `--inspect`, event loop delay, `process.memoryUsage()`, flame graphs.
7. Production habits: configuration from the environment, graceful shutdown, structured logging, dependency hygiene, supply-chain safety.

## Official documentation

- [Node.js API documentation](https://nodejs.org/docs/latest/api/) and [Node.js Learn](https://nodejs.org/learn).
- [The event loop, timers and process.nextTick](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick) and [Don't block the event loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop).
- [Node.js diagnostics guides](https://nodejs.org/en/learn/diagnostics/memory) and [security best practices](https://nodejs.org/en/learn/getting-started/security-best-practices).
- [Node.js test runner](https://nodejs.org/api/test.html) and [streams](https://nodejs.org/api/stream.html).
- [ECMAScript specification](https://tc39.es/ecma262/), [MDN JavaScript guide](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide), [V8 blog](https://v8.dev/blog).
- [libuv documentation](https://docs.libuv.org/en/v1.x/design.html).

## Books and guides

- [javascript.info](https://javascript.info/): the modern tutorial, strong on promises, generators and modules.
- [Exploring JavaScript](https://exploringjs.com/) (Axel Rauschmayer): free books on current JavaScript.
- [You Don't Know JS Yet](https://github.com/getify/You-Dont-Know-JS) (Kyle Simpson): scope, closures, types and `this` in depth.
- [Node.js Design Patterns](https://www.nodejsdesignpatterns.com/): async control flow, streams, scalability patterns.
- [Node.js best practices](https://github.com/goldbergyoni/nodebestpractices): a large, maintained checklist.

## Articles

- [Tasks, microtasks, queues and schedules](https://jakearchibald.com/2015/tasks-microtasks-queues-and-schedules/) (Jake Archibald): the clearest account of why promise callbacks run before timers.
- [The Node.js event loop](https://blog.platformatic.dev/the-nodejs-event-loop) (Platformatic).
- [Do Not Thrash the Node.js Event Loop](https://www.usenix.org/conference/srecon23emea/presentation/collina) (Matteo Collina, SREcon).

## Videos and talks

- [What the heck is the event loop anyway?](https://www.youtube.com/watch?v=8aGhZQkoFbQ) (Philip Roberts, JSConf EU).
- [NodeConf EU](https://www.youtube.com/@NodeConfEU) conference talks.
- [Concurrency is not parallelism](https://www.youtube.com/watch?v=oV9rvDllKEg) (Rob Pike): the vocabulary that makes asynchronous design clearer, in any language.

## Tools

- [Pino](https://getpino.io/) (fast structured logging), [Fastify](https://fastify.dev/docs/latest/) (a framework designed around schemas and performance), [autocannon](https://github.com/mcollina/autocannon) (HTTP load generator), [Clinic.js](https://clinicjs.org/) (Node performance diagnosis).

## Practice in this repository

- Lessons: [module 01](../../tracks/node/01-javascript), [module 02 (async)](../../tracks/node/02-async), [module 03 (Node.js runtime)](../../tracks/node/03-node), [02.05 predict the event loop](../../tracks/node/02-async/05-event-loop-order).
- Guides: [Node.js runtime](../../guides/node-runtime-guide.md), [raw HTTP server](../../guides/node-http-server-guide.md), [Express in production](../../guides/express-production-guide.md).
- Projects: [interpreter](../../projects/interpreter/README.md), [kv-store](../../projects/kv-store/README.md), [reverse-proxy](../../projects/reverse-proxy/README.md).
- Cheat sheet: [Node.js command line](../cheatsheets/node-cli.md).
