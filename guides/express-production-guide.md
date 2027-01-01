# Express.js — Complete Production Guide

Express.js is a small HTTP application framework for Node.js. The goal of this guide is not to teach only `app.get()` and `app.listen()`. It is to build a complete mental model of Express application development: routing, middleware, request/response handling, validation, authentication, authorization, application architecture, persistence, security, testing, observability, performance, and production operations.

> **Depth standard:** understand the concept → implement it → understand failure modes → secure it → test it → observe it → operate it in production.

## Guide map

Follow the [study plan](../docs/study-plan.md) for a staged course path. Use this guide as a focused reference; the links below jump to its main boundaries.

- **Request handling:** [mental model](#1-what-expressjs-is), [middleware](#4-middleware-in-depth), [routing](#5-routing), [layered architecture](#13-routers-and-layered-architecture).
- **Contracts and failures:** [body parsing](#8-body-parsing), [runtime validation](#9-runtime-validation), [response contracts](#10-api-response-contracts), [error handling](#11-error-handling), [common production failures](#64-common-production-failures).
- **Identity and web security:** [authentication](#16-authentication), [authorization](#17-authorization), [cookies](#21-cookies-and-browser-security), [CORS](#22-cors), [SSRF](#41-ssrf), [proxy boundaries](#44-request-smuggling-and-proxy-boundaries).
- **Persistence and async work:** [database integration](#29-database-integration), [transactions](#31-transactions), [rate limiting](#34-rate-limiting), [idempotency](#35-idempotency), [timeouts and retries](#36-timeouts), [background jobs](#54-background-jobs).
- **Streaming and realtime:** [streaming responses](#26-streaming-responses), [SSE](#27-server-sent-events), [WebSockets](#28-websockets), [uploads](#24-file-uploads).
- **Operate and verify:** [health and readiness](#46-health-and-readiness), [graceful shutdown](#47-graceful-shutdown), [performance](#52-performance), [testing](#60-testing-express-applications), [application structure](#65-production-application-structure), [migration](#70-express-4-to-5-migration), [production checklist](#74-production-checklist).

## 1. What Express.js Is

Express provides a programming model around HTTP applications. It gives you routing and middleware composition while staying relatively close to the underlying HTTP server.

Think of an Express application as a pipeline:

```text
HTTP request
    ↓
application middleware
    ↓
router middleware
    ↓
route matching
    ↓
route middleware
    ↓
handler
    ↓
application/service/domain logic
    ↓
HTTP response
```

The framework does not decide your database model, authentication architecture, business rules, API contracts, observability strategy, or deployment topology. Those remain engineering decisions.

Express 5 documents Node.js 18 as its minimum, but a minimum compatibility floor is not a production recommendation. Use a release currently in Active or Maintenance LTS, and recheck the official support table when upgrading.

## 2. First Application

Install Express in a Node project:

```bash
npm install express
```

Minimal server:

```js
import express from 'express';

const app = express();

app.get('/', (req, res) => {
  res.send('Hello, world');
});

app.listen(3000, () => {
  console.log('HTTP server listening on :3000');
});
```

Test it:

```bash
curl -i http://localhost:3000/
```

A production application should separate construction from startup:

```js
// app.js
import express from 'express';

export function createApp({ userService }) {
  const app = express();
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/users/:id', async (req, res) => {
    const user = await userService.getById(req.params.id);
    res.json({ data: user });
  });

  return app;
}
```

Then startup can own process resources:

```js
// server.js
import { createApp } from './app.js';

const app = createApp({ userService });
const server = app.listen(3000);
```

This separation makes HTTP tests easier because the test can create an application without binding a real port.

## 3. Express Mental Model

Express is a stack of functions.

A normal middleware has this shape:

```js
function middleware(req, res, next) {
  // do something
  next();
}
```

It can:

1. inspect the request
2. modify request state
3. modify response state
4. terminate the response
5. pass control with `next()`
6. pass an error with `next(error)`

For example:

```js
app.use((req, res, next) => {
  console.log(req.method, req.originalUrl);
  next();
});
```

If middleware does not call `next()` and does not finish the response, the request can hang.

This is one of the most important Express debugging rules:

> Every request path must either continue, terminate, or enter error handling.

## 4. Middleware in Depth

### Application middleware

```js
app.use(express.json());
app.use(requestId);
app.use(authenticate);
```

### Router middleware

```js
const adminRouter = express.Router();

adminRouter.use(requireAdmin);
adminRouter.get('/users', listUsers);

app.use('/admin', adminRouter);
```

### Route middleware

```js
app.post(
  '/users',
  authenticate,
  validateCreateUser,
  createUser,
);
```

### Conditional middleware

```js
function requireApiKey(req, res, next) {
  const key = req.get('authorization');

  if (!key) {
    return res.status(401).json({ error: 'missing_api_key' });
  }

  next();
}
```

The `return` matters because it prevents execution from falling through after the response is sent.

### Middleware ordering

Consider:

```js
app.use(express.json());
app.use(requestId);
app.use(authenticate);
app.use('/api', apiRouter);
app.use(notFound);
app.use(errorHandler);
```

Changing the order can change application behavior. For example, authentication registered after a protected route will not protect that route.

### `next('route')`

Route handlers can sometimes skip the remaining handlers for the current route and continue routing:

```js
app.get('/users/:id', (req, res, next) => {
  if (req.params.id === 'special') return next('route');
  next();
}, normalHandler);

app.get('/users/:id', specialHandler);
```

Use this sparingly. Explicit route composition is usually easier to understand.

*Figure: Express runs middleware in registration order. Each one calls `next()` to continue, sends a response to stop, or calls `next(err)` to jump to the error handlers.*

```mermaid
flowchart LR
    R["request"] --> M1["helmet / cors"]
    M1 -- "next()" --> M2["express.json()"]
    M2 -- "next()" --> M3["auth"]
    M3 -- "next()" --> RT["route handler"]
    M3 -- "res.status(401)" --> OUT["response"]
    RT --> OUT
    M2 -- "next(err)" --> EH["error handler<br>(err, req, res, next)"]
    RT -- "next(err)" --> EH
    EH --> OUT
```

## 5. Routing

Express supports common HTTP methods:

```js
app.get('/users', listUsers);
app.post('/users', createUser);
app.put('/users/:id', replaceUser);
app.patch('/users/:id', patchUser);
app.delete('/users/:id', deleteUser);
```

### Parameters

```js
app.get('/users/:id', (req, res) => {
  console.log(req.params.id);
});
```

For `/users/42`, `req.params.id` is `42`.

Never assume it is valid merely because routing matched it.

```js
const id = Number(req.params.id);

if (!Number.isInteger(id) || id <= 0) {
  return res.status(400).json({ error: 'invalid_user_id' });
}
```

### Query strings

For:

```text
/users?limit=20&role=admin&active=true
```

read:

```js
req.query.limit;
req.query.role;
req.query.active;
```

Convert and validate deliberately. HTTP query parameters are strings or structured query values, not trusted JavaScript types.

### Router composition

```js
const usersRouter = express.Router();
const ordersRouter = express.Router();

usersRouter.get('/', listUsers);
usersRouter.get('/:id', getUser);
ordersRouter.get('/', listOrders);

app.use('/users', usersRouter);
app.use('/orders', ordersRouter);
```

A good router usually answers one bounded HTTP concern. It should not become a 2,000-line file containing every business rule.

## 6. Request Object

Common request properties:

```js
req.method
req.url
req.originalUrl
req.path
req.params
req.query
req.headers
req.body
req.ip
req.protocol
req.hostname
```

Treat all client-controlled values as untrusted:

```text
params
query
body
headers
cookies
uploaded files
URLs supplied by clients
```

### Headers

Use:

```js
const contentType = req.get('content-type');
const auth = req.get('authorization');
```

Do not use raw headers as an authorization decision without understanding proxy topology and normalization.

### Request context

Applications often attach authenticated context:

```js
req.user = {
  id: claims.sub,
  tenantId: claims.tenant_id,
};
```

If you do this, establish a single convention and type it in TypeScript. Avoid dozens of unrelated properties appearing on `req` throughout the codebase.

## 7. Response Object

Common operations:

```js
res.status(200).json(data);
res.status(201).json(data);
res.send('hello');
res.end();
res.redirect('/login');
res.set('Cache-Control', 'no-store');
```

### Status before body

```js
res.status(201).json({ id: '123' });
```

### Headers

```js
res.set('Content-Type', 'application/json');
res.set('Cache-Control', 'private, max-age=60');
```

### One response

Bad:

```js
if (!user) {
  res.status(404).json({ error: 'not_found' });
}

res.json(user);
```

Correct:

```js
if (!user) {
  return res.status(404).json({ error: 'not_found' });
}

return res.json(user);
```

Sending twice can produce `ERR_HTTP_HEADERS_SENT` or equivalent response-state failures.

## 8. Body Parsing

JSON:

```js
app.use(express.json({ limit: '1mb' }));
```

URL encoded forms:

```js
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
```

The body parser solves one problem: converting bytes into a JavaScript representation.

It does **not** prove the object is valid.

This is not sufficient:

```js
app.post('/users', (req, res) => {
  createUser(req.body);
});
```

A safer boundary is:

```text
raw HTTP body
→ parser
→ runtime schema validation
→ typed DTO
→ application logic
```

Also set size limits. An attacker should not be able to make a server allocate hundreds of megabytes simply by sending a request.

## 9. Runtime Validation

TypeScript interfaces disappear at runtime. Express receives real bytes from an untrusted client.

Example with Zod:

```ts
import { z } from 'zod';

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
});

app.post('/users', (req, res) => {
  const result = createUserSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: 'validation_error',
      details: result.error.flatten(),
    });
  }

  const input = result.data;
  // input is now validated runtime data
  return res.status(201).json({ data: input });
});
```

Validation should cover:

- type
- required fields
- ranges
- enums
- string lengths
- formats
- cross-field rules
- unknown-field policy

Do not confuse validation with authorization. A valid `userId` does not mean the caller can access that user.

## 10. API Response Contracts

A production API should have stable response semantics.

For example:

```json
{
  "data": {
    "id": "usr_123",
    "email": "alice@example.com"
  }
}
```

Validation failure:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Request validation failed",
    "fields": {
      "email": "Invalid email address"
    }
  }
}
```

The client should not have to parse English text to determine what went wrong.

Useful error properties:

- stable machine-readable code
- safe message
- field-level details where useful
- request/correlation ID

Do not expose internal stack traces or database error strings.

## 11. Error Handling

Error handling should be centralized.

Define application errors:

```js
class NotFoundError extends Error {
  constructor(resource) {
    super(`${resource} not found`);
    this.code = 'not_found';
    this.statusCode = 404;
  }
}

class ConflictError extends Error {
  constructor(message) {
    super(message);
    this.code = 'conflict';
    this.statusCode = 409;
  }
}
```

Then translate them at the HTTP boundary:

```js
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const status = Number.isInteger(err.statusCode)
    ? err.statusCode
    : 500;

  const code = err.code ?? 'internal_error';

  if (status >= 500) {
    req.log?.error?.({ err }, 'request failed');
  }

  return res.status(status).json({
    error: {
      code,
      message: status >= 500 ? 'Internal server error' : err.message,
    },
  });
}
```

Register it last:

```js
app.use(notFound);
app.use(errorHandler);
```

### Express 5 async errors

Express 5 forwards rejected Promises from route handlers and middleware into error handling.

```js
app.get('/users/:id', async (req, res) => {
  const user = await userService.get(req.params.id);
  res.json({ data: user });
});
```

If `get()` rejects, Express 5 can route that rejection into error handling.

Still avoid inconsistent patterns where some handlers return errors and others manually catch everything.

## 12. 404 Handling

A 404 is different from a 500.

If no route handled the request:

```js
app.use((req, res) => {
  res.status(404).json({
    error: { code: 'not_found', message: 'Route not found' },
  });
});
```

This should appear after your application routes.

## 13. Routers and Layered Architecture

A scalable Express application can separate:

```text
route
  ↓
controller/HTTP adapter
  ↓
application service
  ↓
domain
  ↓
repository/infrastructure
```

Example:

```js
router.post('/users', validateCreateUser, async (req, res, next) => {
  try {
    const user = await userService.create(req.body);
    return res.status(201).json({ data: user });
  } catch (err) {
    return next(err);
  }
});
```

The service should own business decisions, not HTTP syntax:

```js
async function createUser(input) {
  const existing = await userRepository.findByEmail(input.email);

  if (existing) {
    throw new ConflictError('Email already registered');
  }

  return userRepository.create(input);
}
```

This makes the same business operation usable from another interface later.

*Figure: a layered Express app keeps HTTP concerns in routers, rules in services and SQL in repositories, so each layer can be tested on its own.*

```mermaid
flowchart LR
    R["router<br>parse, validate, map errors"] --> S["service<br>business rules"]
    S --> REPO["repository<br>parameterized SQL"]
    REPO --> DB[("database")]
    S --> EXT["clients for<br>external APIs"]
```

## 14. Dependency Injection

Avoid making every service import global database/client singletons directly.

Prefer:

```js
function createUserService({ userRepository, mailer }) {
  return {
    async create(input) {
      const user = await userRepository.create(input);
      await mailer.sendWelcomeEmail(user.email);
      return user;
    },
  };
}
```

Composition root:

```js
const userService = createUserService({
  userRepository,
  mailer,
});
```

Benefits:

- deterministic tests
- explicit dependencies
- easier lifecycle management
- easier replacement of infrastructure
- less hidden global state

## 15. Express + TypeScript

Install TypeScript tooling appropriate for your project and type Express boundaries.

Example handler:

```ts
type CreateUserBody = {
  email: string;
  name: string;
};

app.post('/users', async (req, res) => {
  const body = req.body as CreateUserBody;
  // Runtime validation must happen before trusting body.
  const user = await userService.create(body);
  res.status(201).json({ data: user });
});
```

The cast above is only a compile-time assertion. It does not validate the request. In production, runtime validation should precede the typed application boundary.

Use declaration merging or explicit request-context abstractions when adding authenticated-user information.

## 16. Authentication

Authentication establishes identity.

Common mechanisms include:

- server-side sessions
- signed tokens
- OAuth/OIDC identity-provider integration
- API keys for machine-to-machine access

A clean authentication middleware might do:

```text
credential extraction
→ cryptographic/provider verification
→ principal creation
→ req.user
→ next()
```

Example conceptual middleware:

```js
async function authenticate(req, res, next) {
  try {
    const token = extractBearerToken(req);

    if (!token) {
      return res.status(401).json({ error: 'unauthenticated' });
    }

    const principal = await identityService.verify(token);
    req.user = principal;
    return next();
  } catch (err) {
    return next(err);
  }
}
```

Do not log credentials or raw authorization headers.

## 17. Authorization

Authentication asks **who are you?**

Authorization asks **what are you allowed to do?**

Example:

```js
function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'unauthenticated' });
    }

    if (!req.user.roles.includes(role)) {
      return res.status(403).json({ error: 'forbidden' });
    }

    return next();
  };
}
```

Resource-level authorization must still happen:

```js
const order = await orderService.get(req.params.id);

