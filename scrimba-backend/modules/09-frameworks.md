# 09 — Frameworks

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

102 lessons. Study the course chapter, then use the numbered lesson explanations and exercises as a detailed topic reference. Only **My notes** is reserved for your additions.

## Course chapter: Express, authentication, TypeScript and NestJS

### 1. Framework architecture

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

### 2. Express API: setup, routes, filters and errors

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

### 3. Full-stack app: SQLite, filters and frontend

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

### 4. Authentication: users, sessions, ownership and cart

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

### 5. TypeScript with Express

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

### 6. NestJS: modules, providers, controllers, pipes and guards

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

### 7. Independent project: Dungeon Dice Duel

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


## Numbered lesson guide

## Express / Build an Express API

### Lesson 234

**Learn Express.js**

**Explanation.** Express layers routing and middleware over Node HTTP. It simplifies handlers but leaves validation, authorization, persistence and production configuration to the application.

**Example / practice.** Compare a raw HTTP handler with app.get('/items', handler).

**My notes:**

### Lesson 235

**Startup Planet Intro**

**Explanation.** Design the Startup Planet API around clear resource collections, item IDs and filters.

**Example / practice.** List endpoints and response contracts before writing handlers.

**My notes:**

### Lesson 236

**Setting Things Up**

**Explanation.** Initialize a separate practice project with Express, lock dependencies and add a start script.

**Example / practice.** npm init -y; npm install express; configure ESM or CommonJS consistently.

**My notes:**

### Lesson 237

**A Basic Server**

**Explanation.** Express apps register ordered middleware and routes, then listen on a port.

**Example / practice.** const app=express(); app.get('/health',(_,res)=>res.json({ok:true})); app.listen(3000).

**My notes:**

### Lesson 238

**Aside: The Request/Response Cycle**

**Explanation.** A request passes through matching middleware in order until a handler responds or an error reaches error middleware.

**Example / practice.** Trace an incoming GET through a logger, router and response.

**My notes:**

### Lesson 239

**Aside: Sending a Response**

**Explanation.** res.status sets HTTP status, res.json serializes data, res.send sends a body. A handler should complete the response once.

**Example / practice.** Return res.status(201).json({id:1}); test for double-send bugs.

**My notes:**

### Lesson 240

**Serving Data**

**Explanation.** Serve data using a consistent schema, not implementation details. Keep storage access separate from HTTP.

**Example / practice.** app.get('/startups',(_,res)=>res.json(startups)); test an empty array.

**My notes:**

### Lesson 241

**Aside: Query Parameters**

**Explanation.** Query parameters control filtering and pagination, not identity; they are untrusted strings or parsed structures.

**Example / practice.** Inspect req.query for ?sector=ai and repeated parameters.

**My notes:**

### Lesson 242

**Filtering by Query Params**

**Explanation.** Validate query parameters and combine only supported filters. Prefer database predicates for large datasets.

**Example / practice.** Filter by a validated sector; test invalid and absent values.

**My notes:**

### Lesson 243

**Aside: Path Parameters**

**Explanation.** Path parameters capture route segments and identify a specific resource. Validate format and return 404 when missing.

**Example / practice.** app.get('/startups/:id', ...); inspect req.params.id.

**My notes:**

### Lesson 244

**Add Path Parameters 1**

**Explanation.** Implement route matching with explicit parameter validation rather than coercion that accepts arbitrary values.

**Example / practice.** Test /startups/1, /startups/nope and an absent ID.

**My notes:**

### Lesson 245

**Path Params 2**

**Explanation.** Multiple path parameters represent nested resources; ensure parent-child ownership instead of looking up the child alone.

**Example / practice.** Design /companies/:companyId/products/:productId and test mismatched parents.

**My notes:**

### Lesson 246

**express.Router()**

**Explanation.** express.Router creates modular route groups and can share middleware. Mount paths combine with router-local paths.

**Example / practice.** app.use('/api/startups',router); router.get('/',list).

**My notes:**

### Lesson 247

**Modularise The Code**

**Explanation.** Organize routers, controllers and data access around responsibilities. Avoid circular imports and unnecessary abstraction.

**Example / practice.** Extract a router and pure filtering service; test filtering independently.

**My notes:**

### Lesson 248

**Route Not Found**

**Explanation.** Register a fallback after all routes. Unknown paths should return a consistent 404, not a successful empty body.

