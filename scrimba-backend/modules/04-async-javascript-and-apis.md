# 04 — Async JavaScript & APIs

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

23 lessons. Each lesson includes its explanation, worked example, result, practice and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 045

**Intro**

**Explanation.** Asynchronous work avoids blocking execution while waiting for I/O. Understand promises, scheduling and error propagation before composing network requests.

**Practice / apply.** Trace synchronous logs around an awaited fetch.

#### Worked example

```js
console.log('start'); Promise.resolve().then(()=>console.log('async')); console.log('end');
```

**Expected result / takeaway:** start, end, async; the reaction runs after synchronous work.

**My notes:**

### Lesson 046

**What is an API?**

**Explanation.** An API is a contract exposing operations and data to consumers. HTTP APIs define methods, paths, schemas and errors.

**Practice / apply.** Describe the input and output contract for GET /products/42.

#### Worked example

```text
GET /products/1 → 200 {"id":1,"name":"Pen"}; GET /products/999 → 404 {"error":"Not found"}.
```

**Expected result / takeaway:** An API contract specifies inputs, outputs, status and error behavior independently of implementation.

**My notes:**

### Lesson 047

**Clients & Servers**

**Explanation.** Clients initiate requests; servers process them and return responses. Roles are logical: a server can be a client of another service.

**Practice / apply.** Draw a browser calling an API that calls a database.

#### Worked example

```text
Browser calls product API; product API calls database or payment service; each outgoing request has a separate timeout.
```

**Expected result / takeaway:** One component can be server in one interaction and client in another.

**My notes:**

### Lesson 048

**Requests & Responses**

**Explanation.** HTTP requests contain method, URL, headers and optional body; responses contain status, headers and optional body.

**Practice / apply.** Inspect a request in DevTools or curl -i; distinguish 4xx from 5xx.

#### Worked example

```http
POST /products HTTP/1.1
Content-Type: application/json

{"name":"Pen"}
```

**Expected result / takeaway:** Successful creation commonly returns 201 and Location; request and response bodies are distinct.

**My notes:**

### Lesson 049

**JSON Review**

**Explanation.** JSON represents objects, arrays, strings, numbers, booleans and null. It cannot preserve undefined, functions or Date objects as native types.

**Practice / apply.** Round-trip JSON.stringify({createdAt:new Date()}) through JSON.parse and observe the resulting type.

#### Worked example

```js
console.log(JSON.parse(JSON.stringify({x:undefined, date:new Date('2025-01-01T00:00:00Z')})));
```

**Expected result / takeaway:** x is absent; date is an ISO string, not a Date object.

**My notes:**

### Lesson 050

**URLs and Endpoints**

**Explanation.** A URL comprises scheme, host, optional port, path and query; an endpoint combines a method and route contract.

**Practice / apply.** Use new URL('https://example.com/items?page=2').searchParams.get('page').

#### Worked example

```js
const u=new URL('https://example.com/items'); u.searchParams.set('q','a & b'); console.log(u.searchParams.get('q'));
```

**Expected result / takeaway:** a & b is recovered intact; URLSearchParams handles encoding.

**My notes:**

### Lesson 051

**Fetching with .then()**

**Explanation.** fetch returns a Promise<Response>; then chains transformations and returns another promise. Return nested promises so downstream handlers await them.

**Practice / apply.** fetch(url).then(r => r.json()).then(console.log).catch(console.error).

#### Worked example

```js
Promise.resolve('{"id":1}').then(JSON.parse).then(x=>console.log(x.id));
```

**Expected result / takeaway:** Prints 1; each then receives the prior fulfilled value.

**My notes:**

### Lesson 052

**Fetching with .then() Challenge**

**Explanation.** Practice composing a fetch chain without losing return values.

**Practice / apply.** Retrieve a local mock response, parse it and handle rejection; verify malformed JSON reaches catch.

#### Worked example

```js
const mock=()=>Promise.resolve(new Response('{"items":[1]}')); mock().then(r=>r.json()).then(x=>console.log(x.items));
```

**Expected result / takeaway:** Prints [1]; replacing JSON with invalid text should reject and reach catch.

**My notes:**

### Lesson 053

**Fetching with async/await**

**Explanation.** An async function always returns a promise. await suspends that function until the awaited value settles, not the entire event loop.

