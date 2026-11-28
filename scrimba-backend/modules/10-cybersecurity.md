# 10 — Cybersecurity

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md) · [Module projects](../projects/10-cybersecurity.md) · [Runnable example](../labs/foundations/10-security.mjs)

83 lessons. Each lesson includes its explanation, worked example, result, deeper understanding, a practice problem with solution, and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 336

**Your First Hack!**

**Explanation.** A controlled security exercise illustrates how unintended trust assumptions create exploitable behavior. Work only in a deliberately vulnerable local lab.

**Practice / apply.** Identify the asset, trust boundary and violated invariant.

#### Worked example

```text
Local lab: a product edit trusts a body-supplied userId. Invariant: only the authenticated owner can edit. Identify the missing server-side ownership check.
```

**Expected result / takeaway:** This is an authorization flaw; study it only in a deliberately vulnerable, authorized lab.

#### Deeper understanding

Security exercises belong in isolated authorized labs; the goal is to identify violated invariants.

#### Practice problem and solution

**Problem:** Which boundary fails if a user changes another user's record?

<details>
<summary>Show solution</summary>

Object-level authorization; require verified owner/tenant scope.

</details>

**My notes:**

### Lesson 337

**Your First Fix!**

**Explanation.** Fix the root cause rather than hiding a symptom; add a regression test for the exploit-shaped input.

**Practice / apply.** Verify legitimate behavior still works and the original bypass is rejected.

#### Worked example

```sql
UPDATE products SET name=$1 WHERE id=$2 AND owner_id=$3 RETURNING id;
```

**Expected result / takeaway:** Bind authenticated user ID as $3. Zero affected rows means the caller cannot update that resource or it does not exist.

#### Deeper understanding

Fix root cause and retain a regression test rather than only blocking one input.

#### Practice problem and solution

**Problem:** How verify owner-scoped update?

<details>
<summary>Show solution</summary>

Two test identities; only matching owner changes row; check stored data.

</details>

**My notes:**

## Think Like a Security-Minded Developer

### Lesson 338

**Introduction**

**Explanation.** Security engineering begins with assets, adversaries, entry points and trust boundaries, not a checklist at the end.

**Practice / apply.** Draw a simple app data-flow diagram and mark sensitive data.

#### Worked example

```text
Assets: user records, credentials, orders, uptime. Entry points: login, API, uploads, webhook. Boundaries: browser→API and API→DB.
```

**Expected result / takeaway:** List threats against each boundary before choosing controls.

#### Deeper understanding

Threat models identify assets, actors, entry points and trust assumptions.

#### Practice problem and solution

**Problem:** Name three assets in an order API.

<details>
<summary>Show solution</summary>

Credentials, order records and service availability.

</details>

**My notes:**

### Lesson 339

**The STRIDE Threat Model**

**Explanation.** STRIDE classifies spoofing, tampering, repudiation, information disclosure, denial of service and elevation of privilege.

**Practice / apply.** Identify one threat and mitigation for each category in a login service.

#### Worked example

```text
S spoof identity; T tamper price; R deny action; I leak record; D exhaust resources; E obtain admin privileges.
```

**Expected result / takeaway:** Map each threat to mitigation: verified session, server price, audit log, ownership check, quota, least privilege.

#### 1. Threat modeling and risk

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

#### Deeper understanding

STRIDE is a threat taxonomy, not a severity score.

#### Practice problem and solution

**Problem:** Which category describes changing server price via body?

<details>
<summary>Show solution</summary>

Tampering; calculate authoritative price server-side.

</details>

**My notes:**

### Lesson 340

**Potential Threat Modelling**

**Explanation.** Threat modeling systematically explores what could go wrong and ranks risks by likelihood and impact.

**Practice / apply.** List threats to a password-reset flow, proposed controls and remaining risk.

#### Worked example

```text
Password reset: attacker learns token, replay occurs, or floods email. Controls: random expiring one-time token, atomic consumption, rate limit, generic response.
```

**Expected result / takeaway:** Document remaining risk even after mitigation.

#### Deeper understanding

Threat likelihood depends on exposure and preconditions.

#### Practice problem and solution

**Problem:** What evidence improves priority decision?

<details>
<summary>Show solution</summary>

Affected asset, access required, reproducibility, impact and existing controls.

</details>

**My notes:**

### Lesson 341

**Feature-based Threat Modelling**

**Explanation.** Model threats per feature with actors, data flows, assumptions and security requirements.

**Practice / apply.** Threat-model an order cancellation endpoint and derive test cases.

#### Worked example

```text
Cancel order: authenticated owner + pending state + atomic update. Threat: another account attempts cancellation.
```

**Expected result / takeaway:** Test correct owner, wrong owner and already-shipped order; each failure has a clear policy.

#### Deeper understanding

Feature changes create new paths through trust boundaries.

#### Practice problem and solution

**Problem:** Threat-model an upload feature.

<details>
<summary>Show solution</summary>

Limit file size/type, isolate storage, authorize read/write and scan content where appropriate.

</details>

**My notes:**

### Lesson 342

**Teacher Feature Threat Modelling**

**Explanation.** A teacher/admin feature introduces elevated privileges; authorization must check role and resource scope.

**Practice / apply.** Test that a normal user cannot access administrative operations or another tenant's data.

#### Worked example

```text
Teacher account may update attendance only for assigned class; student role cannot modify it.
```

**Expected result / takeaway:** Role and class membership are separate constraints; check both server-side.

#### Deeper understanding

Role membership and object scope are independent.

#### Practice problem and solution

**Problem:** Can teacher A modify class B by role alone?

<details>
<summary>Show solution</summary>

No; verify class assignment and action permission.

</details>

**My notes:**

### Lesson 343

**Meet OWASP**

**Explanation.** OWASP provides security guidance including the Top 10 and Application Security Verification Standard. Use it to identify control gaps, not as a complete threat model.

**Practice / apply.** Map one insecure design to relevant verification requirements.

#### Worked example

```text
ASVS verification: validate inputs, use parameterized queries, enforce access control, configure sessions, avoid leaking errors.
```

**Expected result / takeaway:** OWASP guidance supports verification; it does not substitute for application-specific threat modeling.

#### Deeper understanding

ASVS offers verification requirements beyond awareness lists.

#### Practice problem and solution

**Problem:** What is the difference from OWASP Top 10?

<details>
<summary>Show solution</summary>

Top 10 highlights risk categories; ASVS describes testable security controls.

</details>

**My notes:**

### Lesson 344

**Bug Triage Demo**

**Explanation.** Bug triage evaluates reproducibility, affected assets, impact, exploitability and urgency.

**Practice / apply.** Write a report for a local missing authorization check with clear impact and remediation.

#### Worked example

```text
Report: endpoint PATCH /orders/:id; local test user A modifies B's order; expected denial, actual mutation; impact unauthorized state change; fix owner predicate.
```

**Expected result / takeaway:** Triage records evidence, impact, root cause, remediation and regression test.

#### Deeper understanding

Triage should distinguish observed behavior from assumed impact.

#### Practice problem and solution

**Problem:** Write one acceptance test for missing ownership.

<details>
<summary>Show solution</summary>

Authenticated nonowner attempts local update; response denied and row unchanged.

</details>

**My notes:**

### Lesson 345

**Bug Triage Challenge**

**Explanation.** Prioritize fixes by actual risk, not just category labels.

**Practice / apply.** Rank an exposed credential, cosmetic issue and local validation bug; justify severity and evidence.

#### Worked example

```text
Case A: exposed production credential. Case B: unauthorized write. Case C: layout glitch.
```

**Expected result / takeaway:** A/B normally receive higher priority than C; actual severity depends on scope, exploitability and impact.

#### Deeper understanding

Risk severity depends on actual reachability and data sensitivity.

#### Practice problem and solution

**Problem:** Which is urgent: exposed active secret or CSS bug?

<details>
<summary>Show solution</summary>

Exposed active secret; revoke/rotate, assess usage, fix exposure.

</details>

**My notes:**

### Lesson 346

**All Together Now**

**Explanation.** Integrate threat modeling, verification and remediation into feature delivery.

