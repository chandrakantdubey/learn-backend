# 10 — Cybersecurity

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

83 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

### Lesson 336

**Your First Hack!** · 2:33

**Concept and mental model.** A controlled security exercise illustrates how unintended trust assumptions create exploitable behavior. Work only in a deliberately vulnerable local lab.

**Practice / active recall.** Identify the asset, trust boundary and violated invariant.

**My notes:** <!-- Add your own observations here. -->

### Lesson 337

**Your First Fix!** · 2:48

**Concept and mental model.** Fix the root cause rather than hiding a symptom; add a regression test for the exploit-shaped input.

**Practice / active recall.** Verify legitimate behavior still works and the original bypass is rejected.

**My notes:** <!-- Add your own observations here. -->

## Think Like a Security-Minded Developer

### Lesson 338

**Introduction** · 2:45

**Concept and mental model.** Security engineering begins with assets, adversaries, entry points and trust boundaries, not a checklist at the end.

**Practice / active recall.** Draw a simple app data-flow diagram and mark sensitive data.

**My notes:** <!-- Add your own observations here. -->

### Lesson 339

**The STRIDE Threat Model** · 3:09

**Concept and mental model.** STRIDE classifies spoofing, tampering, repudiation, information disclosure, denial of service and elevation of privilege.

**Practice / active recall.** Identify one threat and mitigation for each category in a login service.

**My notes:** <!-- Add your own observations here. -->

### Lesson 340

**Potential Threat Modelling** · 3:44

**Concept and mental model.** Threat modeling systematically explores what could go wrong and ranks risks by likelihood and impact.

**Practice / active recall.** List threats to a password-reset flow, proposed controls and remaining risk.

**My notes:** <!-- Add your own observations here. -->

### Lesson 341

**Feature-based Threat Modelling** · 3:12

**Concept and mental model.** Model threats per feature with actors, data flows, assumptions and security requirements.

**Practice / active recall.** Threat-model an order cancellation endpoint and derive test cases.

**My notes:** <!-- Add your own observations here. -->

### Lesson 342

**Teacher Feature Threat Modelling** · 3:12

**Concept and mental model.** A teacher/admin feature introduces elevated privileges; authorization must check role and resource scope.

**Practice / active recall.** Test that a normal user cannot access administrative operations or another tenant's data.

**My notes:** <!-- Add your own observations here. -->

### Lesson 343

**Meet OWASP** · 4:30

**Concept and mental model.** OWASP provides security guidance including the Top 10 and Application Security Verification Standard. Use it to identify control gaps, not as a complete threat model.

**Practice / active recall.** Map one insecure design to relevant verification requirements.

**My notes:** <!-- Add your own observations here. -->

### Lesson 344

**Bug Triage Demo** · 2:46

**Concept and mental model.** Bug triage evaluates reproducibility, affected assets, impact, exploitability and urgency.

**Practice / active recall.** Write a report for a local missing authorization check with clear impact and remediation.

**My notes:** <!-- Add your own observations here. -->

### Lesson 345

**Bug Triage Challenge** · 3:52

**Concept and mental model.** Prioritize fixes by actual risk, not just category labels.

**Practice / active recall.** Rank an exposed credential, cosmetic issue and local validation bug; justify severity and evidence.

**My notes:** <!-- Add your own observations here. -->

### Lesson 346

**All Together Now** · 2:11

**Concept and mental model.** Integrate threat modeling, verification and remediation into feature delivery.

**Practice / active recall.** Add security acceptance criteria and regression tests to a feature PR.

**My notes:** <!-- Add your own observations here. -->

### Lesson 347

**Outro** · 0:41

**Concept and mental model.** Review assets, trust boundaries, STRIDE and triage.

**Practice / active recall.** Explain one design-level mitigation versus a patch to a single endpoint.

**My notes:** <!-- Add your own observations here. -->

## Input & Data Safety

### Lesson 348

**Introduction** · 2:25

**Concept and mental model.** Untrusted input includes request bodies, headers, query strings, files and data from upstream services. Validate at the server boundary.

**Practice / active recall.** Inventory inputs for a signup form and classify allowed types and lengths.

**My notes:** <!-- Add your own observations here. -->

### Lesson 349

**Form project setup** · 5:54

**Concept and mental model.** Set up a disposable form app with frontend and server-side validation paths.

**Practice / active recall.** Test valid input and record what happens when browser validation is bypassed locally.

**My notes:** <!-- Add your own observations here. -->

