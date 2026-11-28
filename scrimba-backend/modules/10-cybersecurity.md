# 10 — Cybersecurity

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

83 lessons. Study the course chapter, then use the numbered lesson explanations and exercises as a detailed topic reference. Only **My notes** is reserved for your additions.

## Course chapter: backend security from threat model to enforced controls

### 1. Threat modeling and risk

Start with assets (credentials, inventory, financial records, availability), actors, entry points, data flows and trust boundaries. STRIDE gives prompts for systematic threat identification. Risk depends on impact and likelihood; prioritize exploitable high-impact flaws and add regression tests.

| STRIDE | Example in an API | Control |
| --- | --- | --- |
| Spoofing | Stolen session impersonates user | Authenticated transport, session rotation/revocation |
| Tampering | Client changes order price | Server-calculated price, validation and constraints |
| Repudiation | No record of privileged mutation | Structured audit events with actor/action/outcome |
| Information disclosure | User reads another tenant's cart | Object-level authorization, minimal response DTO |
| Denial of service | Unbounded request queue | Limits, backpressure, deadlines |
| Elevation of privilege | Normal user accesses admin route | Deny-by-default role and resource policy |

```mermaid
flowchart LR
 U[Untrusted client] -->|HTTPS| A[API boundary]
 A --> V[Validation and identity]
 V --> P[Authorization policy]
 P --> S[Domain service]
 S --> D[(Database)]
 S --> L[Audit events]
```

Worked example: a cart update must not accept the owner ID from the body. The server resolves identity from a verified session, validates product/quantity and includes owner ID in the SQL predicate. Regression test: Alice sends a valid product ID while authenticated as Bob; Bob's cart may change, Alice's must not. For a teacher role, add scoped access to its own class rather than treating the role as unrestricted access to all records.

Bug triage report: affected endpoint, preconditions, reproduction in your authorized local environment, expected/actual result, impact, severity rationale, root cause, fix and regression test. OWASP Top 10 is a useful risk-awareness list; ASVS gives more detailed verification requirements.

### 2. Input validation, injection and resource safety

Never trust data because it came from a browser, an internal network or another service. Validate type, shape, range, size and allowed keys. Sanitization transforms input; validation accepts/rejects it; output encoding is context-specific. Parameterization separates database values from SQL syntax.

```js
// Safe DOM rendering
const node = document.createElement('div');
node.textContent = '<b>untrusted text</b>';
document.body.append(node);
// The literal markup is displayed, not parsed as HTML.
```

XSS occurs when data reaches an executable browser context. Use safe sinks and framework escaping; avoid unsafe HTML insertion; use a tested sanitizer when intentionally allowing HTML, and deploy CSP as defense in depth. SQL injection is prevented by parameter binding, not string escaping by hand. Allowlist dynamic identifiers. The following SQL is a safe parameterized query, not executable SQL text containing user input:

```js
const result = await pool.query(
  'SELECT id,name FROM products WHERE category_id=$1 ORDER BY id LIMIT $2',
  [categoryId, limit]
);
```

DoS protection includes request/header/body size limits, query complexity limits, bounded concurrency and bounded memory. Use deadlines and cancellation on upstream calls. A limit on requests per minute is not enough if each allowed request can trigger expensive work.

### 3. Zod: runtime schemas and reusable validation middleware

Install zod and express@5 in a separate TypeScript lab (Module 8 setup). Use a schema as the source of both runtime validation and static types. The code below uses stable Zod APIs and a custom error mapping; check your installed version for customized error options.

```ts
import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
const app = express();
app.use(express.json({ limit: '16kb' }));

const createOrder = z.object({
  items: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().int().min(1).max(100)
  }).strict()).min(1).max(20),
  note: z.string().trim().max(200).optional()
}).strict().refine(order => new Set(order.items.map(x => x.productId)).size === order.items.length,
  { message: 'Duplicate product IDs' });
type CreateOrder = z.infer<typeof createOrder>;

const listQuery = z.object({
  page: z.string().regex(/^\d+$/).transform(Number)
    .pipe(z.number().int().min(1).max(10000)).optional(),
  paid: z.enum(['true','false']).transform(v => v === 'true').optional()
}).strict();

function validateBody<T>(schema: z.ZodType<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.status(400).json({
      error: 'Validation failed',
      issues: result.error.issues.map(i => ({ path: i.path.join('.'), code: i.code }))
    });
    res.locals.validatedBody = result.data;
    next();
  };
}
app.post('/orders', validateBody(createOrder), (_req, res) => {
  const data = res.locals.validatedBody as CreateOrder;
  // In a real app, authorize, load prices, and atomically persist the order.
  return res.status(201).json({ accepted: data.items.length });
});
app.get('/orders', (req, res) => {
  const result = listQuery.safeParse(req.query);
  if (!result.success) return res.sendStatus(400);
  res.json({ filters: result.data });
});
app.listen(3000, '127.0.0.1');
```

