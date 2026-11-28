# 09 — Frameworks

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md) · [Module projects](../projects/09-frameworks.md) · [Runnable example](../labs/foundations/express/README.md)

102 lessons. Each lesson includes its explanation, worked example, result, deeper understanding, a practice problem with solution, and any associated project material. Use a disposable lab; **My notes** is for your own observations.

## Express / Build an Express API

### Lesson 234

**Learn Express.js**

**Explanation.** Express layers routing and middleware over Node HTTP. It simplifies handlers but leaves validation, authorization, persistence and production configuration to the application.

**Practice / apply.** Compare a raw HTTP handler with app.get('/items', handler).

#### Worked example

```js
import express from 'express';const app=express();app.get('/health',(_,res)=>res.json({ok:true}));app.listen(3000,'127.0.0.1');
```

**Expected result / takeaway:** A local GET /health returns {"ok":true}; Express handles HTTP dispatch, not your business rules.

#### 1. Framework architecture

A framework takes responsibility for HTTP parsing, routing, middleware dispatch and some error handling. Your application remains responsible for business rules, validation, authorization and consistency. Keep route adapters thin; services own application rules; repositories handle persistence. Do not create a repository abstraction solely to wrap one trivial function, but introduce one when storage choices or tests justify it.

```mermaid
flowchart LR
 C[Client] --> M[Middleware]
 M --> R[Router / controller]
 R --> S[Application service]
 S --> D[Repository]
 D --> DB[(Database)]
 R --> E[Error handler]
```

#### Deeper understanding

Express wraps Node HTTP in an ordered middleware stack; framework abstractions do not enforce business invariants.

#### Practice problem and solution

**Problem:** Which logic should remain independent of Express?

<details>
<summary>Show solution</summary>

Price calculation and inventory reservation; expose pure/service methods and test without sockets.

</details>

**My notes:**

### Lesson 235

**Startup Planet Intro**

**Explanation.** Design the Startup Planet API around clear resource collections, item IDs and filters.

**Practice / apply.** List endpoints and response contracts before writing handlers.

#### Worked example

```text
Startup resource: {id:1,name:"Acme",sector:"energy"}; GET /api/startups; GET /api/startups/1; GET /api/startups?sector=energy.
```

**Expected result / takeaway:** An explicit resource contract determines route structure and errors.

#### Deeper understanding

API resource models need stable IDs, documented filters and predictable ordering.

#### Practice problem and solution

**Problem:** Design a startup listing with a sector filter and limit.

<details>
<summary>Show solution</summary>

GET /startups?sector=energy&limit=20; return bounded items in stable ID order.

</details>

**My notes:**

### Lesson 236

**Setting Things Up**

**Explanation.** Initialize a separate practice project with Express, lock dependencies and add a start script.

**Practice / apply.** npm init -y; npm install express; configure ESM or CommonJS consistently.

#### Worked example

```bash
mkdir startup-api; cd startup-api; npm init -y; npm pkg set type=module; npm install express@5
```

**Expected result / takeaway:** The package has a locked dependency graph after npm install; commit package-lock.json in your lab.

#### Deeper understanding

Lock dependency resolution and document runtime version to avoid environment drift.

#### Practice problem and solution

**Problem:** What must accompany package.json?

<details>
<summary>Show solution</summary>

package-lock.json and a supported runtime version; npm ci in CI.

</details>

**My notes:**

### Lesson 237

**A Basic Server**

**Explanation.** Express apps register ordered middleware and routes, then listen on a port.

**Practice / apply.** const app=express(); app.get('/health',(_,res)=>res.json({ok:true})); app.listen(3000).

#### Worked example

```js
import express from 'express';const app=express();app.get('/',(_,res)=>res.send('Ready'));app.listen(3000,'127.0.0.1');
```

**Expected result / takeaway:** curl localhost:3000 prints Ready; other routes are unmatched.

#### Deeper understanding

An Express app is a callable request handler; listen creates an HTTP server.

#### Practice problem and solution

**Problem:** How test without a fixed port?

<details>
<summary>Show solution</summary>

Listen on port 0 and read server.address().port, or use a test HTTP adapter.

</details>

**My notes:**

### Lesson 238

**Aside: The Request/Response Cycle**

**Explanation.** A request passes through matching middleware in order until a handler responds or an error reaches error middleware.

**Practice / apply.** Trace an incoming GET through a logger, router and response.

#### Worked example

```js
app.use((req,res,next)=>{console.log(req.method,req.path);next();});app.get('/health',(_,res)=>res.json({ok:true}));
```

**Expected result / takeaway:** GET /health logs the request before the handler sends JSON; next continues the chain.

#### Deeper understanding

Middleware order matters; a response ends traversal unless explicitly continued.

#### Practice problem and solution

**Problem:** Why not call next after res.json?

<details>
<summary>Show solution</summary>

Later middleware might attempt another response; return from handler.

</details>

**My notes:**

### Lesson 239

**Aside: Sending a Response**

**Explanation.** res.status sets HTTP status, res.json serializes data, res.send sends a body. A handler should complete the response once.

**Practice / apply.** Return res.status(201).json({id:1}); test for double-send bugs.

#### Worked example

```js
app.post('/demo',(_,res)=>res.status(201).location('/demo/1').json({id:1}));
```

**Expected result / takeaway:** The response is 201 with Location and JSON; do not call send again afterward.

#### Deeper understanding

res.status sets status but does not send; res.json serializes and ends.

#### Practice problem and solution

**Problem:** What should a successful create return?

<details>
<summary>Show solution</summary>

201, public representation and Location header identifying new resource.

</details>

**My notes:**

### Lesson 240

**Serving Data**

**Explanation.** Serve data using a consistent schema, not implementation details. Keep storage access separate from HTTP.

**Practice / apply.** app.get('/startups',(_,res)=>res.json(startups)); test an empty array.

#### Worked example

```js
const startups=[{id:1,name:'Acme'}];app.get('/startups',(_,res)=>res.json({items:startups}));
```

**Expected result / takeaway:** GET returns an object containing the items array, even if it is empty.

#### Deeper understanding

Stable response envelopes allow metadata without breaking array consumers.

#### Practice problem and solution

**Problem:** How add next cursor to list response?

<details>
<summary>Show solution</summary>

{items:[...],nextCursor:null} with documented pagination semantics.

</details>

**My notes:**

### Lesson 241

**Aside: Query Parameters**

**Explanation.** Query parameters control filtering and pagination, not identity; they are untrusted strings or parsed structures.

**Practice / apply.** Inspect req.query for ?sector=ai and repeated parameters.

#### Worked example

```js
app.get('/search',(req,res)=>res.json({query:req.query}));
```

**Expected result / takeaway:** GET /search?q=solar yields q=solar; repeated q may be an array, so validate it.

#### Deeper understanding

Query parsers may return strings, arrays or objects.

#### Practice problem and solution

**Problem:** What should ?q=a&q=b do for a single-value q?

<details>
<summary>Show solution</summary>

Reject 400 or explicitly document multiple values; never cast blindly.

</details>

**My notes:**

### Lesson 242

**Filtering by Query Params**

**Explanation.** Validate query parameters and combine only supported filters. Prefer database predicates for large datasets.

**Practice / apply.** Filter by a validated sector; test invalid and absent values.

#### Worked example

```js
const items=[{sector:'energy'},{sector:'health'}];const sector='energy';console.log(items.filter(x=>x.sector===sector));
```

**Expected result / takeaway:** Only the energy record remains; apply filters only after validating recognized values.

#### Deeper understanding

Filtering can become CPU-intensive with growing datasets.

#### Practice problem and solution

**Problem:** How move sector filter to SQL safely?

<details>
<summary>Show solution</summary>

WHERE sector=$1 ORDER BY id LIMIT $2 with bound validated values.

</details>

**My notes:**

### Lesson 243

**Aside: Path Parameters**

**Explanation.** Path parameters capture route segments and identify a specific resource. Validate format and return 404 when missing.

**Practice / apply.** app.get('/startups/:id', ...); inspect req.params.id.

#### Worked example

```js
app.get('/startups/:id',(req,res)=>res.json({id:req.params.id}));
```

**Expected result / takeaway:** GET /startups/42 returns id as the string "42", not a number.

#### Deeper understanding

A route parameter is a captured path segment, not a validated entity.

#### Practice problem and solution

**Problem:** What distinguishes malformed from missing ID?

<details>
<summary>Show solution</summary>

Malformed 400; valid absent 404.

</details>

**My notes:**

### Lesson 244

**Add Path Parameters 1**

**Explanation.** Implement route matching with explicit parameter validation rather than coercion that accepts arbitrary values.

**Practice / apply.** Test /startups/1, /startups/nope and an absent ID.

#### Worked example

```js
const raw=req.params.id;if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))return res.sendStatus(400);const id=Number(raw);
```

**Expected result / takeaway:** Accept numeric IDs within safe integer range; reject abc and excessively large values.

#### Deeper understanding

Numeric conversion accepts surprising formats; use explicit lexical policy.

#### Practice problem and solution

**Problem:** Reject 1e3 as an ID.

<details>
<summary>Show solution</summary>

Require anchored decimal digits plus safe positive integer.

</details>

**My notes:**

### Lesson 245

**Path Params 2**

**Explanation.** Multiple path parameters represent nested resources; ensure parent-child ownership instead of looking up the child alone.

**Practice / apply.** Design /companies/:companyId/products/:productId and test mismatched parents.

#### Worked example

```js
app.get('/companies/:companyId/products/:productId',(req,res)=>{const p=products.find(x=>String(x.id)===req.params.productId&&String(x.companyId)===req.params.companyId);return p?res.json(p):res.sendStatus(404);});
```

**Expected result / takeaway:** A product must belong to the specified company; do not look up only the child ID.

#### Deeper understanding

Nested IDs express parent-child relationship but don't prove it.

#### Practice problem and solution

**Problem:** How test /companies/1/products/2 where product belongs to company 3?

<details>
<summary>Show solution</summary>

Return 404/403 per policy; lookup constrained by both IDs and authorization.

</details>

**My notes:**

### Lesson 246

**express.Router()**

**Explanation.** express.Router creates modular route groups and can share middleware. Mount paths combine with router-local paths.

**Practice / apply.** app.use('/api/startups',router); router.get('/',list).

#### Worked example

```js
const router=express.Router();router.get('/',(_,res)=>res.json([]));app.use('/api/startups',router);
```

**Expected result / takeaway:** GET /api/startups matches the router's local / path.

#### Deeper understanding

Router middleware is scoped to mounted paths.

#### Practice problem and solution

**Problem:** Mount /api/v1 and router.get('/items').

<details>
<summary>Show solution</summary>

Full route GET /api/v1/items.

</details>

**My notes:**

### Lesson 247

**Modularise The Code**

**Explanation.** Organize routers, controllers and data access around responsibilities. Avoid circular imports and unnecessary abstraction.

**Practice / apply.** Extract a router and pure filtering service; test filtering independently.

#### Worked example

```js
// startup.service.js
export const bySector=(items,sector)=>items.filter(x=>x.sector===sector);
// startup.router.js: import bySector and call it in the route.
```

**Expected result / takeaway:** A pure function is easy to test and avoids importing Express into domain code.

#### Deeper understanding

Keep controllers responsible for transport and services for application rules.

#### Practice problem and solution

**Problem:** What should service return if item is absent?

<details>
<summary>Show solution</summary>

Domain not-found outcome/error; controller translates to HTTP 404.

</details>

**My notes:**

### Lesson 248

**Route Not Found**

**Explanation.** Register a fallback after all routes. Unknown paths should return a consistent 404, not a successful empty body.

**Practice / apply.** app.use((req,res)=>res.status(404).json({error:'Not found'})).

#### Worked example

```js
app.use((req,res)=>res.status(404).json({error:'Not found'}));
```

**Expected result / takeaway:** Register after routers; otherwise the fallback intercepts valid routes.

#### Deeper understanding

Fallback 404 and error middleware are distinct.

#### Practice problem and solution

**Problem:** Where register error middleware?

<details>
<summary>Show solution</summary>

After normal routes and fallback; four parameters err,req,res,next.

</details>

**My notes:**

### Lesson 249

