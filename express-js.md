# Express.js

> A production-oriented guide to building HTTP applications with Express.js.

## 1. What Express.js Is

Express.js is a minimal web application framework for Node.js. Its core value is not replacing HTTP; it gives application developers a small set of primitives for routing, middleware, request/response handling, and composing web applications.

The important mental model is:

```text
HTTP request
    ↓
Express application
    ↓
middleware chain
    ↓
route matching
    ↓
handler
    ↓
application/domain code
    ↓
HTTP response
```

Express deliberately stays close to Node's HTTP model. A good Express engineer therefore understands HTTP semantics, request lifecycles, asynchronous execution, streams, security boundaries, and resource management rather than treating Express as a black box.

Express 5 is the current major line and requires Node.js 18 or newer. Always verify version-specific behavior against the official documentation when upgrading.

## 2. Express Mental Model

An Express application is fundamentally a function pipeline.

Each middleware or route handler can:

- inspect a request
- modify request/response state
- terminate the response
- pass control onward
- pass control to an error path

The order in which middleware is registered is part of application behavior.

A useful abstraction is:

```text
request
  → middleware A
  → middleware B
  → router
  → handler
  → response
```

or, on failure:

```text
request
  → middleware
  → handler
  → error
  → error middleware
  → response
```

Express does not automatically make an application well designed. Architecture, validation, authorization, database transactions, observability, and operational controls remain engineering responsibilities.

## 3. Application Lifecycle

A production Express application normally has these stages:

1. Process starts.
2. Configuration is loaded and validated.
3. Dependencies are initialized.
4. Express application is constructed.
5. Middleware and routes are registered.
6. The HTTP server starts listening.
7. Requests enter the middleware/router pipeline.
8. Dependencies serve requests.
9. Health/readiness state is exposed.
10. Shutdown stops accepting new work and drains active work.

Keep application construction separate from process startup where practical. This makes testing, dependency injection, and graceful shutdown easier.

## 4. Creating an Application

Typical setup:

```js
import express from 'express';

const app = express();

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(3000);
```

For production systems, do not stop at `app.listen()`. The process needs configuration validation, logging, error handling, security controls, health/readiness behavior, termination handling, and resource lifecycle management.

## 5. Routing

Express routing maps an HTTP method and path to one or more handlers.

```js
app.get('/users', listUsers);
app.post('/users', createUser);
app.get('/users/:id', getUser);
app.patch('/users/:id', updateUser);
app.delete('/users/:id', deleteUser);
```

### Route parameters

`/users/:id` creates a route parameter available through `req.params.id`.

Treat route parameters as untrusted input. Validate shape, authorization, and existence before performing privileged operations.

### Query parameters

`/users?limit=20&cursor=abc` exposes query parameters through `req.query`.

Query parameters should be parsed and validated explicitly. Never assume a value is a number, boolean, enum, date, or safe filter simply because the URL suggests it.

### Route ordering

More general routes can intercept requests before more specific routes if registration is poorly ordered. Treat registration order as part of the routing design.

### Routers

`express.Router()` allows related routes to be composed as modules:

```js
const users = express.Router();

users.get('/', listUsers);
users.post('/', createUser);

app.use('/users', users);
```

Routers are useful for separating bounded areas of an application, but a router should not become a substitute for domain architecture.

## 6. Middleware

Middleware has access to the request, response, and a `next` function.

```js
function requestTimer(req, res, next) {
  const started = Date.now();
  res.on('finish', () => {
    console.log(Date.now() - started);
  });
  next();
}
```

Middleware can:

- execute code
- modify `req` or `res`
- terminate the request
- call `next()`
- call `next(err)` to enter error handling

### Middleware ordering

Ordering is critical.

For example:

```text
request ID
→ security headers
→ CORS policy
→ body parsing
→ authentication
→ request logging
→ routes
→ 404 handling
→ error handling
```

The exact order depends on application requirements. Authentication must occur before authorization, and authorization must occur before privileged domain operations.

### Short-circuiting

Middleware may terminate a request:

```js
if (!authorized) {
  return res.status(403).json({ error: 'forbidden' });
}

next();
```

A common production bug is sending a response and then continuing the chain.

### Error middleware

Error-handling middleware has four parameters:

```js
function errorHandler(err, req, res, next) {
  // translate error into a safe HTTP response
}
```

It must be registered after normal routes and middleware.

## 7. Request Object

`req` exposes HTTP request information and application-added state.

Important areas include:

