# 05 — Node

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

46 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

### Lesson 068

**Intro** · 4:19

**Concept and mental model.** Node.js runs JavaScript outside the browser using V8 and event-driven I/O. CPU-intensive synchronous work can block other requests.

**Practice / active recall.** Inspect node --version and process.versions; explain why asynchronous file reads improve concurrency.

**My notes:** <!-- Add your own observations here. -->

## Build a REST API

### Lesson 069

**Wild Horizons Intro** · 2:30

**Concept and mental model.** A REST API exposes resource representations through predictable HTTP methods and status codes.

**Practice / active recall.** Design GET /destinations and GET /destinations/:continent before coding the Wild Horizons practice API.

**My notes:** <!-- Add your own observations here. -->

### Lesson 070

**The package.json file** · 6:07

**Concept and mental model.** package.json records scripts, dependencies, metadata and module configuration. The lockfile fixes the resolved dependency graph.

**Practice / active recall.** Compare npm install with npm ci; use "type":"module" for ESM when appropriate.

**My notes:** <!-- Add your own observations here. -->

### Lesson 071

**Aside: The HTTP module** · 4:59 · SAMPLE

**Concept and mental model.** node:http exposes the low-level HTTP server API; requests and responses are streams.

**Practice / active recall.** import {createServer} from 'node:http'; createServer((req,res)=>res.end('ok')).listen(3000).

**My notes:** <!-- Add your own observations here. -->

### Lesson 072

**Recreate the server** · 1:58

**Concept and mental model.** A minimal server binds an address/port and calls a request handler for every request.

**Practice / active recall.** Recreate it without copying; curl localhost:3000 and verify the process owns the port.

**My notes:** <!-- Add your own observations here. -->

### Lesson 073

**Recap the current code** · 4:24

**Concept and mental model.** Separate server initialization, routing and response logic. res.end completes a response.

**Practice / active recall.** Explain the lifecycle from listen to request callback to res.end; test what happens if end is omitted.

**My notes:** <!-- Add your own observations here. -->

### Lesson 074

**Aside: The Request/Response Cycle** · 2:18

**Concept and mental model.** The request/response cycle includes connection, parsing, handler execution and response serialization; keep-alive can reuse connections.

**Practice / active recall.** Inspect curl -v localhost:3000 and distinguish request headers from response headers.

**My notes:** <!-- Add your own observations here. -->

### Lesson 075

**Routing and the req object** · 4:22

**Concept and mental model.** req.method and req.url determine routing. Parse the URL before comparing pathname; query strings are not part of the path.

**Practice / active recall.** new URL(req.url, 'http://localhost').pathname; return 404 for unknown routes.

**My notes:** <!-- Add your own observations here. -->

### Lesson 076

**Aside: JSON and APIs (new)** · 2:06

**Concept and mental model.** JSON is a wire representation, not a JavaScript object; clients parse bytes according to the content type.

**Practice / active recall.** Compare JSON.stringify({id:1}) with String({id:1}).

**My notes:** <!-- Add your own observations here. -->

### Lesson 077

**Serve stringified JSON** · 3:47

**Concept and mental model.** Serialize objects before sending through res.end. Circular references and BigInt require explicit handling.

**Practice / active recall.** res.end(JSON.stringify([{id:1,name:'demo'}])); inspect the raw response.

**My notes:** <!-- Add your own observations here. -->

### Lesson 078

**Adding Content-Type** · 3:44

**Concept and mental model.** Set Content-Type: application/json; charset=utf-8 so clients can interpret the representation. Headers must be sent before body bytes.

**Practice / active recall.** res.setHeader('Content-Type','application/json; charset=utf-8'); then res.end(...).

**My notes:** <!-- Add your own observations here. -->

### Lesson 079

**Route Not Found** · 2:18

**Concept and mental model.** Unknown resources require a 404 with a consistent error body. Distinguish unsupported method (405) and invalid input (400).

**Practice / active recall.** Request /missing and verify status and JSON rather than returning 200 for errors.

**My notes:** <!-- Add your own observations here. -->

### Lesson 080

**Add Path Parameters** · 5:05

**Concept and mental model.** Path parameters identify a particular resource or hierarchy; decode and validate captured values.

**Practice / active recall.** Match /^\/items\/([^/]+)$/ against pathname; test malformed and nonexistent IDs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 081

**Modularise the Code 1** · 3:25

**Concept and mental model.** Keep data, request handlers and server bootstrap in distinct modules. Explicit imports make dependency direction visible.

**Practice / active recall.** Extract destinations into data.js and import it from the request handler.

**My notes:** <!-- Add your own observations here. -->

### Lesson 082

**Modularise the Code 2** · 5:44

**Concept and mental model.** Separate filtering and serialization from HTTP orchestration. Pure functions are easier to unit test.

**Practice / active recall.** Write filterByContinent(items, continent) and verify empty results and case policy.

**My notes:** <!-- Add your own observations here. -->

### Lesson 083

**Aside: Query Parameters** · 5:37

