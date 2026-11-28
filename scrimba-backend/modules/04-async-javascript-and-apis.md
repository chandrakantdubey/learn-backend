# 04 — Async JavaScript & APIs

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

23 lessons. Study the course chapter, then use the numbered lesson explanations and exercises as a detailed topic reference. Only **My notes** is reserved for your additions.

## Course chapter: asynchronous JavaScript and HTTP APIs

### 1. Execution model and promises

JavaScript runs synchronous code to completion on the current call stack. Hosts such as Node and browsers handle many I/O operations outside that stack. Promise reactions run as microtasks after the current synchronous work. Timers schedule callbacks, not exact execution deadlines. Await suspends only the async function, allowing other work to proceed. CPU-heavy synchronous code still blocks the event loop.

```js
console.log('A');
setTimeout(() => console.log('timer'), 0);
Promise.resolve().then(() => console.log('promise'));
console.log('B');
// A, B, promise, timer
```

A promise settles once. Returning a value from then fulfills the next promise; throwing rejects it; returning another promise adopts its outcome. A rejection handler that returns normally recovers the chain.

```js
const result = await Promise.resolve(2)
  .then(n => n * 3)
  .then(n => { if (n > 5) throw new Error('limit'); return n; })
  .catch(() => 0);
console.log(result); // 0

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
await delay(20);
```

### 2. HTTP API requests and JSON

An API defines an input/output contract. JSON cannot preserve methods, undefined, dates as date objects, or arbitrary cyclic references. Parse only after verifying response status and expected format. A network failure and an HTTP error are different outcomes. Treat any external response as untrusted.

```js
async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: options.signal ?? AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (response.status === 204) return null;
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error('Expected JSON');
  }
  return response.json();
}
const url = new URL('http://localhost:3000/products');
url.searchParams.set('q', 'notebook & pen');
// GET: await requestJson(url)
// POST:
const options = {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'Notebook' })
};
// await requestJson(url, options)
```

Run this against the Node API in Module 5, or create a local fixture with the following script. Use separate terminal windows.

```js
// mock-api.mjs
import { createServer } from 'node:http';
createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/missing') {
    res.statusCode = 404;
    return res.end(JSON.stringify({ error: 'Not found' }));
  }
  if (req.method === 'POST') {
    res.statusCode = 201;
    return res.end(JSON.stringify({ id: 1 }));
  }
  res.end(JSON.stringify({ items: [{ id: 1, name: 'Notebook' }] }));
}).listen(3000, '127.0.0.1');
```

This is a deliberately minimal mock, not a production write API. Exercise a valid request, /missing, a stopped server and a timeout. With then chains, return each transformation explicitly:

```js
fetch('http://localhost:3000/products')
  .then(res => {
    if (!res.ok) throw Error(String(res.status));
    return res.json();
  })
  .then(data => console.log(data.items))
  .catch(err => console.error(err.message));
```

### 3. Callbacks and conversion

Node-style callbacks often follow (error, result). Promise wrappers must settle on every branch. Prefer built-in promise APIs when available.

```js
import { readFile } from 'node:fs';
function readText(path) {
  return new Promise((resolve, reject) => {
    readFile(path, 'utf8', (error, value) => {
      if (error) return reject(error);
      resolve(value);
    });
  });
}
// Native alternative: import { readFile } from 'node:fs/promises'
```

Nested dependent operations can become sequential awaits. Independent operations can overlap using Promise.all. Promise.all rejects early but does not cancel underlying work; allSettled waits for every outcome. race settles on the first outcome, and any resolves on first fulfillment.

```js
const work = (name, ms) => new Promise(resolve =>
  setTimeout(() => resolve(name), ms)
);
const values = await Promise.all([work('slow', 60), work('fast', 10)]);
console.log(values); // ['slow', 'fast']: input order
const states = await Promise.allSettled([
  Promise.resolve('ok'), Promise.reject(new Error('offline'))
]);
console.log(states.map(x => x.status)); // fulfilled, rejected
```