- `req.method`
- `req.originalUrl`
- `req.path`
- `req.params`
- `req.query`
- `req.headers`
- `req.body`
- `req.cookies` when cookie middleware is installed
- authenticated-user context when authentication middleware adds it

Treat all externally supplied request data as untrusted.

Do not casually mutate request objects throughout a large codebase. If request context is extended, establish clear conventions and types.

## 8. Response Object

Express's `res` provides convenient methods over HTTP response operations.

Common methods include:

```js
res.status(201).json(data);
res.send(body);
res.end();
res.redirect('/login');
res.sendFile(path);
```

A response should be sent exactly once.

Understand the distinction between:

- setting headers
- setting status
- writing body data
- ending the response

Once headers or body data have been committed, changing the response may no longer be possible.

## 9. Body Parsing

JSON request bodies require body parsing middleware:

```js
app.use(express.json({ limit: '1mb' }));
```

Do not choose an unlimited body size by default. Request-size limits are part of availability and security.

For URL-encoded forms:

```js
app.use(express.urlencoded({ extended: true }));
```

Parsing is not validation. A successfully parsed JSON object can still have the wrong structure, unexpected fields, dangerous values, or insufficient authorization context.

## 10. Static Files

Express can serve static assets:

```js
app.use('/assets', express.static('public'));
```

Production considerations include:

- cache headers
- immutable asset naming
- path traversal protection
- content types
- compression strategy
- CDN usage
- private versus public assets

Large public asset delivery is often better handled by object storage/CDN infrastructure rather than the application process itself.

## 11. Content Negotiation

HTTP clients can communicate preferred representations through headers such as `Accept`.

An API should have a deliberate representation strategy instead of returning arbitrary formats based on incidental client behavior.

Also understand:

- `Content-Type`
- `Accept`
- `Content-Encoding`
- `Content-Length`
- transfer encoding

These are HTTP concerns and should be designed deliberately at API boundaries.

## 12. Error Handling

A production API needs a consistent error model.

Separate:

```text
internal failure
        ↓
application error
        ↓
HTTP translation
        ↓
safe client response
```

Do not expose stack traces, SQL errors, internal paths, credentials, provider responses, or infrastructure details to clients.

### 404 versus 500

A request that does not match a route is different from a matched route whose execution fails.

A typical structure is:

```js
app.use((req, res) => {
  res.status(404).json({ error: 'not_found' });
});

app.use((err, req, res, next) => {
  req.log?.error?.(err);
  res.status(500).json({ error: 'internal_error' });
});
```

### Async errors

Express 5 automatically forwards rejected promises returned by route handlers and middleware to error handling. This reduces the need for wrapper utilities used in many Express 4 codebases.

Still establish one consistent error-handling convention across the application.

### Headers already sent

If a response has started, an error handler cannot safely replace it with a new response. The handler may need to delegate to the default Express error handler or terminate the connection appropriately.

## 13. API Design with Express

Express does not define a REST architecture for you. Design APIs around resources, commands, invariants, and client needs.

A production API should define:

- resource naming
- HTTP methods
- status semantics
- request schemas
- response schemas
- pagination
- filtering and sorting
- validation errors
- authentication errors
- authorization errors
- conflict semantics
- idempotency behavior
- versioning/evolution strategy
- observability fields

Example response envelope:

```json
{
  "data": {
    "id": "123",
    "status": "active"
  }
}
```

Do not introduce envelopes merely for convention. The API contract should serve actual compatibility and evolution needs.

## 14. Express + TypeScript

TypeScript should make application boundaries explicit.

Useful types include:

- request DTOs
- response DTOs
- domain types
- authenticated principal types
- error types
- configuration types

Do not confuse TypeScript types with runtime validation. HTTP input is runtime data and must be validated at runtime.

A practical boundary is:

```text
HTTP input
→ runtime schema validation
→ typed DTO
→ domain operation
→ typed result
→ response serialization
```

Use one canonical validation approach for the application rather than scattering ad-hoc checks throughout handlers.

## 15. Application Architecture

Avoid putting all business logic inside route handlers.

A maintainable structure might be:

```text
src/
  app.ts
  server.ts
  routes/
  controllers/
  services/
  domain/
  repositories/
  middleware/
  schemas/
  errors/
  config/
  observability/
```

The exact folder names are less important than dependency direction.

Prefer:

```text
HTTP adapter → application/domain → infrastructure
```

rather than:

```text
HTTP handler → random database calls → random Redis calls → random business logic
```

## 16. Dependency Injection

Explicit dependencies improve testing and lifecycle management.