**Concept and mental model.** Query parameters express filters, pagination or options; they are strings and can repeat.

**Practice / active recall.** Inspect new URL('/items?tag=a&tag=b','http://localhost').searchParams.getAll('tag').

**My notes:** <!-- Add your own observations here. -->

### Lesson 084

**Get the Query Parameters** · 5:43

**Concept and mental model.** URLSearchParams parses encoding and repeated keys correctly; avoid hand-splitting on & or =.

**Practice / active recall.** Test ?q=a%20b and missing vs empty query values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 085

**Filter by Query Parameters** · 8:01

**Concept and mental model.** Apply only recognized filters and validate accepted values. Combine criteria deliberately and bound result size.

**Practice / active recall.** Filter an array by two optional parameters; test no matches, missing and repeated filters.

**My notes:** <!-- Add your own observations here. -->

### Lesson 086

**CORS** · 3:46

**Concept and mental model.** CORS is a browser-enforced cross-origin access policy, not authentication. Preflight OPTIONS may precede non-simple requests.

**Practice / active recall.** Return an allowlisted Access-Control-Allow-Origin and test allowed/denied browser origins; avoid wildcard with credentials.

**My notes:** <!-- Add your own observations here. -->

### Lesson 087

**Wrapping Things Up** · 2:08

**Concept and mental model.** Review server routing, JSON contracts, filtering and CORS.

**Practice / active recall.** Test happy path, malformed filter, unknown route and wrong method using curl.

**My notes:** <!-- Add your own observations here. -->

## Routes & Paths

### Lesson 088

**Intro** · 2:45

**Concept and mental model.** A full-stack Node project serves assets and API routes through a single HTTP server; design clear routing boundaries.