if (order.tenantId !== req.user.tenantId) {
  throw new ForbiddenError();
}
```

Do not rely solely on a route-level role check for multi-tenant data.

## 18. Sessions

A session-based architecture commonly looks like:

```text
browser
→ secure session cookie
→ Express
→ session store
→ authenticated principal
```

Cookie flags matter:

```text
Secure
HttpOnly
SameSite
Path
Max-Age/Expires
```

For production, consider:

- session expiration
- rotation after authentication
- revocation
- concurrent sessions
- logout semantics
- CSRF protection
- distributed session storage

Never depend on process memory for durable sessions in a horizontally scaled service.

## 19. JWT

A JWT commonly contains claims such as:

```json
{
  "sub": "user_123",
  "iss": "https://issuer.example",
  "aud": "api",
  "exp": 1780000000
}
```

A server must validate the expected issuer, audience, signature, expiration, and relevant claims.

JWT is not encryption. A signed JWT can normally be decoded by whoever possesses it.

Important tradeoff:

```text
JWT
+ easy stateless verification
- revocation is harder
- payload travels with every request
- key management is required
```

Do not put secrets in JWT payloads.

## 20. OAuth 2.0 and OpenID Connect

OAuth handles delegated authorization. OpenID Connect adds identity semantics.

For an authorization-code flow, the conceptual sequence is:

```text
browser
→ authorization endpoint
→ identity provider
→ redirect with authorization code
→ backend exchanges code
→ tokens/identity claims
→ application session
```

Use Authorization Code with PKCE, exact registered redirect-URI matching and a unique `state` value to bind the response to the initiating transaction. Validate the issuer and OIDC nonce where applicable. Public clients must use PKCE, and confidential clients should also use it. Avoid the Implicit and Resource Owner Password Credentials grants; follow [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html). For browser-executed OAuth clients, use the architecture and token-handling guidance in [RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html).

Do not implement protocol cryptography yourself.

## 21. Cookies and Browser Security

Cookie-based authentication changes the threat model because browsers automatically attach eligible cookies.

Consider:

- CSRF
- SameSite behavior
- secure transport
- session fixation
- XSS stealing application data
- cross-origin requests

CORS does not replace CSRF protection and does not authenticate users.

## 22. CORS

CORS controls whether browsers allow scripts from one origin to read responses from another origin.

A restrictive example:

```js
import cors from 'cors';