### Lesson 350

**Cross-Site Scripting, pt. 1** · 3:20

**Concept and mental model.** XSS occurs when untrusted data is interpreted as executable browser content. Prefer safe DOM APIs and context-aware encoding.

**Practice / active recall.** In a local test, render a string containing markup via textContent and confirm it remains text.

**My notes:** <!-- Add your own observations here. -->

### Lesson 351

**Cross-Site Scripting, pt. 2** · 2:15

**Concept and mental model.** Stored, reflected and DOM-based XSS differ in where untrusted data enters execution context. CSP is defense in depth, not the primary fix.

**Practice / active recall.** Trace user input to HTML rendering and replace unsafe sinks.

**My notes:** <!-- Add your own observations here. -->

### Lesson 352

**Denial of service** · 6:05

**Concept and mental model.** Denial of service exploits resource exhaustion; protect CPU, memory, request size, concurrency and external dependencies.

**Practice / active recall.** Test modest oversized input locally; implement body-size and timeout limits.

**My notes:** <!-- Add your own observations here. -->

### Lesson 353

**SQL Injection, pt. 1** · 2:19

**Concept and mental model.** SQL injection arises when user input becomes SQL syntax. Use parameterized statements instead of string interpolation.

**Practice / active recall.** Compare a bound WHERE email=? with unsafe string concatenation in a disposable fixture.

**My notes:** <!-- Add your own observations here. -->

### Lesson 354

**SQL Injection, pt. 2** · 6:19

**Concept and mental model.** Bind all data values and allowlist dynamic identifiers such as sort columns. Least-privilege DB roles limit damage.

**Practice / active recall.** Test that quote-containing names remain data and cannot change the query.

**My notes:** <!-- Add your own observations here. -->

### Lesson 355

**Zod: Intro** · 1:24

**Concept and mental model.** Zod defines runtime schemas and parses unknown values into validated typed outputs. It bridges runtime checks and TypeScript.

**Practice / active recall.** const schema=z.string().min(1); compare parse and safeParse.

**My notes:** <!-- Add your own observations here. -->

### Lesson 356

**Zod: Basic schema** · 4:17

**Concept and mental model.** Basic schemas constrain primitive values using length, range or format checks.

**Practice / active recall.** z.string().trim().min(1).max(100); test empty and oversized strings.

**My notes:** <!-- Add your own observations here. -->

### Lesson 357

**Zod: Schema objects** · 6:20

**Concept and mental model.** Object schemas describe fields, nesting and unknown-key policies. Explicitly choose how extra properties are handled.

**Practice / active recall.** z.object({name:z.string(),age:z.number().int().nonnegative()}); validate a malformed object.

**My notes:** <!-- Add your own observations here. -->

### Lesson 358

**Zod: Star Wars challenge** · 3:09

**Concept and mental model.** Practice modeling structured Star Wars-style fixture data with required, optional and enum fields.

**Practice / active recall.** Create a schema for a character name and affiliation; test invalid enum values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 359

**Zod: Infer type & safeParse** · 6:06

**Concept and mental model.** z.infer derives a static type from a schema; safeParse returns a discriminated result with success/data or error.

**Practice / active recall.** if(result.success) consume(result.data); otherwise handle issues.

**My notes:** <!-- Add your own observations here. -->

### Lesson 360

**Zod: Coerce & challenge** · 4:25

**Concept and mental model.** Coercion converts before validation and can surprise: JavaScript Boolean('false') is true. Prefer explicit input mapping for booleans.

**Practice / active recall.** Test z.coerce.number() against blank strings; enforce an appropriate input policy.

**My notes:** <!-- Add your own observations here. -->

### Lesson 361

**Zod: Errors** · 5:34

**Concept and mental model.** Validation errors contain issues with paths and codes; translate them into stable, safe client messages.

**Practice / active recall.** Test a nested missing field and map its path without exposing stack traces.

**My notes:** <!-- Add your own observations here. -->

### Lesson 362

**Zod: Error param and challenge** · 4:20

**Concept and mental model.** Customize schema error messages using the installed Zod version's documented API. Keep internal details out of client errors.

**Practice / active recall.** Test each validation branch and confirm helpful field-level messages.

**My notes:** <!-- Add your own observations here. -->

### Lesson 363

**Implement Zod in form** · 2:46

**Concept and mental model.** Use schema parsing on the server and optionally share compatible rules with the frontend for UX.