**Practice / apply.** Add security acceptance criteria and regression tests to a feature PR.

#### Worked example

```text
PR acceptance: invalid input rejected; unauthorized access denied; no secrets in logs; load bounded; regression tests pass.
```

**Expected result / takeaway:** Security becomes part of delivery rather than a final scan.

#### Deeper understanding

Security should be part of design and code review.

#### Practice problem and solution

**Problem:** What tests accompany new admin route?

<details>
<summary>Show solution</summary>

Unauthenticated, normal user, scoped admin, invalid input and audit result.

</details>

**My notes:**

### Lesson 347

**Outro**

**Explanation.** Review assets, trust boundaries, STRIDE and triage.

**Practice / apply.** Explain one design-level mitigation versus a patch to a single endpoint.

#### Worked example

```text
Threat → control → test → residual risk. Example: session theft → short expiry + revocation → logout test → stolen token still valid before expiry.
```

**Expected result / takeaway:** Controls need evidence and explicit residual-risk decisions.

#### Deeper understanding

Residual risk remains after mitigation.

#### Practice problem and solution

**Problem:** Does short token lifetime eliminate theft risk?

<details>
<summary>Show solution</summary>

No; replay remains possible until expiry/revocation.

</details>

**My notes:**

## Input & Data Safety

### Lesson 348

**Introduction**

**Explanation.** Untrusted input includes request bodies, headers, query strings, files and data from upstream services. Validate at the server boundary.

**Practice / apply.** Inventory inputs for a signup form and classify allowed types and lengths.

#### Worked example

```text
Inputs: body, query, URL, headers, cookies, files and upstream responses. Treat them all as untrusted until checked.
```

**Expected result / takeaway:** The trusted application boundary is not the browser or internal network.

#### 2. Input validation, injection and resource safety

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

#### Deeper understanding

External data includes dependencies and webhooks, not only browser input.

#### Practice problem and solution

**Problem:** What validates webhook authenticity?

<details>
<summary>Show solution</summary>

Provider-specific signature verification over expected raw bytes and replay protection.

</details>

**My notes:**

### Lesson 349

**Form project setup**

**Explanation.** Set up a disposable form app with frontend and server-side validation paths.

**Practice / apply.** Test valid input and record what happens when browser validation is bypassed locally.

#### Worked example

```html
<form id="profile"><label>Name <input name="name" required maxlength="80"></label><button>Save</button></form>
```

**Expected result / takeaway:** Browser validation improves UX but can be bypassed; validate again on the server.

#### Deeper understanding

Browser constraints improve UX but aren't server trust.

#### Practice problem and solution

**Problem:** How test server independently?

<details>
<summary>Show solution</summary>

Send invalid payload directly to your own local API; expect rejection.

</details>

**My notes:**

### Lesson 350

**Cross-Site Scripting, pt. 1**

**Explanation.** XSS occurs when untrusted data is interpreted as executable browser content. Prefer safe DOM APIs and context-aware encoding.

**Practice / apply.** In a local test, render a string containing markup via textContent and confirm it remains text.

#### Worked example

```js
const node=document.createElement('div');node.textContent='<b>demo</b>';document.body.append(node);
```

**Expected result / takeaway:** The literal markup appears as text, not interpreted HTML. Use safe DOM sinks.

#### Deeper understanding

XSS depends on execution context, not whether input contains angle brackets.

#### Practice problem and solution

**Problem:** How display a literal <b> tag?

<details>
<summary>Show solution</summary>

Use textContent or framework escaping; no HTML parsing.

</details>

**My notes:**

### Lesson 351

**Cross-Site Scripting, pt. 2**

**Explanation.** Stored, reflected and DOM-based XSS differ in where untrusted data enters execution context. CSP is defense in depth, not the primary fix.

**Practice / apply.** Trace user input to HTML rendering and replace unsafe sinks.

#### Worked example

```js
const output=document.querySelector('#output');output.replaceChildren(document.createTextNode(userInput));
```

**Expected result / takeaway:** Stored or reflected content remains text even if it contains markup; CSP is additional protection.

#### Deeper understanding

Stored data remains untrusted even after persistence.

#### Practice problem and solution

**Problem:** Why sanitize on input alone insufficient?

<details>
<summary>Show solution</summary>

Different output contexts need different encoding; use safe sink at render.

</details>

**My notes:**

### Lesson 352

**Denial of service**

**Explanation.** Denial of service exploits resource exhaustion; protect CPU, memory, request size, concurrency and external dependencies.

**Practice / apply.** Test modest oversized input locally; implement body-size and timeout limits.

#### Worked example

```js
app.use(express.json({limit:'16kb'}));const deadline=AbortSignal.timeout(3000);
```

**Expected result / takeaway:** Oversized JSON should return 413; downstream operations should observe deadlines. Do not generate disruptive traffic.

#### Deeper understanding

Overload protection needs limits on CPU, bytes, queue and concurrency.

#### Practice problem and solution

**Problem:** Why request quota alone insufficient?

<details>
<summary>Show solution</summary>

One permitted request may allocate huge memory or expensive work; bound per-request cost.

</details>

**My notes:**

### Lesson 353

**SQL Injection, pt. 1**

**Explanation.** SQL injection arises when user input becomes SQL syntax. Use parameterized statements instead of string interpolation.

**Practice / apply.** Compare a bound WHERE email=? with unsafe string concatenation in a disposable fixture.

#### Worked example

```js
const {rows}=await pool.query('SELECT id FROM users WHERE email=$1',[email]);
```

**Expected result / takeaway:** Even quote-containing input remains a bound value rather than SQL syntax.

#### Deeper understanding

SQL parameters separate data from statement structure.

#### Practice problem and solution

**Problem:** Can a bound name with apostrophe change query syntax?

<details>
<summary>Show solution</summary>

No, properly bound values remain data.

</details>

**My notes:**

### Lesson 354

**SQL Injection, pt. 2**

**Explanation.** Bind all data values and allowlist dynamic identifiers such as sort columns. Least-privilege DB roles limit damage.

**Practice / apply.** Test that quote-containing names remain data and cannot change the query.

#### Worked example

```js
const columns=new Map([['name','name'],['price','price_cents']]);const column=columns.get(sortKey);if(!column)throw Error('Invalid sort');const rows=await pool.query('SELECT id,name FROM products ORDER BY '+column+' LIMIT $1',[20]);
```

**Expected result / takeaway:** Only a trusted allowlisted identifier is interpolated; data values remain parameterized.

#### Deeper understanding

Identifiers cannot generally be bound as values.

#### Practice problem and solution

**Problem:** How allow sort by price/name?

<details>
<summary>Show solution</summary>

Map allowed keys to fixed SQL identifiers; reject unknown keys.

</details>

**My notes:**

### Lesson 355

**Zod: Intro**

**Explanation.** Zod defines runtime schemas and parses unknown values into validated typed outputs. It bridges runtime checks and TypeScript.

**Practice / apply.** const schema=z.string().min(1); compare parse and safeParse.

#### Worked example

```js
import {z} from 'zod';const schema=z.string().min(1);console.log(schema.safeParse('').success,schema.safeParse('Pen').success);
```

**Expected result / takeaway:** false true. Zod validates actual runtime values.

#### Deeper understanding

Runtime schemas convert unknown data into verified values.

#### Practice problem and solution

**Problem:** What differs between parse and safeParse?

<details>
<summary>Show solution</summary>

parse throws on failure; safeParse returns discriminated success/error.

</details>

**My notes:**

### Lesson 356

**Zod: Basic schema**

**Explanation.** Basic schemas constrain primitive values using length, range or format checks.

**Practice / apply.** z.string().trim().min(1).max(100); test empty and oversized strings.

#### Worked example

```js
const schema=z.string().trim().min(1).max(80);console.log(schema.parse(' Pen '));
```

**Expected result / takeaway:** Pen; empty or oversized text is rejected.

#### Deeper understanding

Length/range rules should reflect domain, not arbitrary cleanup.

#### Practice problem and solution

**Problem:** Validate trimmed name 1–80 characters.

<details>
<summary>Show solution</summary>