### 4. Worked concurrency challenge: browser image loader

Define the original practice contract: load a list of URLs, preserve input order, report each success/failure and limit simultaneous image loads. Use a browser page for this exercise.

```js
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Image failed'));
    image.src = src;
  });
}
async function loadMany(urls, concurrency = 3) {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw Error('Invalid concurrency');
  const results = new Array(urls.length);
  let next = 0;
  async function worker() {
    while (next < urls.length) {
      const i = next++;
      try { results[i] = { ok: true, image: await loadImage(urls[i]) }; }
      catch (error) { results[i] = { ok: false, error }; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker));
  return results;
}
```

Use local images you own and one nonexistent path. Verify the result order and failures. A production implementation should add per-image deadlines and cancel work when the UI no longer needs it.

### 5. Reliability rules

Set deadlines, bound concurrency, propagate cancellation and distinguish transient errors from invalid input. Retry safe/idempotent requests with capped exponential backoff and jitter when appropriate; never retry indefinitely. For resource-creating requests, an idempotency key and server-side deduplication may be needed. Do not turn every failure into an empty successful result.

**Mastery check:** Why is fetch(404) fulfilled? The transport delivered an HTTP response. Why does Promise.all not imply cancellation? It only aggregates promises. Why is an async function not a background thread? It still executes JavaScript on the event loop when resumed.

References: [MDN Promises](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises), [Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API).


## Numbered lesson guide

### Lesson 045

**Intro**

**Explanation.** Asynchronous work avoids blocking execution while waiting for I/O. Understand promises, scheduling and error propagation before composing network requests.

**Example / practice.** Trace synchronous logs around an awaited fetch.

**My notes:**

### Lesson 046

**What is an API?**

**Explanation.** An API is a contract exposing operations and data to consumers. HTTP APIs define methods, paths, schemas and errors.

**Example / practice.** Describe the input and output contract for GET /products/42.

**My notes:**

### Lesson 047

**Clients & Servers**

**Explanation.** Clients initiate requests; servers process them and return responses. Roles are logical: a server can be a client of another service.

**Example / practice.** Draw a browser calling an API that calls a database.

**My notes:**

### Lesson 048

**Requests & Responses**

**Explanation.** HTTP requests contain method, URL, headers and optional body; responses contain status, headers and optional body.

**Example / practice.** Inspect a request in DevTools or curl -i; distinguish 4xx from 5xx.

**My notes:**

### Lesson 049

**JSON Review**

**Explanation.** JSON represents objects, arrays, strings, numbers, booleans and null. It cannot preserve undefined, functions or Date objects as native types.

**Example / practice.** Round-trip JSON.stringify({createdAt:new Date()}) through JSON.parse and observe the resulting type.

**My notes:**

### Lesson 050

**URLs and Endpoints**

**Explanation.** A URL comprises scheme, host, optional port, path and query; an endpoint combines a method and route contract.

**Example / practice.** Use new URL('https://example.com/items?page=2').searchParams.get('page').

**My notes:**

### Lesson 051

**Fetching with .then()**

**Explanation.** fetch returns a Promise<Response>; then chains transformations and returns another promise. Return nested promises so downstream handlers await them.

**Example / practice.** fetch(url).then(r => r.json()).then(console.log).catch(console.error).

**My notes:**

### Lesson 052

**Fetching with .then() Challenge**

**Explanation.** Practice composing a fetch chain without losing return values.

**Example / practice.** Retrieve a local mock response, parse it and handle rejection; verify malformed JSON reaches catch.

**My notes:**

### Lesson 053

**Fetching with async/await**

**Explanation.** An async function always returns a promise. await suspends that function until the awaited value settles, not the entire event loop.

**Example / practice.** async function load(url) { const r = await fetch(url); if (!r.ok) throw Error(String(r.status)); return r.json(); }