Expected behavior: valid positive item quantities pass; unknown keys, invalid nested fields, duplicate product IDs and oversized arrays fail. Missing optional note is valid. Query paid=false becomes boolean false, not true. z.coerce.number() can convert empty string to zero; do not coerce without an explicit input policy. For a character-schema challenge, define an original fixture with name, faction enum and optional bounded age, then reject unknown faction and invalid age using the same pattern.

### 4. Authentication, authorization and identity models

| Model | Server checks | Strengths | Trade-offs |
| --- | --- | --- | --- |
| Server session | Session ID → shared store | Simple revocation, small cookie | Store availability and scaling |
| Opaque bearer token | Lookup or introspection | Central policy, revocation | Lookup dependency |
| Signed access JWT | Signature, claims, key and policy | Local verification | Revocation/key rotation and stale claims |
| Delegated OAuth/OIDC | Authorization server + verified tokens | External identity/delegated access | Redirect, issuer and client configuration |

Cookies automatically travel with matching browser requests; HttpOnly restricts JavaScript reading, Secure requires HTTPS, SameSite helps reduce cross-site request forgery. CSRF tokens and origin checks may still be needed. A stolen bearer credential can be replayed. Never put credentials in URLs, logs or application error messages. Store passwords using a dedicated slow password hashing algorithm such as Argon2id or appropriately configured bcrypt; never encrypt passwords for later recovery.

Session flow: authenticate → rotate session ID → store minimal user identity → verify each request → check permission and ownership → destroy session on logout. The complete local example is in Module 9.

JWT verification differs from decoding. Install jose in a separate lab and use a securely generated test key. The symmetric-key example is intentionally for a single trusted issuer/verifier; use asymmetric keys and a trusted JWKS mechanism when appropriate.

```js
import { randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
const key = randomBytes(32);
const issuer = 'https://issuer.example.test';
const audience = 'inventory-api';
const token = await new SignJWT({ scope: 'products:read' })
  .setProtectedHeader({ alg: 'HS256' })
  .setSubject('user-1').setIssuer(issuer).setAudience(audience)
  .setIssuedAt().setExpirationTime('5m').sign(key);

async function verifyAccessToken(candidate) {
  const { payload } = await jwtVerify(candidate, key, {
    algorithms: ['HS256'], issuer, audience, requiredClaims: ['sub','exp','iat']
  });
  if (typeof payload.sub !== 'string') throw Error('Invalid subject');
  const scopes = typeof payload.scope === 'string' ? payload.scope.split(' ') : [];
  if (!scopes.includes('products:read')) throw Error('Forbidden');
  return { userId: payload.sub };
}
console.log(await verifyAccessToken(token)); // user-1
```

Test wrong key, wrong audience, expired token, missing scope and malformed token. Short-lived JWTs reduce exposure but do not make revocation unnecessary. For asymmetric verification, pin expected issuer and audience, obtain keys only from a configured trusted issuer and handle key rotation. Never accept a token-selected arbitrary key URL.

OAuth 2.0 authorizes delegated access. OpenID Connect adds identity information. Use a vetted library and provider configuration for the authorization-code flow with PKCE. Verify state (CSRF protection), nonce where applicable, issuer, audience, signature and expiry; exact-match registered redirect URIs. Avoid implementing the protocol manually. Do not treat an arbitrary access token as proof of user identity.

```mermaid
sequenceDiagram
 participant U as User/browser
 participant C as Client app
 participant AS as Authorization server
 participant API as Resource server
 U->>C: Start sign-in
 C->>AS: Authorization request + state + PKCE challenge
 AS-->>C: Redirect with authorization code
 C->>AS: Code + verifier (token request)
 AS-->>C: Tokens
 C->>API: Scoped access token
 API-->>C: Authorized response
```

Authorization policies should deny by default and use resource-level checks. Example: allow an owner to modify their own order only if the order is pending; allow a support role to view but not alter payment details. Apply both role and object/state constraints; validate tenant scope in every relevant query.

### 5. Rate limiting algorithms with worked implementations

Rate limiting bounds accepted work. Throttling shapes or delays work. Concurrency caps protect simultaneous resource use. A good overload policy rejects quickly instead of accumulating unlimited waiting requests.

| Algorithm | State | Trade-off |
| --- | --- | --- |
| Fixed window | Count per interval | Simple; boundary bursts |
| Sliding log | Recent accepted timestamps | Precise; per-request memory |
| Sliding counter | Current and previous counts | Approximate; constant memory per key |
| Token bucket | Tokens and refill timestamp | Allows bounded bursts |
| Leaky bucket | Queue or virtual drain state | Smooth output; queue delay |