z.string().trim().min(1).max(80); test spaces-only.

</details>

**My notes:**

### Lesson 357

**Zod: Schema objects**

**Explanation.** Object schemas describe fields, nesting and unknown-key policies. Explicitly choose how extra properties are handled.

**Practice / apply.** z.object({name:z.string(),age:z.number().int().nonnegative()}); validate a malformed object.

#### Worked example

```js
const person=z.object({name:z.string(),age:z.number().int().nonnegative()}).strict();console.log(person.safeParse({name:'A',age:-1}).success);
```

**Expected result / takeaway:** false; strict objects also reject unknown keys.

#### Deeper understanding

Object schema unknown-key policy matters for mass assignment.

#### Practice problem and solution

**Problem:** Reject unexpected admin field.

<details>
<summary>Show solution</summary>

Use strict object schema and select permitted fields in service.

</details>

**My notes:**

### Lesson 358

**Zod: Star Wars challenge**

**Explanation.** Practice modeling structured Star Wars-style fixture data with required, optional and enum fields.

**Practice / apply.** Create a schema for a character name and affiliation; test invalid enum values.

#### Worked example

```js
const character=z.object({name:z.string().min(1),faction:z.enum(['rebel','empire','neutral']),age:z.number().int().min(0).optional()});console.log(character.safeParse({name:'Leia',faction:'rebel'}).success);
```

**Expected result / takeaway:** true; an unknown faction or negative age fails.

#### Deeper understanding

Enum restricts accepted values.

#### Practice problem and solution

**Problem:** Validate faction 'unknown' against rebel/empire/neutral.

<details>
<summary>Show solution</summary>

Reject; use z.enum with explicit allowed choices.

</details>

**My notes:**

### Lesson 359

**Zod: Infer type & safeParse**

**Explanation.** z.infer derives a static type from a schema; safeParse returns a discriminated result with success/data or error.

**Practice / apply.** if(result.success) consume(result.data); otherwise handle issues.

#### Worked example

```ts
const schema=z.object({id:z.number().int()});type Item=z.infer<typeof schema>;const result=schema.safeParse(raw);if(result.success){const item:Item=result.data;console.log(item.id);}
```

**Expected result / takeaway:** Type narrowing is valid only after successful parsing.

#### Deeper understanding

z.infer derives static type from schema but only parsed values are trusted.

#### Practice problem and solution

**Problem:** When can result.data be used?

<details>
<summary>Show solution</summary>

After result.success is true.

</details>

**My notes:**

### Lesson 360

**Zod: Coerce & challenge**

**Explanation.** Coercion converts before validation and can surprise: JavaScript Boolean('false') is true. Prefer explicit input mapping for booleans.

**Practice / apply.** Test z.coerce.number() against blank strings; enforce an appropriate input policy.

#### Worked example

```js
const schema=z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(100));console.log(schema.parse('12'));
```

**Expected result / takeaway:** 12 as a number; blanks and '12abc' fail. Boolean('false') is true, so parse booleans explicitly.

#### Deeper understanding

Coercion may silently accept blanks or booleans.

#### Practice problem and solution

**Problem:** Why avoid z.coerce.number() for unrestricted query?

<details>
<summary>Show solution</summary>

Empty string can become 0; validate text first then transform.

</details>

**My notes:**

### Lesson 361

**Zod: Errors**

**Explanation.** Validation errors contain issues with paths and codes; translate them into stable, safe client messages.

**Practice / apply.** Test a nested missing field and map its path without exposing stack traces.

#### Worked example

```js
const parsed=z.object({name:z.string().min(1)}).safeParse({name:''});if(!parsed.success)console.log(parsed.error.issues.map(i=>i.path.join('.')));
```

**Expected result / takeaway:** The issue path is name; expose safe field-level error information rather than a stack trace.

#### Deeper understanding

Error paths indicate where nested validation failed.

#### Practice problem and solution

**Problem:** Item 0 quantity invalid: issue path?

<details>
<summary>Show solution</summary>

items.0.quantity; expose safe stable field-level details.

</details>

**My notes:**

### Lesson 362

**Zod: Error param and challenge**

**Explanation.** Customize schema error messages using the installed Zod version's documented API. Keep internal details out of client errors.

**Practice / apply.** Test each validation branch and confirm helpful field-level messages.

#### Worked example

```js
const name=z.string().trim().min(1,{message:'Name is required'});const r=name.safeParse(' ');if(!r.success)console.log(r.error.issues[0].message);
```

**Expected result / takeaway:** Name is required; check the installed Zod version for error customization APIs.

#### Deeper understanding

Custom error messages should not leak internals.

#### Practice problem and solution

**Problem:** What should invalid DB-derived identifier error say?

<details>
<summary>Show solution</summary>

A safe client-facing validation message, not raw database stack.

</details>

**My notes:**

### Lesson 363

**Implement Zod in form**

**Explanation.** Use schema parsing on the server and optionally share compatible rules with the frontend for UX.

**Practice / apply.** Submit a deliberately invalid payload directly to the local API.

#### Worked example

```js
const formData=new FormData(document.querySelector('#profile'));const parsed=z.object({name:z.string().trim().min(1).max(80)}).safeParse({name:formData.get('name')});
```

**Expected result / takeaway:** The UI can show field errors before sending; server validation remains mandatory.

#### Deeper understanding

Client and server validation may share schema but server remains authoritative.

#### Practice problem and solution

**Problem:** What if JS disabled?

<details>
<summary>Show solution</summary>

Server still rejects malformed request.

</details>

**My notes:**

### Lesson 364

**Validation middleware, pt. 1**

**Explanation.** Validation middleware parses request data before the controller, stopping invalid requests with a consistent status.

**Practice / apply.** Implement safeParse and return 400/422 according to your API contract.

#### Worked example

```js
const validate=schema=>(req,res,next)=>{const r=schema.safeParse(req.body);if(!r.success)return res.status(400).json({error:'Invalid input'});res.locals.input=r.data;next();};
```

**Expected result / takeaway:** Invalid request stops before controller. Valid parsed values are passed through locals.

#### Deeper understanding

Validation middleware separates parsing from business logic.

#### Practice problem and solution

**Problem:** On failed safeParse, call next?

<details>
<summary>Show solution</summary>

No; return 400/422 per contract.

</details>

**My notes:**

### Lesson 365

**Validation middleware, pt. 2**

**Explanation.** Pass validated data explicitly or through typed locals rather than relying on unchecked req.body.

**Practice / apply.** Test that next is not called for invalid payloads.

#### Worked example

```js
app.post('/items',validate(itemSchema),(req,res)=>{const item=res.locals.input;res.status(201).json({accepted:item.name});});
```

**Expected result / takeaway:** Controller consumes parsed data instead of trusting req.body. This demo does not persist yet.

#### 3. Zod: runtime schemas and reusable validation middleware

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

#### Deeper understanding

Typed parsed locals prevent controllers relying on unchecked req.body.

#### Practice problem and solution

**Problem:** What should middleware pass downstream?

<details>
<summary>Show solution</summary>

Only validated result.data through explicit typed context.

</details>

**My notes:**

### Lesson 366

**New endpoint**

**Explanation.** Every new endpoint has an independent input contract and authorization requirement.

**Practice / apply.** Specify method, fields, limits and error cases before implementing the route.

#### Worked example

```text
POST /orders: authenticated owner, 1–20 items, each positive integer quantity; invalid input 400, insufficient stock 409, created 201.
```

**Expected result / takeaway:** Define request contract and invariants before implementing the handler.

#### Deeper understanding

Each endpoint needs independent limits and permissions.

#### Practice problem and solution

**Problem:** Define create note payload.

<details>
<summary>Show solution</summary>

Nonempty bounded text, authenticated owner, reject extra fields.

</details>

**My notes:**

### Lesson 367

**Inline schema**

**Explanation.** An inline schema is fine for a small one-off route; extract it when reused or complex.

**Practice / apply.** Define a create-item object schema close to the route.

#### Worked example

```js
app.post('/notes',(req,res)=>{const r=z.object({text:z.string().min(1).max(200)}).strict().safeParse(req.body);if(!r.success)return res.sendStatus(400);res.status(201).json({accepted:r.data.text});});
```