```js
function createUserService({ userRepository, mailer }) {
  return {
    async create(input) {
      const user = await userRepository.insert(input);
      await mailer.sendWelcome(user);
      return user;
    }
  };
}
```

Prefer explicit dependency graphs over global mutable singletons.

Dependency injection becomes especially valuable for:

- databases
- caches
- queues
- external APIs
- clocks
- randomness
- feature flags
- telemetry

## 17. Authentication

Authentication answers:

> Who is this principal?

Express can host authentication middleware, but authentication is a system concern.

Typical flow:

```text
request
→ credential extraction
→ credential verification
→ principal construction
→ request context
→ authorization
```

Never use authentication alone as authorization.

## 18. Authorization

Authorization answers:

> Is this principal allowed to perform this operation on this resource?

Common models include:

- role-based access control
- attribute-based access control
- relationship/resource ownership checks
- policy engines

Always authorize against the actual resource and tenant context where relevant.

Beware IDOR/BOLA vulnerabilities:

```http
GET /accounts/other-user-id
```

The fact that the route is authenticated does not make access valid.

## 19. Sessions

Cookie-backed sessions are useful when the server maintains session state.

Production concerns include:

- secure cookies
- `HttpOnly`
- `SameSite`
- expiration
- session rotation
- revocation
- CSRF protection
- session-store availability
- horizontal scaling

Do not store sensitive session state only in process memory when multiple instances or restarts are possible.

## 20. JWT

JWTs are signed tokens, not encrypted containers by default.

Understand:

- signing versus encryption
- issuer
- audience
- expiration
- not-before
- key rotation
- algorithm selection
- revocation limitations
- token size
- browser storage risks

JWT is not automatically better than sessions. Choose based on the trust and lifecycle requirements of the system.

## 21. OAuth and OpenID Connect

OAuth primarily addresses delegated authorization. OpenID Connect adds an identity layer.

An Express application integrating an identity provider must validate:

- issuer
- audience/client binding
- signature
- expiration
- nonce/state where applicable
- redirect URI constraints

Do not implement OAuth/OIDC cryptography yourself. Use established libraries and provider guidance.

## 22. Webhooks

Webhook endpoints receive requests from external systems.

A production webhook handler should:

1. authenticate/signature-verify the request
2. validate payload shape
3. identify event type/version
4. enforce replay protections where supported
5. persist or enqueue durable work
6. return a timely response
7. process asynchronously when appropriate
8. deduplicate repeated deliveries

Do not perform large amounts of synchronous work before acknowledging a provider whose retry behavior can amplify load.

## 23. File Uploads

File uploads are untrusted input.

Validate:

- size
- content type
- extension where relevant
- actual file signature when needed
- filename handling
- authorization
- storage destination

For large uploads, prefer streaming or direct-to-object-storage flows instead of buffering entire files in application memory.

## 24. Streaming

Express can work with Node streams.

Use streaming when the data is naturally incremental or too large to buffer safely.

Examples:

- large file downloads
- generated exports
- AI token streams
- server-sent events

Always consider client disconnects and backpressure.

## 25. WebSockets

WebSockets are not Express routes in the ordinary request/response sense. They establish a persistent bidirectional connection and usually require a WebSocket implementation integrated with the HTTP server.

Production design must cover:

- authentication
- connection limits
- heartbeat/liveness
- message validation
- authorization per message/resource
- backpressure
- reconnect behavior
- horizontal scaling
- connection draining

## 26. Background Jobs

Do not use an HTTP request as a substitute for a durable job system.

For long-running work:

```text
HTTP request
→ validate
→ persist command/job
→ enqueue
→ return accepted result

worker
→ consume
→ process
→ persist outcome
→ emit telemetry
```

Design jobs for retries, idempotency, visibility, timeouts, and dead-letter handling.

## 27. Database Integration

Route handlers should normally call application services or repositories rather than embedding SQL everywhere.

A database integration must manage:

- connection pools
- query timeouts
- transactions
- parameterization
- migrations
- retries where safe
- connection exhaustion
- shutdown

Never construct SQL by concatenating untrusted request data.

## 28. Transactions

A transaction should represent a business consistency boundary, not simply a convenient wrapper around arbitrary code.

```text
begin
→ validate invariants
→ write related state
→ commit
```

Keep transaction duration short. Do not hold database transactions open while waiting on slow external HTTP calls unless the architecture explicitly requires that behavior and can tolerate the consequences.

For reliable database-to-message workflows, understand the transaction/outbox pattern.