**Practice / active recall.** Submit a deliberately invalid payload directly to the local API.

**My notes:** <!-- Add your own observations here. -->

### Lesson 364

**Validation middleware, pt. 1** · 3:45

**Concept and mental model.** Validation middleware parses request data before the controller, stopping invalid requests with a consistent status.

**Practice / active recall.** Implement safeParse and return 400/422 according to your API contract.

**My notes:** <!-- Add your own observations here. -->

### Lesson 365

**Validation middleware, pt. 2** · 5:28

**Concept and mental model.** Pass validated data explicitly or through typed locals rather than relying on unchecked req.body.

**Practice / active recall.** Test that next is not called for invalid payloads.

**My notes:** <!-- Add your own observations here. -->

### Lesson 366

**New endpoint** · 3:39

**Concept and mental model.** Every new endpoint has an independent input contract and authorization requirement.

**Practice / active recall.** Specify method, fields, limits and error cases before implementing the route.

**My notes:** <!-- Add your own observations here. -->

### Lesson 367

**Inline schema** · 3:18

**Concept and mental model.** An inline schema is fine for a small one-off route; extract it when reused or complex.

**Practice / active recall.** Define a create-item object schema close to the route.

**My notes:** <!-- Add your own observations here. -->

### Lesson 368

**Finish endpoint** · 3:36

**Concept and mental model.** Complete the endpoint by validating, authorizing, invoking domain logic and returning consistent errors.

**Practice / active recall.** Test malformed, valid and forbidden requests.

**My notes:** <!-- Add your own observations here. -->

### Lesson 369

**Extract schema & infer type** · 3:20

**Concept and mental model.** Extract schemas into domain/boundary modules and derive types to prevent duplicated contracts drifting.

**Practice / active recall.** Export schema and type CreateInput=z.infer<typeof schema>.

**My notes:** <!-- Add your own observations here. -->

### Lesson 370

**Build Out schema, pt. 1** · 6:01

**Concept and mental model.** Expand schemas with nested constraints, enums, optional fields and bounded arrays.

**Practice / active recall.** Test each nested path and array length limit.

**My notes:** <!-- Add your own observations here. -->

### Lesson 371

**Build out schema, pt. 2** · 3:23

**Concept and mental model.** Add cross-field refinements only when needed; enforce database-dependent invariants in the service/transaction.

**Practice / active recall.** Reject endDate before startDate; test race-sensitive uniqueness separately.

**My notes:** <!-- Add your own observations here. -->

### Lesson 372

**Outro** · 1:21

**Concept and mental model.** Review XSS, injection, resource limits and runtime validation.

**Practice / active recall.** Explain why validation alone does not replace output encoding or parameterization.

**My notes:** <!-- Add your own observations here. -->

## Authentication & Identity

### Lesson 373

**Introduction** · 2:32

**Concept and mental model.** Identity determines who a caller is; permissions determine what they can do. Authentication models affect revocation, storage and scaling.

**Practice / active recall.** Draw the identity flow for a browser and a service client.

**My notes:** <!-- Add your own observations here. -->

### Lesson 374

**Who you are and what you can do** · 3:04

**Concept and mental model.** Authentication answers who; authorization answers whether a specific action on a resource is allowed.

**Practice / active recall.** Test a valid identity with insufficient permissions.

**My notes:** <!-- Add your own observations here. -->

### Lesson 375

**Stateful, Stateless, and Delegated** · 2:23

**Concept and mental model.** Stateful identity looks up server state, self-contained tokens carry claims, delegated identity involves an external authority. Opaque bearer tokens may still require lookup.

**Practice / active recall.** Compare revocation and trust boundaries for each.

**My notes:** <!-- Add your own observations here. -->

### Lesson 376

**Stateful identity: Sessions and Cookies** · 3:16

**Concept and mental model.** Sessions use an opaque identifier in a cookie to retrieve server-side state. Rotate identifiers at authentication and privilege changes.

**Practice / active recall.** Inspect Set-Cookie and explain HttpOnly, Secure and SameSite.

**My notes:** <!-- Add your own observations here. -->

### Lesson 377

**Stateful Pitfalls (Cookies)** · 3:42

**Concept and mental model.** Cookie risks include CSRF, insecure transport and broad scope. HttpOnly reduces script access but does not stop CSRF.

**Practice / active recall.** Design cookie attributes and a CSRF defense for a state-changing request.

**My notes:** <!-- Add your own observations here. -->

### Lesson 378