**Expected result / takeaway:** Inline schema is adequate for a tiny local demo; extract reusable contracts as complexity grows.

#### Deeper understanding

Inline schemas are fine for one-off routes; reuse only when semantics match.

#### Practice problem and solution

**Problem:** When extract schema?

<details>
<summary>Show solution</summary>

When multiple routes/tests share exact contract or logic becomes complex.

</details>

**My notes:**

### Lesson 368

**Finish endpoint**

**Explanation.** Complete the endpoint by validating, authorizing, invoking domain logic and returning consistent errors.

**Practice / apply.** Test malformed, valid and forbidden requests.

#### Worked example

```js
const order=await service.create(res.locals.input,req.user.id);return res.status(201).location('/orders/'+order.id).json(order);
```

**Expected result / takeaway:** Validate and authorize before service call; persistence must enforce stock and ownership constraints.

#### Deeper understanding

Valid shape does not imply permitted action or available inventory.

#### Practice problem and solution

**Problem:** What should happen after validation?

<details>
<summary>Show solution</summary>

Authorize, enforce business rules transactionally and return correct outcome.

</details>

**My notes:**

### Lesson 369

**Extract schema & infer type**

**Explanation.** Extract schemas into domain/boundary modules and derive types to prevent duplicated contracts drifting.

**Practice / apply.** Export schema and type CreateInput=z.infer<typeof schema>.

#### Worked example

```ts
export const input=z.object({name:z.string(),quantity:z.number().int().positive()});export type Input=z.infer<typeof input>;
```

**Expected result / takeaway:** One source of truth for runtime validation and static type; do not duplicate divergent interfaces.

#### Deeper understanding

Derive static types from runtime schema to avoid drift.

#### Practice problem and solution

**Problem:** How infer create-order type?

<details>
<summary>Show solution</summary>

type CreateOrder = z.infer`<typeof createOrderSchema>`.

</details>

**My notes:**

### Lesson 370

**Build Out schema, pt. 1**

**Explanation.** Expand schemas with nested constraints, enums, optional fields and bounded arrays.

**Practice / apply.** Test each nested path and array length limit.

#### Worked example

```js
const item=z.object({productId:z.number().int().positive(),quantity:z.number().int().min(1).max(100)}).strict();const order=z.object({items:z.array(item).min(1).max(20)}).strict();
```

**Expected result / takeaway:** Nested item errors include paths; empty or oversized item arrays are rejected.

#### Deeper understanding

Nested arrays must have element and length limits.

#### Practice problem and solution

**Problem:** Why bound items array to 20?

<details>
<summary>Show solution</summary>

Prevents excessive validation and downstream work; policy tied to resource budget.

</details>

**My notes:**

### Lesson 371

**Build out schema, pt. 2**

**Explanation.** Add cross-field refinements only when needed; enforce database-dependent invariants in the service/transaction.

**Practice / apply.** Reject endDate before startDate; test race-sensitive uniqueness separately.

#### Worked example

```js
const schema=z.object({start:z.number(),end:z.number()}).refine(x=>x.end>=x.start,{message:'End precedes start'});console.log(schema.safeParse({start:5,end:2}).success);
```

**Expected result / takeaway:** false; cross-field conditions belong in schemas when they do not require DB state.

#### Deeper understanding

Cross-field validation is useful for deterministic local rules.

#### Practice problem and solution

**Problem:** Can schema guarantee unique email in DB?

<details>
<summary>Show solution</summary>

No; concurrent writes require unique constraint.

</details>

**My notes:**

### Lesson 372

**Outro**

**Explanation.** Review XSS, injection, resource limits and runtime validation.

**Practice / apply.** Explain why validation alone does not replace output encoding or parameterization.

#### Worked example

```text
Validation checks shape and constraints; parameterization separates SQL data; output encoding protects browser contexts; authorization checks access.
```

**Expected result / takeaway:** None of these mechanisms replaces the others.

#### Deeper understanding

Validation, parameterization, output encoding and authorization are independent layers.

#### Practice problem and solution

**Problem:** Which protects against SQL injection?

<details>
<summary>Show solution</summary>

Bound parameters for values and allowlisted identifiers; not HTML escaping.

</details>

**My notes:**

## Authentication & Identity

### Lesson 373

**Introduction**

**Explanation.** Identity determines who a caller is; permissions determine what they can do. Authentication models affect revocation, storage and scaling.

**Practice / apply.** Draw the identity flow for a browser and a service client.

#### Worked example

```text
A user has valid credentials, requests someone else's order, and receives 403.
```

**Expected result / takeaway:** Authentication succeeded; authorization failed. Identity design is about both boundaries.

#### Deeper understanding

Identity model choice affects latency, storage, revocation and trust.

#### Practice problem and solution

**Problem:** What matters for immediate employee revocation?

<details>
<summary>Show solution</summary>

Central policy/session lookup or token revocation mechanism.

</details>

**My notes:**

### Lesson 374

**Who you are and what you can do**

**Explanation.** Authentication answers who; authorization answers whether a specific action on a resource is allowed.

**Practice / apply.** Test a valid identity with insufficient permissions.

#### Worked example

```js
function mayCancel(actor,order){return actor.id===order.ownerId&&order.status==='pending';}
```

**Expected result / takeaway:** A logged-in nonowner or an already shipped order fails the policy.

#### Deeper understanding

Authentication and authorization must be checked separately.

#### Practice problem and solution

**Problem:** Valid user requests admin action: outcome?

<details>
<summary>Show solution</summary>

403 if lacking permission (or policy-consistent 404).

</details>

**My notes:**

### Lesson 375

**Stateful, Stateless, and Delegated**

**Explanation.** Stateful identity looks up server state, self-contained tokens carry claims, delegated identity involves an external authority. Opaque bearer tokens may still require lookup.

**Practice / apply.** Compare revocation and trust boundaries for each.

#### Worked example

```text
Session: opaque ID → server store. JWT: verified signed claims. Delegated: trusted authorization server issues token.
```

**Expected result / takeaway:** Different storage, revocation, and trust dependencies; opaque tokens can also require lookup.

#### Deeper understanding

Opaque tokens may be stateful in validation despite lesson grouping.

#### Practice problem and solution

**Problem:** Why introspect opaque token?

<details>
<summary>Show solution</summary>

Resolve status, subject and scopes from trusted authority/store.

</details>

**My notes:**

### Lesson 376

**Stateful identity: Sessions and Cookies**

**Explanation.** Sessions use an opaque identifier in a cookie to retrieve server-side state. Rotate identifiers at authentication and privilege changes.

**Practice / apply.** Inspect Set-Cookie and explain HttpOnly, Secure and SameSite.

#### Worked example

```http
Set-Cookie: sid=example-placeholder; Path=/; HttpOnly; Secure; SameSite=Lax
```

**Expected result / takeaway:** Browser sends the cookie on matching requests; server resolves it to session state. Rotate on authentication.

#### Deeper understanding

Session cookies are scoped by domain/path and attributes.

#### Practice problem and solution

**Problem:** Why rotate session after login?

<details>
<summary>Show solution</summary>

Prevent fixation using pre-authentication session identifier.

</details>

**My notes:**

### Lesson 377

**Stateful Pitfalls (Cookies)**

**Explanation.** Cookie risks include CSRF, insecure transport and broad scope. HttpOnly reduces script access but does not stop CSRF.

**Practice / apply.** Design cookie attributes and a CSRF defense for a state-changing request.

#### Worked example

```text
Cross-site POST may carry cookies. Defense: CSRF token + appropriate SameSite and origin policy; HttpOnly reduces script reads.
```

**Expected result / takeaway:** HttpOnly does not prevent CSRF. Secure cookies require HTTPS.

#### Deeper understanding

HttpOnly restricts script access but cookie may still be sent cross-site.

#### Practice problem and solution

**Problem:** What defends cookie-based CSRF?

<details>
<summary>Show solution</summary>

Appropriate SameSite, CSRF tokens and origin checks for mutations.

</details>