For the original exercises below, each limiter instance represents one caller. In production use bounded key state, TTL/eviction, a shared atomic datastore or gateway, and global capacity controls. Use an injected monotonic clock where appropriate and validate configuration.

```js
// limiters.mjs: deterministic single-process examples
export class FixedWindow {
  constructor(limit, windowMs) {
    this.limit = limit; this.windowMs = windowMs;
    this.window = null; this.count = 0;
  }
  take(now) {
    const window = Math.floor(now / this.windowMs);
    if (window !== this.window) { this.window = window; this.count = 0; }
    if (this.count >= this.limit)
      return { allowed: false, retryMs: (window+1)*this.windowMs-now };
    this.count++;
    return { allowed: true, remaining: this.limit-this.count };
  }
}
export class SlidingLog {
  constructor(limit, windowMs) {
    this.limit = limit; this.windowMs = windowMs; this.times = [];
  }
  take(now) {
    this.times = this.times.filter(t => t > now-this.windowMs);
    if (this.times.length >= this.limit) return false;
    this.times.push(now);
    return true;
  }
}
export class SlidingCounter {
  constructor(limit, windowMs) {
    this.limit=limit; this.windowMs=windowMs;
    this.window=null; this.current=0; this.previous=0;
  }
  take(now) {
    const w = Math.floor(now/this.windowMs);
    if (w !== this.window) {
      this.previous = this.window !== null && w === this.window+1 ? this.current : 0;
      this.current=0; this.window=w;
    }
    const fraction = (now-w*this.windowMs)/this.windowMs;
    const estimated = this.current + this.previous*(1-fraction);
    if (estimated+1 > this.limit) return false;
    this.current++;
    return true;
  }
}
export class TokenBucket {
  constructor(capacity, refillPerSecond, now = 0) {
    this.capacity=capacity; this.refillPerMs=refillPerSecond/1000;
    this.tokens=capacity; this.last=now;
  }
  take(now, cost=1) {
    if (!(cost>0 && cost<=this.capacity) || now<this.last) throw Error('Invalid input');
    this.tokens=Math.min(this.capacity,this.tokens+(now-this.last)*this.refillPerMs);
    this.last=now;
    if (this.tokens<cost) return false;
    this.tokens-=cost;
    return true;
  }
}
export class LeakySchedule {
  constructor(intervalMs, maxWaitMs) {
    this.intervalMs=intervalMs; this.maxWaitMs=maxWaitMs; this.next=0;
  }
  admit(now) {
    const at=Math.max(now,this.next);
    if (at-now>this.maxWaitMs) return null;
    this.next=at+this.intervalMs;
    return at-now;
  }
}
```

```js
// limiters.test.mjs
import assert from 'node:assert/strict';
import { FixedWindow, SlidingLog, SlidingCounter, TokenBucket, LeakySchedule } from './limiters.mjs';
const fixed=new FixedWindow(2,1000);
assert.equal(fixed.take(0).allowed,true);
assert.equal(fixed.take(999).allowed,true);
assert.equal(fixed.take(999).allowed,false);
assert.equal(fixed.take(1000).allowed,true);
const log=new SlidingLog(2,1000);
assert.equal(log.take(0),true);
assert.equal(log.take(1),true);
assert.equal(log.take(999),false);
assert.equal(log.take(1000),true);
const counter=new SlidingCounter(2,1000);
assert.equal(counter.take(0),true);
assert.equal(counter.take(1),true);
assert.equal(counter.take(1000),false);
assert.equal(counter.take(1500),true);
const bucket=new TokenBucket(2,1);
assert.equal(bucket.take(0),true);
assert.equal(bucket.take(0),true);
assert.equal(bucket.take(0),false);
assert.equal(bucket.take(1000),true);
const schedule=new LeakySchedule(100,200);
assert.equal(schedule.admit(0),0);
assert.equal(schedule.admit(0),100);
assert.equal(schedule.admit(0),200);
assert.equal(schedule.admit(0),null);
console.log('Limiter tests passed');
```

Run node limiters.test.mjs. Expected all assertions pass. The fixed window permits boundary bursts; the sliding log prunes old accepted timestamps; the sliding counter uses weighted previous-window counts; the token bucket refills with elapsed time; the leaky schedule reserves bounded future admission slots.

### 6. Middleware, throttling and distributed quotas

A local limiter can key by a verified user ID or trusted network address. Never trust arbitrary X-Forwarded-For; configure trust proxy according to the actual ingress topology. API keys must be authenticated before using the corresponding internal key ID. To avoid unbounded memory, use a bounded cache with expiry or a centralized atomic implementation. A Redis-backed fixed window can increment and set expiration atomically in one script; a shared gateway is often simpler. Decide whether a limiter-store outage fails open or closed based on security and availability requirements.