**Example / practice.** app.use((req,res)=>res.status(404).json({error:'Not found'})).

**My notes:**

### Lesson 249

**CORS**

**Explanation.** Configure CORS for explicitly trusted origins; CORS does not replace authentication or CSRF defenses.

**Example / practice.** Test allowed and denied origins with browser requests; inspect preflight headers.

**My notes:**

### Lesson 250

**Wrapping Things Up**

**Explanation.** Review routing, status, query/path validation, modularity and errors.

**Example / practice.** Create curl smoke tests for every endpoint and invalid input.

**My notes:**

## Express / Build a Fullstack Express App

### Lesson 251

**Intro**

**Explanation.** A full-stack Express app serves static files and API endpoints, backed by a database.

**Example / practice.** Draw browser → Express → SQLite, separating static and dynamic requests.

**My notes:**

### Lesson 252

**Aside: Middleware and express.static()**

**Explanation.** Middleware executes in registration order. express.static maps a directory to URLs and handles cache headers and MIME types.

**Example / practice.** app.use(express.static(publicDir)); ensure secrets and source files are outside publicDir.

**My notes:**

### Lesson 253

**Serve the Frontend Files**

**Explanation.** Serve HTML, CSS and JavaScript from a dedicated public directory.

**Example / practice.** Open the app and check all resources in the Network tab.

**My notes:**

### Lesson 254

**Setting up the Routes**

**Explanation.** Define API routes before a catch-all fallback. Separate resource endpoints from frontend paths.

**Example / practice.** Implement GET /api/products and GET /api/categories.

**My notes:**

### Lesson 255

**Aside: Creating a DB Table**

**Explanation.** Create tables with primary keys, types and constraints that enforce invariants. SQLite uses dynamic typing unless STRICT tables are used.

**Example / practice.** CREATE TABLE products(id INTEGER PRIMARY KEY,name TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0)).

**My notes:**

### Lesson 256

**Setting up the Database**

**Explanation.** Initialize database connections and migrations before accepting traffic. Keep development database files out of version control when they contain data.

**Example / practice.** Run a migration twice and confirm schema is stable.

**My notes:**

### Lesson 257

**sqlite3 Methods Overview**

**Explanation.** sqlite3 callback methods differ: run for mutations, get for one row, all for multiple rows. Handle callback errors and avoid unbounded results.

**Example / practice.** Compare db.get and db.all using the same parameterized SELECT.

**My notes:**

### Lesson 258

**Aside: Adding Data to the Database**

**Explanation.** Use parameterized INSERT statements; seed data should be reproducible and separate from production data.

**Example / practice.** db.run('INSERT INTO products(name,price) VALUES (?,?)',['Notebook',100]).

**My notes:**

### Lesson 259

**seedTable.js**

**Explanation.** A seed script populates fixtures for local development; transactions avoid partially seeded datasets.

**Example / practice.** Seed twice using a defined reset or conflict policy; check row counts.

**My notes:**

### Lesson 260

**Aside: Getting our Data**

**Explanation.** Read data using explicit columns and bound values. Separate driver-specific result handling from HTTP.

**Example / practice.** SELECT id,name,price FROM products ORDER BY id LIMIT 50.

**My notes:**

### Lesson 261

**Populate the Dropdown**

**Explanation.** Populate dropdown options from distinct categories, with an explicit default and empty/error states.

**Example / practice.** Fetch categories, create options with textContent, and handle failed requests.

**My notes:**

### Lesson 262

**Getting All Products**

**Explanation.** Expose the product collection with a stable schema, deterministic order and sensible limits.

**Example / practice.** Compare GET /api/products with a direct SQL query over fixtures.

**My notes:**

### Lesson 263

**Wire Up the Dropdown**

**Explanation.** A dropdown changes the active filter; URLSearchParams encodes the selected value.

**Example / practice.** Fetch products on change; cancel or ignore stale responses when users change rapidly.

**My notes:**

### Lesson 264

**Add Search Functionality**

**Explanation.** Search input should be bounded and parameterized; LIKE wildcards require explicit handling when literal matching is intended.

**Example / practice.** Query WHERE name LIKE ? with a bound pattern; debounce input and handle empty queries.

**My notes:**

### Lesson 265

**Outro**

**Explanation.** Review static serving, database setup, routing and client filters.

**Example / practice.** Build one additional filter and test injection-shaped input in a local fixture.