**My notes:**

### Lesson 378

**Stateful Pitfalls (Sessions)**

**Explanation.** Session stores need expiry, revocation, capacity planning and shared access across replicas. Avoid default in-memory stores in production.

**Practice / apply.** Explain what happens after an app restart or when requests hit another replica.

#### Worked example

```text
Two replicas with independent MemoryStore: login on A, next request on B → session missing. Shared session store → both can resolve it.
```

**Expected result / takeaway:** Use explicit TTL, revocation and failure policy; avoid local MemoryStore in production.

#### Deeper understanding

Shared session store must handle expiry and outages.

#### Practice problem and solution

**Problem:** What if store unavailable on protected route?

<details>
<summary>Show solution</summary>

Fail closed for authentication; return safe temporary failure per policy.

</details>

**My notes:**

### Lesson 379

**Stateful Challenge**

**Explanation.** Practice session creation, validation, rotation and invalidation using a local app.

**Practice / apply.** Verify stale and logged-out sessions cannot access protected routes.

#### Worked example

```text
Local session exercise: register, login, capture session rotation, fetch /me, logout, then retry /me.
```

**Expected result / takeaway:** After logout the old session must be rejected; compare cookie and server-side state.

#### Deeper understanding

Test session rotation and logout using old cookie.

#### Practice problem and solution

**Problem:** Expected after logout?

<details>
<summary>Show solution</summary>

Old session no longer authorizes protected requests.

</details>

**My notes:**

### Lesson 380

**Stateless Identity: Opaque Bearer Tokens**

**Explanation.** An opaque bearer token is an unstructured credential presented to a resource server; validity may depend on a datastore or introspection.

**Practice / apply.** Trace Authorization: Bearer <token> and compare lookup vs self-contained validation.

#### Worked example

```http
Authorization: Bearer <opaque-test-token>
```

**Expected result / takeaway:** Resource server validates token using a trusted store or introspection; token bytes themselves reveal no claims.

#### Deeper understanding

Bearer token is possession-based, not proof-of-possession.

#### Practice problem and solution

**Problem:** How validate opaque token?

<details>
<summary>Show solution</summary>

Lookup/introspect securely; check active status, scope and expiry.

</details>

**My notes:**

### Lesson 381

**Stateless Pitfalls: Opaque Bearer Tokens**

**Explanation.** Bearer tokens grant whoever possesses them the associated access. Protect transport/storage, scope access and enforce expiry/revocation.

**Practice / apply.** Explain why tokens must not appear in URLs or logs.

#### Worked example

```text
Bearer token appears in an application log → anyone with access might replay it. Redact tokens; revoke affected token; use narrow scope and expiry.
```

**Expected result / takeaway:** Treat bearer tokens like credentials, not ordinary identifiers.

#### Deeper understanding

Token leakage requires revocation/rotation and investigation.

#### Practice problem and solution

**Problem:** Where never place tokens?

<details>
<summary>Show solution</summary>

URLs, logs, analytics and public client error messages.

</details>

**My notes:**

### Lesson 382

**Stateless Identity: JSON Web Tokens**

**Explanation.** JWTs encode claims and are commonly signed, not encrypted. Verify signature, allowed algorithms, issuer, audience and expiry.

**Practice / apply.** Decode a dummy JWT locally; distinguish decoding from verification.

#### Worked example

```js
const tokenParts='header.payload.signature'.split('.');console.log(tokenParts.length);
```

**Expected result / takeaway:** 3 segments in a compact signed JWT structure; decoding is not verification and this dummy token is invalid.

#### Deeper understanding

Signed JWT claims are readable, not confidential.

#### Practice problem and solution

**Problem:** Can password be embedded in JWT?

<details>
<summary>Show solution</summary>

No; never include secrets; signature does not encrypt.

</details>

**My notes:**

### Lesson 383

**Stateless Pitfalls: JSON Web Tokens**

**Explanation.** JWT pitfalls include long-lived credentials, key rotation, stale permissions and trusting unverified claims. Revocation requires extra design.

**Practice / apply.** Design short access-token lifetime and refresh-token rotation; test wrong audience.

#### Worked example

```text
JWT checks: expected issuer/audience/algorithm, signature, expiry, subject and required scope. Do not trust token-provided key URLs.
```

**Expected result / takeaway:** A correct signature alone does not grant access to this resource.

#### Deeper understanding

Verify issuer, audience, algorithm and key provenance, not only signature.

#### Practice problem and solution

**Problem:** Valid signature wrong audience: outcome?

<details>
<summary>Show solution</summary>

Reject; token was not issued for this resource.

</details>

**My notes:**

### Lesson 384

**Stateless Challenge**

**Explanation.** Practice token validation using a trusted library, not custom cryptography.

**Practice / apply.** Test expired, malformed and wrong-audience tokens in a local environment.

#### Worked example

```js
import {jwtVerify} from 'jose';const {payload}=await jwtVerify(token,key,{issuer:'https://issuer.example.test',audience:'inventory-api',algorithms:['HS256'],requiredClaims:['exp','sub']});
```

**Expected result / takeaway:** Verify with the trusted key; expired or wrong-audience tokens reject. Check scope afterward.

#### Deeper understanding

Use trusted libraries and test negative cases.

#### Practice problem and solution

**Problem:** Name four JWT tests.

<details>
<summary>Show solution</summary>

Expired, wrong audience, wrong key, missing required scope.

</details>

**My notes:**

### Lesson 385

**Delegated - How OAuth works**

**Explanation.** OAuth 2.0 delegates authorization; OpenID Connect adds identity. Authorization code with PKCE is appropriate for many interactive clients.

**Practice / apply.** Draw client, authorization server, resource server and user; identify access vs ID token.

#### Worked example

```text
Authorization code + PKCE: client sends challenge; receives code; exchanges code + verifier; receives scoped access token. OIDC adds identity claims.
```

**Expected result / takeaway:** The resource server consumes access tokens; an ID token is intended for the client.

#### Deeper understanding

OAuth authorizes access; OIDC defines authentication on top.

#### Practice problem and solution

**Problem:** Which token is sent to resource API?

<details>
<summary>Show solution</summary>

Access token with intended audience/scope; ID token is for client identity.

</details>

**My notes:**

### Lesson 386

**Delegated pitfalls**

**Explanation.** Delegated flows require redirect URI checks, state/nonce as appropriate, PKCE and issuer validation. Do not equate OAuth access tokens with login proof.

**Practice / apply.** Threat-model account linking and login CSRF.

#### Worked example

```text
Redirect URI exact match, state, PKCE, issuer/audience verification and nonce when applicable.
```

**Expected result / takeaway:** Prevent callback confusion, login CSRF and code interception; use a trusted SDK.

#### Deeper understanding

PKCE binds code exchange to verifier; state binds callback to session.

#### Practice problem and solution

**Problem:** Why exact redirect matching?

<details>
<summary>Show solution</summary>

Prevent code delivery to unintended redirect targets.

</details>

**My notes:**

### Lesson 387

**Delegated Challenge**

**Explanation.** Practice a mock delegated login flow using a trusted identity provider's SDK in a test tenant.

**Practice / apply.** Validate callbacks and handle denied consent and expired tokens.

#### Worked example

```text
Test provider sandbox: successful login, rejected consent, mismatched state, expired token, invalid issuer.
```

**Expected result / takeaway:** Failure must not create a logged-in app session; validate callbacks before storing identity.

#### Deeper understanding

Provider callbacks must be validated before creating session.

#### Practice problem and solution

**Problem:** Mismatched state: expected?

<details>
<summary>Show solution</summary>

Reject callback; no authenticated session created.

</details>

**My notes:**

### Lesson 388

**Putting the three together**

**Explanation.** Apps may combine external identity, local sessions and service credentials. Document each boundary and trust relationship.

**Practice / apply.** Sketch OIDC login creating an application session and separate downstream API tokens.

#### Worked example

```text
External OIDC identity → local app session → authorized API; separate workload credentials for downstream services.
```

**Expected result / takeaway:** Keep user/session and service identities distinct; verify every trust boundary.

#### 4. Authentication, authorization and identity models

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