app.use(cors({
  origin: ['https://app.example.com'],
  credentials: true,
}));
```

Avoid:

```js
origin: '*'
```

when credentials are involved or when the API should be restricted.

Remember that non-browser clients do not enforce CORS themselves.

## 23. Webhooks

Webhook requests are external input.

A robust webhook endpoint should:

```text
receive
→ verify signature
→ validate payload
→ identify event/version
→ persist/enqueue
→ acknowledge
→ process asynchronously
```

Example conceptual signature check:

```js
const rawBody = req.bodyRaw;
const signature = req.get('x-provider-signature');

if (!webhookVerifier.verify(rawBody, signature)) {
  return res.status(401).json({ error: 'invalid_signature' });
}
```

Some providers require the exact raw request bytes for signature verification. Configure body parsing accordingly rather than verifying a re-serialized JSON object.

Also design for duplicate delivery:

```text
provider event ID
        ↓
unique database constraint
        ↓
process once / safely deduplicate
```

## 24. File Uploads

Never trust:

- filename
- extension
- MIME type supplied by the client
- file size
- file contents

A safer architecture for large files is:

```text
browser
  ↓
object storage upload
  ↓
application receives metadata/event
  ↓
worker scans/processes file
```

If Express must receive the upload, stream it and enforce size limits.

Avoid:

```js
const chunks = [];
req.on('data', chunk => chunks.push(chunk));
```

for arbitrarily large files because this accumulates the entire payload in memory.

## 25. Static Files

```js
app.use('/assets', express.static('public'));
```

Consider:

- cache-control
- content types
- immutable versioned filenames
- CDN usage
- access control for private files
- path safety

For a large production system, static assets often belong behind a CDN or object-storage service rather than consuming application-server resources.

## 26. Streaming Responses

Streaming is useful when data is large or naturally incremental.

Example:

```js
import fs from 'node:fs';