**Stateful Pitfalls (Sessions)** · 4:42

**Concept and mental model.** Session stores need expiry, revocation, capacity planning and shared access across replicas. Avoid default in-memory stores in production.

**Practice / active recall.** Explain what happens after an app restart or when requests hit another replica.

**My notes:** <!-- Add your own observations here. -->

### Lesson 379

**Stateful Challenge** · 4:47

**Concept and mental model.** Practice session creation, validation, rotation and invalidation using a local app.

**Practice / active recall.** Verify stale and logged-out sessions cannot access protected routes.

**My notes:** <!-- Add your own observations here. -->

### Lesson 380

**Stateless Identity: Opaque Bearer Tokens** · 3:59

**Concept and mental model.** An opaque bearer token is an unstructured credential presented to a resource server; validity may depend on a datastore or introspection.

**Practice / active recall.** Trace Authorization: Bearer <token> and compare lookup vs self-contained validation.

**My notes:** <!-- Add your own observations here. -->

### Lesson 381

**Stateless Pitfalls: Opaque Bearer Tokens** · 3:58

**Concept and mental model.** Bearer tokens grant whoever possesses them the associated access. Protect transport/storage, scope access and enforce expiry/revocation.

**Practice / active recall.** Explain why tokens must not appear in URLs or logs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 382

**Stateless Identity: JSON Web Tokens** · 4:05

**Concept and mental model.** JWTs encode claims and are commonly signed, not encrypted. Verify signature, allowed algorithms, issuer, audience and expiry.

**Practice / active recall.** Decode a dummy JWT locally; distinguish decoding from verification.

**My notes:** <!-- Add your own observations here. -->

### Lesson 383

**Stateless Pitfalls: JSON Web Tokens** · 3:46

**Concept and mental model.** JWT pitfalls include long-lived credentials, key rotation, stale permissions and trusting unverified claims. Revocation requires extra design.

**Practice / active recall.** Design short access-token lifetime and refresh-token rotation; test wrong audience.

**My notes:** <!-- Add your own observations here. -->

### Lesson 384

**Stateless Challenge** · 6:11

**Concept and mental model.** Practice token validation using a trusted library, not custom cryptography.

**Practice / active recall.** Test expired, malformed and wrong-audience tokens in a local environment.

**My notes:** <!-- Add your own observations here. -->

### Lesson 385

**Delegated - How OAuth works** · 3:48

**Concept and mental model.** OAuth 2.0 delegates authorization; OpenID Connect adds identity. Authorization code with PKCE is appropriate for many interactive clients.

**Practice / active recall.** Draw client, authorization server, resource server and user; identify access vs ID token.

**My notes:** <!-- Add your own observations here. -->

### Lesson 386

**Delegated pitfalls** · 3:14

**Concept and mental model.** Delegated flows require redirect URI checks, state/nonce as appropriate, PKCE and issuer validation. Do not equate OAuth access tokens with login proof.

**Practice / active recall.** Threat-model account linking and login CSRF.

**My notes:** <!-- Add your own observations here. -->

### Lesson 387

**Delegated Challenge** · 4:17

**Concept and mental model.** Practice a mock delegated login flow using a trusted identity provider's SDK in a test tenant.

**Practice / active recall.** Validate callbacks and handle denied consent and expired tokens.

**My notes:** <!-- Add your own observations here. -->

### Lesson 388

**Putting the three together** · 2:29

**Concept and mental model.** Apps may combine external identity, local sessions and service credentials. Document each boundary and trust relationship.

**Practice / active recall.** Sketch OIDC login creating an application session and separate downstream API tokens.

**My notes:** <!-- Add your own observations here. -->

### Lesson 389

**How to choose** · 2:13

**Concept and mental model.** Choose based on client type, revocation requirements, scaling, trust boundaries and operational capacity.

**Practice / active recall.** Compare server-side sessions for web apps with scoped service tokens.

**My notes:** <!-- Add your own observations here. -->

### Lesson 390

**The "right" identity model challenge** · 2:57

**Concept and mental model.** There is no universally correct identity model; assess threat model, usability and reliability.

**Practice / active recall.** Select identity approaches for a web shop, mobile app and internal service; justify trade-offs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 391

**Outro** · 1:31

**Concept and mental model.** Review identity, authorization, sessions, bearer tokens, JWT and delegated authorization.

**Practice / active recall.** Explain revocation and token theft response for each model.

**My notes:** <!-- Add your own observations here. -->