**My notes:**

### Lesson 054

**Fetching with async/await Challenge**

**Explanation.** Reimplement a promise chain with async/await and explicit error handling.

**Example / practice.** Wrap an awaited request in try/catch; compare results with the previous lesson.

**My notes:**

### Lesson 055

**Promises**

**Explanation.** A promise is pending, fulfilled or rejected; settlement is irreversible. then/catch callbacks run asynchronously in the microtask queue.

**Example / practice.** Log 'start', Promise.resolve().then(() => console.log('microtask')), then 'end'; predict order.

**My notes:**

### Lesson 056

**Handling Rejected Promises**

**Explanation.** Rejections propagate through a chain until handled. catch can recover by returning a value or preserve failure by throwing.

**Example / practice.** Promise.reject(new Error('failed')).catch(e => { throw e; }); handle the returned promise at the caller.

**My notes:**

### Lesson 057

**response.ok**

**Explanation.** fetch generally resolves for HTTP error statuses; response.ok is true for 200–299. Network and abort errors reject instead.

**Example / practice.** Test a local 404 and a refused connection; handle both distinctly.

**My notes:**

### Lesson 058

**Taking APIs to the Next Level**

**Explanation.** Beyond reading data, design requests around methods, validation, authentication, pagination and documented errors.

**Example / practice.** Specify a create-resource API with expected success and failure responses.

**My notes:**

### Lesson 059

**API requests: the body**

**Explanation.** Serialize JSON for a POST request and set Content-Type. Request bodies are streams; GET and HEAD cannot carry a fetch body.

**Example / practice.** fetch('/items',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'demo'})}).

**My notes:**

### Lesson 060

**The Promise Constructor**

**Explanation.** Use new Promise((resolve,reject) => ...) to adapt callback-based APIs; the executor runs synchronously and only the first settlement counts.

**Example / practice.** const delay = ms => new Promise(resolve => setTimeout(resolve, ms)); await delay(100).

**My notes:**

### Lesson 061

**Working with images asynchronously**

**Explanation.** Image loading is asynchronous and can fail. Browser image load/error events can be wrapped in a promise; object URLs need cleanup.

**Example / practice.** Build a Promise around new Image(), assign handlers before src, test an invalid URL.

**My notes:**

### Lesson 062

**Promise Challenge**

**Explanation.** Practice constructing a promise around an event or callback.

**Example / practice.** Implement delay(ms) and a rejection path; ensure every asynchronous outcome settles.

**My notes:**

### Lesson 063

**Callback Hell**

**Explanation.** Nested callbacks make control flow, errors and cleanup difficult to follow. Callback nesting is not itself concurrency.

**Example / practice.** Draw three dependent async operations and identify where each can fail.

**My notes:**

### Lesson 064

**Using Promises to escape Callback Hell**

**Explanation.** Promise chaining flattens dependencies: return a promise from then to wait for it; catch at the appropriate boundary.

**Example / practice.** Convert nested loadUser/loadOrders callbacks to returned promise chains or awaits.

**My notes:**

### Lesson 065

**Promise.all**

**Explanation.** Promise.all starts no work itself; it waits for supplied promises concurrently and rejects on the first rejection without cancelling remaining tasks.

**Example / practice.** Compare sequential awaits with await Promise.all([loadA(),loadB()]); consider allSettled for partial success.

**My notes:**

### Lesson 066

**Super challenge: Async Image Load**

**Explanation.** For parallel image loading, preserve input order when needed, expose loading/failure states and limit concurrency for large batches.

**Example / practice.** Implement an image-loader helper, test one invalid image, and choose all or allSettled based on requirements.

**My notes:**

### Lesson 067

**Asynchronous JavaScript & APIs Outro**

**Explanation.** Review promises, async/await, HTTP error checks and concurrency.

**Example / practice.** Explain when to use sequential awaits, Promise.all and cancellation with AbortController.

**My notes:**