app.get('/download/:name', (req, res, next) => {
  const stream = fs.createReadStream(resolveSafePath(req.params.name));

  stream.on('error', next);
  stream.pipe(res);
});
```

The important property is that the file does not need to be fully loaded into JavaScript memory first.

Always handle:

- stream errors
- client disconnects
- authorization
- path safety
- backpressure

## 27. Server-Sent Events

SSE keeps an HTTP response open and sends events over time.

Basic example:

```js
app.get('/events', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  res.flushHeaders?.();

  const interval = setInterval(() => {
    res.write(`event: ping\ndata: ${Date.now()}\n\n`);
  }, 15000);

  req.on('close', () => {
    clearInterval(interval);
  });
});
```

Production concerns:

- disconnect cleanup
- heartbeats
- reconnect behavior
- event IDs
- proxy buffering
- connection limits
- authentication
- authorization

## 28. WebSockets

WebSockets provide bidirectional persistent connections. They are not ordinary Express route responses.

Typical architecture:

```text
HTTP server
├── normal Express requests
└── WebSocket upgrade
      ↓
persistent connection
```

A production WebSocket system needs:

- authentication at connection time
- authorization for resources/actions
- message validation
- heartbeat/ping strategy
- maximum message size
- connection limits
- backpressure
- reconnect behavior
- graceful draining
- multi-instance coordination

## 29. Database Integration

The HTTP layer should not own every database detail.

Prefer:

```js
app.post('/orders', async (req, res) => {
  const order = await orderService.create(req.user, req.body);
  return res.status(201).json({ data: order });
});
```

rather than:

```js
app.post('/orders', async (req, res) => {
  // validate
  // SQL
  // authorization
  // business rules
  // Redis
  // email
  // response
});
```

Database infrastructure should manage:

- connection pools
- query timeouts
- parameterization
- transactions
- migrations
- retries where safe
- shutdown

## 30. SQL Injection

Never build SQL from untrusted strings:

```js
// WRONG
const sql = `SELECT * FROM users WHERE email = '${req.body.email}'`;
```

Use parameterized queries:

```js
const result = await db.query(
  'SELECT * FROM users WHERE email = $1',
  [req.body.email],
);
```

An ORM does not remove the need to understand query safety.

## 31. Transactions

Suppose creating an order requires:

1. inserting an order
2. inserting order items
3. decrementing inventory

These state changes may need one transaction:

```text
BEGIN
  insert order
  insert items
  update inventory
