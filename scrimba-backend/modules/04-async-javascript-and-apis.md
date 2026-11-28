# 04 — Async JavaScript & APIs

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

23 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

### Lesson 045

**Intro** · 1:46

**Concept and mental model.** Asynchronous work avoids blocking execution while waiting for I/O. Understand promises, scheduling and error propagation before composing network requests.

**Practice / active recall.** Trace synchronous logs around an awaited fetch.

**My notes:** <!-- Add your own observations here. -->

### Lesson 046

**What is an API?** · 8:01

**Concept and mental model.** An API is a contract exposing operations and data to consumers. HTTP APIs define methods, paths, schemas and errors.

**Practice / active recall.** Describe the input and output contract for GET /products/42.

**My notes:** <!-- Add your own observations here. -->

### Lesson 047

**Clients & Servers** · 3:29

**Concept and mental model.** Clients initiate requests; servers process them and return responses. Roles are logical: a server can be a client of another service.

**Practice / active recall.** Draw a browser calling an API that calls a database.

**My notes:** <!-- Add your own observations here. -->

### Lesson 048

**Requests & Responses** · 5:32

**Concept and mental model.** HTTP requests contain method, URL, headers and optional body; responses contain status, headers and optional body.

**Practice / active recall.** Inspect a request in DevTools or curl -i; distinguish 4xx from 5xx.

**My notes:** <!-- Add your own observations here. -->

### Lesson 049

**JSON Review** · 5:14

**Concept and mental model.** JSON represents objects, arrays, strings, numbers, booleans and null. It cannot preserve undefined, functions or Date objects as native types.

**Practice / active recall.** Round-trip JSON.stringify({createdAt:new Date()}) through JSON.parse and observe the resulting type.

**My notes:** <!-- Add your own observations here. -->

### Lesson 050

**URLs and Endpoints** · 3:27

**Concept and mental model.** A URL comprises scheme, host, optional port, path and query; an endpoint combines a method and route contract.

**Practice / active recall.** Use new URL('https://example.com/items?page=2').searchParams.get('page').

**My notes:** <!-- Add your own observations here. -->

### Lesson 051

**Fetching with .then()** · 5:02

**Concept and mental model.** fetch returns a Promise<Response>; then chains transformations and returns another promise. Return nested promises so downstream handlers await them.

**Practice / active recall.** fetch(url).then(r => r.json()).then(console.log).catch(console.error).

**My notes:** <!-- Add your own observations here. -->

### Lesson 052

**Fetching with .then() Challenge** · 2:15

**Concept and mental model.** Practice composing a fetch chain without losing return values.

**Practice / active recall.** Retrieve a local mock response, parse it and handle rejection; verify malformed JSON reaches catch.

**My notes:** <!-- Add your own observations here. -->

### Lesson 053

**Fetching with async/await** · 4:09

**Concept and mental model.** An async function always returns a promise. await suspends that function until the awaited value settles, not the entire event loop.

**Practice / active recall.** async function load(url) { const r = await fetch(url); if (!r.ok) throw Error(String(r.status)); return r.json(); }

**My notes:** <!-- Add your own observations here. -->

### Lesson 054

**Fetching with async/await Challenge** · 2:24

**Concept and mental model.** Reimplement a promise chain with async/await and explicit error handling.

**Practice / active recall.** Wrap an awaited request in try/catch; compare results with the previous lesson.

**My notes:** <!-- Add your own observations here. -->

### Lesson 055

**Promises** · 3:42

**Concept and mental model.** A promise is pending, fulfilled or rejected; settlement is irreversible. then/catch callbacks run asynchronously in the microtask queue.

**Practice / active recall.** Log 'start', Promise.resolve().then(() => console.log('microtask')), then 'end'; predict order.

**My notes:** <!-- Add your own observations here. -->

### Lesson 056

**Handling Rejected Promises** · 6:16

**Concept and mental model.** Rejections propagate through a chain until handled. catch can recover by returning a value or preserve failure by throwing.