**My notes:**

## Express / Authentication

### Lesson 266

**Intro**

**Explanation.** Authentication establishes identity; authorization decides permitted actions. A session-backed shop must protect each user's data on the server.

**Example / practice.** Sketch registration, login, cart access and logout.

**My notes:**

### Lesson 267

**Create a users table**

**Explanation.** A users table needs a stable primary key, unique login identifier and password hash, not plaintext.

**Example / practice.** Create users with UNIQUE(email) and NOT NULL password_hash.

**My notes:**

### Lesson 268

**The /register Route**

**Explanation.** Registration is a POST operation that validates inputs, hashes credentials and inserts under a uniqueness constraint.

**Example / practice.** Specify 201, 400 and duplicate-account behavior; avoid leaking sensitive fields.

**My notes:**

### Lesson 269

**Aside: Validation**

**Explanation.** Validate untrusted input against explicit schemas and limits. Client-side checks are for UX; server validation is authoritative.

**Example / practice.** Reject malformed email, empty password and unexpected fields.

**My notes:**

### Lesson 270

**Validate the User**

**Explanation.** Normalize identifiers consistently, enforce password length policy, and let DB uniqueness handle races.

**Example / practice.** Test two simultaneous registrations with the same normalized email.

**My notes:**

### Lesson 271

**Add user to DB**

**Explanation.** Insert the user using parameterized SQL, map duplicate errors safely and return a public DTO.

**Example / practice.** Verify stored records contain a hash and response excludes it.

**My notes:**

### Lesson 272

**Aside: Hash & bcrypt**

**Explanation.** Password hashing uses a slow one-way function with salt; bcrypt includes a salt and cost in its encoded hash.

**Example / practice.** Compare hash and verify operations; remember bcrypt's 72-byte input limit and consider Argon2id.

**My notes:**

### Lesson 273

**bcryptjs Demo**

**Explanation.** bcryptjs exposes hash and compare; asynchronous APIs avoid blocking in one long synchronous call but still consume CPU.

**Example / practice.** Hash a disposable password and compare correct/incorrect candidates.

**My notes:**

### Lesson 274

**Hash the password**

**Explanation.** Hash passwords before persistence using a benchmarked cost. Never log plaintext credentials or return hashes.

**Example / practice.** const hash=await bcrypt.hash(password,12); benchmark under representative load.

**My notes:**

### Lesson 275

**Aside: express-session**

**Explanation.** express-session stores session data server-side and sends a signed session ID cookie. Default MemoryStore is not suitable for production.

**Example / practice.** Trace Set-Cookie on login and session lookup on a subsequent request.

**My notes:**

### Lesson 276

**Add express-session**

**Explanation.** Configure a session secret, secure/httpOnly/sameSite cookies and an appropriate shared store. Regenerate session ID after login.

**Example / practice.** Test session fixation prevention and logout across two app instances.

**My notes:**

### Lesson 277

**Environment Variables**

**Explanation.** Environment variables separate deployment config from code. Validate required configuration on startup and manage secrets outside Git.

**Example / practice.** Read process.env.SESSION_SECRET and fail startup if missing; do not print it.

**My notes:**

### Lesson 278

**Display a User's Name**

**Explanation.** Expose a minimal authenticated user view; never trust a name or user ID supplied by the client for ownership.

**Example / practice.** Return a public profile from session userId and render with textContent.

**My notes:**

### Lesson 279

**Login**

**Explanation.** Login locates the user, verifies password and establishes a new session. Use generic failure responses and throttling.

**Example / practice.** Test valid credentials, wrong password and absent user; compare outward responses.

**My notes:**

### Lesson 280

**Add Logout Functionality**

**Explanation.** Logout destroys server-side session and clears the matching cookie. Cookie deletion alone may leave a valid session.

**Example / practice.** Destroy the session, clear cookie with matching attributes, and verify protected routes reject it.

**My notes:**

### Lesson 281

**Adding Cart Functionality**

**Explanation.** Cart operations belong to the authenticated user. Use product IDs and quantities, calculate authoritative prices server-side.

**Example / practice.** Model cart items with user_id, product_id and quantity.

**My notes:**

### Lesson 282

**Adding to cart_table**

**Explanation.** Use a unique user/product pair and atomic insert/update to avoid duplicate rows and lost quantity updates.