COMMIT
```

Do not keep the transaction open while waiting for an unrelated external API unless absolutely necessary.

For database + queue consistency, understand the transactional outbox pattern:

```text
transaction
 ├── business state
 └── outbox event
       ↓
committed
       ↓
outbox publisher
       ↓
queue/event system
```

## 32. Redis

Redis is commonly used for:

- caching
- sessions
- rate limiting
- short-lived coordination
- queues in some architectures

Example cache-aside flow:

```js
const cached = await redis.get(key);

if (cached) {
  return JSON.parse(cached);
}

const value = await repository.get(id);
await redis.set(key, JSON.stringify(value), { EX: 60 });
return value;
```

Every cache needs a failure policy. Ask what happens when Redis is unavailable.

A cache outage should not automatically take down every request unless the cache is truly required for correctness.

## 33. Caching

Common strategies:

### Cache-aside

```text
read cache
  ↓ miss
read DB
  ↓
write cache
  ↓
return
```

### Write-through

Application writes through the cache to the underlying store.

### TTL

A TTL bounds staleness but does not solve every invalidation problem.

Cache keys must include the dimensions that affect authorization and results:

```text
tenant:user:resource:version
```

rather than:

```text
resource:id
```

if two tenants can have different data for the same logical ID.

## 34. Rate Limiting

Rate limiting protects expensive resources.

A simple conceptual token-bucket policy:

```text
capacity = 100
refill = 10 requests/sec
```

Possible limits:

- per IP
- per user
- per API key
- per tenant
- per endpoint
- per expensive operation

Rate limiting is different from concurrency limiting:

```text
rate limit       = how fast work enters
concurrency limit = how much work is active
```

Distributed applications need shared or coordinated state for global limits.

## 35. Idempotency

Retries happen. Clients disconnect. Load balancers retry. Workers retry.

For an operation such as payment/order creation, support an idempotency key:

```http
POST /payments
Idempotency-Key: 6f2c...
```

Persist:

```text
idempotency key
request fingerprint
result/status
expiration
```

Then repeated requests can return the original result instead of performing the operation twice.

Do not claim an operation is idempotent simply because the endpoint can be called twice without crashing.

## 36. Timeouts

Every external dependency should have a bounded timeout.

Bad:

```js
await fetch('https://slow.example.com');
```

Better conceptually:

```js
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 3000);

try {
  const response = await fetch(url, { signal: controller.signal });
  if (!response.ok) {
    throw new Error(`upstream returned ${response.status}`);
  }
  return await response.json();
} finally {
  clearTimeout(timer);
}
```

`fetch()` can fulfill when response headers arrive, before its body is consumed. Keep the timeout active through body consumption when that is part of the operation. This example buffers JSON, so production code should bound the response size or stream large bodies.

Timeouts should reflect the service's deadline budget. A downstream call should not be allowed to consume the entire lifetime of an incoming request accidentally.

## 37. Retries

Retries can improve resilience but can also amplify outages.

Retry only when:

- the failure is plausibly transient
- the operation is safe to retry or idempotent
- the deadline permits another attempt
- the dependency is not already overloaded

Use bounded exponential backoff with jitter when appropriate.

Do not retry validation failures or permanent authorization failures.

## 38. Security Headers

Security headers should be configured deliberately.

Typical concerns include:

- Content-Security-Policy
- X-Content-Type-Options
- Referrer-Policy
- Strict-Transport-Security
- framing protection

Helmet is commonly used to establish baseline security headers, but understand what each header does instead of treating middleware as magic.

## 39. XSS

If Express returns HTML, untrusted content must be safely encoded and appropriate browser protections should be used.

For JSON APIs, XSS risk is usually primarily at the consumer/rendering layer, but APIs can still become part of an XSS chain if they return attacker-controlled HTML or unsafe content.

Never assume data is safe merely because it came from your database.

## 40. CSRF

CSRF is especially relevant when browsers automatically attach authentication cookies.

A malicious site may attempt:

```text
victim browser
→ authenticated request
→ your application
```

Defenses depend on the architecture and include:

- SameSite cookies
- CSRF tokens
- origin/referer checks where appropriate
- avoiding unsafe cookie-authenticated state changes

CORS is not a general CSRF defense.

## 41. SSRF

SSRF occurs when a server fetches a URL controlled by an attacker.

Dangerous feature:

```http
POST /fetch
{
  "url": "http://internal-service/admin"
}
```

Protection requires more than checking whether the string starts with `https://`.

Consider:

- allowed schemes
- hostname validation
- DNS rebinding
- private/link-local addresses
- redirects
- IPv4/IPv6
- egress controls
- response-size limits
- timeouts

## 42. Path Traversal

Never directly combine user input with filesystem paths:

```js
// dangerous
const path = `/uploads/${req.params.name}`;
```

Use a controlled directory and verify the resolved path remains inside it.

Conceptually:

```text
user input
→ normalize
→ resolve
→ verify allowed root
→ open
```

Also consider symlink behavior and file permissions.

## 43. Command Injection

Never create shell commands from untrusted input:

```js
// dangerous
exec(`convert ${req.body.file}`);
```

Prefer direct process APIs with argument arrays where possible:

```js
spawn('convert', [safeInputPath, safeOutputPath], {
  shell: false,
});
```

Still validate paths and arguments. `spawn()` is not a substitute for authorization.

## 44. Request Smuggling and Proxy Boundaries

HTTP parsing differences between proxies and application servers can create request-smuggling vulnerabilities.

Production architecture should keep proxy and Node HTTP parsing behavior aligned and use well-maintained infrastructure.

Be especially careful with:

- conflicting `Content-Length`
- `Transfer-Encoding`
- malformed headers
- trusted forwarded headers
- multiple proxy hops

Do not invent custom HTTP parsing logic unless you have a strong reason.

## 45. Reverse Proxy and `trust proxy`

An Express application frequently runs behind a proxy:

```text
Internet
  ↓
Load balancer
  ↓
Ingress/reverse proxy
  ↓
Express
```

Headers such as `X-Forwarded-For` may describe the original client.

Express's proxy trust configuration must match the real network topology.

Never blindly trust every upstream address. Incorrect proxy trust configuration can affect client-IP detection, secure-cookie behavior, redirects, and rate limiting.

## 46. Health and Readiness

Use separate operational semantics.

```http
GET /health/live
GET /health/ready
```

Liveness asks:

> Is the process alive enough to continue?

Readiness asks:

> Should this instance receive traffic?

During deployment:

```text
startup
→ initialize dependencies
→ become ready
→ receive traffic
```

During shutdown:

```text
mark unready
→ stop accepting new work
→ drain
→ close resources
```

## 47. Graceful Shutdown

A production server must handle termination.

```js
const server = app.listen(PORT);

async function shutdown(signal) {
  console.log(`received ${signal}`);

  server.close(async () => {
    try {
      await db.end();
      await redis.quit();
      process.exit(0);
    } catch (err) {
      console.error(err);
      process.exit(1);
    }
  });

  setTimeout(() => {
    process.exit(1);
  }, 30_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
```

A robust shutdown should stop admission first and close resources in dependency order.

Do not wait forever for a stuck request.

## 48. Request IDs

Assign a request/correlation ID at the edge:

```js
import crypto from 'node:crypto';

app.use((req, res, next) => {
  const incoming = req.get('x-request-id');
  const requestId = incoming || crypto.randomUUID();

  req.requestId = requestId;
  res.set('x-request-id', requestId);

  next();
});
```

In production, define whether incoming IDs are trusted, regenerated, or sanitized.

The same correlation context should ideally flow into:

```text
HTTP
→ application logs
→ database operations
→ queue messages
→ downstream HTTP
→ traces
```

## 49. Structured Logging

Prefer structured logs:

```js
logger.info({
  requestId: req.requestId,
  method: req.method,
  route: req.route?.path,
  statusCode: res.statusCode,
  durationMs,
}, 'request completed');
```

Avoid logging secrets:

```text
Authorization headers
passwords
session tokens
API keys
credit-card data
private user payloads
```

Logs are production data and must be treated as a security boundary.

## 50. Metrics

Useful HTTP metrics include:

```text
request count
error count
request duration histogram
status-code distribution
active requests
request body size
response size
```

Also measure dependencies:

```text
database latency
Redis latency
external API latency
queue depth
connection-pool utilization
```

A single average latency number hides tail behavior. Use percentiles such as p50, p95, and p99.

## 51. Distributed Tracing

A request can cross many systems:

```text
browser
→ load balancer
→ Express
→ PostgreSQL
→ Redis
→ payment API
→ queue
```

Tracing lets you see where time is actually spent.

A useful span hierarchy is:

```text
HTTP request
 ├── DB query
 ├── Redis GET
 └── external HTTP call
```

Do not put secrets or sensitive payloads into span attributes.

## 52. Performance

Express itself is rarely the only performance variable.

Measure:

- event-loop delay
- CPU
- memory
- garbage collection
- HTTP latency
- database latency
- serialization cost
- dependency latency
- connection pools

Common causes of poor performance:

```text
synchronous CPU work
large JSON bodies
N+1 queries
slow database queries
unbounded concurrency
excessive logging
large in-memory buffers
unbounded retries
```

### Event-loop blocking

This is dangerous:

```js
app.get('/report', (req, res) => {
  const result = expensiveCpuCalculation();
  res.json(result);
});
```

If the calculation takes 2 seconds, unrelated requests can experience latency because the JavaScript thread is occupied.

Move CPU-heavy work to workers/processes or an asynchronous job architecture where appropriate.

## 53. Concurrency Limits

Suppose 1,000 requests arrive and every request launches 20 database calls.

That can create 20,000 downstream operations even if the database can safely process only 100 concurrent queries.

Use bounded concurrency:

```js
import pLimit from 'p-limit';

const limit = pLimit(10);

const results = await Promise.all(
  items.map(item => limit(() => processItem(item))),
);
```

Concurrency limits protect downstream systems and stabilize latency.

## 54. Background Jobs