#### Deeper understanding

Local sessions and downstream service credentials have different scope.

#### Practice problem and solution

**Problem:** Should user token be reused for all service calls?

<details>
<summary>Show solution</summary>

Only when intended delegated audience/scope; prefer separate workload identity where suitable.

</details>

**My notes:**

### Lesson 389

**How to choose**

**Explanation.** Choose based on client type, revocation requirements, scaling, trust boundaries and operational capacity.

**Practice / apply.** Compare server-side sessions for web apps with scoped service tokens.

#### Worked example

```text
Browser shop: session + CSRF. Machine service: scoped short-lived token. Enterprise SSO: OIDC + local policy.
```

**Expected result / takeaway:** Choose by client type, revocation and trust requirements rather than fashion.

#### Deeper understanding

Trade off centralized lookup latency against immediate revocation.

#### Practice problem and solution

**Problem:** Which model suits same-origin browser shop?

<details>
<summary>Show solution</summary>

Server session often simplest, with CSRF and shared store.

</details>

**My notes:**

### Lesson 390

**The "right" identity model challenge**

**Explanation.** There is no universally correct identity model; assess threat model, usability and reliability.

**Practice / apply.** Select identity approaches for a web shop, mobile app and internal service; justify trade-offs.

#### Worked example

```text
Scenario: revoke employee access immediately across replicas. Compare central session lookup and short-lived JWT with revocation strategy.
```

**Expected result / takeaway:** A self-contained JWT can remain valid until expiry unless a revocation mechanism/policy intervenes.

#### Deeper understanding

There is no universal identity architecture.

#### Practice problem and solution

**Problem:** Service-to-service caller with no browser: choice?

<details>
<summary>Show solution</summary>

Scoped short-lived workload credentials; verify issuer/audience and rotate.

</details>

**My notes:**

### Lesson 391

**Outro**

**Explanation.** Review identity, authorization, sessions, bearer tokens, JWT and delegated authorization.

**Practice / apply.** Explain revocation and token theft response for each model.

#### Worked example

```text
Identity review: verify authentication → check permission and object scope → apply domain invariant → record safe audit event.
```

**Expected result / takeaway:** A valid token is only one input into authorization.

#### Deeper understanding

Identity review includes audit and object-level access.

#### Practice problem and solution

**Problem:** What must log include without secrets?

<details>
<summary>Show solution</summary>

Actor internal ID, action, resource, outcome and correlation ID where appropriate.

</details>

**My notes:**

## Rate limiting & throttling

### Lesson 392

**Introduction**

**Explanation.** Rate limiting caps accepted requests; throttling controls admission rate, delays or concurrency. Protect shared resources and fair use.

**Practice / apply.** Define per-client and global budgets for a sample API.

#### Worked example

```text
Per-user quota 100/min; global concurrency cap 20; queue wait <=100ms; downstream timeout 1s.
```

**Expected result / takeaway:** Rate, concurrency, queue and deadline controls protect different resource dimensions.

#### Deeper understanding

Rate limits control request admission, concurrency limits in-flight work.

#### Practice problem and solution

**Problem:** What protects slow DB queries?

<details>
<summary>Show solution</summary>

Bound DB pool/queue, statement deadlines and concurrency budget.

</details>

**My notes:**

### Lesson 393

**Fixed Window Counter - Theory**

**Explanation.** Fixed-window counters count requests per discrete interval. They are simple but allow boundary bursts.

**Practice / apply.** Show how a 100/min limit can admit almost 200 requests across a window boundary.

#### Worked example

```text
Limit 2 per 1s: at 998ms accept 2; at 1000ms accept 2 more.
```

**Expected result / takeaway:** Fixed-window counters can admit nearly twice the limit across a boundary.

#### Deeper understanding

Fixed windows can permit boundary bursts.

#### Practice problem and solution

**Problem:** Limit 3/sec: max near boundary?

<details>
<summary>Show solution</summary>

Up to 6 across adjacent windows if all arrive just before/after boundary.

</details>

**My notes:**

### Lesson 394

**Fixed Window Counter - API setup**

**Explanation.** Set up a local endpoint and deterministic clock for limiter tests.

**Practice / apply.** Test normal requests, burst requests and clock advancement without stressing real services.

#### Worked example

```js
app.get('/demo',(_,res)=>res.json({ok:true})); // attach limiter middleware before this route
```

**Expected result / takeaway:** Use a local fixture and deterministic fake-clock limiter tests instead of flooding a service.

#### Deeper understanding

Deterministic clocks make limit tests repeatable without traffic floods.

#### Practice problem and solution

**Problem:** Test window reset at 1000ms.

<details>
<summary>Show solution</summary>

Use injected timestamps 999 and 1000; observe fresh counter.

</details>

**My notes:**

### Lesson 395

**Fixed Window Counter - Create the limiter**

**Explanation.** Increment a counter keyed by client and window; make increment/expiry atomic in distributed stores.

**Practice / apply.** Use a fake clock to verify allowed and rejected requests; avoid unbounded key growth.

#### Worked example

```js
const limit=new FixedWindow(2,1000);console.log(limit.take(0),limit.take(1),limit.take(2));
```

**Expected result / takeaway:** First two allowed, third rejected; implementation and tests are linked in this module's final challenge.

#### Deeper understanding

Atomic increment and expiry are required for shared limiter.

#### Practice problem and solution

**Problem:** Why separate read/increment unsafe?

<details>
<summary>Show solution</summary>

Concurrent requests can both observe same count and exceed quota.

</details>

**My notes:**

### Lesson 396

**Fixed Window Counter - Headers, pt. 1**

**Explanation.** Expose limit feedback with documented headers; use HTTP 429 when request limits are exceeded.

**Practice / apply.** Verify client-visible remaining budget and status after exhausting a test limit.

#### Worked example

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 2
Content-Type: application/json