**Practice / apply.** async function load(url) { const r = await fetch(url); if (!r.ok) throw Error(String(r.status)); return r.json(); }

#### Worked example

```js
async function load(){const r=new Response('{"id":1}'); if(!r.ok) throw Error(String(r.status)); return r.json();} console.log(await load());
```

**Expected result / takeaway:** Returns {id:1}; await does not block unrelated tasks.

#### 2. HTTP API requests and JSON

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

**My notes:**

### Lesson 054

**Fetching with async/await Challenge**

**Explanation.** Reimplement a promise chain with async/await and explicit error handling.

**Practice / apply.** Wrap an awaited request in try/catch; compare results with the previous lesson.

#### Worked example

```js
async function challenge(){try {const r=new Response('nope',{status:404}); if(!r.ok) throw Error('HTTP '+r.status);} catch(e){return e.message;}} console.log(await challenge());
```

**Expected result / takeaway:** HTTP 404; the explicit status check converts HTTP failure into application error.

**My notes:**

### Lesson 055

**Promises**

**Explanation.** A promise is pending, fulfilled or rejected; settlement is irreversible. then/catch callbacks run asynchronously in the microtask queue.

**Practice / apply.** Log 'start', Promise.resolve().then(() => console.log('microtask')), then 'end'; predict order.

#### Worked example

```js
const p=new Promise(resolve=>{resolve(7);resolve(9);}); console.log(await p);
```

**Expected result / takeaway:** 7; only the first settlement wins.

#### 1. Execution model and promises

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

**My notes:**

### Lesson 056

**Handling Rejected Promises**

**Explanation.** Rejections propagate through a chain until handled. catch can recover by returning a value or preserve failure by throwing.

**Practice / apply.** Promise.reject(new Error('failed')).catch(e => { throw e; }); handle the returned promise at the caller.

#### Worked example

```js
const x=await Promise.reject(Error('offline')).catch(()=> 'fallback'); console.log(x);
```

**Expected result / takeaway:** fallback; returning a value from catch recovers the chain.

**My notes:**

### Lesson 057

**response.ok**

**Explanation.** fetch generally resolves for HTTP error statuses; response.ok is true for 200–299. Network and abort errors reject instead.

**Practice / apply.** Test a local 404 and a refused connection; handle both distinctly.

#### Worked example

```js
const r=new Response('{}',{status:404}); console.log(r.ok,r.status);
```

**Expected result / takeaway:** false 404; a response object still exists for a failed HTTP status.

**My notes:**

### Lesson 058

**Taking APIs to the Next Level**

**Explanation.** Beyond reading data, design requests around methods, validation, authentication, pagination and documented errors.

**Practice / apply.** Specify a create-resource API with expected success and failure responses.

#### Worked example

```text
POST /orders requires authenticated owner, validated item list, 201 response, conflict behavior and documented idempotency policy.
```

**Expected result / takeaway:** API work includes more than fetching; define retry and failure semantics.

**My notes:**

### Lesson 059

**API requests: the body**

**Explanation.** Serialize JSON for a POST request and set Content-Type. Request bodies are streams; GET and HEAD cannot carry a fetch body.

**Practice / apply.** fetch('/items',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'demo'})}).

#### Worked example

```js
const body=JSON.stringify({name:'Pen'}); const req=new Request('http://localhost:3000/products',{method:'POST',headers:{'Content-Type':'application/json'},body}); console.log(await req.json());
```

**Expected result / takeaway:** {name:'Pen'}; setting Content-Type communicates the serialized representation.

**My notes:**

### Lesson 060

**The Promise Constructor**

**Explanation.** Use new Promise((resolve,reject) => ...) to adapt callback-based APIs; the executor runs synchronously and only the first settlement counts.

**Practice / apply.** const delay = ms => new Promise(resolve => setTimeout(resolve, ms)); await delay(100).

#### Worked example

```js
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)); await delay(10); console.log('done');
```

**Expected result / takeaway:** done after at least the timer delay; the event loop remains available.

**My notes:**

### Lesson 061

**Working with images asynchronously**

**Explanation.** Image loading is asynchronous and can fail. Browser image load/error events can be wrapped in a promise; object URLs need cleanup.

**Practice / apply.** Build a Promise around new Image(), assign handlers before src, test an invalid URL.

#### Worked example