HTTP requests are a poor place for long-running work.

Instead:

```text
POST /reports
    ↓
validate
    ↓
create report job
    ↓
queue
    ↓
202 Accepted

worker
    ↓
generate report
    ↓
store result
    ↓
mark complete
```

The HTTP response can return:

```json
{
  "data": {
    "jobId": "job_123",
    "status": "queued"
  }
}
```

Workers need idempotency, retries, visibility, timeouts, dead-letter handling, and observability.

## 55. Pagination

Offset pagination:

```http
GET /users?limit=20&offset=40
```

is easy but can become inefficient or unstable for frequently changing large datasets.

Cursor pagination:

```http
GET /users?limit=20&after=eyJpZCI6MTIzfQ
```

can provide better consistency for many workloads.

Do not expose database implementation details directly as public cursor semantics unless deliberately designed.

## 56. Filtering and Sorting

Never turn arbitrary query strings into SQL expressions.

Bad idea:

```text
?sort=${userProvidedValue}
```

Instead use an allowlist:

```js
const sortMap = {
  createdAt: 'created_at',
  name: 'name',
};

const column = sortMap[req.query.sort] ?? 'created_at';
```

Then parameterize values separately.

## 57. Content Negotiation

Understand:

```text
Content-Type = representation being sent
Accept = representations client accepts
Content-Encoding = compression/encoding
```

Example:

```js
res.type('json').send(JSON.stringify(payload));
```

APIs should define supported representations rather than accepting arbitrary content types accidentally.

## 58. Compression

Compression can reduce bandwidth but costs CPU.

Consider:

- payload size
- content type
- compression algorithm
- CPU budget
- proxy/CDN compression

Do not blindly compress tiny responses where overhead exceeds the benefit.

Be aware of compression-related side channels when secrets and attacker-controlled content appear together in responses.

## 59. Memory and Large Responses

This pattern is dangerous for very large results:

```js
const rows = await repository.getMillionsOfRows();
res.json(rows);
```

Prefer:

- pagination
- streaming where appropriate
- server-side aggregation
- background exports
- object-storage delivery

The goal is bounded memory, not merely faster code.

## 60. Testing Express Applications

### Unit tests

Test services and domain logic without HTTP.

### Integration tests

Test actual routes and dependencies.

### Contract tests

Verify request/response schemas.

### End-to-end tests

Exercise realistic flows.

Example route test shape:

```js
const app = createApp({ userService });

const response = await request(app)
  .post('/users')
  .send({
    email: 'alice@example.com',
    name: 'Alice',
  });

expect(response.status).toBe(201);
expect(response.body.data.email).toBe('alice@example.com');
```

Test failure paths just as seriously as success paths.

## 61. What to Test

At minimum test:

```text
valid request
missing fields
wrong types
invalid IDs
unauthenticated request
unauthorized request
cross-tenant access
not found
conflict
rate limit
malformed JSON
oversized body
downstream timeout
database failure
external API failure
client disconnect
duplicate idempotency key
```

Security tests should attempt to violate boundaries rather than merely confirm happy paths.

## 62. Debugging Request Hangs

If an Express request hangs, inspect the middleware chain.

Typical causes:

```text
middleware forgot next()
response never ended
Promise never settles
DB connection pool exhausted
external API has no timeout
stream never closes
waiting on an unavailable dependency
```

Add timing instrumentation around major stages.

A useful diagnostic log:

```text
request started
validation completed +3ms
auth completed +5ms
database started +6ms
database completed +120ms
response started +122ms
```

## 63. Debugging `ERR_HTTP_HEADERS_SENT`

This usually means code attempted to modify/send a response after it was already committed.

Common pattern:

```js
if (!user) {
  res.status(404).json({ error: 'not_found' });
}

res.json(user);
```

Fix control flow:

```js
if (!user) {
  return res.status(404).json({ error: 'not_found' });
}

return res.json(user);
```

Also look for multiple async branches racing to respond.

## 64. Common Production Failures

### No body limit

Attackers can consume memory.

### No timeout

Connections remain occupied indefinitely.

### No graceful shutdown

Deployments terminate active requests abruptly.

### In-process session/cache state

Instances disagree after scaling.

### Authentication without authorization

Users can access other users' resources.

### Retry storms

An outage becomes larger because every request retries aggressively.

### Unbounded Promise fan-out

One request overwhelms downstream services.

### Blocking CPU work

The entire event loop experiences latency.

### Logging secrets

Operational tooling becomes a breach source.

## 65. Production Application Structure

A practical structure:

```text
src/
├── app.ts
├── server.ts
├── config/
├── routes/
├── controllers/
├── middleware/
├── schemas/
├── services/
├── domain/
├── repositories/
├── db/
├── cache/
├── jobs/
├── errors/
├── observability/
└── tests/
```

Possible dependency direction:

```text
routes/controllers
      ↓
application services
      ↓
domain
      ↓
repositories/infrastructure
```

Avoid circular dependencies and avoid allowing infrastructure concerns to leak everywhere.

## 66. Configuration

Configuration should be validated once at startup.

Bad:

```js
const port = process.env.PORT;
```

with no validation.

Better conceptually:

```js
const config = configSchema.parse({
  port: process.env.PORT,
  databaseUrl: process.env.DATABASE_URL,
  environment: process.env.NODE_ENV,
});
```

Fail fast when required production configuration is missing.