```js
// Single-process demonstration: one global budget, no per-user map.
import { FixedWindow } from './limiters.mjs';
const globalLimit = new FixedWindow(100,60000);
export function limitRequests(req,res,next) {
  const result = globalLimit.take(Date.now());
  if (!result.allowed) {
    res.set('Retry-After',String(Math.ceil(result.retryMs/1000)));
    return res.status(429).json({ error: 'Too many requests' });
  }
  res.set('X-RateLimit-Remaining',String(result.remaining));
  next();
}
```

The custom X-RateLimit-Remaining header is explicitly an example contract; use a documented consistent policy and standard headers appropriate to your stack. A 429 communicates client quota exhaustion; 503 can communicate global capacity exhaustion. Retry-After is expressed as seconds or an HTTP date. Clients should back off with jitter and honor the server's retry guidance.

For a delayed throttle, combine a hard rejection limit with a bounded waiting queue. Do not keep unlimited pending requests in memory. Cap wait time below the request deadline, cancel when clients disconnect, and apply concurrency limits around expensive upstream calls. Use separate quotas for anonymous traffic, authenticated users/tenants, and global system capacity. In a replicated service, per-instance limits multiply with replica count unless coordinated.

### 7. Security acceptance checklist and answers

- An authenticated user changes another user's resource ID: deny via object-level policy, not just role.
- A string includes HTML: render it as text or use context-aware escaping; validation alone is insufficient.
- A password is stolen from storage: use salted slow hashes and enforce credential rotation when compromised.
- A JWT has a valid signature but wrong audience: reject it.
- A limiter accepts traffic on each of three replicas: global quota may be exceeded by a factor of three.
- A request exceeds an upstream deadline: cancel work where possible; release concurrency slots and return a safe error.

Run security exercises only on your own disposable applications. Review dependencies, secrets, transport, authorization, logging and recovery in every release.