**CORS**

**Explanation.** Configure CORS for explicitly trusted origins; CORS does not replace authentication or CSRF defenses.

**Practice / apply.** Test allowed and denied origins with browser requests; inspect preflight headers.

#### Worked example

```js
import cors from 'cors';app.use(cors({origin:'http://localhost:5173'}));
```

**Expected result / takeaway:** Allowed browser origin can read permitted responses. CORS does not authenticate callers.

#### Deeper understanding

Credentialed CORS requires explicit origin policy, not wildcard.

#### Practice problem and solution

**Problem:** Does a denied origin prevent curl from sending a request?

<details>
<summary>Show solution</summary>

No; browser enforcement is not API authorization.

</details>

**My notes:**

### Lesson 250

**Wrapping Things Up**

**Explanation.** Review routing, status, query/path validation, modularity and errors.

**Practice / apply.** Create curl smoke tests for every endpoint and invalid input.

#### Worked example

```bash
curl -i http://127.0.0.1:3000/api/products; curl -i http://127.0.0.1:3000/api/products/999
```

**Expected result / takeaway:** For the integrated API below expect collection 200 and nonexistent ID 404; also test malformed filters.

#### 2. Express API: setup, routes, filters and errors

Create a separate lab directory and install the Express 5 major version.

```bash
mkdir express-api
cd express-api
npm init -y
npm pkg set type=module
npm install express@5 cors zod
npm pkg set 'scripts.start=node server.js' 'scripts.dev=node --watch server.js'
```

Use the following as server.js. This deliberately local, read-only inventory API demonstrates path/query parameters, schema validation, routing, static serving, a consistent error shape, and explicit CORS configuration when needed. An in-memory collection is sufficient for this particular lab.

```js
import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import { fileURLToPath } from 'node:url';

const app = express();
app.disable('x-powered-by');
const data = [
  { id: 1, name: 'Notebook', category: 'stationery', priceCents: 500 },
  { id: 2, name: 'Mug', category: 'home', priceCents: 1200 }
];
const filterSchema = z.object({
  category: z.string().min(1).max(50).optional(),
  q: z.string().max(100).optional(),
  limit: z.string().regex(/^\d+$/).transform(Number)
    .pipe(z.number().int().min(1).max(100)).optional()
}).strict();
const idSchema = z.string().regex(/^\d+$/).transform(Number)
  .pipe(z.number().int().positive().max(Number.MAX_SAFE_INTEGER));

function validate(schema, value) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const error = new Error('Invalid request');
    error.status = 400;
    throw error;
  }
  return parsed.data;
}
function listProducts({ category, q = '', limit = 20 }) {
  return data.filter(p => (!category || category === p.category) &&
    p.name.toLowerCase().includes(q.toLowerCase())).slice(0, limit);
}

if (process.env.FRONTEND_ORIGIN) {
  app.use(cors({ origin: process.env.FRONTEND_ORIGIN }));
}
app.use(express.json({ limit: '16kb' }));
app.use(express.static(fileURLToPath(new URL('./public/', import.meta.url))));
const router = express.Router();
router.get('/', (req, res) => {
  const filters = validate(filterSchema, req.query);
  res.json({ items: listProducts(filters) });
});
router.get('/:id', (req, res) => {
  const id = validate(idSchema, req.params.id);
  const item = data.find(p => p.id === id);
  if (!item) return res.status(404).json({ error: 'Not found' });
  return res.json(item);
});
app.get('/health', (_, res) => res.json({ ok: true }));
app.use('/api/products', router);
app.use((_, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500
    ? err.status : 500;
  if (status === 500) console.error(err);
  return res.status(status).json({ error: status === 500 ? 'Internal error' : 'Invalid request' });
});
app.listen(3000, '127.0.0.1');
```

Express 5 forwards rejected promises from async route handlers to error middleware. Keep the four-argument error middleware last. The middleware order is significant: a fallback registered before a router prevents the router from running. Never use CORS as an authorization check; non-browser clients are not constrained by browser CORS enforcement.

```bash
npm start
# In another terminal:
curl -i http://127.0.0.1:3000/api/products
curl -i 'http://127.0.0.1:3000/api/products?q=notebook&limit=1'
curl -i http://127.0.0.1:3000/api/products/999
curl -i 'http://127.0.0.1:3000/api/products?limit=0'
curl -i 'http://127.0.0.1:3000/api/products?q=a&q=b'
```

Expected: 200 for the first two, 404 for missing ID, 400 for zero limit or ambiguous repeated filter. Explicitly validate actual request data rather than trusting request types.

#### Deeper understanding

Contract tests should cover response shape, status and negative paths.

#### Practice problem and solution

**Problem:** Give a four-case route matrix.

<details>
<summary>Show solution</summary>

Valid list 200, malformed limit 400, absent ID 404, unsupported route 404 or method 405 per contract.

</details>

**My notes:**

## Express / Build a Fullstack Express App

### Lesson 251

**Intro**

**Explanation.** A full-stack Express app serves static files and API endpoints, backed by a database.

**Practice / apply.** Draw browser → Express → SQLite, separating static and dynamic requests.

#### Worked example

```text
Browser → GET /index.html and /app.js → fetch /api/products → Express → SQLite.
```

**Expected result / takeaway:** Static content and data retrieval share origin but serve different response types.

#### Deeper understanding

Same-origin frontend avoids unnecessary CORS configuration.

#### Practice problem and solution

**Problem:** Which part serves data and which serves assets?

<details>
<summary>Show solution</summary>