**Example / practice.** Test two concurrent additions and ensure quantity is correct.

**My notes:**

### Lesson 283

**The Cart Count**

**Explanation.** Cart count may mean distinct products or total quantity; define the contract explicitly.

**Example / practice.** Compare COUNT(*) and COALESCE(SUM(quantity),0) filtered by user_id.

**My notes:**

### Lesson 284

**Cart Page Challenge 1**

**Explanation.** Design the cart page to fetch the current user's items and render an empty state.

**Example / practice.** Practice the query joining cart items to products, scoped by session userId.

**My notes:**

### Lesson 285

**Cart Page Challenge 2**

**Explanation.** Implement quantity changes with validated positive integers, safe upper bounds and server-derived ownership.

**Example / practice.** Test zero, negative and excessively large values.

**My notes:**

### Lesson 286

**Cart Page Challenge 3**

**Explanation.** Compute totals using integer minor currency units or decimal arithmetic. Handle deletion, unavailable products and refresh consistency.

**Example / practice.** Test cart total after increment, removal and concurrent price change.

**My notes:**

### Lesson 287

**Aside: Protected Routes**

**Explanation.** Protected routes require authenticated identity; resource-level checks enforce authorization. Middleware must stop processing on failure.

**Example / practice.** Return 401 for no session and 403 or policy-consistent 404 for forbidden resources.

**My notes:**

### Lesson 288

**Protecting Cart Routes**

**Explanation.** Apply authentication consistently to every cart read/write route. Never accept another user's ID as authority.

**Example / practice.** Attempt cross-user cart reads and writes using two local test accounts.

**My notes:**

### Lesson 289

**Solo Project: Dungeon Dice Duel**

**Explanation.** Build the Dungeon Dice Duel independently: define game rules, validation, identity and persistence contracts before code.

**Example / practice.** Test deterministic game logic, invalid moves and unauthorized access; document assumptions.

**My notes:**

### Lesson 290

**Outro**

**Explanation.** Review registration, credential verification, sessions and ownership.

**Example / practice.** Explain why a protected frontend button is not an authorization boundary.

**My notes:**

## Express / TypeScript & Express

### Lesson 291

**Intro to Express & TypeScript**

**Explanation.** TypeScript adds compile-time contracts to Express handlers and domain services; request data still needs runtime validation.

**Example / practice.** Identify boundaries where unknown input becomes a typed domain object.

**My notes:**

### Lesson 292

**Setting up a Express and TypeScript Environment**

**Explanation.** Choose a consistent TS/Node module system and install Express types where required.

**Example / practice.** npm install express; npm install -D typescript @types/node @types/express; check dependency compatibility.

**My notes:**

### Lesson 293

**Set up your environment**

**Explanation.** Set strict compiler settings and a reproducible build command.

**Example / practice.** npx tsc --init; align module and moduleResolution with runtime imports.

**My notes:**

### Lesson 294

**Setting up an Express & TypeScript project**

**Explanation.** Keep source and compiled output separate; model route and service contracts explicitly.

**Example / practice.** Create src/server.ts and configure outDir for compiled JS.

**My notes:**

### Lesson 295

**Running an Express & TypeScript project**

**Explanation.** Run TS through a compatible development runner or compile then execute JS.

**Example / practice.** npx tsc --noEmit and npm run build; verify production start uses built output.

**My notes:**

### Lesson 296

**Typing Express data**

**Explanation.** Type data structures near their domain source; avoid any and broad casts.

**Example / practice.** Define Startup with id, name and sector; create a typed fixture.

**My notes:**

### Lesson 297

**Restarting the Express server**

**Explanation.** Use a development watcher to restart on code changes; run type checking separately if transpilation skips it.

**Example / practice.** Edit a route and verify both restart and tsc --noEmit.

**My notes:**

### Lesson 298

**Typing the real data**

**Explanation.** Derive types from stable schemas rather than assuming arbitrary JSON conforms.

**Example / practice.** Model optional fields and validate a fixture with a missing property.

**My notes:**

### Lesson 299

**Request and Response types**

**Explanation.** Express Request and Response generics describe params, body, query and response types. They do not enforce runtime values.

**Example / practice.** Annotate a handler's response type and test a malformed request independently.

**My notes:**

### Lesson 300

**cors and TypeScript**

**Explanation.** CORS middleware types must match installed Express dependencies; configure policy rather than weakening TypeScript.