## 29. Redis Integration

Redis can support:

- caching
- sessions
- rate limiting
- distributed coordination
- short-lived state
- queues depending on architecture

Every Redis use should have explicit durability and failure expectations. Redis being fast does not make it a safe source of truth for every workload.

## 30. Caching

Caching requires an invalidation strategy.

Common approaches:

- cache-aside
- write-through
- write-behind
- TTL-based caching

Ask:

```text
What is cached?
Who owns freshness?
What happens on stale data?
What happens if Redis is unavailable?
Can two tenants see each other's data?
```

Never allow cache keys to omit authorization or tenant boundaries when those boundaries affect the result.

## 31. Rate Limiting

Rate limiting protects resources and controls abuse.

Possible dimensions:

- IP
- authenticated principal
- tenant
- API key
- endpoint
- expensive operation

Distributed deployments require shared or coordinated state when global limits are required.

Also distinguish rate limiting from concurrency limits and admission control.

## 32. Security

An Express production application should explicitly consider:

- input validation
- output encoding
- SQL injection
- XSS
- CSRF
- SSRF
- prototype pollution
- request smuggling
- path traversal
- unsafe redirects
- insecure file uploads
- credential leakage
- CORS configuration
- security headers
- dependency vulnerabilities
- secrets management
- authentication and authorization
- audit logging

### CORS

CORS is a browser security mechanism, not an authentication mechanism. A permissive CORS policy does not make an API secure.

### CSRF

Cookie-based authentication can make CSRF relevant because browsers automatically attach cookies to eligible requests. Use an appropriate CSRF defense when the threat model requires it.

### SSRF

Any feature that makes server-side requests to user-influenced URLs needs strict controls around schemes, destinations, redirects, DNS resolution, private address ranges, and network egress.

### Security headers

Configure headers deliberately according to application requirements. Do not assume a middleware package's defaults are automatically correct for every deployment.

## 33. Reverse Proxy and Deployment

Express applications commonly run behind a reverse proxy or load balancer.

Production design should account for:

- TLS termination
- forwarded headers
- client IP interpretation
- proxy timeouts
- request size limits
- connection draining
- health checks
- load balancing

Express's proxy-related settings must match the actual trusted network topology. Never blindly trust arbitrary forwarded headers.

## 34. Graceful Shutdown

A process should stop accepting new work before terminating resources.

Typical lifecycle:

```text
SIGTERM
  ↓
stop accepting traffic
  ↓
mark unready
  ↓
allow active requests to finish
  ↓
stop workers
  ↓
close DB/Redis connections
  ↓
flush telemetry/logs
  ↓
exit
```

Always use bounded shutdown deadlines. Graceful shutdown without a deadline can become an infinite hang.

## 35. Health and Readiness

Health endpoints should have clear semantics.

- Liveness: is the process alive enough to continue?
- Readiness: should traffic be sent here?

Do not make liveness depend on every downstream dependency. A temporary database outage should not necessarily cause a process restart storm.

Readiness can legitimately account for dependency state when the service cannot serve useful traffic without that dependency.

## 36. Request IDs and Observability

Every production request should be traceable.

Useful fields include:

- request ID
- trace ID
- route
- method
- status
- duration
- response size
- principal/tenant identifier where safe
- error classification

Use structured logs instead of concatenated strings.

Avoid logging:

- passwords
- tokens
- session secrets
- authorization headers
- raw sensitive payloads

## 37. Metrics and Tracing

Useful service metrics include:

- request rate
- latency distributions
- error rate
- saturation
- active connections
- queue depth
- dependency latency
- database pool usage

Tracing should connect the HTTP request to downstream calls, database operations, queues, and AI/provider operations where possible.

## 38. Performance

Express performance problems are often application problems rather than framework problems.

Watch for:

- CPU-heavy synchronous work
- accidental large memory allocations
- unbounded JSON parsing
- inefficient serialization
- N+1 queries
- missing database indexes
- excessive logging
- unnecessary network calls
- poor cache behavior
- slow external dependencies
- connection-pool exhaustion

Measure before optimizing.

## 39. Testing

A mature Express test strategy has multiple layers.

### Unit tests

Test domain/application logic without requiring the HTTP stack.

### Integration tests

Test routes with real or containerized dependencies where useful.

### Contract tests

Verify API schemas and compatibility.

### End-to-end tests

Exercise realistic client-to-service flows.

Also test negative cases:

- malformed input
- unauthorized access
- expired credentials
- duplicate commands
- downstream failures
- timeouts
- client disconnects
- oversized requests
- invalid webhook signatures