/api/* JSON handlers; dedicated public directory static middleware.

</details>

**My notes:**

### Lesson 252

**Aside: Middleware and express.static()**

**Explanation.** Middleware executes in registration order. express.static maps a directory to URLs and handles cache headers and MIME types.

**Practice / apply.** app.use(express.static(publicDir)); ensure secrets and source files are outside publicDir.

#### Worked example

```js
import path from 'node:path';app.use(express.static(path.resolve('public')));
```

**Expected result / takeaway:** Only the public directory is mapped to URLs. Do not point express.static at the repository root.

#### Deeper understanding

Static files must not expose server secrets.

#### Practice problem and solution

**Problem:** Why not express.static(process.cwd())?

<details>
<summary>Show solution</summary>

It may expose server code and config; mount only the public root.

</details>

**My notes:**

### Lesson 253

**Serve the Frontend Files**

**Explanation.** Serve HTML, CSS and JavaScript from a dedicated public directory.

**Practice / apply.** Open the app and check all resources in the Network tab.

#### Worked example

```html
<!doctype html><html lang="en"><title>Catalog</title><h1>Catalog</h1><script src="/app.js" defer></script></html>
```

**Expected result / takeaway:** Save as public/index.html; the browser requests / and then /app.js.

#### Deeper understanding

Browser asset resolution depends on path and MIME type.

#### Practice problem and solution

**Problem:** What happens with script src=/app.js?

<details>
<summary>Show solution</summary>

Browser fetches from origin root, independent of current page path.

</details>

**My notes:**

### Lesson 254

**Setting up the Routes**

**Explanation.** Define API routes before a catch-all fallback. Separate resource endpoints from frontend paths.

**Practice / apply.** Implement GET /api/products and GET /api/categories.

#### Worked example

```js
const router=express.Router();router.get('/products',listProducts);router.get('/categories',listCategories);app.use('/api',router);
```

**Expected result / takeaway:** Routes resolve to /api/products and /api/categories; define before the 404 fallback.

#### Deeper understanding

Use route namespaces to separate API and frontend fallbacks.

#### Practice problem and solution

**Problem:** Why shouldn't SPA fallback respond to /api/missing?

<details>
<summary>Show solution</summary>

It would return HTML 200 where API clients expect JSON 404.

</details>

**My notes:**

### Lesson 255

**Aside: Creating a DB Table**

**Explanation.** Create tables with primary keys, types and constraints that enforce invariants. SQLite uses dynamic typing unless STRICT tables are used.

**Practice / apply.** CREATE TABLE products(id INTEGER PRIMARY KEY,name TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0)).

#### Worked example

```sql
CREATE TABLE products(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE,category TEXT NOT NULL,price_cents INTEGER NOT NULL CHECK(price_cents>=0));
```

**Expected result / takeaway:** SQLite enforces uniqueness and nonnegative prices; invalid inserts are rejected.

#### Deeper understanding

SQLite constraints protect data despite application bugs.

#### Practice problem and solution

**Problem:** Enforce unique SKU and positive stock policy.

<details>
<summary>Show solution</summary>

UNIQUE(sku), NOT NULL and CHECK(stock>=0).

</details>

**My notes:**

### Lesson 256

**Setting up the Database**

**Explanation.** Initialize database connections and migrations before accepting traffic. Keep development database files out of version control when they contain data.

**Practice / apply.** Run a migration twice and confirm schema is stable.

#### Worked example

```js
import sqlite3 from 'sqlite3';const db=new sqlite3.Database('./course.db');db.run('PRAGMA foreign_keys=ON',err=>{if(err)console.error(err);});
```

**Expected result / takeaway:** Opens a local database; await initialization before listening in a real app.

#### Deeper understanding

Database initialization must finish before listening.

#### Practice problem and solution

**Problem:** How handle failed migration on startup?

<details>
<summary>Show solution</summary>

Fail startup visibly; do not accept traffic with unknown schema.

</details>

**My notes:**

### Lesson 257

**sqlite3 Methods Overview**

**Explanation.** sqlite3 callback methods differ: run for mutations, get for one row, all for multiple rows. Handle callback errors and avoid unbounded results.

**Practice / apply.** Compare db.get and db.all using the same parameterized SELECT.

#### Worked example

```js
db.get('SELECT name FROM products WHERE id=?',[1],(err,row)=>{if(err)throw err;console.log(row);});
db.all('SELECT name FROM products',[],(err,rows)=>{if(err)throw err;console.log(rows);});
```

**Expected result / takeaway:** get yields one row or undefined; all yields an array. run is used for writes.

#### Deeper understanding

sqlite3 callback methods differ in cardinality and metadata.

#### Practice problem and solution

**Problem:** Which method exposes affected row count?

<details>
<summary>Show solution</summary>

run with normal function callback; this.changes.

</details>

**My notes:**

### Lesson 258

**Aside: Adding Data to the Database**

**Explanation.** Use parameterized INSERT statements; seed data should be reproducible and separate from production data.

**Practice / apply.** db.run('INSERT INTO products(name,price) VALUES (?,?)',['Notebook',100]).

#### Worked example

```js
db.run('INSERT INTO products(name,category,price_cents) VALUES(?,?,?)',['Pen','stationery',150],function(err){if(err)throw err;console.log(this.lastID);});
```

**Expected result / takeaway:** Values are bound separately; callback this.lastID contains the inserted row ID.

#### Deeper understanding

Parameter binding keeps values separate from SQL.

#### Practice problem and solution

**Problem:** Insert a product named O'Neil safely.

<details>
<summary>Show solution</summary>

db.run('INSERT INTO products(name) VALUES (?)',["O'Neil"],callback); use actual schema fields.

</details>

**My notes:**

### Lesson 259

**seedTable.js**

**Explanation.** A seed script populates fixtures for local development; transactions avoid partially seeded datasets.

**Practice / apply.** Seed twice using a defined reset or conflict policy; check row counts.

#### Worked example

```sql
INSERT OR IGNORE INTO products(name,category,price_cents) VALUES('Notebook','stationery',500);
```

**Expected result / takeaway:** Running the seed twice does not duplicate the unique name. Use a transaction for multi-step fixture setup.

#### Deeper understanding

Seed operations need a deliberate duplicate policy and repeatability.

#### Practice problem and solution

**Problem:** Run seed twice without duplicate records.

<details>
<summary>Show solution</summary>

Use unique keys and INSERT OR IGNORE/upsert as appropriate; verify expected row count.

</details>

**My notes:**

### Lesson 260

**Aside: Getting our Data**

**Explanation.** Read data using explicit columns and bound values. Separate driver-specific result handling from HTTP.

**Practice / apply.** SELECT id,name,price FROM products ORDER BY id LIMIT 50.

#### Worked example

```js
db.all('SELECT id,name,price_cents FROM products ORDER BY id LIMIT ?',[20],(err,rows)=>{if(err)throw err;console.log(rows);});
```

**Expected result / takeaway:** Returns at most 20 rows in stable order; avoid unbounded reads.

#### Deeper understanding

Select explicit columns and bound limits.

#### Practice problem and solution

**Problem:** Why avoid unbounded db.all?

<details>
<summary>Show solution</summary>

It materializes all returned rows; paginate large collections.

</details>

**My notes:**

### Lesson 261

**Populate the Dropdown**

**Explanation.** Populate dropdown options from distinct categories, with an explicit default and empty/error states.

**Practice / apply.** Fetch categories, create options with textContent, and handle failed requests.

#### Worked example

```js
const select=document.querySelector('select');for(const name of ['home','stationery']){const option=document.createElement('option');option.value=name;option.textContent=name;select.append(option);}
```

**Expected result / takeaway:** Two safe dropdown options appear; textContent prevents interpreting names as HTML.

#### Deeper understanding

Dropdown values are data and should not be concatenated into HTML.

#### Practice problem and solution

**Problem:** Safely add category option.

<details>
<summary>Show solution</summary>

document.createElement('option'); assign value and textContent.

</details>

**My notes:**

### Lesson 262

**Getting All Products**

**Explanation.** Expose the product collection with a stable schema, deterministic order and sensible limits.

**Practice / apply.** Compare GET /api/products with a direct SQL query over fixtures.

#### Worked example

```js
app.get('/api/products',async(_,res)=>res.json({items:await all('SELECT id,name,price_cents FROM products ORDER BY id LIMIT 100')}));
```

**Expected result / takeaway:** Collection returns bounded JSON; errors reach Express 5 error middleware.

#### Deeper understanding

Collection endpoint should return an empty array, not 404, when no rows match.

#### Practice problem and solution

**Problem:** What response for empty catalog?

<details>
<summary>Show solution</summary>

200 {items:[]}.

</details>

**My notes:**

### Lesson 263

**Wire Up the Dropdown**

**Explanation.** A dropdown changes the active filter; URLSearchParams encodes the selected value.

**Practice / apply.** Fetch products on change; cancel or ignore stale responses when users change rapidly.

#### Worked example

```js
select.addEventListener('change',async()=>{const q=new URLSearchParams({category:select.value});const r=await fetch('/api/products?'+q);if(r.ok)console.log(await r.json());});
```

**Expected result / takeaway:** Selection changes the query; handle failures and cancel stale requests in the full app.

#### Deeper understanding

Rapid changes can cause responses to arrive out of order.

#### Practice problem and solution

**Problem:** How prevent stale search result overwriting newer one?

<details>
<summary>Show solution</summary>

Abort previous request and compare a generation ID before rendering.

</details>

**My notes:**

### Lesson 264

**Add Search Functionality**

**Explanation.** Search input should be bounded and parameterized; LIKE wildcards require explicit handling when literal matching is intended.

**Practice / apply.** Query WHERE name LIKE ? with a bound pattern; debounce input and handle empty queries.

#### Worked example

```sql
SELECT name FROM products WHERE instr(lower(name),lower(?))>0 ORDER BY id LIMIT 20;
```

**Expected result / takeaway:** Bind "pen" as the argument; names containing pen match literally, avoiding wildcard interpretation.

#### Deeper understanding

Search semantics should distinguish literal input from wildcard pattern.

#### Practice problem and solution

**Problem:** How search SQLite name for literal '%'?

<details>
<summary>Show solution</summary>

Use instr(name,?)>0 with bound '%' or explicitly escape LIKE wildcards.

</details>

**My notes:**

### Lesson 265

**Outro**

**Explanation.** Review static serving, database setup, routing and client filters.

**Practice / apply.** Build one additional filter and test injection-shaped input in a local fixture.

#### Worked example

```text
Catalog review: initialization → routes → parameterized DB queries → dropdown/search → stale response handling.
```

**Expected result / takeaway:** Use the integrated SQLite and frontend lab below; test empty category and no results.

#### 3. Full-stack app: SQLite, filters and frontend

For a disposable SQLite lab, install sqlite3 in the Express project. SQLite is embedded and useful for single-node local applications; a multi-replica deployment needs a deliberate storage architecture. Enable foreign keys on every SQLite connection where required. Callback-based drivers expose run for writes, get for one row and all for multiple rows.

```js
// db.js
import sqlite3 from 'sqlite3';
const db = new sqlite3.Database('./course.db');
export function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ id: this.lastID, changes: this.changes });
    });
  });
}
export function all(sql, params = []) {
  return new Promise((resolve, reject) =>
    db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows)));
}
export async function init() {
  await run('PRAGMA foreign_keys=ON');
  await run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    price_cents INTEGER NOT NULL CHECK(price_cents>=0)
  )`);
  await run('INSERT OR IGNORE INTO products(name,category,price_cents) VALUES (?,?,?)',
    ['Notebook','stationery',500]);
  await run('INSERT OR IGNORE INTO products(name,category,price_cents) VALUES (?,?,?)',
    ['Mug','home',1200]);
}
export async function findProducts({ category, q = '', limit = 20 }) {
  const clauses = ['instr(lower(name),lower(?))>0'];
  const values = [q || ''];
  // An empty query means no text filter.
  if (!q) { clauses.length = 0; values.length = 0; }
  if (category) { clauses.push('category=?'); values.push(category); }
  const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
  return all('SELECT id,name,category,price_cents FROM products' +
    where + ' ORDER BY id LIMIT ?', [...values, limit]);
}
```

Import init, all and findProducts, call await init() before listening, replace the collection handler with an async handler that awaits findProducts, and replace the item lookup with all('SELECT ... WHERE id=?',[id]) followed by rows[0]. Add GET /api/categories returning distinct categories from the database. Parameterization protects values; only trusted fixed strings form the SQL syntax. In larger systems, an indexed search strategy may be needed.

A simple frontend uses a dropdown and search field. Save public/index.html:

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Product catalog</title></head>
<body>
<label>Category <select id="category"><option value="">All</option></select></label>
<label>Search <input id="search" maxlength="100"></label>
<p id="status" role="status"></p>
<ul id="items"></ul>
<script type="module" src="/app.js"></script>
</body>
</html>
```

```js
// public/app.js
const category = document.querySelector('#category');
const search = document.querySelector('#search');
const items = document.querySelector('#items');
const status = document.querySelector('#status');
let controller;
async function refresh() {
  controller?.abort();
  const current = new AbortController();
  controller = current;
  const query = new URLSearchParams({ q: search.value });
  if (category.value) query.set('category', category.value);
  status.textContent = 'Loading';
  try {
    const res = await fetch('/api/products?' + query, { signal: current.signal });
    if (!res.ok) throw Error(String(res.status));
    const data = await res.json();
    if (controller !== current) return;
    items.replaceChildren(...data.items.map(item => {
      const li = document.createElement('li');
      li.textContent = item.name + ' — ' + (item.price_cents / 100).toFixed(2);
      return li;
    }));
    status.textContent = data.items.length ? '' : 'No products found';
  } catch (err) {
    if (err.name !== 'AbortError' && controller === current)
      status.textContent = 'Unable to load products';
  }
}
try {
  const r = await fetch('/api/categories');
  if (!r.ok) throw Error(String(r.status));
  const { categories } = await r.json();
  for (const name of categories) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    category.append(option);
  }
} catch { status.textContent = 'Unable to load categories'; }
let timer;
search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(refresh, 200); });
category.addEventListener('change', refresh);
refresh();
```

The frontend example expects the SQLite version (price_cents). Use a single response naming convention when adapting it to other backends. Render strings with textContent; do not assemble untrusted HTML. Cancel stale requests so older results cannot replace newer results.

#### Deeper understanding

Integrated tests include database fixtures and UI states.

#### Practice problem and solution

**Problem:** Test category with no products.

<details>
<summary>Show solution</summary>

API returns empty items; UI shows no results without error.

</details>

**My notes:**

## Express / Authentication

### Lesson 266

**Intro**

**Explanation.** Authentication establishes identity; authorization decides permitted actions. A session-backed shop must protect each user's data on the server.

**Practice / apply.** Sketch registration, login, cart access and logout.

#### Worked example

```text
Register → validate → hash → unique DB insert. Login → verify → rotate session. Cart → authenticate + authorize → write.
```

**Expected result / takeaway:** Identity and resource permissions must be enforced on the server.

#### Deeper understanding

Authentication identifies caller; authorization decides permitted resource actions.

#### Practice problem and solution

**Problem:** Why can't frontend hide admin button as sole protection?

<details>
<summary>Show solution</summary>

Direct HTTP requests bypass UI; enforce authorization at API.

</details>

**My notes:**

### Lesson 267

**Create a users table**

**Explanation.** A users table needs a stable primary key, unique login identifier and password hash, not plaintext.

**Practice / apply.** Create users with UNIQUE(email) and NOT NULL password_hash.

#### Worked example

```sql
CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,display_name TEXT NOT NULL);
```

**Expected result / takeaway:** No plaintext password column; uniqueness constraint resolves registration races.

#### Deeper understanding

Password hashes should never be public response fields.

#### Practice problem and solution

**Problem:** Design user public DTO.

<details>
<summary>Show solution</summary>

Return id, displayName and necessary public fields only.

</details>

**My notes:**

### Lesson 268

**The /register Route**

**Explanation.** Registration is a POST operation that validates inputs, hashes credentials and inserts under a uniqueness constraint.

**Practice / apply.** Specify 201, 400 and duplicate-account behavior; avoid leaking sensitive fields.

#### Worked example

```js
app.post('/register',async(req,res)=>{const user=registerSchema.parse(req.body);await createUser(user);res.status(201).json({ok:true});});
```

**Expected result / takeaway:** The route validates before persistence and returns no password or hash; map schema errors to 400.

#### Deeper understanding

Registration race must be resolved by DB uniqueness.

#### Practice problem and solution

**Problem:** Two simultaneous identical emails: outcome?

<details>
<summary>Show solution</summary>

At most one insert succeeds; map unique violation to controlled conflict.

</details>

**My notes:**

### Lesson 269

**Aside: Validation**

**Explanation.** Validate untrusted input against explicit schemas and limits. Client-side checks are for UX; server validation is authoritative.

**Practice / apply.** Reject malformed email, empty password and unexpected fields.

#### Worked example

```js
const schema=z.object({email:z.string().email(),password:z.string().min(12)}).strict();console.log(schema.safeParse({email:'bad',password:'short'}).success);
```

**Expected result / takeaway:** false; both invalid fields fail validation, unknown fields also fail.

#### Deeper understanding

Schema validation checks type, shape, allowed keys and bounds.

#### Practice problem and solution

**Problem:** Reject a password object.

<details>
<summary>Show solution</summary>

Require string schema before hashing; return 400 on invalid type.

</details>

**My notes:**

### Lesson 270

**Validate the User**

**Explanation.** Normalize identifiers consistently, enforce password length policy, and let DB uniqueness handle races.

**Practice / apply.** Test two simultaneous registrations with the same normalized email.

#### Worked example

```js
const email=rawEmail.trim().toLowerCase();if(Buffer.byteLength(password)>72)throw Error('Password too long for bcrypt');
```

**Expected result / takeaway:** Normalize email consistently and respect bcrypt's byte limit; uniqueness still belongs in the DB.

#### Deeper understanding

Email normalization must follow a documented identity policy.

#### Practice problem and solution

**Problem:** Why not rely only on pre-insert email lookup?

<details>
<summary>Show solution</summary>

Two requests can both see no row; unique constraint is authoritative.

</details>

**My notes:**

### Lesson 271

**Add user to DB**

**Explanation.** Insert the user using parameterized SQL, map duplicate errors safely and return a public DTO.

**Practice / apply.** Verify stored records contain a hash and response excludes it.

#### Worked example

```js
await run('INSERT INTO users(email,password_hash,display_name) VALUES(?,?,?)',[email,hash,name]);
```

**Expected result / takeaway:** Bound values and a unique index protect persistence; return a generic conflict response if appropriate.

#### Deeper understanding

Parameterized inserts avoid injection and maintain type binding.

#### Practice problem and solution

**Problem:** What should client see for unknown DB error?

<details>
<summary>Show solution</summary>

Generic 500; log diagnostic context without credentials.

</details>

**My notes:**

### Lesson 272

**Aside: Hash & bcrypt**

**Explanation.** Password hashing uses a slow one-way function with salt; bcrypt includes a salt and cost in its encoded hash.

**Practice / apply.** Compare hash and verify operations; remember bcrypt's 72-byte input limit and consider Argon2id.

#### Worked example

```text
password + random salt → slow password hash; verify candidate with hash library.
```

**Expected result / takeaway:** Hashes are not decrypted; cost slows guesses. Prefer Argon2id or appropriately configured bcrypt.

#### Deeper understanding

Password hashing is deliberately expensive, so resource budgets matter.

#### Practice problem and solution

**Problem:** Why hash instead of encrypt passwords?

<details>
<summary>Show solution</summary>

Verification needs no recovery of original secret; use slow salted password hashing.

</details>

**My notes:**

### Lesson 273

**bcryptjs Demo**

**Explanation.** bcryptjs exposes hash and compare; asynchronous APIs avoid blocking in one long synchronous call but still consume CPU.

**Practice / apply.** Hash a disposable password and compare correct/incorrect candidates.

#### Worked example

```js
import bcrypt from 'bcryptjs';const hash=await bcrypt.hash('local-test-password',12);console.log(await bcrypt.compare('local-test-password',hash),await bcrypt.compare('wrong',hash));
```

**Expected result / takeaway:** true false; each hash includes salt and cost. Never log real credentials or hashes.

#### Deeper understanding

Salt means same password normally yields different hashes.

#### Practice problem and solution

**Problem:** How verify password if hashes differ?

<details>
<summary>Show solution</summary>

Use bcrypt.compare or equivalent verification; never hash again and compare strings.

</details>

**My notes:**

### Lesson 274

**Hash the password**

**Explanation.** Hash passwords before persistence using a benchmarked cost. Never log plaintext credentials or return hashes.

**Practice / apply.** const hash=await bcrypt.hash(password,12); benchmark under representative load.

#### Worked example

```js
const hash=await bcrypt.hash(password,12);await createUser({email,passwordHash:hash});
```

**Expected result / takeaway:** Only the hash reaches storage; benchmark the work factor and throttle login/registration.

#### Deeper understanding

Async bcrypt still consumes CPU; excessive parallel auth requests can saturate service.

#### Practice problem and solution

**Problem:** What limits protect login?

<details>
<summary>Show solution</summary>

Per-account/IP/global quotas and bounded hash concurrency.

</details>

**My notes:**

### Lesson 275

**Aside: express-session**

**Explanation.** express-session stores session data server-side and sends a signed session ID cookie. Default MemoryStore is not suitable for production.

**Practice / apply.** Trace Set-Cookie on login and session lookup on a subsequent request.

#### Worked example

```text
Browser cookie connect.sid → signed opaque identifier → session store → {userId:7}.
```

**Expected result / takeaway:** The browser does not need the full user object; production requires a shared/durable store.

#### Deeper understanding

Session ID is a bearer credential; rotate after privilege change.

#### Practice problem and solution

**Problem:** What is session fixation defense?

<details>
<summary>Show solution</summary>

Regenerate ID after authentication and invalidate old session.

</details>

**My notes:**

### Lesson 276

**Add express-session**

**Explanation.** Configure a session secret, secure/httpOnly/sameSite cookies and an appropriate shared store. Regenerate session ID after login.

**Practice / apply.** Test session fixation prevention and logout across two app instances.

#### Worked example

```js
app.use(session({secret:process.env.SESSION_SECRET,resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production'}}));
```

**Expected result / takeaway:** Set a strong secret; use HTTPS, session rotation and a production store outside this local lab.

#### Deeper understanding

MemoryStore doesn't share state across replicas and is unsuitable for production.

#### Practice problem and solution

**Problem:** What store properties are needed?

<details>
<summary>Show solution</summary>

Shared access, TTL, revocation, bounded capacity and monitored failure behavior.

</details>

**My notes:**

### Lesson 277

**Environment Variables**

**Explanation.** Environment variables separate deployment config from code. Validate required configuration on startup and manage secrets outside Git.

**Practice / apply.** Read process.env.SESSION_SECRET and fail startup if missing; do not print it.

#### Worked example

```bash
# Local-only secret; do not commit or echo it
export SESSION_SECRET=$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")
```

**Expected result / takeaway:** The process inherits a random secret; validate required config at startup.

#### Deeper understanding

Secrets must not be committed or embedded in frontend bundles.

#### Practice problem and solution

**Problem:** Validate required SESSION_SECRET at startup.

<details>
<summary>Show solution</summary>

Reject missing/weak value and fail process; do not log value.

</details>

**My notes:**

### Lesson 278

**Display a User's Name**

**Explanation.** Expose a minimal authenticated user view; never trust a name or user ID supplied by the client for ownership.

**Practice / apply.** Return a public profile from session userId and render with textContent.

#### Worked example

```js
app.get('/me',requireUser,async(req,res)=>{const [user]=await all('SELECT id,display_name FROM users WHERE id=?',[req.session.userId]);return user?res.json(user):res.sendStatus(401);});
```

**Expected result / takeaway:** Identity comes from verified session state, and the response omits credential fields.

#### Deeper understanding

Derive user identity from session, never query parameter.

#### Practice problem and solution

**Problem:** Request /me?userId=other: whose data?

<details>
<summary>Show solution</summary>

Authenticated caller only; reject or ignore undocumented query key.

</details>

**My notes:**

### Lesson 279

**Login**

**Explanation.** Login locates the user, verifies password and establishes a new session. Use generic failure responses and throttling.

**Practice / apply.** Test valid credentials, wrong password and absent user; compare outward responses.

#### Worked example

```js
if(!user||!await bcrypt.compare(password,user.password_hash))return res.status(401).json({error:'Invalid credentials'});
await regenerate(req);req.session.userId=user.id;await save(req);res.json({ok:true});
```

**Expected result / takeaway:** Wrong/absent user gets the same outward error; rotate session ID after successful authentication and add abuse controls.

#### Deeper understanding

Generic login errors reduce account enumeration but timing can still leak.

#### Practice problem and solution

**Problem:** How reduce timing differences?

<details>
<summary>Show solution</summary>

Perform comparable dummy-hash verification for missing account; apply rate limits.

</details>

**My notes:**

### Lesson 280

**Add Logout Functionality**

**Explanation.** Logout destroys server-side session and clears the matching cookie. Cookie deletion alone may leave a valid session.

**Practice / apply.** Destroy the session, clear cookie with matching attributes, and verify protected routes reject it.

#### Worked example

```js
req.session.destroy(err=>{if(err)return next(err);res.clearCookie('connect.sid',{path:'/'});res.sendStatus(204);});
```

**Expected result / takeaway:** The server session is destroyed, and the matching cookie is removed; cookie deletion alone is insufficient.

#### Deeper understanding

Cookie removal is not equivalent to session revocation.

#### Practice problem and solution

**Problem:** How verify logout?

<details>
<summary>Show solution</summary>

Try old session ID against protected endpoint; must be rejected.

</details>

**My notes:**

### Lesson 281

**Adding Cart Functionality**

**Explanation.** Cart operations belong to the authenticated user. Use product IDs and quantities, calculate authoritative prices server-side.

**Practice / apply.** Model cart items with user_id, product_id and quantity.

#### Worked example

```sql
CREATE TABLE cart(user_id INTEGER REFERENCES users(id),product_id INTEGER REFERENCES products(id),quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100),PRIMARY KEY(user_id,product_id));
```

**Expected result / takeaway:** One row per user/product; quantities are bounded by a database constraint.

#### Deeper understanding

Cart ownership belongs in all read/write predicates.

#### Practice problem and solution

**Problem:** How avoid trusting client-supplied prices?

<details>
<summary>Show solution</summary>

Accept product ID and quantity; fetch authoritative price server-side.

</details>

**My notes:**

### Lesson 282

**Adding to cart_table**

**Explanation.** Use a unique user/product pair and atomic insert/update to avoid duplicate rows and lost quantity updates.

**Practice / apply.** Test two concurrent additions and ensure quantity is correct.

#### Worked example

```sql
INSERT INTO cart(user_id,product_id,quantity) VALUES(?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=cart.quantity+excluded.quantity WHERE cart.quantity+excluded.quantity<=100;
```

**Expected result / takeaway:** Atomic upsert avoids lost increments; zero changed rows means quantity limit was reached.

#### Deeper understanding

Atomic upsert avoids lost increments under concurrency.

#### Practice problem and solution

**Problem:** Two parallel increments of quantity 1 from initial 1: expected?

<details>
<summary>Show solution</summary>

3, provided both admitted within limit.

</details>

**My notes:**

### Lesson 283

**The Cart Count**

**Explanation.** Cart count may mean distinct products or total quantity; define the contract explicitly.

**Practice / apply.** Compare COUNT(*) and COALESCE(SUM(quantity),0) filtered by user_id.

#### Worked example

```sql
SELECT COUNT(*) AS distinct_items,COALESCE(SUM(quantity),0) AS total_quantity FROM cart WHERE user_id=?;
```

**Expected result / takeaway:** Two products with quantities 2 and 3 yield distinct_items=2, total_quantity=5.

#### Deeper understanding

Cart count can mean quantity or distinct lines.

#### Practice problem and solution

**Problem:** Items with quantities 2,3,4: what are counts?

<details>
<summary>Show solution</summary>

3 distinct, 9 total units.

</details>

**My notes:**

### Lesson 284

**Cart Page Challenge 1**

**Explanation.** Design the cart page to fetch the current user's items and render an empty state.

**Practice / apply.** Practice the query joining cart items to products, scoped by session userId.

#### Worked example

```sql
SELECT p.name,p.price_cents,c.quantity FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=?;
```

**Expected result / takeaway:** Return only the authenticated user's rows; an empty cart gives zero rows.

#### Deeper understanding

Join cart items and products scoped by authenticated user.

#### Practice problem and solution

**Problem:** What if referenced product becomes unavailable?

<details>
<summary>Show solution</summary>

Define explicit unavailable/removal policy and revalidate at checkout.

</details>

**My notes:**

### Lesson 285

**Cart Page Challenge 2**

**Explanation.** Implement quantity changes with validated positive integers, safe upper bounds and server-derived ownership.

**Practice / apply.** Test zero, negative and excessively large values.

#### Worked example

```js
const quantitySchema=z.number().int().min(1).max(100);console.log(quantitySchema.safeParse(0).success,quantitySchema.safeParse(3).success);
```

**Expected result / takeaway:** false true; validate quantities before an authorized update.

#### Deeper understanding

Quantity should be validated as integer and bounded.

#### Practice problem and solution

**Problem:** What about 1.5, -1 and 101 with max 100?

<details>
<summary>Show solution</summary>

All rejected.

</details>

**My notes:**

### Lesson 286

**Cart Page Challenge 3**

**Explanation.** Compute totals using integer minor currency units or decimal arithmetic. Handle deletion, unavailable products and refresh consistency.

**Practice / apply.** Test cart total after increment, removal and concurrent price change.

#### Worked example

```js
const items=[{price_cents:150,quantity:2},{price_cents:500,quantity:1}];console.log(items.reduce((s,x)=>s+x.price_cents*x.quantity,0));
```

**Expected result / takeaway:** 800 cents; calculate using trusted server prices and integer minor units.

#### Deeper understanding

Money arithmetic needs integer minor units or decimals; avoid client-authoritative totals.

#### Practice problem and solution

**Problem:** Price 199 cents, quantity 3: line total?

<details>
<summary>Show solution</summary>

597 cents.

</details>

**My notes:**

### Lesson 287

**Aside: Protected Routes**

**Explanation.** Protected routes require authenticated identity; resource-level checks enforce authorization. Middleware must stop processing on failure.

**Practice / apply.** Return 401 for no session and 403 or policy-consistent 404 for forbidden resources.

#### Worked example

```js
function requireUser(req,res,next){if(!req.session?.userId)return res.sendStatus(401);next();}
```

**Expected result / takeaway:** Unauthenticated callers stop before protected handlers; resource ownership remains a separate check.

#### Deeper understanding

Authentication middleware must stop execution on denial.

#### Practice problem and solution

**Problem:** Missing session response?

<details>
<summary>Show solution</summary>

401; do not call next.

</details>

**My notes:**

### Lesson 288

**Protecting Cart Routes**

**Explanation.** Apply authentication consistently to every cart read/write route. Never accept another user's ID as authority.

**Practice / apply.** Attempt cross-user cart reads and writes using two local test accounts.

#### Worked example

```js
router.delete('/cart/:id',requireUser,csrf,async(req,res)=>{if(!/^\d+$/.test(req.params.id))return res.sendStatus(400);await run('DELETE FROM cart WHERE user_id=? AND product_id=?',[req.session.userId,Number(req.params.id)]);res.sendStatus(204);});
```

**Expected result / takeaway:** The ownership predicate prevents deleting another user's cart item; CSRF protection guards cookie-authenticated writes.

#### 4. Authentication: users, sessions, ownership and cart

Authentication establishes identity. Authorization checks action and resource ownership. Session IDs are bearer credentials stored in cookies; server-side session data identifies the user. Rotate the session on login to prevent fixation. Use a durable/shared session store in production and explicit expiration. The default express-session MemoryStore is only suitable for this local lab.

Install express-session and bcryptjs. The following is a separate, local-only auth lab using the db.js helper above. In a real deployment use HTTPS, secure cookies, a shared session store, audited CSRF defenses, stronger password policy and per-client/global login limits (Module 10). Bcrypt truncates inputs beyond 72 bytes; enforce the limit before hashing.

```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL
);
CREATE TABLE cart (
  user_id INTEGER NOT NULL REFERENCES users(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100),
  PRIMARY KEY(user_id,product_id)
);
```

```js
// auth-router.js
import express from 'express';
import session from 'express-session';
import bcrypt from 'bcryptjs';
import { timingSafeEqual, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { run, all } from './db.js';

export function configureAuth(app) {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)
    throw Error('Set a strong SESSION_SECRET');
  app.use(session({
    secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax', maxAge: 30 * 60 * 1000 }
  }));
  const router = express.Router();
  const credentials = z.object({
    email: z.string().trim().email().max(254).transform(s => s.toLowerCase()),
    password: z.string().min(12).refine(s => Buffer.byteLength(s) <= 72)
  }).strict();
  const register = credentials.extend({ displayName: z.string().trim().min(1).max(80) });
  const csrf = (req, res, next) => {
    const supplied = req.get('x-csrf-token');
    const expected = req.session.csrf;
    if (!supplied || !expected) return res.sendStatus(403);
    const a = Buffer.from(supplied), b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return res.sendStatus(403);
    next();
  };
  const requireUser = (req, res, next) => {
    if (!req.session.userId) return res.sendStatus(401);
    next();
  };
  const regenerate = req => new Promise((ok, fail) =>
    req.session.regenerate(err => err ? fail(err) : ok()));
  const save = req => new Promise((ok, fail) =>
    req.session.save(err => err ? fail(err) : ok()));

  router.get('/csrf', async (req, res) => {
    req.session.csrf ??= randomBytes(32).toString('hex');
    await save(req);
    res.set('Cache-Control', 'no-store').json({ token: req.session.csrf });
  });

  router.post('/register', csrf, async (req, res) => {
    const result = register.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: 'Invalid input' });
    const { email, password, displayName } = result.data;
    const hash = await bcrypt.hash(password, 12);
    try {
      await run('INSERT INTO users(email,password_hash,display_name) VALUES (?,?,?)',
        [email, hash, displayName]);
    } catch (err) {
      if (err.code === 'SQLITE_CONSTRAINT') return res.status(409).json({ error: 'Cannot register' });
      throw err;
    }
    res.status(201).json({ ok: true });
  });

  router.post('/login', csrf, async (req, res) => {
    const result = credentials.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: 'Invalid input' });
    const { email, password } = result.data;
    const [user] = await all('SELECT id,password_hash FROM users WHERE email=?', [email]);
    if (!user || !await bcrypt.compare(password, user.password_hash))
      return res.status(401).json({ error: 'Invalid credentials' });
    await regenerate(req);
    req.session.userId = user.id;
    req.session.csrf = randomBytes(32).toString('hex');
    await save(req);
    res.json({ csrf: req.session.csrf });
  });

  router.get('/me', requireUser, async (req, res) => {
    const [user] = await all('SELECT id,display_name FROM users WHERE id=?', [req.session.userId]);
    if (!user) return res.sendStatus(401);
    res.set('Cache-Control', 'no-store').json(user);
  });

  router.post('/logout', requireUser, csrf, async (req, res) => {
    await new Promise((ok, fail) => req.session.destroy(err => err ? fail(err) : ok()));
    res.clearCookie('connect.sid', { path: '/', httpOnly: true,
      secure: process.env.NODE_ENV === 'production', sameSite: 'lax' });
    res.sendStatus(204);
  });

  router.get('/cart', requireUser, async (req, res) => {
    const items = await all(`SELECT p.id,p.name,p.price_cents,c.quantity
      FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=?`,
      [req.session.userId]);
    const totalCents = items.reduce((sum, p) => sum+p.price_cents*p.quantity, 0);
    res.set('Cache-Control', 'no-store').json({ items, totalCents });
  });
  router.post('/cart', requireUser, csrf, async (req, res) => {
    const result = z.object({ productId: z.number().int().positive(),
      quantity: z.number().int().min(1).max(100) }).strict().safeParse(req.body);
    if (!result.success) return res.sendStatus(400);
    const { productId, quantity } = result.data;
    const [product] = await all('SELECT id FROM products WHERE id=?',[productId]);
    if (!product) return res.sendStatus(404);
    const write = await run(`INSERT INTO cart(user_id,product_id,quantity) VALUES (?,?,?)
      ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=cart.quantity+excluded.quantity
      WHERE cart.quantity+excluded.quantity<=100`,
      [req.session.userId, productId, quantity]);
    if (!write.changes) return res.status(409).json({ error: 'Quantity limit reached' });
    res.sendStatus(204);
  });
  router.delete('/cart/:id', requireUser, csrf, async (req, res) => {
    if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id)))
      return res.sendStatus(400);
    await run('DELETE FROM cart WHERE user_id=? AND product_id=?',
      [req.session.userId, Number(req.params.id)]);
    res.sendStatus(204);
  });
  app.use('/api', router);
}
```

Create users/cart tables before calling configureAuth and install the router after JSON parsing but before fallback/error middleware. Set SESSION_SECRET locally using a randomly generated value; avoid committing secrets. Fetch /api/csrf with a cookie jar or same-origin browser; include that token on mutating requests; login returns a fresh token after session rotation. The example deliberately uses MemoryStore and does not implement account recovery, email verification or timing-equalized unknown-user login; add those and abuse controls before any public use. Test two accounts and verify one account cannot read or modify the other's cart. The SQL predicate uses session.userId, never a client-provided user ID. Prices are calculated on the server.

#### Deeper understanding

Object-level policy applies even when request contains valid resource ID.

#### Practice problem and solution

**Problem:** Test deletion with two accounts.

<details>
<summary>Show solution</summary>

Account B cannot delete A's cart row; scope DELETE by session user ID.

</details>

**My notes:**

### Lesson 289

**Solo Project: Dungeon Dice Duel**

**Explanation.** Build the Dungeon Dice Duel independently: define game rules, validation, identity and persistence contracts before code.

**Practice / apply.** Test deterministic game logic, invalid moves and unauthorized access; document assumptions.

#### Worked example

```js
const game={ownerId:'u1',round:4,score:12,status:'active'};console.log(rollGame(game,'u1',()=>6));
```

**Expected result / takeaway:** Round 5, score 18, status complete; see full original exercise below and test wrong owner and completed game.

#### 7. Independent project: Dungeon Dice Duel

Build a local game service with an authenticated owner, a game ID, status, player score, round count and a random dice roll. Define this original exercise: a game starts with score 0; the player can roll a six-sided die at most five times, then the game is complete. Only the owner may read or roll a game. Use crypto.randomInt(1,7) for server-side roll; inject a deterministic roll function in tests. Persist round and score atomically, with an idempotency key for repeat requests if needed. A minimal domain implementation:

```js
import { randomInt } from 'node:crypto';
export function rollGame(game, userId, roll = () => randomInt(1, 7)) {
  if (game.ownerId !== userId) throw Error('Forbidden');
  if (game.round >= 5) throw Error('Game finished');
  const value = roll();
  if (!Number.isInteger(value) || value < 1 || value > 6) throw Error('Invalid roll');
  const round = game.round + 1;
  return { ...game, round, score: game.score + value,
    status: round === 5 ? 'complete' : 'active' };
}
```

Test wrong owner, invalid roll, final round, repeat after completion, and persistence under concurrent requests. This is a complete domain example for an independently specified exercise, not a reconstruction of Scrimba's private project specification.

**Mastery check:** Build the same product route in raw Node, Express and Nest. Explain what each abstracts, what remains your responsibility, where authorization is enforced, and how you verify failures. Choose the simplest framework that supports your team's constraints.

References: [Express guide](https://expressjs.com/en/guide/routing.html), [Nest documentation](https://docs.nestjs.com/), [express-session](https://github.com/expressjs/session), [SQLite](https://www.sqlite.org/docs.html).

#### Deeper understanding

Game transitions should enforce round limit and ownership atomically.

#### Practice problem and solution

**Problem:** Two simultaneous rolls at round 4: expected?

<details>
<summary>Show solution</summary>

Only one advances to round 5; use version/conditional update in DB.

</details>

**My notes:**

### Lesson 290

**Outro**

**Explanation.** Review registration, credential verification, sessions and ownership.

**Practice / apply.** Explain why a protected frontend button is not an authorization boundary.

#### Worked example

```text
Authentication review: validate credentials, hash password, rotate session, protect routes, check ownership, enforce CSRF and rate limits.
```

**Expected result / takeaway:** Test two accounts and logout; a hidden frontend button never grants or denies API access.

#### Deeper understanding

Session and cart tests need negative authorization and CSRF coverage.

#### Practice problem and solution

**Problem:** Name three critical failures to test.

<details>
<summary>Show solution</summary>

Cross-user access, stale session after logout, missing/invalid CSRF token.

</details>

**My notes:**

## Express / TypeScript & Express

### Lesson 291

**Intro to Express & TypeScript**

**Explanation.** TypeScript adds compile-time contracts to Express handlers and domain services; request data still needs runtime validation.

**Practice / apply.** Identify boundaries where unknown input becomes a typed domain object.

#### Worked example

```ts
type Product={id:number;name:string};const p:Product={id:1,name:'Pen'};
```

**Expected result / takeaway:** TypeScript protects internal shape; external JSON remains unknown until validated.

#### Deeper understanding

Static request types are not validation.

#### Practice problem and solution

**Problem:** What is req.body before validation?

<details>
<summary>Show solution</summary>

Treat as unknown; parse using schema before service call.

</details>

**My notes:**

### Lesson 292

**Setting up a Express and TypeScript Environment**

**Explanation.** Choose a consistent TS/Node module system and install Express types where required.

**Practice / apply.** npm install express; npm install -D typescript @types/node @types/express; check dependency compatibility.

#### Worked example

```bash
npm install express@5; npm install -D typescript @types/node @types/express; npx tsc --init
```

**Expected result / takeaway:** Install matching runtime and declaration packages; set strict compiler settings.

#### Deeper understanding

Match runtime Express and type package major versions.

#### Practice problem and solution

**Problem:** What checks detect mismatch?

<details>
<summary>Show solution</summary>

npm ls express @types/express and npx tsc --noEmit.

</details>

**My notes:**

### Lesson 293

**Set up your environment**

**Explanation.** Set strict compiler settings and a reproducible build command.

**Practice / apply.** npx tsc --init; align module and moduleResolution with runtime imports.

#### Worked example

```bash
node --version; npm --version; npx tsc --version
```

**Expected result / takeaway:** Record compatible toolchain versions in the lab; use a lockfile.

#### Deeper understanding

A reproducible environment records runtime and package manager constraints.

#### Practice problem and solution

**Problem:** How ensure fresh install uses exact graph?

<details>
<summary>Show solution</summary>

Commit lockfile, npm ci and compatible Node version.

</details>

**My notes:**

### Lesson 294

**Setting up an Express & TypeScript project**

**Explanation.** Keep source and compiled output separate; model route and service contracts explicitly.

**Practice / apply.** Create src/server.ts and configure outDir for compiled JS.

#### Worked example

```json
{"compilerOptions":{"target":"ES2022","module":"NodeNext","moduleResolution":"NodeNext","strict":true,"outDir":"dist","rootDir":"src"},"include":["src"]}
```

**Expected result / takeaway:** Type-check source in src and emit JavaScript into dist; set package type to module for ESM.

#### Deeper understanding

Separate source and emitted JS; choose NodeNext module configuration consistently.

#### Practice problem and solution

**Problem:** Why include .js in ESM relative TS imports?

<details>
<summary>Show solution</summary>

Emitted runtime imports refer to JavaScript files; NodeNext resolves source during compile.

</details>

**My notes:**

### Lesson 295

**Running an Express & TypeScript project**

**Explanation.** Run TS through a compatible development runner or compile then execute JS.

**Practice / apply.** npx tsc --noEmit and npm run build; verify production start uses built output.

#### Worked example

```bash
npx tsc --noEmit; npx tsc; node dist/server.js
```

**Expected result / takeaway:** Typecheck first, build second, run compiled output third.

#### Deeper understanding

Transpile-only development may skip type checking.

#### Practice problem and solution

**Problem:** Which command must CI run?

<details>
<summary>Show solution</summary>

tsc --noEmit (plus build/test).

</details>

**My notes:**

### Lesson 296

**Typing Express data**

**Explanation.** Type data structures near their domain source; avoid any and broad casts.

**Practice / apply.** Define Startup with id, name and sector; create a typed fixture.

#### Worked example

```ts
type Startup={id:number;name:string;sector:string};const startups:Startup[]=[{id:1,name:'Acme',sector:'energy'}];
```

**Expected result / takeaway:** All fixture objects must conform to the domain shape.

#### Deeper understanding

Domain data types should be close to schema/model.

#### Practice problem and solution

**Problem:** How type sector with fixed choices?

<details>
<summary>Show solution</summary>

Literal union or schema-derived enum; validate externally supplied values.

</details>

**My notes:**

### Lesson 297

**Restarting the Express server**

**Explanation.** Use a development watcher to restart on code changes; run type checking separately if transpilation skips it.

**Practice / apply.** Edit a route and verify both restart and tsc --noEmit.

#### Worked example

```bash
npm install -D tsx; npx tsx watch src/server.ts
```

**Expected result / takeaway:** Edits restart the development server; run tsc --noEmit separately because transpilation may skip checking.

#### Deeper understanding

Watch mode is a development convenience, not a production restart policy.

#### Practice problem and solution

**Problem:** How run deployed TypeScript app?

<details>
<summary>Show solution</summary>

Compile to dist and run node dist/server.js under platform supervisor.

</details>

**My notes:**

### Lesson 298

**Typing the real data**

**Explanation.** Derive types from stable schemas rather than assuming arbitrary JSON conforms.

**Practice / apply.** Model optional fields and validate a fixture with a missing property.

#### Worked example

```ts
const schema=z.object({id:z.number().int(),name:z.string(),sector:z.string()});type Startup=z.infer<typeof schema>;const result=schema.safeParse(raw);
```

**Expected result / takeaway:** Only result.success=true produces validated Startup data; avoid unchecked assertions.

#### Deeper understanding

External fixture/API shape may drift; runtime check detects mismatches.

#### Practice problem and solution

**Problem:** What if missing name in external JSON?

<details>
<summary>Show solution</summary>

Schema rejects or documented optional/default policy; do not assert it away.

</details>

**My notes:**

### Lesson 299

**Request and Response types**

**Explanation.** Express Request and Response generics describe params, body, query and response types. They do not enforce runtime values.

**Practice / apply.** Annotate a handler's response type and test a malformed request independently.

#### Worked example

```ts
import type {Request,Response} from 'express';function handler(_req:Request,res:Response<{ok:boolean}>){return res.json({ok:true});}
```

**Expected result / takeaway:** Response generic catches incompatible response shapes during compilation.

#### Deeper understanding

Request and Response generics are compile-time contracts.

#### Practice problem and solution

**Problem:** Does Response<Product> remove extra fields?

<details>
<summary>Show solution</summary>

No; explicitly serialize allowed DTO fields.

</details>

**My notes:**

### Lesson 300

**cors and TypeScript**

**Explanation.** CORS middleware types must match installed Express dependencies; configure policy rather than weakening TypeScript.

**Practice / apply.** Install matching @types/cors if needed and type-check app.use(cors(options)).

#### Worked example

```bash
npm install cors; npm install -D @types/cors
```

**Expected result / takeaway:** Typed import cors from 'cors' works with matching declarations and module configuration.

#### Deeper understanding

CORS configuration is a security policy, not a typing problem.

#### Practice problem and solution

**Problem:** Which origin is allowed in a local two-origin lab?

<details>
<summary>Show solution</summary>

Explicit frontend origin e.g. http://localhost:5173; avoid broad wildcard with credentials.

</details>

**My notes:**

### Lesson 301

**Typing the 404 catch-all**

**Explanation.** A catch-all route returns a typed error object and correct 404 status. Route-pattern syntax differs between Express versions.

**Practice / apply.** Use app.use for fallback without a wildcard pattern.

#### Worked example

```ts
app.use((_,res:Response<{error:string}>)=>res.status(404).json({error:'Not found'}));
```

**Expected result / takeaway:** Use app.use as the final fallback; avoids version-sensitive wildcard route syntax.

#### Deeper understanding

Use fallback middleware instead of version-specific wildcard route strings.

#### Practice problem and solution

**Problem:** What is a typed 404 body?

<details>
<summary>Show solution</summary>

Response<{error:string}> with res.status(404).json({error:'Not found'}).

</details>

**My notes:**

### Lesson 302

**Automating the server restart**

**Explanation.** Automate restarts with a watch runner and keep type checking in scripts/CI.

**Practice / apply.** Add dev, typecheck, build and start scripts; run each.

#### Worked example

```json
{"scripts":{"dev":"tsx watch src/server.ts","typecheck":"tsc --noEmit","build":"tsc","start":"node dist/server.js"}}
```

**Expected result / takeaway:** Four separate scripts distinguish watch mode, validation, build and runtime.

#### Deeper understanding

Separate development/watch, typecheck, build and start scripts.

#### Practice problem and solution

**Problem:** Why not run watcher in production?

<details>
<summary>Show solution</summary>

Unnecessary overhead and unpredictable restarts; deploy immutable output.

</details>

**My notes:**

### Lesson 303

**A more specific Response**

**Explanation.** Specify Response<T> for the public contract, including error alternatives as needed.

**Practice / apply.** type ApiResult={data:Startup[]}|{error:string}; annotate the handler.

#### Worked example

```ts
type Result={items:Startup[]}|{error:string};function list(_req:Request,res:Response<Result>){return res.json({items:startups});}
```

**Expected result / takeaway:** The response contract permits either data or documented error shape.

#### Deeper understanding

Response union models success and error envelopes.

#### Practice problem and solution

**Problem:** How represent item missing?

<details>
<summary>Show solution</summary>

type Result = Product | {error:string}; send correct status independently.

</details>

**My notes:**

### Lesson 304

**A more specific Request**

**Explanation.** Specify Request generics for route parameters and query shape, then narrow or validate actual inputs.

**Practice / apply.** type Params={id:string}; use Request<Params> with runtime checks.

#### Worked example

```ts
type Params={id:string};function get(req:Request<Params>,res:Response){return res.json({id:req.params.id});}
```

**Expected result / takeaway:** Path parameters are typed as strings; validate format and range before numeric conversion.

#### Deeper understanding

Request generics describe route params, body, query and locals.

#### Practice problem and solution

**Problem:** What is numeric ID in req.params at runtime?

<details>
<summary>Show solution</summary>

String; validate and convert.

</details>

**My notes:**

### Lesson 305

**Non-existent IDs**

**Explanation.** A valid-looking ID may not exist. Distinguish malformed format from missing resource and avoid unsafe non-null assertions.

**Practice / apply.** Test unknown valid IDs and return 404.

#### Worked example

```ts
const item=startups.find(p=>p.id===id);return item?res.json(item):res.status(404).json({error:'Not found'});
```

**Expected result / takeaway:** A syntactically valid absent ID still returns 404; never use a non-null assertion to hide it.

#### Deeper understanding

A missing record is domain absence, not an unexpected crash.

#### Practice problem and solution

**Problem:** What should find return?

<details>
<summary>Show solution</summary>

Product | undefined or explicit not-found result; map to 404.

</details>

**My notes:**

### Lesson 306

**String query params**

**Explanation.** Query values can be strings, arrays or nested objects depending on parser configuration. Reject unexpected forms.

**Practice / apply.** Test ?q=a&q=b and define a single-value policy.

#### Worked example

```ts
const q=req.query.q;if(q!==undefined&&typeof q!=='string')return res.sendStatus(400);
```

**Expected result / takeaway:** A repeated or nested query value is rejected rather than being cast to string.

#### Deeper understanding

String queries can be arrays/nested objects.

#### Practice problem and solution

**Problem:** What should repeated scalar query do?

<details>
<summary>Show solution</summary>

Reject or define multi-value behavior in schema.

</details>

**My notes:**

### Lesson 307

**An even more specific Request**

**Explanation.** Use precise request types to document expected query parameters after validation.

**Practice / apply.** Define a search schema and pass parsed data to a typed service.

#### Worked example

```ts
const filter=z.object({q:z.string().max(100).optional()}).strict();const parsed=filter.safeParse(req.query);
```

**Expected result / takeaway:** The schema validates actual query shape and rejects unexpected keys.

#### Deeper understanding

Parsed query type belongs to service boundary.

#### Practice problem and solution

**Problem:** How avoid casting req.query as typed?

<details>
<summary>Show solution</summary>

safeParse schema and use result.data only on success.

</details>

**My notes:**

### Lesson 308

**Boolean query params**

**Explanation.** Parse booleans explicitly; Boolean('false') is true.

**Practice / apply.** Accept only 'true' or 'false'; test missing, false and invalid values.

#### Worked example

```ts
const bool=z.enum(['true','false']).transform(s=>s==='true');console.log(bool.parse('false'));
```

**Expected result / takeaway:** false; Boolean('false') would instead be true.

#### Deeper understanding

Boolean text is not equivalent to JS truthiness.

#### Practice problem and solution

**Problem:** Boolean('false') yields what?

<details>
<summary>Show solution</summary>

true; explicitly map 'true' and 'false'.

</details>

**My notes:**

### Lesson 309

**Number query params**

**Explanation.** Parse numbers using a strict numeric policy, finite checks and bounds; avoid permissive parseInt on '10abc'.

**Practice / apply.** Validate page as a positive safe integer and limit within 1–100.

#### Worked example

```ts
const limit=z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(100));console.log(limit.parse('10'));
```

**Expected result / takeaway:** 10 as a number; '10abc', zero and >100 are invalid.

#### Deeper understanding

Numeric query conversion must reject NaN, Infinity and out-of-range values.

#### Practice problem and solution

**Problem:** Validate limit=10abc.

<details>
<summary>Show solution</summary>

Anchored digits then integer/range check; reject 400.

</details>

**My notes:**

### Lesson 310

**Separating concerns with Router**

**Explanation.** Use routers to group related endpoints and common middleware.

**Practice / apply.** Mount a typed startup router at /api/startups and test full paths.

#### Worked example

```ts
const router=express.Router();router.get('/',list);app.use('/api/startups',router);
```

**Expected result / takeaway:** Router isolates related paths and mounts them under a shared prefix.

#### Deeper understanding

Router mount paths establish namespaces, not ownership.

#### Practice problem and solution

**Problem:** How protect all cart routes?

<details>
<summary>Show solution</summary>

Mount auth middleware on router plus resource-level checks inside handlers.

</details>

**My notes:**

### Lesson 311

**Separating concerns with controllers**

**Explanation.** Controllers translate HTTP to domain calls; services own business rules and persistence interfaces.

**Practice / apply.** Extract listStartups(filters) and unit-test it without Express.

#### Worked example

```ts
function listBySector(data:Startup[],sector?:string){return sector?data.filter(p=>p.sector===sector):data;}
```

**Expected result / takeaway:** Service function can be unit-tested; controller owns HTTP conversion.

#### Deeper understanding

Controller tests can mock services; service tests don't need HTTP.

#### Practice problem and solution

**Problem:** Where should inventory rule live?

<details>
<summary>Show solution</summary>

Service/domain layer with durable constraint in storage; controller translates result.

</details>

**My notes:**

### Lesson 312

**Adding and typing middleware**

**Explanation.** Middleware receives req, res and next; async failure behavior depends on Express version. Extend request types safely or use res.locals.

**Practice / apply.** Type an authentication context and test that errors reach central handling.

#### Worked example

```ts
import type {Request,Response,NextFunction} from 'express';function requestId(_req:Request,res:Response,next:NextFunction){res.locals.requestId=crypto.randomUUID();next();}
```

**Expected result / takeaway:** Middleware makes context available to handlers; next must be called exactly once.

#### Deeper understanding

Middleware must call next once or complete response.

#### Practice problem and solution

**Problem:** What if async middleware rejects in Express 5?

<details>
<summary>Show solution</summary>

Rejection reaches error middleware; still ensure cleanup and safe response.

</details>

**My notes:**

### Lesson 313

**Your own middleware**

**Explanation.** Write custom middleware for correlation IDs, validation or authorization. Ensure it responds or calls next exactly once.

**Practice / apply.** Validate a header and pass a request ID to downstream logging.

#### Worked example

```ts
function requireJson(req:Request,res:Response,next:NextFunction){if(!req.is('application/json'))return res.sendStatus(415);next();}
```

**Expected result / takeaway:** Requests with an unsupported body type stop before handler execution.

#### Deeper understanding

Correlation IDs should be generated or validated at trust boundary.

#### Practice problem and solution

**Problem:** Why not blindly trust incoming request ID?

<details>
<summary>Show solution</summary>

May be huge/malicious or collide; cap/validate or generate server-side.

</details>

**My notes:**

### Lesson 314

**Congratulations!**

**Explanation.** Review strict types, runtime validation, routers, controllers and middleware.

**Practice / apply.** Compile with no errors and exercise success and error cases.

#### Worked example

```bash
npm run typecheck; npm run build; npm start
```

**Expected result / takeaway:** The typed integrated app below should compile and serve valid responses; exercise invalid query and not-found cases.

#### 5. TypeScript with Express

Use TypeScript for internal contracts and Zod for external validation. Follow Module 8's strict tsconfig, install express@5, zod and compatible @types/express/@types/node. In a fresh src/server.ts:

```ts
import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
type Product = { id: number; name: string; available: boolean };
type ApiError = { error: string };
const products: Product[] = [{ id: 1, name: 'Pen', available: true }];
const app = express();
const query = z.object({
  available: z.enum(['true','false']).transform(s => s === 'true').optional(),
  limit: z.string().regex(/^\d+$/).transform(Number)
    .pipe(z.number().int().min(1).max(100)).optional()
}).strict();
function list(req: Request, res: Response<{ items: Product[] } | ApiError>) {
  const parsed = query.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid query' });
  const { available, limit = 20 } = parsed.data;
  return res.json({ items: products.filter(p => available === undefined ||
    p.available === available).slice(0, limit) });
}
const router = express.Router();
router.get('/', list);
router.get('/:id', (req: Request<{id:string}>, res: Response<Product | ApiError>) => {
  if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id)))
    return res.status(400).json({ error: 'Invalid ID' });
  const item = products.find(p => p.id === Number(req.params.id));
  return item ? res.json(item) : res.status(404).json({ error: 'Not found' });
});
app.use('/api/products', router);
app.use((_, res: Response<ApiError>) => res.status(404).json({ error: 'Not found' }));
app.use((err: unknown, _req: Request, res: Response<ApiError>, next: NextFunction) => {
  if (res.headersSent) return next(err);
  console.error(err);
  res.status(500).json({ error: 'Internal error' });
});
app.listen(3000, '127.0.0.1');
```

Compile and run using the same workflow as Module 8. Test false, missing boolean, invalid boolean and repeated query fields. Avoid Boolean('false'); it evaluates true. A Request generic describes expected shape but does not enforce input at runtime.

#### Deeper understanding

Typed routes require both compiler and integration tests.

#### Practice problem and solution

**Problem:** Which malformed query cases test?

<details>
<summary>Show solution</summary>

Repeated q, invalid boolean, zero/oversized limit, unknown field.

</details>

**My notes:**

## Nest

### Lesson 315

**Why NestJS?**

**Explanation.** NestJS provides modules, controllers, providers and dependency injection over supported HTTP adapters. It trades boilerplate for consistent structure.

**Practice / apply.** Compare Nest's module boundaries with a modular Express app.

#### Worked example

```text
Nest request → module-registered controller → provider/service → data layer.
```

**Expected result / takeaway:** Dependency injection and conventions structure applications; they do not enforce domain rules automatically.

#### Deeper understanding

Nest trades framework conventions for consistency and DI; avoid needless abstraction.

#### Practice problem and solution

**Problem:** When choose Express instead?

<details>
<summary>Show solution</summary>

Small service with few boundaries and team prefers explicit minimal structure.

</details>

**My notes:**

### Lesson 316

**DevMatch - A Dating App For Developers**

**Explanation.** Model DevMatch profiles as resources with clear fields and ownership.

**Practice / apply.** Define profile create/update/read contracts and constraints.

#### Worked example

```text
DevMatch profile {id,name,bio}; POST creates, GET reads, PUT replaces, PATCH updates, DELETE removes.
```

**Expected result / takeaway:** Define ownership and required fields before writing CRUD endpoints.

#### Deeper understanding

Profile models need public/private field boundaries.

#### Practice problem and solution

**Problem:** Which fields should never be client-controlled?

<details>
<summary>Show solution</summary>

Owner ID, roles and server-generated IDs.

</details>

**My notes:**

### Lesson 317

**Setup**

**Explanation.** Create a Nest practice app and inspect its module, controller and service files.

**Practice / apply.** Use the project's chosen Nest CLI version; run tests and start the development server.

#### Worked example

```bash
npx @nestjs/cli new devmatch; cd devmatch; npm install class-validator class-transformer; npm run start:dev
```

**Expected result / takeaway:** Generated app supplies bootstrap, tsconfig and development scripts; use a disposable workspace.

#### Deeper understanding

Generated project contains framework config and test tooling.

#### Practice problem and solution

**Problem:** How verify setup before edits?

<details>
<summary>Show solution</summary>

Run generated tests/build and local health request.

</details>

**My notes:**

### Lesson 318

**Modules & Decorators**

**Explanation.** Modules register providers and controllers; decorators attach framework metadata. Imports/exports define dependency visibility.

**Practice / apply.** Draw AppModule importing ProfilesModule and exporting a service only when needed.

#### Worked example

```ts
@Module({controllers:[ProfilesController],providers:[ProfilesService]})
export class ProfilesModule {}
```

**Expected result / takeaway:** Controller and service are registered in the dependency injection container.

#### Deeper understanding

Module exports control provider visibility.

#### Practice problem and solution

**Problem:** Can another module inject a provider not exported/imported?

<details>
<summary>Show solution</summary>

Usually no; export provider from owning module and import module.

</details>

**My notes:**

### Lesson 319

**Controller (GET) All Profiles**

**Explanation.** A controller maps HTTP GET requests to service methods and returns representations.

**Practice / apply.** @Get() findAll(){return this.profilesService.findAll()}.

#### Worked example

```ts
@Get() list(){return this.profiles.findAll();}
```

**Expected result / takeaway:** GET /profiles returns the service collection, including an empty array when no records exist.

#### Deeper understanding

Controllers map route and decorators to service calls.

#### Practice problem and solution

**Problem:** What is GET collection status for zero profiles?

<details>
<summary>Show solution</summary>

200 with empty array.

</details>

**My notes:**

### Lesson 320

**Controller (GET) Single Profile**

**Explanation.** Single-resource GET uses a path parameter; apply parsing and return NotFoundException when absent.

**Practice / apply.** @Get(':id') findOne(@Param('id',ParseIntPipe) id:number) { return this.service.findOne(id); }.

#### Worked example

```ts
@Get(':id') get(@Param('id',ParseIntPipe) id:number){return this.profiles.findOne(id);}
```

**Expected result / takeaway:** Malformed integer IDs return 400 via the pipe; missing valid IDs should yield 404.

#### Deeper understanding

ParseIntPipe validates integer text but domain range still matters.

#### Practice problem and solution

**Problem:** What about ID -1?

<details>
<summary>Show solution</summary>

May parse; reject via domain range policy or treat as absent.

</details>

**My notes:**

### Lesson 321

**Controller (POST)**

**Explanation.** POST consumes a DTO and delegates creation; validation pipes enforce runtime shape.

**Practice / apply.** @Post() create(@Body() dto:CreateProfileDto){return this.service.create(dto)}.

#### Worked example

```ts
@Post() create(@Body() dto:CreateProfileDto){return this.profiles.create(dto);}
```

**Expected result / takeaway:** POST normally returns 201; DTO validation must be enabled at runtime.

#### Deeper understanding

DTO validation requires actual runtime class metadata and ValidationPipe.

#### Practice problem and solution

**Problem:** Will a TypeScript interface validate body?

<details>
<summary>Show solution</summary>

No; interfaces disappear at runtime.

</details>

**My notes:**

### Lesson 322

**Controller (PUT)**

**Explanation.** PUT generally represents replacement; PATCH represents partial changes. Align validation and idempotency with the selected method.

**Practice / apply.** Define update semantics and test repeated identical requests.

#### Worked example

```ts
@Put(':id') replace(@Param('id',ParseIntPipe) id:number,@Body() dto:CreateProfileDto){return this.profiles.replace(id,dto);}
```

**Expected result / takeaway:** PUT replaces the declared resource representation; repeat identical request preserves intended state.

#### Deeper understanding

PUT replacement and PATCH partial update differ.

#### Practice problem and solution

**Problem:** What if PUT omits required bio?

<details>
<summary>Show solution</summary>

Reject validation; PATCH may omit bio if allowed.

</details>

**My notes:**

### Lesson 323

**Controller (DELETE)**

**Explanation.** DELETE removes a resource or marks it deleted; enforce ownership and clear repeated-delete policy.

**Practice / apply.** Return 204 on success if no representation is needed.

#### Worked example

```ts
@Delete(':id') @HttpCode(204) remove(@Param('id',ParseIntPipe) id:number){this.profiles.remove(id);}
```

**Expected result / takeaway:** Success has no response body; define whether absent ID returns 404 or repeat-success.

#### Deeper understanding

DELETE 204 cannot include response body.

#### Practice problem and solution

**Problem:** Repeated delete: must status stay identical?

<details>
<summary>Show solution</summary>

No; intended effect is idempotent even if second response is 404.

</details>

**My notes:**

### Lesson 324

**Service (Get All Profiles)**

**Explanation.** A service contains application logic and can be injected into controllers. Keep transport details outside core rules when practical.

**Practice / apply.** Implement findAll with an in-memory fixture, then replace storage via a repository.

#### Worked example

```ts
findAll():Profile[]{return [...this.profiles.values()].map(p=>({...p}));}
```

**Expected result / takeaway:** Returns a snapshot rather than leaking references to internal Map values.

#### Deeper understanding

Return copies from in-memory stores to avoid caller mutation.

#### Practice problem and solution

**Problem:** What if caller changes returned profile?

<details>
<summary>Show solution</summary>

Stored value should remain unchanged; copy DTO and nested mutable fields as needed.

</details>

**My notes:**

### Lesson 325

**Service (Get Single Profile)**

**Explanation.** Single-profile lookup should return a valid record or a documented not-found result/error.

**Practice / apply.** Unit-test existing and absent IDs.

#### Worked example

```ts
findOne(id:number):Profile{const p=this.profiles.get(id);if(!p)throw new NotFoundException('Profile not found');return {...p};}
```

**Expected result / takeaway:** Existing record returns a copy; absent record produces 404 through Nest exception handling.

#### Deeper understanding

Lookup failure should produce a predictable not-found response.

#### Practice problem and solution

**Problem:** Test nonexistent ID.

<details>
<summary>Show solution</summary>

Service throws NotFoundException or domain error mapped to 404.

</details>

**My notes:**

### Lesson 326

**Service (Create Profile)**

**Explanation.** Creation validates invariants, assigns an ID and persists atomically. Return a public representation.

**Practice / apply.** Test duplicate constraints and confirm client-supplied IDs cannot override generated IDs.

#### Worked example

```ts
create(dto:CreateProfileDto){const p={id:this.nextId++,name:dto.name,bio:dto.bio};this.profiles.set(p.id,p);return {...p};}
```

**Expected result / takeaway:** Service assigns ID and selects allowed fields; durable storage needs atomic ID generation.

#### Deeper understanding

Service owns server-generated identity and allowed fields.

#### Practice problem and solution

**Problem:** Why not {...dto} after id assignment?

<details>
<summary>Show solution</summary>

Unexpected runtime id may overwrite; select fields or validate strictly.

</details>

**My notes:**

### Lesson 327

**Service (Update Profile)**

**Explanation.** Update operations merge or replace permitted fields and handle concurrent modifications.

**Practice / apply.** Test unknown ID and attempts to modify protected fields.

#### Worked example

```ts
update(id:number,dto:UpdateProfileDto){const current=this.findOne(id);const p={...current,...dto,id};this.profiles.set(id,p);return {...p};}
```

**Expected result / takeaway:** Patch only after schema validation rejects unknown/protected fields; return 404 if missing.

#### Deeper understanding

Updates must preserve immutable fields and handle concurrency.

#### Practice problem and solution

**Problem:** How avoid lost updates in DB?

<details>
<summary>Show solution</summary>

Conditional version update/optimistic lock or appropriate transaction.

</details>

**My notes:**

### Lesson 328

**Service (Remove Profile)**

**Explanation.** Removal enforces ownership and dependent-resource rules. Soft deletion requires filtering and retention policies.

**Practice / apply.** Verify removed profiles disappear from listing and lookup.

#### Worked example

```ts
remove(id:number):void{this.findOne(id);this.profiles.delete(id);}
```

**Expected result / takeaway:** After removal the profile no longer appears; real services check ownership and dependencies.

#### Deeper understanding

Deletion may require dependent-resource checks and retention policy.

#### Practice problem and solution

**Problem:** What does soft delete require on reads?

<details>
<summary>Show solution</summary>

Filter deleted records consistently and define retention/restore policy.

</details>

**My notes:**

### Lesson 329

**Exception Filters - Bubbling Up**

**Explanation.** Nest exception filters translate unhandled exceptions into HTTP responses. Unexpected failures should not expose stack traces.

**Practice / apply.** Throw NotFoundException and compare response with an ordinary Error.

#### Worked example

```ts
throw new NotFoundException('Profile not found');
```

**Expected result / takeaway:** Nest maps the exception to 404; unexpected errors normally produce a generic 500.

#### Deeper understanding

Exception filters translate errors; do not leak stack traces.

#### Practice problem and solution

**Problem:** How map unique constraint conflict?

<details>
<summary>Show solution</summary>

Domain conflict → HTTP 409 via filter/adapter.

</details>

**My notes:**

### Lesson 330

**Exception Filters - Challenges**

**Explanation.** Practice mapping domain errors to appropriate transport errors.

**Practice / apply.** Test validation failure, not-found and unexpected failure; preserve useful logs without exposing internals.

#### Worked example

```text
Test GET /profiles/999 → 404; POST with missing name → 400; unexpected service error → safe 500.
```

**Expected result / takeaway:** Different failures get different HTTP semantics; logs must not leak internals to clients.

#### Deeper understanding

Test known exceptions and unexpected errors independently.

#### Practice problem and solution

**Problem:** What should unexpected Error expose?

<details>
<summary>Show solution</summary>

Generic 500 to client, structured diagnostics internally.

</details>

**My notes:**

### Lesson 331

**Handling exceptions in the controller**

**Explanation.** Controller-specific handling can add context, but avoid duplicating centralized error translation.

**Practice / apply.** Compare a local try/catch with an exception filter; keep error schemas consistent.

#### Worked example

```ts
try{return await this.service.create(dto);}catch(err){if(err instanceof ConflictException)throw err;throw err;}
```

**Expected result / takeaway:** An unnecessary catch that only rethrows adds no value. Use centralized filters to translate actual domain errors.

#### Deeper understanding

Catching only to rethrow adds noise.

#### Practice problem and solution

**Problem:** When local catch is useful?

<details>
<summary>Show solution</summary>

Translate specific dependency errors, add context or perform cleanup; otherwise centralize.

</details>

**My notes:**

### Lesson 332

**Pipes (Transformation)**

**Explanation.** Pipes transform or validate arguments before the controller executes. Built-in ParseIntPipe rejects invalid integer text.

**Practice / apply.** Request /profiles/abc and verify a 400 before service execution.

#### Worked example

```ts
@Get(':id') get(@Param('id',ParseIntPipe) id:number){return this.service.findOne(id);}
```

**Expected result / takeaway:** The pipe turns valid integer text into a number and rejects malformed input before the handler.

#### Deeper understanding

Pipes transform and validate before controller method invocation.

#### Practice problem and solution

**Problem:** How prove invalid ID bypasses service?

<details>
<summary>Show solution</summary>

Test /profiles/abc returns 400 and service spy is not called.

</details>

**My notes:**

### Lesson 333

**Pipes (Validation)**

**Explanation.** ValidationPipe can validate decorated DTO classes; configure whitelist and forbidden extra properties appropriately.

**Practice / apply.** Test missing, invalid and unexpected fields; TypeScript interfaces alone lack runtime metadata.

#### Worked example

```ts
class CreateDto{@IsString() @Length(1,80) name!:string;}
app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
```

**Expected result / takeaway:** Invalid or unexpected fields are rejected. DTO classes retain runtime validation metadata.

#### Deeper understanding

ValidationPipe whitelist rejects/strips extra fields depending config.

#### Practice problem and solution

**Problem:** How reject unexpected role property?

<details>
<summary>Show solution</summary>

whitelist:true and forbidNonWhitelisted:true; validate DTO decorators.

</details>

**My notes:**

### Lesson 334

**Intro To Guards**

**Explanation.** Guards determine whether a request may proceed, often using authentication and authorization context.

**Practice / apply.** Implement a test guard and verify both authenticated and forbidden cases.

#### Worked example

```ts
@Injectable() class AuthGuard implements CanActivate{canActivate(ctx:ExecutionContext){return Boolean(ctx.switchToHttp().getRequest().user?.id);}}
```

**Expected result / takeaway:** Only works after trusted authentication populates user; add object-level authorization for each resource.

#### Deeper understanding

Guards can enforce authentication/authorization before controller.

#### Practice problem and solution

**Problem:** Can a guard trust raw x-user-id from client?

<details>
<summary>Show solution</summary>

No; use verified identity and resource policy.

</details>

**My notes:**

### Lesson 335

**Outro**

**Explanation.** Review module boundaries, dependency injection, DTOs, controllers, services, pipes and guards.

**Practice / apply.** Explain how an incoming POST reaches validation, business logic and persistence.

#### Worked example

```text
Nest review: module, controller, service, DTO, validation pipe, exception filter and guard.
```

**Expected result / takeaway:** Run the full integrated CRUD lab below, exercise all methods and distinguish framework plumbing from business invariants.

#### 6. NestJS: modules, providers, controllers, pipes and guards

Nest establishes conventions around dependency injection and decorators. Generate a new practice project using the official Nest CLI, follow its generated TypeScript configuration, and install class-validator and class-transformer for DTO validation. This is a separate educational in-memory profile API. Use the generated main.ts and replace/add the following files.

```ts
// profiles.dto.ts
import { IsString, Length, IsOptional } from 'class-validator';
export class CreateProfileDto {
  @IsString() @Length(1, 80) name!: string;
  @IsString() @Length(1, 200) bio!: string;
}
export class UpdateProfileDto {
  @IsOptional() @IsString() @Length(1, 80) name?: string;
  @IsOptional() @IsString() @Length(1, 200) bio?: string;
}
```

```ts
// profiles.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateProfileDto, UpdateProfileDto } from './profiles.dto';
type Profile = { id: number; name: string; bio: string };
@Injectable()
export class ProfilesService {
  private nextId = 1;
  private profiles = new Map<number, Profile>();
  findAll(): Profile[] { return [...this.profiles.values()].map(p => ({ ...p })); }
  findOne(id: number): Profile {
    const item = this.profiles.get(id);
    if (!item) throw new NotFoundException('Profile not found');
    return { ...item };
  }
  create(dto: CreateProfileDto): Profile {
    const item = { id: this.nextId++, name: dto.name, bio: dto.bio };
    this.profiles.set(item.id, item);
    return { ...item };
  }
  replace(id: number, dto: CreateProfileDto): Profile {
    this.findOne(id);
    const item = { id, name: dto.name, bio: dto.bio };
    this.profiles.set(id, item);
    return { ...item };
  }
  update(id: number, dto: UpdateProfileDto): Profile {
    const item = this.findOne(id);
    const next = { ...item };
    if (dto.name !== undefined) next.name = dto.name;
    if (dto.bio !== undefined) next.bio = dto.bio;
    this.profiles.set(id, next);
    return { ...next };
  }
  remove(id: number): void {
    this.findOne(id);
    this.profiles.delete(id);
  }
}
```

```ts
// profiles.controller.ts
import { Body, Controller, Delete, Get, HttpCode, Param,
  ParseIntPipe, Patch, Post, Put } from '@nestjs/common';
import { ProfilesService } from './profiles.service';
import { CreateProfileDto, UpdateProfileDto } from './profiles.dto';
@Controller('profiles')
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}
  @Get() list() { return this.profiles.findAll(); }
  @Get(':id') get(@Param('id', ParseIntPipe) id: number) { return this.profiles.findOne(id); }
  @Post() create(@Body() dto: CreateProfileDto) { return this.profiles.create(dto); }
  @Put(':id') replace(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateProfileDto) {
    return this.profiles.replace(id, dto);
  }
  @Patch(':id') update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProfileDto) {
    return this.profiles.update(id, dto);
  }
  @Delete(':id') @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) { this.profiles.remove(id); }
}
```

```ts
// profiles.module.ts
import { Module } from '@nestjs/common';
import { ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';
@Module({ controllers: [ProfilesController], providers: [ProfilesService] })
export class ProfilesModule {}

// app.module.ts
import { Module } from '@nestjs/common';
import { ProfilesModule } from './profiles.module';
@Module({ imports: [ProfilesModule] })
export class AppModule {}
```

```ts
// main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, transform: true
  }));
  await app.listen(3000, '127.0.0.1');
}
void bootstrap();
```

Run the generated development script and test POST, GET, PUT, PATCH, DELETE and invalid DTOs. DTO classes have runtime metadata while interfaces do not. IsOptional also permits null in class-validator; the example's update service should be adapted to explicitly reject null before production, for example with ValidateIf on undefined and explicit string validation. Exception filters can translate application errors into HTTP errors; Nest already handles built-in HttpExceptions. A guard runs before the controller and may reject a request based on authenticated identity and policy.

```ts
// Illustrative guard after trusted authentication middleware populates user.
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
@Injectable()
export class AuthenticatedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ user?: { id: string } }>();
    return Boolean(req.user?.id);
  }
}
```

A real guard must rely on verified credentials or trusted authentication context, not unverified request headers. A guard for authenticated users does not replace object-level authorization.

#### Deeper understanding

Nest integration tests should exercise DI, pipes, guards and errors.

#### Practice problem and solution

**Problem:** What are acceptance criteria for CRUD lab?

<details>
<summary>Show solution</summary>

Create/read/update/delete succeeds, malformed DTO fails 400, missing record 404, forbidden access denied when auth added.

</details>

**My notes:**