**Example / practice.** Install matching @types/cors if needed and type-check app.use(cors(options)).

**My notes:**

### Lesson 301

**Typing the 404 catch-all**

**Explanation.** A catch-all route returns a typed error object and correct 404 status. Route-pattern syntax differs between Express versions.

**Example / practice.** Use app.use for fallback without a wildcard pattern.

**My notes:**

### Lesson 302

**Automating the server restart**

**Explanation.** Automate restarts with a watch runner and keep type checking in scripts/CI.

**Example / practice.** Add dev, typecheck, build and start scripts; run each.

**My notes:**

### Lesson 303

**A more specific Response**

**Explanation.** Specify Response<T> for the public contract, including error alternatives as needed.

**Example / practice.** type ApiResult={data:Startup[]}|{error:string}; annotate the handler.

**My notes:**

### Lesson 304

**A more specific Request**

**Explanation.** Specify Request generics for route parameters and query shape, then narrow or validate actual inputs.

**Example / practice.** type Params={id:string}; use Request<Params> with runtime checks.

**My notes:**

### Lesson 305

**Non-existent IDs**

**Explanation.** A valid-looking ID may not exist. Distinguish malformed format from missing resource and avoid unsafe non-null assertions.

**Example / practice.** Test unknown valid IDs and return 404.

**My notes:**

### Lesson 306

**String query params**

**Explanation.** Query values can be strings, arrays or nested objects depending on parser configuration. Reject unexpected forms.

**Example / practice.** Test ?q=a&q=b and define a single-value policy.

**My notes:**

### Lesson 307

**An even more specific Request**

**Explanation.** Use precise request types to document expected query parameters after validation.

**Example / practice.** Define a search schema and pass parsed data to a typed service.

**My notes:**

### Lesson 308

**Boolean query params**

**Explanation.** Parse booleans explicitly; Boolean('false') is true.

**Example / practice.** Accept only 'true' or 'false'; test missing, false and invalid values.

**My notes:**

### Lesson 309

**Number query params**

**Explanation.** Parse numbers using a strict numeric policy, finite checks and bounds; avoid permissive parseInt on '10abc'.

**Example / practice.** Validate page as a positive safe integer and limit within 1–100.

**My notes:**

### Lesson 310

**Separating concerns with Router**

**Explanation.** Use routers to group related endpoints and common middleware.

**Example / practice.** Mount a typed startup router at /api/startups and test full paths.

**My notes:**

### Lesson 311

**Separating concerns with controllers**

**Explanation.** Controllers translate HTTP to domain calls; services own business rules and persistence interfaces.

**Example / practice.** Extract listStartups(filters) and unit-test it without Express.

**My notes:**

### Lesson 312

**Adding and typing middleware**

**Explanation.** Middleware receives req, res and next; async failure behavior depends on Express version. Extend request types safely or use res.locals.

**Example / practice.** Type an authentication context and test that errors reach central handling.

**My notes:**

### Lesson 313

**Your own middleware**

**Explanation.** Write custom middleware for correlation IDs, validation or authorization. Ensure it responds or calls next exactly once.

**Example / practice.** Validate a header and pass a request ID to downstream logging.

**My notes:**

### Lesson 314

**Congratulations!**

**Explanation.** Review strict types, runtime validation, routers, controllers and middleware.

**Example / practice.** Compile with no errors and exercise success and error cases.

**My notes:**

## Nest

### Lesson 315

**Why NestJS?**

**Explanation.** NestJS provides modules, controllers, providers and dependency injection over supported HTTP adapters. It trades boilerplate for consistent structure.

**Example / practice.** Compare Nest's module boundaries with a modular Express app.

**My notes:**

### Lesson 316

**DevMatch - A Dating App For Developers**

**Explanation.** Model DevMatch profiles as resources with clear fields and ownership.

**Example / practice.** Define profile create/update/read contracts and constraints.

**My notes:**

### Lesson 317

**Setup**

**Explanation.** Create a Nest practice app and inspect its module, controller and service files.

**Example / practice.** Use the project's chosen Nest CLI version; run tests and start the development server.

**My notes:**

### Lesson 318

**Modules & Decorators**

**Explanation.** Modules register providers and controllers; decorators attach framework metadata. Imports/exports define dependency visibility.

**Example / practice.** Draw AppModule importing ProfilesModule and exporting a service only when needed.