## Rate limiting & throttling

### Lesson 392

**Introduction** · 2:56

**Concept and mental model.** Rate limiting caps accepted requests; throttling controls admission rate, delays or concurrency. Protect shared resources and fair use.

**Practice / active recall.** Define per-client and global budgets for a sample API.

**My notes:** <!-- Add your own observations here. -->

### Lesson 393

**Fixed Window Counter - Theory** · 3:27

**Concept and mental model.** Fixed-window counters count requests per discrete interval. They are simple but allow boundary bursts.

**Practice / active recall.** Show how a 100/min limit can admit almost 200 requests across a window boundary.

**My notes:** <!-- Add your own observations here. -->

### Lesson 394

**Fixed Window Counter - API setup** · 4:37

**Concept and mental model.** Set up a local endpoint and deterministic clock for limiter tests.

**Practice / active recall.** Test normal requests, burst requests and clock advancement without stressing real services.

**My notes:** <!-- Add your own observations here. -->

### Lesson 395

**Fixed Window Counter - Create the limiter** · 5:46

**Concept and mental model.** Increment a counter keyed by client and window; make increment/expiry atomic in distributed stores.

**Practice / active recall.** Use a fake clock to verify allowed and rejected requests; avoid unbounded key growth.

**My notes:** <!-- Add your own observations here. -->

### Lesson 396

**Fixed Window Counter - Headers, pt. 1** · 2:36

**Concept and mental model.** Expose limit feedback with documented headers; use HTTP 429 when request limits are exceeded.

**Practice / active recall.** Verify client-visible remaining budget and status after exhausting a test limit.

**My notes:** <!-- Add your own observations here. -->

### Lesson 397

**Fixed Window Counter - Headers, pt. 2** · 4:53

**Concept and mental model.** Retry-After communicates when retrying may be appropriate; reset/remaining values must be consistent with the limiter policy.

**Practice / active recall.** Test headers at the exact window boundary and on rejected requests.

**My notes:** <!-- Add your own observations here. -->

### Lesson 398

**Fixed Window Counter - Modify limit challenge** · 3:21

**Concept and mental model.** Tune limits based on workload and resource cost, not arbitrary numbers.

**Practice / active recall.** Change a local limit from 5 to 10 and verify acceptance/rejection counts.

**My notes:** <!-- Add your own observations here. -->

### Lesson 399

**Fixed Window Counter - Client ID: IP Address** · 2:56

**Concept and mental model.** IP keys can group unrelated users behind NAT and be spoofed if proxy trust is misconfigured.

**Practice / active recall.** Configure trusted proxies precisely; test that arbitrary forwarded headers cannot bypass local limits.

**My notes:** <!-- Add your own observations here. -->

### Lesson 400

**Fixed Window Counter - Client ID: User ID** · 6:54

**Concept and mental model.** Authenticated user IDs provide fairer per-user budgets; add a separate anonymous/IP and global budget.

**Practice / active recall.** Test two users behind one IP with independent quotas.

**My notes:** <!-- Add your own observations here. -->

### Lesson 401

**Fixed Window Counter - Client ID: API key / Session ID** · 3:26

**Concept and mental model.** API keys or session IDs identify callers but must be validated and never logged raw.

**Practice / active recall.** Use a safe internal ID for limiter keys and test revoked credentials.

**My notes:** <!-- Add your own observations here. -->

### Lesson 402

**Sliding Window Log - Theory** · 3:44

**Concept and mental model.** Sliding-window logs store timestamps of accepted requests and prune old entries. They are accurate but memory grows with traffic.

**Practice / active recall.** Simulate timestamps within a moving 60-second window.

**My notes:** <!-- Add your own observations here. -->

### Lesson 403

**Sliding Window Counter - Theory, pt. 1** · 3:05

**Concept and mental model.** Sliding-window counters approximate recent usage using current and previous windows with time weighting.

**Practice / active recall.** Compute previousCount × remaining fraction + currentCount.

**My notes:** <!-- Add your own observations here. -->

### Lesson 404

**Sliding Window Counter - Theory, pt. 2** · 3:24

**Concept and mental model.** Approximation trades memory for accuracy near window boundaries. Distributed updates still need atomicity.

**Practice / active recall.** Compare estimated count with exact timestamp log on a bursty fixture.

**My notes:** <!-- Add your own observations here. -->

### Lesson 405

**Token Bucket - Theory** · 1:53