Do not silently fall back to insecure defaults such as development credentials.

## 67. Secrets

Never commit:

```text
API keys
private keys
JWT signing secrets
DB passwords
session secrets
```

Use a secret manager or deployment secret mechanism.

Also prevent secrets from entering logs, error responses, traces, crash dumps, and client-visible configuration.

## 68. Multi-Tenancy

If one Express application serves multiple tenants, tenant context must flow through every data access path.

```text
authenticated principal
→ tenant ID
→ authorization policy
→ repository query
→ cache key
→ audit event
```

A common serious bug is authorizing at the route but forgetting tenant isolation in a repository query or cache key.

## 69. Audit Logging

Security-sensitive operations may require durable audit events:

```text
who
what
when
resource
result
request ID
source/context
```

Examples:

- permission changes
- login events
- API-key creation
- billing changes
- destructive operations

Do not use ordinary debug logs as your only audit trail when durable auditability is required.

## 70. Express 4 to 5 Migration

Review the official Express 5 migration guide before upgrading.

Important categories include:

- Promise rejection behavior
- route path matching
- removed/deprecated APIs
- response method behavior
- request parameter handling

Do not assume an application written for Express 4 is automatically behaviorally identical under Express 5.

Migration should include:

```text
dependency update
→ tests
→ route tests
→ error-path tests
→ integration tests
→ load tests where relevant
→ production rollout/rollback plan
```

## 71. Express vs Other Frameworks

Express is attractive when you want:

- minimal abstraction
- flexible composition
- mature ecosystem
- broad familiarity
- control over architecture

Another framework may be preferable when you need stronger conventions, built-in schema/plugin systems, or different performance/architecture characteristics.

Do not select a framework from benchmark numbers alone. Consider:

```text
team skill
architecture
ecosystem
operational model
security requirements
performance requirements
migration cost
maintenance cost
```

## 72. When Not to Use Express

Consider another architecture when:

- the workload is better represented as simple serverless functions
- strong framework conventions are more valuable than flexibility
- a specialized protocol server is required
- the team already has a standardized platform with another framework

Express remains a good choice when its simplicity reduces rather than increases engineering complexity.

## 73. Complete Production Request Flow

A production request might look like:

```text
client
  ↓
TLS / load balancer
  ↓
request ID
  ↓
security headers
  ↓
CORS policy
  ↓
body parsing + limits
  ↓
authentication
  ↓
authorization
  ↓
validation
  ↓
route handler
  ↓
application service
  ↓
transaction / repository
  ↓
cache / queue / external service
  ↓
response serialization
  ↓
metrics + logs + trace
  ↓
HTTP response
```

Every boundary has its own failure mode and security responsibility.

## 74. Production Checklist

### HTTP/API

- [ ] HTTP methods have deliberate semantics
- [ ] Request schemas are validated
- [ ] Response contracts are stable
- [ ] Request body limits exist
- [ ] Pagination is bounded
- [ ] Error responses are consistent
- [ ] 404 handling exists

### Security

- [ ] Authentication is explicit
- [ ] Authorization is resource/tenant aware
- [ ] Cookies are configured securely
- [ ] CSRF is addressed where relevant
- [ ] CORS is restrictive and intentional
- [ ] SSRF defenses exist where needed
- [ ] Uploads are constrained
- [ ] SQL is parameterized
- [ ] Secrets are protected
- [ ] Security headers are configured

### Reliability

- [ ] External calls have timeouts
- [ ] Cancellation is propagated where possible
- [ ] Retries are bounded and safe
- [ ] Idempotency is defined for retryable commands
- [ ] Concurrency limits exist where needed
- [ ] Background work uses durable jobs
- [ ] Graceful shutdown exists
- [ ] Readiness/liveness semantics are defined

### Operations

- [ ] Structured logs
- [ ] Request IDs
- [ ] Metrics
- [ ] Distributed tracing
- [ ] Dependency telemetry
- [ ] Health/readiness endpoints
- [ ] Load tests
- [ ] Capacity model
- [ ] Deployment rollback plan

### Code quality

- [ ] Business logic is not buried in routes
- [ ] Dependencies are explicit
- [ ] Configuration is validated
- [ ] Tests cover failure paths
- [ ] No unbounded memory behavior
- [ ] No accidental event-loop blocking

## 75. Official References

- Express documentation: https://expressjs.com/
- Installing Express: https://expressjs.com/en/starter/installing.html
- Using middleware: https://expressjs.com/en/guide/using-middleware.html
- Routing: https://expressjs.com/en/guide/routing.html
- Error handling: https://expressjs.com/en/guide/error-handling.html
- Express 5 migration: https://expressjs.com/en/guide/migrating-5.html
- Security best practices: https://expressjs.com/en/advanced/best-practice-security.html

## Practice lab: inventory reservation route

Use the [Reservation API capstone](../projects/reservation-api/README.md). Implement one reservation command across Express routing, request validation, server-side authorization, a database transaction, an idempotency key, stable errors and request-scoped telemetry. Keep business rules outside route handlers. Then inject a duplicate request, malformed body, unauthorized item ID, database timeout and client disconnect.

**Complete when:** the API contract predicts each result, inventory cannot be reserved twice or become negative under concurrent requests, retries do not duplicate the effect, errors do not expose internals, and a trace or structured log identifies each failure without logging credentials. Use the [official Express references](../docs/resources.md).