**My notes:**

### Lesson 319

**Controller (GET) All Profiles**

**Explanation.** A controller maps HTTP GET requests to service methods and returns representations.

**Example / practice.** @Get() findAll(){return this.profilesService.findAll()}.

**My notes:**

### Lesson 320

**Controller (GET) Single Profile**

**Explanation.** Single-resource GET uses a path parameter; apply parsing and return NotFoundException when absent.

**Example / practice.** @Get(':id') findOne(@Param('id',ParseIntPipe) id:number) { return this.service.findOne(id); }.

**My notes:**

### Lesson 321

**Controller (POST)**

**Explanation.** POST consumes a DTO and delegates creation; validation pipes enforce runtime shape.

**Example / practice.** @Post() create(@Body() dto:CreateProfileDto){return this.service.create(dto)}.

**My notes:**

### Lesson 322

**Controller (PUT)**

**Explanation.** PUT generally represents replacement; PATCH represents partial changes. Align validation and idempotency with the selected method.

**Example / practice.** Define update semantics and test repeated identical requests.

**My notes:**

### Lesson 323

**Controller (DELETE)**

**Explanation.** DELETE removes a resource or marks it deleted; enforce ownership and clear repeated-delete policy.

**Example / practice.** Return 204 on success if no representation is needed.

**My notes:**

### Lesson 324

**Service (Get All Profiles)**

**Explanation.** A service contains application logic and can be injected into controllers. Keep transport details outside core rules when practical.

**Example / practice.** Implement findAll with an in-memory fixture, then replace storage via a repository.

**My notes:**

### Lesson 325

**Service (Get Single Profile)**

**Explanation.** Single-profile lookup should return a valid record or a documented not-found result/error.

**Example / practice.** Unit-test existing and absent IDs.

**My notes:**

### Lesson 326

**Service (Create Profile)**

**Explanation.** Creation validates invariants, assigns an ID and persists atomically. Return a public representation.

**Example / practice.** Test duplicate constraints and confirm client-supplied IDs cannot override generated IDs.

**My notes:**

### Lesson 327

**Service (Update Profile)**

**Explanation.** Update operations merge or replace permitted fields and handle concurrent modifications.

**Example / practice.** Test unknown ID and attempts to modify protected fields.

**My notes:**

### Lesson 328

**Service (Remove Profile)**

**Explanation.** Removal enforces ownership and dependent-resource rules. Soft deletion requires filtering and retention policies.

**Example / practice.** Verify removed profiles disappear from listing and lookup.

**My notes:**

### Lesson 329

**Exception Filters - Bubbling Up**

**Explanation.** Nest exception filters translate unhandled exceptions into HTTP responses. Unexpected failures should not expose stack traces.

**Example / practice.** Throw NotFoundException and compare response with an ordinary Error.

**My notes:**

### Lesson 330

**Exception Filters - Challenges**

**Explanation.** Practice mapping domain errors to appropriate transport errors.

**Example / practice.** Test validation failure, not-found and unexpected failure; preserve useful logs without exposing internals.

**My notes:**

### Lesson 331

**Handling exceptions in the controller**

**Explanation.** Controller-specific handling can add context, but avoid duplicating centralized error translation.

**Example / practice.** Compare a local try/catch with an exception filter; keep error schemas consistent.

**My notes:**

### Lesson 332

**Pipes (Transformation)**

**Explanation.** Pipes transform or validate arguments before the controller executes. Built-in ParseIntPipe rejects invalid integer text.

**Example / practice.** Request /profiles/abc and verify a 400 before service execution.

**My notes:**

### Lesson 333

**Pipes (Validation)**

**Explanation.** ValidationPipe can validate decorated DTO classes; configure whitelist and forbidden extra properties appropriately.

**Example / practice.** Test missing, invalid and unexpected fields; TypeScript interfaces alone lack runtime metadata.

**My notes:**

### Lesson 334

**Intro To Guards**

**Explanation.** Guards determine whether a request may proceed, often using authentication and authorization context.

**Example / practice.** Implement a test guard and verify both authenticated and forbidden cases.

**My notes:**

### Lesson 335

**Outro**

**Explanation.** Review module boundaries, dependency injection, DTOs, controllers, services, pipes and guards.

**Example / practice.** Explain how an incoming POST reaches validation, business logic and persistence.

**My notes:**