**Concept and mental model.** Token buckets replenish tokens at a rate up to capacity; requests consume tokens, allowing bounded bursts.

**Practice / active recall.** Simulate capacity 10, refill 2/sec and request cost 1.

**My notes:** <!-- Add your own observations here. -->

### Lesson 406

**Token bucket - Game mechanics** · 4:45

**Concept and mental model.** A game simulation makes burst capacity and refill observable. Keep clock and request events separate from UI.

**Practice / active recall.** Advance a fake clock and graph available tokens.

**My notes:** <!-- Add your own observations here. -->

### Lesson 407

**Token bucket - TokenBucket class** · 3:45

**Concept and mental model.** Implement TokenBucket with capacity, refill rate, current tokens and last refill timestamp. Use monotonic time when possible.

**Practice / active recall.** Refill using elapsed time, clamp capacity, consume only if enough tokens.

**My notes:** <!-- Add your own observations here. -->

### Lesson 408

**Token bucket - How many requests to accept & reject?** · 1:55

**Concept and mental model.** Acceptance depends on available tokens and request cost. A rejection should not accidentally consume a token unless policy specifies it.

**Practice / active recall.** Test a full bucket, empty bucket and partial refill.

**My notes:** <!-- Add your own observations here. -->

### Lesson 409

**Token bucket - Modify game parameters** · 4:05

**Concept and mental model.** Changing capacity and refill rate affects burst tolerance and sustained throughput independently.

**Practice / active recall.** Compare capacity 20/refill 2 with capacity 10/refill 5 under identical simulated arrivals.

**My notes:** <!-- Add your own observations here. -->

### Lesson 410

**Leaky Bucket - Theory** · 2:57

**Concept and mental model.** Leaky bucket smooths output at a fixed rate or models queue drainage; bounded queues prevent infinite waiting.

**Practice / active recall.** Compare a burst in token bucket vs a bounded leaky queue.

**My notes:** <!-- Add your own observations here. -->

### Lesson 411

**Throttling - Middleware setup** · 3:37

**Concept and mental model.** Throttling middleware may delay or reject requests. Avoid unbounded pending timers and queues, and release resources on abort.

**Practice / active recall.** Implement a bounded local queue with a deadline and cancellation.

**My notes:** <!-- Add your own observations here. -->

### Lesson 412

**Throttling - Configuration** · 3:00

**Concept and mental model.** Expose configuration for threshold, delay, maximum queue size and policy. Validate values at startup.

**Practice / active recall.** Test zero/negative settings and ensure overload behavior is explicit.

**My notes:** <!-- Add your own observations here. -->

### Lesson 413

**Throttling - Delay time** · 6:05

**Concept and mental model.** Delay may grow with excess usage, but must be capped and coordinated with request deadlines.

**Practice / active recall.** Simulate a deterministic delay function and verify maximum wait.

**My notes:** <!-- Add your own observations here. -->

### Lesson 414

**Throttling - Combined with rate limiter, pt. 1** · 3:32

**Concept and mental model.** Combine a hard rejection limit with a softer throttling threshold to protect capacity.

**Practice / active recall.** Define ordering so requests cannot evade hard limits by waiting.

**My notes:** <!-- Add your own observations here. -->

### Lesson 415

**Throttling - Combined with rate limiter, pt. 2** · 2:12

**Concept and mental model.** Distributed throttling needs shared coordination or an upstream gateway; local limits multiply across replicas.

**Practice / active recall.** Compare per-instance limit 100 with a global limit 100 for three instances.

**My notes:** <!-- Add your own observations here. -->

### Lesson 416

**Throttling - Final challenge, pt. 1** · 3:59

**Concept and mental model.** Practice building a combined limiter and throttle with fake-clock tests.

**Practice / active recall.** Cover bursts, normal usage, queue full, disconnect and recovery.

**My notes:** <!-- Add your own observations here. -->

### Lesson 417

**Throttling - Final challenge, pt. 2** · 2:56

**Concept and mental model.** Validate final behavior and client feedback under controlled local load.

**Practice / active recall.** Test latency distribution, 429 responses, resource bounds and clean shutdown.

**My notes:** <!-- Add your own observations here. -->

### Lesson 418

**Outro** · 2:46

**Concept and mental model.** Review window counters, sliding windows, token/leaky buckets and throttling.

**Practice / active recall.** Choose algorithms for login, public API, tenant quota and downstream protection.

**My notes:** <!-- Add your own observations here. -->