## 40. Debugging

When debugging an Express issue, identify the layer first:

```text
proxy
→ HTTP
→ Express middleware
→ route
→ application service
→ database/cache/queue
→ external dependency
```

Useful evidence includes:

- request ID
- route
- timing breakdown
- logs
- traces
- dependency status
- process metrics
- database query metrics

Do not debug from a single application log line when the system is distributed.

## 41. Common Failure Modes

### Middleware never calls `next()`

The request hangs.

### Middleware calls `next()` after sending a response

A second handler may attempt another response.

### Async failure is not handled consistently

Errors become unhandled or bypass the intended error model in older patterns.

### Unlimited request bodies

Attackers can consume memory or bandwidth.

### Trusting `req.ip` blindly

Proxy topology and trust configuration matter.

### Authentication without authorization

Any authenticated user may reach another user's resource.

### In-process state in a multi-instance deployment

Requests routed to different instances see different state.

### Long work inside HTTP handlers

Timeouts, connection pressure, and retries can multiply expensive work.

### Blocking the event loop

One CPU-heavy operation can degrade unrelated requests.

## 42. Express 4 → 5

Express 5 includes behavioral and API changes that can break assumptions from Express 4 applications.

Important areas to review during migration include:

- rejected promises in route handlers/middleware
- route path matching behavior
- removed/deprecated APIs
- response method changes
- request parameter behavior

Use the official migration guide as the migration checklist rather than relying on memory.

## 43. Express vs Other Node Frameworks

Express is valuable when you want:

- a small abstraction
- a large ecosystem
- flexible middleware composition
- broad familiarity
- direct control over architecture

It is less attractive when you need a highly opinionated application architecture or want stronger framework-level conventions for validation, schemas, plugins, or performance characteristics.

Framework selection should follow system requirements, team familiarity, operational needs, ecosystem constraints, and expected traffic rather than popularity alone.

## 44. When Not to Use Express

Consider another approach when:

- a team needs strong built-in conventions across a large organization
- a performance-sensitive service benefits from another HTTP framework's architecture
- the workload is primarily serverless functions with no need for an application server
- a specialized protocol/server architecture is a better fit

Do not reject Express merely because a newer framework exists. The engineering cost of migration must be justified.

## 45. Production Express Blueprint

A robust service can look conceptually like:

```text
                    Load Balancer
                          │
                       Express
                          │
       ┌──────────────────┼──────────────────┐
       │                  │                  │
  Auth/AuthZ          API routes        Observability
       │                  │                  │
       └──────────── Application ────────────┘
                          │
              ┌───────────┼───────────┐
              │           │           │
         PostgreSQL     Redis       Queue
              │           │           │
              └──────── Workers ──────┘
```

The important part is not the folder layout. It is explicit boundaries, controlled resource lifecycles, consistent contracts, safe failure behavior, and observable operations.

## 46. Production Checklist

### Application

- [ ] Configuration validated at startup
- [ ] Routes have explicit schemas
- [ ] Runtime input validation exists
- [ ] Authorization is explicit
- [ ] Errors map to safe stable responses
- [ ] 404 handling is intentional
- [ ] Request size limits exist

### Reliability

- [ ] Timeouts are defined
- [ ] External calls are bounded
- [ ] Retries are selective and safe
- [ ] Idempotency is defined for retryable commands
- [ ] Graceful shutdown is implemented
- [ ] Dependency failures are handled

### Security

- [ ] Secrets are not in source/logs
- [ ] Authentication and authorization are separated
- [ ] CORS is deliberate
- [ ] CSRF is addressed where relevant
- [ ] SSRF protections exist where needed
- [ ] File uploads are constrained
- [ ] Dependencies are scanned

### Operations

- [ ] Structured logs
- [ ] Request/trace IDs
- [ ] Metrics
- [ ] Distributed tracing
- [ ] Liveness and readiness
- [ ] Alerting/SLOs
- [ ] Load testing
- [ ] Backup/recovery plan for stateful dependencies

## 47. Official References

- Express documentation: https://expressjs.com/
- Express middleware guide: https://expressjs.com/en/guide/using-middleware.html
- Express routing guide: https://expressjs.com/en/guide/routing.html
- Express error handling: https://expressjs.com/en/guide/error-handling.html
- Express 5 migration guide: https://expressjs.com/en/guide/migrating-5.html
- Express security best practices: https://expressjs.com/en/advanced/best-practice-security.html