**Practice / active recall.** Promise.reject(new Error('failed')).catch(e => { throw e; }); handle the returned promise at the caller.

**My notes:** <!-- Add your own observations here. -->

### Lesson 057

**response.ok** · 2:42

**Concept and mental model.** fetch generally resolves for HTTP error statuses; response.ok is true for 200–299. Network and abort errors reject instead.

**Practice / active recall.** Test a local 404 and a refused connection; handle both distinctly.

**My notes:** <!-- Add your own observations here. -->

### Lesson 058

**Taking APIs to the Next Level** · 0:00

**Concept and mental model.** Beyond reading data, design requests around methods, validation, authentication, pagination and documented errors. This entry is listed as 0:00.

**Practice / active recall.** Specify a create-resource API with expected success and failure responses.

**My notes:** <!-- Add your own observations here. -->

### Lesson 059

**API requests: the body** · 0:00

**Concept and mental model.** Serialize JSON for a POST request and set Content-Type. Request bodies are streams; GET and HEAD cannot carry a fetch body. This entry is listed as 0:00.

**Practice / active recall.** fetch('/items',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'demo'})}).

**My notes:** <!-- Add your own observations here. -->

### Lesson 060

**The Promise Constructor** · 4:31

**Concept and mental model.** Use new Promise((resolve,reject) => ...) to adapt callback-based APIs; the executor runs synchronously and only the first settlement counts.

**Practice / active recall.** const delay = ms => new Promise(resolve => setTimeout(resolve, ms)); await delay(100).

**My notes:** <!-- Add your own observations here. -->

### Lesson 061

**Working with images asynchronously** · 3:54

**Concept and mental model.** Image loading is asynchronous and can fail. Browser image load/error events can be wrapped in a promise; object URLs need cleanup.

**Practice / active recall.** Build a Promise around new Image(), assign handlers before src, test an invalid URL.

**My notes:** <!-- Add your own observations here. -->

### Lesson 062

**Promise Challenge** · 3:23

**Concept and mental model.** Practice constructing a promise around an event or callback.

**Practice / active recall.** Implement delay(ms) and a rejection path; ensure every asynchronous outcome settles.

**My notes:** <!-- Add your own observations here. -->

### Lesson 063

**Callback Hell** · 5:35

**Concept and mental model.** Nested callbacks make control flow, errors and cleanup difficult to follow. Callback nesting is not itself concurrency.

**Practice / active recall.** Draw three dependent async operations and identify where each can fail.

**My notes:** <!-- Add your own observations here. -->

### Lesson 064

**Using Promises to escape Callback Hell** · 2:50

**Concept and mental model.** Promise chaining flattens dependencies: return a promise from then to wait for it; catch at the appropriate boundary.

**Practice / active recall.** Convert nested loadUser/loadOrders callbacks to returned promise chains or awaits.

**My notes:** <!-- Add your own observations here. -->

### Lesson 065

**Promise.all** · 2:13

**Concept and mental model.** Promise.all starts no work itself; it waits for supplied promises concurrently and rejects on the first rejection without cancelling remaining tasks.

**Practice / active recall.** Compare sequential awaits with await Promise.all([loadA(),loadB()]); consider allSettled for partial success.

**My notes:** <!-- Add your own observations here. -->

### Lesson 066

**Super challenge: Async Image Load** · 5:05

**Concept and mental model.** For parallel image loading, preserve input order when needed, expose loading/failure states and limit concurrency for large batches.

**Practice / active recall.** Implement an image-loader helper, test one invalid image, and choose all or allSettled based on requirements.

**My notes:** <!-- Add your own observations here. -->

### Lesson 067

**Asynchronous JavaScript & APIs Outro** · 0:46

**Concept and mental model.** Review promises, async/await, HTTP error checks and concurrency.

**Practice / active recall.** Explain when to use sequential awaits, Promise.all and cancellation with AbortController.

**My notes:** <!-- Add your own observations here. -->