**Practice / active recall.** Sketch /, /assets/* and /api/* handlers.

**My notes:** <!-- Add your own observations here. -->

### Lesson 089

**Setting up the project** · 4:50

**Concept and mental model.** Initialize package metadata and organize static assets, data and server modules.

**Practice / active recall.** Add a start script and verify a clean npm install in a separate practice project.

**My notes:** <!-- Add your own observations here. -->

### Lesson 090

**A Diversion into writeHead()** · 4:07

**Concept and mental model.** res.writeHead sets status and headers together and commits them; setHeader can accumulate headers before sending.

**Practice / active recall.** Compare res.writeHead(200,{'Content-Type':'text/plain'}) with setting statusCode and setHeader.

**My notes:** <!-- Add your own observations here. -->

### Lesson 091

**Routing and Paths** · 6:18

**Concept and mental model.** Use pathname and method for route matching; static assets and APIs should have distinct fallback behavior.

**Practice / active recall.** Test /, /api/items, /styles.css and /unknown.

**My notes:** <!-- Add your own observations here. -->

### Lesson 092

**Aside: Path Module** · 7:45

**Concept and mental model.** node:path normalizes and joins platform-specific paths. Resolve an untrusted path beneath an explicit public root to prevent traversal.

**Practice / active recall.** Compare path.join and path.resolve; reject ../ traversal and symlink escapes.

**My notes:** <!-- Add your own observations here. -->

### Lesson 093

**Get Path to Resource** · 3:59

**Concept and mental model.** Convert a URL pathname to a safe file location using a fixed document root. Percent-decoding and symlinks can defeat naive prefix checks.

**Practice / active recall.** Use path.relative(root,candidate) and realpath containment checks; test a harmless traversal string.

**My notes:** <!-- Add your own observations here. -->

### Lesson 094

**Aside: FS Module** · 7:11

**Concept and mental model.** node:fs supports sync, callback and promise APIs. Async reads avoid blocking the request thread; large files should stream.

**Practice / active recall.** import {readFile} from 'node:fs/promises'; await readFile('data.json','utf8').

**My notes:** <!-- Add your own observations here. -->

### Lesson 095

**Serve index.html** · 4:08

**Concept and mental model.** Serve HTML using the correct Content-Type and error handling; do not expose arbitrary filesystem paths.

**Practice / active recall.** Read a fixed index.html and respond 200 text/html; test missing file.

**My notes:** <!-- Add your own observations here. -->

### Lesson 096

**global vars in node** · 6:10

**Concept and mental model.** Node globals include process, Buffer and timers; CommonJS __dirname differs from ESM, where import.meta.url is available.

**Practice / active recall.** Compare process.cwd() with fileURLToPath(import.meta.url).

**My notes:** <!-- Add your own observations here. -->

### Lesson 097

**Aside: Serve Multiple Assets** · 5:47

**Concept and mental model.** Static asset responses need MIME types, cache policy, safe resolution and error status.

**Practice / active recall.** Map .css to text/css and .js to text/javascript; test unknown extensions and missing files.

**My notes:** <!-- Add your own observations here. -->

### Lesson 098

**serve the frontend** · 6:43

**Concept and mental model.** The frontend requests HTML, JS and CSS separately. Serve those assets under a public directory, then route API traffic separately.

**Practice / active recall.** Inspect the browser network waterfall and verify all assets return the intended type.

**My notes:** <!-- Add your own observations here. -->

### Lesson 099

**Getting the JSON Data** · 6:05

**Concept and mental model.** Parse persisted JSON with JSON.parse and handle missing files or invalid syntax; file-backed storage is not transaction-safe under concurrent writes.

**Practice / active recall.** Read a fixture asynchronously, parse it, and handle malformed content.

**My notes:** <!-- Add your own observations here. -->

### Lesson 100

**Wire up the API** · 5:51

**Concept and mental model.** Connect API handler output to frontend fetch. Keep response schemas stable and distinguish loading, success, empty and failure states.

**Practice / active recall.** Fetch /api/items and render a list only after checking response.ok.

**My notes:** <!-- Add your own observations here. -->

### Lesson 101

**Explainer: Adding POST** · 4:01

**Concept and mental model.** POST typically creates a resource or triggers processing; validate input and respond with appropriate status, often 201 for creation.

**Practice / active recall.** Design POST /api/items with a JSON payload and Location header.

**My notes:** <!-- Add your own observations here. -->

### Lesson 102

**Incoming Body Parse** · 5:36

**Concept and mental model.** An incoming HTTP request body is a readable stream; collect chunks with a byte limit before decoding.

**Practice / active recall.** Use for await (const chunk of req) and reject oversized bodies with 413.

**My notes:** <!-- Add your own observations here. -->

### Lesson 103

**parseJSONBody** · 3:46

**Concept and mental model.** A JSON body parser should check media type, bound bytes, decode UTF-8 and catch JSON.parse failures.

**Practice / active recall.** Test valid JSON, invalid JSON and oversized input; map errors to 400/413/415.

**My notes:** <!-- Add your own observations here. -->

### Lesson 104

**Handling POST Part 1** · 4:11

**Concept and mental model.** A POST handler validates required fields before writing. Never trust client-generated ownership or privilege fields.

**Practice / active recall.** Validate name as a nonempty string; derive ownership from authenticated context.

**My notes:** <!-- Add your own observations here. -->

### Lesson 105

**Handling POST part 2** · 6:28

**Concept and mental model.** Complete the write path with persistence, error handling and a single response. Concurrent file writes can lose updates.

**Practice / active recall.** Send two concurrent creates against a disposable store; compare with a database transaction.

**My notes:** <!-- Add your own observations here. -->

### Lesson 106

**Aside: Sanitization** · 4:28

**Concept and mental model.** Validation checks allowed values; sanitization transforms input; context-aware output encoding prevents many injection issues.

**Practice / active recall.** Compare rejecting an invalid email with escaping HTML at render time.

**My notes:** <!-- Add your own observations here. -->

### Lesson 107

**sanitizeInput** · 6:34

**Concept and mental model.** Normalize text only when semantics allow it, enforce lengths and use explicit schema validation. Avoid stripping arbitrary characters as a universal security fix.

**Practice / active recall.** Trim a display name, reject control characters if disallowed, and render with textContent.

**My notes:** <!-- Add your own observations here. -->

### Lesson 108

**Aside: EventEmitter** · 4:45

**Concept and mental model.** EventEmitter provides synchronous listener dispatch by default; errors thrown by listeners propagate, and an unhandled error event can terminate a process.

**Practice / active recall.** const bus=new EventEmitter(); bus.on('created', console.log); bus.emit('created',{id:1}).

**My notes:** <!-- Add your own observations here. -->

### Lesson 109

**Add an Event Emitter** · 3:44

**Concept and mental model.** Use events to decouple notifications from the write handler; publish only after successful persistence. In-process events are not durable or cross-instance.

**Practice / active recall.** Emit item:created after a confirmed insert; unregister temporary listeners.

**My notes:** <!-- Add your own observations here. -->

### Lesson 110

**Aside: Server-Sent Events** · 7:06

**Concept and mental model.** Server-sent events use a long-lived HTTP response with text/event-stream. Messages end with a blank line; reconnect and cleanup are essential.

**Practice / active recall.** Send data: {"id":1} followed by two newlines; listen using EventSource in the browser.

**My notes:** <!-- Add your own observations here. -->

### Lesson 111

**Server-Sent Events Challenge** · 4:25

**Concept and mental model.** Implement a local SSE feed with heartbeat, disconnect cleanup and bounded buffering.

**Practice / active recall.** Open two clients, create a resource, close one client and confirm listeners are removed.

**My notes:** <!-- Add your own observations here. -->

### Lesson 112

**Intro to Nodemon** · 6:51

**Concept and mental model.** Nodemon watches files and restarts development processes. It is not a production supervisor; Node also has a watch mode in supported versions.

**Practice / active recall.** Add npm run dev using nodemon or node --watch; verify edits restart the server.

**My notes:** <!-- Add your own observations here. -->

### Lesson 113

**outro** · 2:28

**Concept and mental model.** Review raw HTTP, routing, static serving, bounded body parsing, validation and SSE.

**Practice / active recall.** Explain what Express abstracts and what security/correctness responsibilities remain.

**My notes:** <!-- Add your own observations here. -->