References: [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/), [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/), [Zod](https://zod.dev/), [OAuth security best current practice RFC 9700](https://www.rfc-editor.org/rfc/rfc9700).


## Numbered lesson guide

### Lesson 336

**Your First Hack!**

**Explanation.** A controlled security exercise illustrates how unintended trust assumptions create exploitable behavior. Work only in a deliberately vulnerable local lab.

**Example / practice.** Identify the asset, trust boundary and violated invariant.

**My notes:**

### Lesson 337

**Your First Fix!**

**Explanation.** Fix the root cause rather than hiding a symptom; add a regression test for the exploit-shaped input.

**Example / practice.** Verify legitimate behavior still works and the original bypass is rejected.

**My notes:**

## Think Like a Security-Minded Developer

### Lesson 338

**Introduction**

**Explanation.** Security engineering begins with assets, adversaries, entry points and trust boundaries, not a checklist at the end.

**Example / practice.** Draw a simple app data-flow diagram and mark sensitive data.

**My notes:**

### Lesson 339

**The STRIDE Threat Model**

**Explanation.** STRIDE classifies spoofing, tampering, repudiation, information disclosure, denial of service and elevation of privilege.

**Example / practice.** Identify one threat and mitigation for each category in a login service.

**My notes:**

### Lesson 340

**Potential Threat Modelling**

**Explanation.** Threat modeling systematically explores what could go wrong and ranks risks by likelihood and impact.

**Example / practice.** List threats to a password-reset flow, proposed controls and remaining risk.

**My notes:**

### Lesson 341

**Feature-based Threat Modelling**

**Explanation.** Model threats per feature with actors, data flows, assumptions and security requirements.

**Example / practice.** Threat-model an order cancellation endpoint and derive test cases.

**My notes:**

### Lesson 342

**Teacher Feature Threat Modelling**

**Explanation.** A teacher/admin feature introduces elevated privileges; authorization must check role and resource scope.

**Example / practice.** Test that a normal user cannot access administrative operations or another tenant's data.

**My notes:**

### Lesson 343

**Meet OWASP**

**Explanation.** OWASP provides security guidance including the Top 10 and Application Security Verification Standard. Use it to identify control gaps, not as a complete threat model.

**Example / practice.** Map one insecure design to relevant verification requirements.

**My notes:**

### Lesson 344

**Bug Triage Demo**

**Explanation.** Bug triage evaluates reproducibility, affected assets, impact, exploitability and urgency.

**Example / practice.** Write a report for a local missing authorization check with clear impact and remediation.

**My notes:**

### Lesson 345

**Bug Triage Challenge**

**Explanation.** Prioritize fixes by actual risk, not just category labels.

**Example / practice.** Rank an exposed credential, cosmetic issue and local validation bug; justify severity and evidence.

**My notes:**

### Lesson 346

**All Together Now**

**Explanation.** Integrate threat modeling, verification and remediation into feature delivery.

**Example / practice.** Add security acceptance criteria and regression tests to a feature PR.

**My notes:**

### Lesson 347

**Outro**

**Explanation.** Review assets, trust boundaries, STRIDE and triage.

**Example / practice.** Explain one design-level mitigation versus a patch to a single endpoint.

**My notes:**

## Input & Data Safety

### Lesson 348

**Introduction**

**Explanation.** Untrusted input includes request bodies, headers, query strings, files and data from upstream services. Validate at the server boundary.

**Example / practice.** Inventory inputs for a signup form and classify allowed types and lengths.

**My notes:**

### Lesson 349

**Form project setup**

**Explanation.** Set up a disposable form app with frontend and server-side validation paths.

**Example / practice.** Test valid input and record what happens when browser validation is bypassed locally.

**My notes:**

### Lesson 350

**Cross-Site Scripting, pt. 1**

**Explanation.** XSS occurs when untrusted data is interpreted as executable browser content. Prefer safe DOM APIs and context-aware encoding.

**Example / practice.** In a local test, render a string containing markup via textContent and confirm it remains text.

**My notes:**

### Lesson 351

**Cross-Site Scripting, pt. 2**

**Explanation.** Stored, reflected and DOM-based XSS differ in where untrusted data enters execution context. CSP is defense in depth, not the primary fix.

**Example / practice.** Trace user input to HTML rendering and replace unsafe sinks.

**My notes:**

### Lesson 352

**Denial of service**

**Explanation.** Denial of service exploits resource exhaustion; protect CPU, memory, request size, concurrency and external dependencies.

**Example / practice.** Test modest oversized input locally; implement body-size and timeout limits.

**My notes:**

### Lesson 353

**SQL Injection, pt. 1**

**Explanation.** SQL injection arises when user input becomes SQL syntax. Use parameterized statements instead of string interpolation.

**Example / practice.** Compare a bound WHERE email=? with unsafe string concatenation in a disposable fixture.

**My notes:**

### Lesson 354

**SQL Injection, pt. 2**

**Explanation.** Bind all data values and allowlist dynamic identifiers such as sort columns. Least-privilege DB roles limit damage.

**Example / practice.** Test that quote-containing names remain data and cannot change the query.

**My notes:**

### Lesson 355

**Zod: Intro**

**Explanation.** Zod defines runtime schemas and parses unknown values into validated typed outputs. It bridges runtime checks and TypeScript.

**Example / practice.** const schema=z.string().min(1); compare parse and safeParse.

**My notes:**

### Lesson 356

**Zod: Basic schema**

**Explanation.** Basic schemas constrain primitive values using length, range or format checks.

**Example / practice.** z.string().trim().min(1).max(100); test empty and oversized strings.

**My notes:**

### Lesson 357

**Zod: Schema objects**

**Explanation.** Object schemas describe fields, nesting and unknown-key policies. Explicitly choose how extra properties are handled.

**Example / practice.** z.object({name:z.string(),age:z.number().int().nonnegative()}); validate a malformed object.

**My notes:**

### Lesson 358

**Zod: Star Wars challenge**

**Explanation.** Practice modeling structured Star Wars-style fixture data with required, optional and enum fields.

**Example / practice.** Create a schema for a character name and affiliation; test invalid enum values.

**My notes:**

### Lesson 359

**Zod: Infer type & safeParse**

**Explanation.** z.infer derives a static type from a schema; safeParse returns a discriminated result with success/data or error.

**Example / practice.** if(result.success) consume(result.data); otherwise handle issues.

**My notes:**

### Lesson 360

**Zod: Coerce & challenge**

**Explanation.** Coercion converts before validation and can surprise: JavaScript Boolean('false') is true. Prefer explicit input mapping for booleans.

**Example / practice.** Test z.coerce.number() against blank strings; enforce an appropriate input policy.

**My notes:**

### Lesson 361

**Zod: Errors**

**Explanation.** Validation errors contain issues with paths and codes; translate them into stable, safe client messages.

**Example / practice.** Test a nested missing field and map its path without exposing stack traces.

**My notes:**

### Lesson 362

**Zod: Error param and challenge**

**Explanation.** Customize schema error messages using the installed Zod version's documented API. Keep internal details out of client errors.

**Example / practice.** Test each validation branch and confirm helpful field-level messages.

**My notes:**

### Lesson 363

**Implement Zod in form**

**Explanation.** Use schema parsing on the server and optionally share compatible rules with the frontend for UX.

**Example / practice.** Submit a deliberately invalid payload directly to the local API.

**My notes:**

### Lesson 364

**Validation middleware, pt. 1**

**Explanation.** Validation middleware parses request data before the controller, stopping invalid requests with a consistent status.

**Example / practice.** Implement safeParse and return 400/422 according to your API contract.

**My notes:**

### Lesson 365

**Validation middleware, pt. 2**

**Explanation.** Pass validated data explicitly or through typed locals rather than relying on unchecked req.body.

**Example / practice.** Test that next is not called for invalid payloads.

**My notes:**

### Lesson 366

**New endpoint**

**Explanation.** Every new endpoint has an independent input contract and authorization requirement.

**Example / practice.** Specify method, fields, limits and error cases before implementing the route.

**My notes:**

### Lesson 367

**Inline schema**

**Explanation.** An inline schema is fine for a small one-off route; extract it when reused or complex.

**Example / practice.** Define a create-item object schema close to the route.

**My notes:**

### Lesson 368

**Finish endpoint**

**Explanation.** Complete the endpoint by validating, authorizing, invoking domain logic and returning consistent errors.

**Example / practice.** Test malformed, valid and forbidden requests.

**My notes:**

### Lesson 369

**Extract schema & infer type**

**Explanation.** Extract schemas into domain/boundary modules and derive types to prevent duplicated contracts drifting.

**Example / practice.** Export schema and type CreateInput=z.infer<typeof schema>.

**My notes:**

### Lesson 370

**Build Out schema, pt. 1**

**Explanation.** Expand schemas with nested constraints, enums, optional fields and bounded arrays.

**Example / practice.** Test each nested path and array length limit.

**My notes:**

### Lesson 371

**Build out schema, pt. 2**

**Explanation.** Add cross-field refinements only when needed; enforce database-dependent invariants in the service/transaction.

**Example / practice.** Reject endDate before startDate; test race-sensitive uniqueness separately.

**My notes:**

### Lesson 372

**Outro**

**Explanation.** Review XSS, injection, resource limits and runtime validation.

**Example / practice.** Explain why validation alone does not replace output encoding or parameterization.

**My notes:**

## Authentication & Identity

### Lesson 373

**Introduction**

**Explanation.** Identity determines who a caller is; permissions determine what they can do. Authentication models affect revocation, storage and scaling.

**Example / practice.** Draw the identity flow for a browser and a service client.

**My notes:**

### Lesson 374

**Who you are and what you can do**

**Explanation.** Authentication answers who; authorization answers whether a specific action on a resource is allowed.

**Example / practice.** Test a valid identity with insufficient permissions.

**My notes:**

### Lesson 375

**Stateful, Stateless, and Delegated**

**Explanation.** Stateful identity looks up server state, self-contained tokens carry claims, delegated identity involves an external authority. Opaque bearer tokens may still require lookup.

**Example / practice.** Compare revocation and trust boundaries for each.

**My notes:**

### Lesson 376

**Stateful identity: Sessions and Cookies**

**Explanation.** Sessions use an opaque identifier in a cookie to retrieve server-side state. Rotate identifiers at authentication and privilege changes.

**Example / practice.** Inspect Set-Cookie and explain HttpOnly, Secure and SameSite.

**My notes:**

### Lesson 377

**Stateful Pitfalls (Cookies)**

**Explanation.** Cookie risks include CSRF, insecure transport and broad scope. HttpOnly reduces script access but does not stop CSRF.

**Example / practice.** Design cookie attributes and a CSRF defense for a state-changing request.

**My notes:**

### Lesson 378

**Stateful Pitfalls (Sessions)**

**Explanation.** Session stores need expiry, revocation, capacity planning and shared access across replicas. Avoid default in-memory stores in production.

**Example / practice.** Explain what happens after an app restart or when requests hit another replica.

**My notes:**

### Lesson 379

**Stateful Challenge**

**Explanation.** Practice session creation, validation, rotation and invalidation using a local app.

**Example / practice.** Verify stale and logged-out sessions cannot access protected routes.

**My notes:**

### Lesson 380

**Stateless Identity: Opaque Bearer Tokens**

**Explanation.** An opaque bearer token is an unstructured credential presented to a resource server; validity may depend on a datastore or introspection.

**Example / practice.** Trace Authorization: Bearer <token> and compare lookup vs self-contained validation.

**My notes:**

### Lesson 381

**Stateless Pitfalls: Opaque Bearer Tokens**

**Explanation.** Bearer tokens grant whoever possesses them the associated access. Protect transport/storage, scope access and enforce expiry/revocation.

**Example / practice.** Explain why tokens must not appear in URLs or logs.

**My notes:**

### Lesson 382

**Stateless Identity: JSON Web Tokens**

**Explanation.** JWTs encode claims and are commonly signed, not encrypted. Verify signature, allowed algorithms, issuer, audience and expiry.

**Example / practice.** Decode a dummy JWT locally; distinguish decoding from verification.

**My notes:**

### Lesson 383

**Stateless Pitfalls: JSON Web Tokens**

**Explanation.** JWT pitfalls include long-lived credentials, key rotation, stale permissions and trusting unverified claims. Revocation requires extra design.

**Example / practice.** Design short access-token lifetime and refresh-token rotation; test wrong audience.

**My notes:**

### Lesson 384

**Stateless Challenge**

**Explanation.** Practice token validation using a trusted library, not custom cryptography.

**Example / practice.** Test expired, malformed and wrong-audience tokens in a local environment.

**My notes:**

### Lesson 385

**Delegated - How OAuth works**

**Explanation.** OAuth 2.0 delegates authorization; OpenID Connect adds identity. Authorization code with PKCE is appropriate for many interactive clients.

**Example / practice.** Draw client, authorization server, resource server and user; identify access vs ID token.

**My notes:**

### Lesson 386

**Delegated pitfalls**

**Explanation.** Delegated flows require redirect URI checks, state/nonce as appropriate, PKCE and issuer validation. Do not equate OAuth access tokens with login proof.

**Example / practice.** Threat-model account linking and login CSRF.

**My notes:**

### Lesson 387

**Delegated Challenge**

**Explanation.** Practice a mock delegated login flow using a trusted identity provider's SDK in a test tenant.

**Example / practice.** Validate callbacks and handle denied consent and expired tokens.

**My notes:**

### Lesson 388

**Putting the three together**

**Explanation.** Apps may combine external identity, local sessions and service credentials. Document each boundary and trust relationship.

**Example / practice.** Sketch OIDC login creating an application session and separate downstream API tokens.

**My notes:**

### Lesson 389

**How to choose**

**Explanation.** Choose based on client type, revocation requirements, scaling, trust boundaries and operational capacity.

**Example / practice.** Compare server-side sessions for web apps with scoped service tokens.

**My notes:**

### Lesson 390

**The "right" identity model challenge**

**Explanation.** There is no universally correct identity model; assess threat model, usability and reliability.

**Example / practice.** Select identity approaches for a web shop, mobile app and internal service; justify trade-offs.

**My notes:**

### Lesson 391

**Outro**

**Explanation.** Review identity, authorization, sessions, bearer tokens, JWT and delegated authorization.

**Example / practice.** Explain revocation and token theft response for each model.

**My notes:**

## Rate limiting & throttling

### Lesson 392

**Introduction**

**Explanation.** Rate limiting caps accepted requests; throttling controls admission rate, delays or concurrency. Protect shared resources and fair use.

**Example / practice.** Define per-client and global budgets for a sample API.

**My notes:**

### Lesson 393

**Fixed Window Counter - Theory**

**Explanation.** Fixed-window counters count requests per discrete interval. They are simple but allow boundary bursts.

**Example / practice.** Show how a 100/min limit can admit almost 200 requests across a window boundary.

**My notes:**

### Lesson 394

**Fixed Window Counter - API setup**

**Explanation.** Set up a local endpoint and deterministic clock for limiter tests.

**Example / practice.** Test normal requests, burst requests and clock advancement without stressing real services.

**My notes:**

### Lesson 395

**Fixed Window Counter - Create the limiter**

**Explanation.** Increment a counter keyed by client and window; make increment/expiry atomic in distributed stores.

**Example / practice.** Use a fake clock to verify allowed and rejected requests; avoid unbounded key growth.

**My notes:**

### Lesson 396

**Fixed Window Counter - Headers, pt. 1**

**Explanation.** Expose limit feedback with documented headers; use HTTP 429 when request limits are exceeded.

**Example / practice.** Verify client-visible remaining budget and status after exhausting a test limit.

**My notes:**

### Lesson 397

**Fixed Window Counter - Headers, pt. 2**

**Explanation.** Retry-After communicates when retrying may be appropriate; reset/remaining values must be consistent with the limiter policy.

**Example / practice.** Test headers at the exact window boundary and on rejected requests.

**My notes:**

### Lesson 398

**Fixed Window Counter - Modify limit challenge**

**Explanation.** Tune limits based on workload and resource cost, not arbitrary numbers.

**Example / practice.** Change a local limit from 5 to 10 and verify acceptance/rejection counts.

**My notes:**

### Lesson 399

**Fixed Window Counter - Client ID: IP Address**

**Explanation.** IP keys can group unrelated users behind NAT and be spoofed if proxy trust is misconfigured.

**Example / practice.** Configure trusted proxies precisely; test that arbitrary forwarded headers cannot bypass local limits.

**My notes:**

### Lesson 400

**Fixed Window Counter - Client ID: User ID**

**Explanation.** Authenticated user IDs provide fairer per-user budgets; add a separate anonymous/IP and global budget.

**Example / practice.** Test two users behind one IP with independent quotas.

**My notes:**

### Lesson 401

**Fixed Window Counter - Client ID: API key / Session ID**

**Explanation.** API keys or session IDs identify callers but must be validated and never logged raw.

**Example / practice.** Use a safe internal ID for limiter keys and test revoked credentials.

**My notes:**

### Lesson 402

**Sliding Window Log - Theory**

**Explanation.** Sliding-window logs store timestamps of accepted requests and prune old entries. They are accurate but memory grows with traffic.

**Example / practice.** Simulate timestamps within a moving 60-second window.

**My notes:**

### Lesson 403

**Sliding Window Counter - Theory, pt. 1**

**Explanation.** Sliding-window counters approximate recent usage using current and previous windows with time weighting.

**Example / practice.** Compute previousCount × remaining fraction + currentCount.

**My notes:**

### Lesson 404

**Sliding Window Counter - Theory, pt. 2**

**Explanation.** Approximation trades memory for accuracy near window boundaries. Distributed updates still need atomicity.

**Example / practice.** Compare estimated count with exact timestamp log on a bursty fixture.

**My notes:**

### Lesson 405

**Token Bucket - Theory**

**Explanation.** Token buckets replenish tokens at a rate up to capacity; requests consume tokens, allowing bounded bursts.

**Example / practice.** Simulate capacity 10, refill 2/sec and request cost 1.

**My notes:**

### Lesson 406

**Token bucket - Game mechanics**

**Explanation.** A game simulation makes burst capacity and refill observable. Keep clock and request events separate from UI.

**Example / practice.** Advance a fake clock and graph available tokens.

**My notes:**

### Lesson 407

**Token bucket - TokenBucket class**

**Explanation.** Implement TokenBucket with capacity, refill rate, current tokens and last refill timestamp. Use monotonic time when possible.

**Example / practice.** Refill using elapsed time, clamp capacity, consume only if enough tokens.

**My notes:**

### Lesson 408

**Token bucket - How many requests to accept & reject?**

**Explanation.** Acceptance depends on available tokens and request cost. A rejection should not accidentally consume a token unless policy specifies it.

**Example / practice.** Test a full bucket, empty bucket and partial refill.

**My notes:**

### Lesson 409

**Token bucket - Modify game parameters**

**Explanation.** Changing capacity and refill rate affects burst tolerance and sustained throughput independently.

**Example / practice.** Compare capacity 20/refill 2 with capacity 10/refill 5 under identical simulated arrivals.

**My notes:**

### Lesson 410

**Leaky Bucket - Theory**

**Explanation.** Leaky bucket smooths output at a fixed rate or models queue drainage; bounded queues prevent infinite waiting.

**Example / practice.** Compare a burst in token bucket vs a bounded leaky queue.

**My notes:**

### Lesson 411

**Throttling - Middleware setup**

**Explanation.** Throttling middleware may delay or reject requests. Avoid unbounded pending timers and queues, and release resources on abort.

**Example / practice.** Implement a bounded local queue with a deadline and cancellation.

**My notes:**

### Lesson 412

**Throttling - Configuration**

**Explanation.** Expose configuration for threshold, delay, maximum queue size and policy. Validate values at startup.

**Example / practice.** Test zero/negative settings and ensure overload behavior is explicit.

**My notes:**

### Lesson 413

**Throttling - Delay time**

**Explanation.** Delay may grow with excess usage, but must be capped and coordinated with request deadlines.

**Example / practice.** Simulate a deterministic delay function and verify maximum wait.

**My notes:**

### Lesson 414

**Throttling - Combined with rate limiter, pt. 1**

**Explanation.** Combine a hard rejection limit with a softer throttling threshold to protect capacity.

**Example / practice.** Define ordering so requests cannot evade hard limits by waiting.

**My notes:**

### Lesson 415

**Throttling - Combined with rate limiter, pt. 2**

**Explanation.** Distributed throttling needs shared coordination or an upstream gateway; local limits multiply across replicas.

**Example / practice.** Compare per-instance limit 100 with a global limit 100 for three instances.

**My notes:**

### Lesson 416

**Throttling - Final challenge, pt. 1**

**Explanation.** Practice building a combined limiter and throttle with fake-clock tests.

**Example / practice.** Cover bursts, normal usage, queue full, disconnect and recovery.

**My notes:**

### Lesson 417

**Throttling - Final challenge, pt. 2**

**Explanation.** Validate final behavior and client feedback under controlled local load.

**Example / practice.** Test latency distribution, 429 responses, resource bounds and clean shutdown.

**My notes:**

### Lesson 418

**Outro**

**Explanation.** Review window counters, sliding windows, token/leaky buckets and throttling.

**Example / practice.** Choose algorithms for login, public API, tenant quota and downstream protection.

**My notes:**