{"error":"Too many requests"}
```

**Expected result / takeaway:** Retry-After communicates a wait of 2 seconds. Document quota feedback consistently.

#### Deeper understanding

429 means quota exceeded; headers describe policy.

#### Practice problem and solution

**Problem:** Should a global outage always be 429?

<details>
<summary>Show solution</summary>

No; 503 may be more appropriate for service-wide unavailability.

</details>

**My notes:**

### Lesson 397

**Fixed Window Counter - Headers, pt. 2**

**Explanation.** Retry-After communicates when retrying may be appropriate; reset/remaining values must be consistent with the limiter policy.

**Practice / apply.** Test headers at the exact window boundary and on rejected requests.

#### Worked example

```js
res.set('Retry-After',String(Math.ceil(result.retryMs/1000)));return res.status(429).json({error:'Too many requests'});
```

**Expected result / takeaway:** Round wait milliseconds up to seconds; do not return 200 for quota exhaustion.

#### Deeper understanding

Retry-After seconds should round up remaining wait.

#### Practice problem and solution

**Problem:** Remaining 1250ms: header?

<details>
<summary>Show solution</summary>

2 seconds.

</details>

**My notes:**

### Lesson 398

**Fixed Window Counter - Modify limit challenge**

**Explanation.** Tune limits based on workload and resource cost, not arbitrary numbers.

**Practice / apply.** Change a local limit from 5 to 10 and verify acceptance/rejection counts.

#### Worked example

```js
const limiter=new FixedWindow(3,1000);console.log([0,1,2,3].map(t=>limiter.take(t).allowed));
```

**Expected result / takeaway:** [true,true,true,false]; capacity is explicit and testable.

#### Deeper understanding

Choose limits by cost and legitimate usage patterns.

#### Practice problem and solution

**Problem:** What metrics tune quota?

<details>
<summary>Show solution</summary>

Rejections, user impact, latency, saturation and downstream resource cost.

</details>

**My notes:**

### Lesson 399

**Fixed Window Counter - Client ID: IP Address**

**Explanation.** IP keys can group unrelated users behind NAT and be spoofed if proxy trust is misconfigured.

**Practice / apply.** Configure trusted proxies precisely; test that arbitrary forwarded headers cannot bypass local limits.

#### Worked example

```js
// Express: only if the actual reverse-proxy topology is exactly one trusted hop.
app.set('trust proxy',1);const key=req.ip;
```

**Expected result / takeaway:** Never enable broad proxy trust without validating topology and ensuring direct access cannot bypass the proxy.

#### Deeper understanding

IP identity can be shared via NAT or spoofed via untrusted forwarded headers.

#### Practice problem and solution

**Problem:** What must proxy trust match?

<details>
<summary>Show solution</summary>

Actual trusted ingress topology; direct connections must not bypass it.

</details>

**My notes:**

### Lesson 400

**Fixed Window Counter - Client ID: User ID**

**Explanation.** Authenticated user IDs provide fairer per-user budgets; add a separate anonymous/IP and global budget.

**Practice / apply.** Test two users behind one IP with independent quotas.

#### Worked example

```js
const key='user:'+req.user.id; // req.user comes from trusted authentication
```

**Expected result / takeaway:** Two users behind one IP receive separate per-user budgets. Also enforce anonymous/global limits.

#### Deeper understanding

User quota improves fairness but anonymous requests still need protection.

#### Practice problem and solution

**Problem:** What key before login?

<details>
<summary>Show solution</summary>

Trusted network-derived key plus global budget; also protect account-specific login attempts.

</details>

**My notes:**

### Lesson 401

**Fixed Window Counter - Client ID: API key / Session ID**

**Explanation.** API keys or session IDs identify callers but must be validated and never logged raw.

**Practice / apply.** Use a safe internal ID for limiter keys and test revoked credentials.

#### Worked example

```js
const key='api-key:'+authenticatedKey.id; // internal ID, never raw secret
```

**Expected result / takeaway:** Revoked keys are denied during authentication; use a bounded limiter key store.

#### Deeper understanding

API-key limiter should use verified internal ID.

#### Practice problem and solution

**Problem:** Why not raw token as key in logs?

<details>
<summary>Show solution</summary>

It is a credential; redact and use stable internal ID.

</details>

**My notes:**

### Lesson 402

**Sliding Window Log - Theory**

**Explanation.** Sliding-window logs store timestamps of accepted requests and prune old entries. They are accurate but memory grows with traffic.

**Practice / apply.** Simulate timestamps within a moving 60-second window.

#### Worked example

```text
Window 1000ms, limit 2, accepted at 0 and 100. At 999 reject; at 1000 the timestamp at 0 expires.
```

**Expected result / takeaway:** Sliding log is precise but stores accepted timestamps for each key.

#### Deeper understanding

Sliding log stores accepted timestamps and expires old records.

#### Practice problem and solution

**Problem:** Limit 2/1000ms, accepts at 0,100; at 1000?

<details>
<summary>Show solution</summary>

Timestamp 0 expires; one new request allowed.

</details>

**My notes:**

### Lesson 403

**Sliding Window Counter - Theory, pt. 1**

**Explanation.** Sliding-window counters approximate recent usage using current and previous windows with time weighting.

**Practice / apply.** Compute previousCount × remaining fraction + currentCount.

#### Worked example

```text
previous=10, current=2, elapsed fraction=0.25; estimate=10×0.75+2=9.5.
```

**Expected result / takeaway:** Weighted previous-window count approximates traffic near a moving boundary.

#### Deeper understanding

Sliding counter weights prior window proportionally.

#### Practice problem and solution

**Problem:** Previous 8, current 2, elapsed .5: estimate?

<details>
<summary>Show solution</summary>

6 requests.

</details>

**My notes:**

### Lesson 404

**Sliding Window Counter - Theory, pt. 2**

**Explanation.** Approximation trades memory for accuracy near window boundaries. Distributed updates still need atomicity.

**Practice / apply.** Compare estimated count with exact timestamp log on a bursty fixture.

#### Worked example

```js
const estimate=(prev,current,fraction)=>current+prev*(1-fraction);console.log(estimate(10,2,.25));
```

**Expected result / takeaway:** 9.5 estimated requests; exact logs can differ depending on event distribution.

#### Deeper understanding

Approximation error depends on clustering of requests.

#### Practice problem and solution

**Problem:** When choose exact sliding log?

<details>
<summary>Show solution</summary>

When precision matters and per-key memory cost is acceptable.

</details>

**My notes:**

### Lesson 405

**Token Bucket - Theory**

**Explanation.** Token buckets replenish tokens at a rate up to capacity; requests consume tokens, allowing bounded bursts.

**Practice / apply.** Simulate capacity 10, refill 2/sec and request cost 1.

#### Worked example

```text
Capacity 4, refill 2 tokens/sec. Four simultaneous unit requests pass, fifth fails; 500ms later one token refills.
```

**Expected result / takeaway:** Capacity controls burst; refill controls sustained rate.

#### Deeper understanding

Token bucket separates burst capacity from refill rate.

#### Practice problem and solution

**Problem:** Capacity 5, refill 2/s, empty at t=0: tokens at t=1500ms?

<details>
<summary>Show solution</summary>

3 tokens, bounded by capacity.

</details>

**My notes:**

### Lesson 406

**Token bucket - Game mechanics**

**Explanation.** A game simulation makes burst capacity and refill observable. Keep clock and request events separate from UI.

**Practice / apply.** Advance a fake clock and graph available tokens.

#### Worked example

```js
const bucket=new TokenBucket(3,1);console.log([0,0,0,0,1000].map(t=>bucket.take(t)));
```

**Expected result / takeaway:** [true,true,true,false,true]; time is injected for deterministic simulation.

#### Deeper understanding

Game simulation should separate clock from UI animation.

#### Practice problem and solution

**Problem:** How test refill without real sleep?

<details>
<summary>Show solution</summary>

Inject fake timestamp and assert token balance.

</details>

**My notes:**

### Lesson 407

**Token bucket - TokenBucket class**

**Explanation.** Implement TokenBucket with capacity, refill rate, current tokens and last refill timestamp. Use monotonic time when possible.

**Practice / apply.** Refill using elapsed time, clamp capacity, consume only if enough tokens.

#### Worked example

```js
const tokens=Math.min(capacity,previous+(now-last)*refillPerMs);const allowed=tokens>=cost;
```

**Expected result / takeaway:** Refill with elapsed time, cap at capacity, deduct only admitted cost.

#### Deeper understanding

Refill updates last timestamp even on rejected attempts.

#### Practice problem and solution

**Problem:** Why clamp capacity?

<details>
<summary>Show solution</summary>

Unused time must not accumulate unbounded burst credit.

</details>

**My notes:**

### Lesson 408

**Token bucket - How many requests to accept & reject?**

**Explanation.** Acceptance depends on available tokens and request cost. A rejection should not accidentally consume a token unless policy specifies it.

**Practice / apply.** Test a full bucket, empty bucket and partial refill.

#### Worked example

```js
const bucket=new TokenBucket(2,1);console.log(bucket.take(0),bucket.take(0),bucket.take(0),bucket.take(1000));
```

**Expected result / takeaway:** true,true,false,true; rejected request does not consume tokens in this policy.

#### Deeper understanding

Request cost may vary by operation.

#### Practice problem and solution

**Problem:** Bucket has 3 tokens, request cost 4: outcome?

<details>
<summary>Show solution</summary>

Reject; do not deduct tokens under this policy.

</details>

**My notes:**

### Lesson 409

**Token bucket - Modify game parameters**

**Explanation.** Changing capacity and refill rate affects burst tolerance and sustained throughput independently.

**Practice / apply.** Compare capacity 20/refill 2 with capacity 10/refill 5 under identical simulated arrivals.

#### Worked example

```text
Bucket A: capacity 10, rate 1/s. B: capacity 2, rate 10/s. Initial burst 5: A admits 5; B admits 2.
```

**Expected result / takeaway:** Burst capacity and sustained refill are independent tuning knobs.

#### Deeper understanding

Tuning capacity vs rate changes burst/sustained behavior separately.

#### Practice problem and solution

**Problem:** Which knob helps short spikes?

<details>
<summary>Show solution</summary>

Capacity; refill controls sustained admission.

</details>

**My notes:**

### Lesson 410

**Leaky Bucket - Theory**

**Explanation.** Leaky bucket smooths output at a fixed rate or models queue drainage; bounded queues prevent infinite waiting.

**Practice / apply.** Compare a burst in token bucket vs a bounded leaky queue.

#### Worked example

```js
const schedule=new LeakySchedule(100,200);console.log([0,0,0,0].map(t=>schedule.admit(t)));
```

**Expected result / takeaway:** 0,100,200,null; schedule spaces admissions and rejects when wait exceeds bound.

#### Deeper understanding

Leaky scheduling spaces admissions and caps wait.

#### Practice problem and solution

**Problem:** Interval 100ms max wait 200ms, four at t=0?

<details>
<summary>Show solution</summary>

Wait 0,100,200; fourth rejected.

</details>

**My notes:**

### Lesson 411

**Throttling - Middleware setup**

**Explanation.** Throttling middleware may delay or reject requests. Avoid unbounded pending timers and queues, and release resources on abort.

**Practice / apply.** Implement a bounded local queue with a deadline and cancellation.

#### Worked example

```js
app.use((req,res,next)=>{const wait=schedule.admit(performance.now());if(wait===null)return res.sendStatus(429);const timer=setTimeout(()=>{res.off('close',cancel);if(!res.destroyed)next();},wait);function cancel(){clearTimeout(timer);}res.once('close',cancel);});
```

**Expected result / takeaway:** Bounded scheduling delay; disconnect clears pending timer. A production queue also needs explicit concurrency and size caps.

#### Deeper understanding

Delayed middleware must cancel timers and release resources on disconnect.

#### Practice problem and solution

**Problem:** What if client disconnects before admission?

<details>
<summary>Show solution</summary>

Clear timer and release reserved queue capacity where policy permits.

</details>

**My notes:**

### Lesson 412

**Throttling - Configuration**

**Explanation.** Expose configuration for threshold, delay, maximum queue size and policy. Validate values at startup.

**Practice / apply.** Test zero/negative settings and ensure overload behavior is explicit.

#### Worked example

```js
const config={intervalMs:100,maxWaitMs:200};if(config.intervalMs<=0||config.maxWaitMs<0)throw Error('Invalid limiter config');
```

**Expected result / takeaway:** Reject invalid configuration at startup, not on every request.

#### Deeper understanding

Configuration must be validated before serving.

#### Practice problem and solution

**Problem:** Reject refill rate zero if policy requires positive rate.

<details>
<summary>Show solution</summary>

Fail startup with safe config error; avoid divide-by-zero or endless wait.

</details>

**My notes:**

### Lesson 413

**Throttling - Delay time**

**Explanation.** Delay may grow with excess usage, but must be capped and coordinated with request deadlines.

**Practice / apply.** Simulate a deterministic delay function and verify maximum wait.

#### Worked example

```js
const delay=(excess)=>Math.min(200,Math.max(0,excess)*25);console.log(delay(0),delay(3),delay(100));
```

**Expected result / takeaway:** 0,75,200ms; cap delays below the request deadline.

#### Deeper understanding

Delay growth must be capped below overall deadline.

#### Practice problem and solution

**Problem:** If timeout 500ms and work budget 300ms, maximum wait?

<details>
<summary>Show solution</summary>

At most 200ms before overhead; use explicit smaller bound.

</details>

**My notes:**

### Lesson 414

**Throttling - Combined with rate limiter, pt. 1**

**Explanation.** Combine a hard rejection limit with a softer throttling threshold to protect capacity.

**Practice / apply.** Define ordering so requests cannot evade hard limits by waiting.

#### Worked example

```text
Order: verify identity → hard quota check → bounded throttle/admission → handler → release resources.
```

**Expected result / takeaway:** A request over hard quota is rejected immediately; throttling cannot bypass the quota.

#### Deeper understanding

Hard quota should run before soft queue to avoid indefinite backlog.

#### Practice problem and solution

**Problem:** Can delayed request exceed hard quota?

<details>
<summary>Show solution</summary>

No; reject hard quota failures immediately.

</details>

**My notes:**

### Lesson 415

**Throttling - Combined with rate limiter, pt. 2**

**Explanation.** Distributed throttling needs shared coordination or an upstream gateway; local limits multiply across replicas.

**Practice / apply.** Compare per-instance limit 100 with a global limit 100 for three instances.

#### Worked example

```text
Three replicas × 100/min local limit = potentially 300/min aggregate. Shared atomic counter or gateway enforces 100/min global policy.
```

**Expected result / takeaway:** Coordinate distributed quotas and choose outage behavior; per-instance caps still protect local resources.

#### 6. Middleware, throttling and distributed quotas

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

#### Deeper understanding

Distributed replicas need coordinated global state or gateway.

#### Practice problem and solution

**Problem:** 4 replicas each 100/min: aggregate upper bound?

<details>
<summary>Show solution</summary>

400/min unless coordinated; local caps still protect instance.

</details>

**My notes:**

### Lesson 416

**Throttling - Final challenge, pt. 1**

**Explanation.** Practice building a combined limiter and throttle with fake-clock tests.

**Practice / apply.** Cover bursts, normal usage, queue full, disconnect and recovery.

#### Worked example

```js
const fixed=new FixedWindow(2,1000);const scheduled=new LeakySchedule(100,200);const admitted=fixed.take(0).allowed?scheduled.admit(0):null;console.log(admitted);
```

**Expected result / takeaway:** 0 means immediate admission; use the full limiter implementation and tests below for boundary behavior.

#### 5. Rate limiting algorithms with worked implementations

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

#### Deeper understanding

Combined limiter tests should isolate rate, delay and cancellation.

#### Practice problem and solution

**Problem:** What test proves queue bound?

<details>
<summary>Show solution</summary>

Fill admitted slots at fixed fake time; next request rejected without allocating timer.

</details>

**My notes:**

### Lesson 417

**Throttling - Final challenge, pt. 2**

**Explanation.** Validate final behavior and client feedback under controlled local load.

**Practice / apply.** Test latency distribution, 429 responses, resource bounds and clean shutdown.

#### Worked example

```text
Test matrix: empty/full token bucket, window boundary, repeated identity, queue full, disconnect, backend failure, recovery.
```

**Expected result / takeaway:** Check accepted/rejected counts, latency, bounded state and cancellation under controlled local tests.

#### Deeper understanding

Validate behavior under controlled workload and monitor latency.

#### Practice problem and solution

**Problem:** What evidence shows limiter recovery?

<details>
<summary>Show solution</summary>

After refill/reset, legitimate request accepted; queue depth and memory return to baseline.

</details>

**My notes:**

### Lesson 418

**Outro**

**Explanation.** Review window counters, sliding windows, token/leaky buckets and throttling.

**Practice / apply.** Choose algorithms for login, public API, tenant quota and downstream protection.

#### Worked example

```text
Login: strict per-account + IP limits. Public API: token bucket. Queue: bounded leaky scheduling. Global overload: concurrency cap and 503.
```

**Expected result / takeaway:** Choose controls by resource and threat; monitor false positives and service saturation.

#### 7. Security acceptance checklist and answers

- An authenticated user changes another user's resource ID: deny via object-level policy, not just role.
- A string includes HTML: render it as text or use context-aware escaping; validation alone is insufficient.
- A password is stolen from storage: use salted slow hashes and enforce credential rotation when compromised.
- A JWT has a valid signature but wrong audience: reject it.
- A limiter accepts traffic on each of three replicas: global quota may be exceeded by a factor of three.
- A request exceeds an upstream deadline: cancel work where possible; release concurrency slots and return a safe error.

Run security exercises only on your own disposable applications. Review dependencies, secrets, transport, authorization, logging and recovery in every release.

References: [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/), [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/), [Zod](https://zod.dev/), [OAuth security best current practice RFC 9700](https://www.rfc-editor.org/rfc/rfc9700).

#### Deeper understanding

Select algorithm based on traffic, fairness, precision and operational constraints.

#### Practice problem and solution

**Problem:** Which for bursty public API?

<details>
<summary>Show solution</summary>

Token bucket often suitable; pair with global concurrency and resource limits.

</details>

**My notes:**