```js
function load(src){return new Promise((ok,fail)=>{const img=new Image();img.onload=()=>ok(img);img.onerror=()=>fail(Error('load failed'));img.src=src;});}
```

**Expected result / takeaway:** In a browser, successful image load fulfills; invalid path rejects. Register handlers before setting src.

**My notes:**

### Lesson 062

**Promise Challenge**

**Explanation.** Practice constructing a promise around an event or callback.

**Practice / apply.** Implement delay(ms) and a rejection path; ensure every asynchronous outcome settles.

#### Worked example

```js
const divide=(a,b)=>new Promise((ok,fail)=>b===0?fail(Error('zero')):ok(a/b)); console.log(await divide(6,2));
```

**Expected result / takeaway:** 3; divide(6,0) rejects rather than leaving a pending promise.

**My notes:**

### Lesson 063

**Callback Hell**

**Explanation.** Nested callbacks make control flow, errors and cleanup difficult to follow. Callback nesting is not itself concurrency.

**Practice / apply.** Draw three dependent async operations and identify where each can fail.

#### Worked example

```js
const get=(v,cb)=>setTimeout(()=>cb(null,v),0); get(1,(e,a)=>{if(e)return;get(a+1,(e,b)=>{if(!e)console.log(b);});});
```

**Expected result / takeaway:** 2; nested error handling grows as more dependent operations are added.

**My notes:**

### Lesson 064

**Using Promises to escape Callback Hell**

**Explanation.** Promise chaining flattens dependencies: return a promise from then to wait for it; catch at the appropriate boundary.

**Practice / apply.** Convert nested loadUser/loadOrders callbacks to returned promise chains or awaits.

#### Worked example

```js
const get=v=>Promise.resolve(v); console.log(await get(1).then(a=>get(a+1)));
```

**Expected result / takeaway:** 2; returned promises flatten the dependency chain.

#### 3. Callbacks and conversion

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

**My notes:**

### Lesson 065

**Promise.all**

**Explanation.** Promise.all starts no work itself; it waits for supplied promises concurrently and rejects on the first rejection without cancelling remaining tasks.

**Practice / apply.** Compare sequential awaits with await Promise.all([loadA(),loadB()]); consider allSettled for partial success.

#### Worked example

```js
const work=(v,ms)=>new Promise(r=>setTimeout(()=>r(v),ms)); console.log(await Promise.all([work('slow',30),work('fast',5)]));
```

**Expected result / takeaway:** ['slow','fast']; order follows input, not completion; a rejection does not cancel peers.

**My notes:**

### Lesson 066

**Super challenge: Async Image Load**

**Explanation.** For parallel image loading, preserve input order when needed, expose loading/failure states and limit concurrency for large batches.

**Practice / apply.** Implement an image-loader helper, test one invalid image, and choose all or allSettled based on requirements.

#### Worked example

```js
const jobs=[Promise.resolve('image A'),Promise.reject(Error('missing'))]; console.log((await Promise.allSettled(jobs)).map(x=>x.status));
```

**Expected result / takeaway:** ['fulfilled','rejected']; use the bounded browser loader below for the full project.

#### 4. Worked concurrency challenge: browser image loader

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

**My notes:**

### Lesson 067

**Asynchronous JavaScript & APIs Outro**

**Explanation.** Review promises, async/await, HTTP error checks and concurrency.

**Practice / apply.** Explain when to use sequential awaits, Promise.all and cancellation with AbortController.

#### Worked example

```text
Two dependent reads: await first, then second. Independent reads: Promise.all. Optional results: allSettled. Timeout: AbortSignal.timeout.
```

**Expected result / takeaway:** Choose the concurrency model based on dependencies and partial-failure requirements.

#### 5. Reliability rules

Set deadlines, bound concurrency, propagate cancellation and distinguish transient errors from invalid input. Retry safe/idempotent requests with capped exponential backoff and jitter when appropriate; never retry indefinitely. For resource-creating requests, an idempotency key and server-side deduplication may be needed. Do not turn every failure into an empty successful result.

**Mastery check:** Why is fetch(404) fulfilled? The transport delivered an HTTP response. Why does Promise.all not imply cancellation? It only aggregates promises. Why is an async function not a background thread? It still executes JavaScript on the event loop when resumed.

References: [MDN Promises](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises), [Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API).

**My notes:**

