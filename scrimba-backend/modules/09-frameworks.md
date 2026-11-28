# 09 — Frameworks

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

102 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

## Express / Build an Express API

### Lesson 234

**Learn Express.js** · 2:36

**Concept and mental model.** Express layers routing and middleware over Node HTTP. It simplifies handlers but leaves validation, authorization, persistence and production configuration to the application.

**Practice / active recall.** Compare a raw HTTP handler with app.get('/items', handler).

**My notes:** <!-- Add your own observations here. -->

### Lesson 235

**Startup Planet Intro** · 2:55

**Concept and mental model.** Design the Startup Planet API around clear resource collections, item IDs and filters.

**Practice / active recall.** List endpoints and response contracts before writing handlers.

**My notes:** <!-- Add your own observations here. -->

### Lesson 236

**Setting Things Up** · 6:45

**Concept and mental model.** Initialize a separate practice project with Express, lock dependencies and add a start script.

**Practice / active recall.** npm init -y; npm install express; configure ESM or CommonJS consistently.

**My notes:** <!-- Add your own observations here. -->

### Lesson 237

**A Basic Server** · 3:50

**Concept and mental model.** Express apps register ordered middleware and routes, then listen on a port.

**Practice / active recall.** const app=express(); app.get('/health',(_,res)=>res.json({ok:true})); app.listen(3000).

**My notes:** <!-- Add your own observations here. -->

### Lesson 238

**Aside: The Request/Response Cycle** · 2:18

**Concept and mental model.** A request passes through matching middleware in order until a handler responds or an error reaches error middleware.

**Practice / active recall.** Trace an incoming GET through a logger, router and response.

**My notes:** <!-- Add your own observations here. -->

### Lesson 239

**Aside: Sending a Response** · 5:30

**Concept and mental model.** res.status sets HTTP status, res.json serializes data, res.send sends a body. A handler should complete the response once.

**Practice / active recall.** Return res.status(201).json({id:1}); test for double-send bugs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 240

**Serving Data** · 2:18

**Concept and mental model.** Serve data using a consistent schema, not implementation details. Keep storage access separate from HTTP.

**Practice / active recall.** app.get('/startups',(_,res)=>res.json(startups)); test an empty array.

**My notes:** <!-- Add your own observations here. -->

### Lesson 241

**Aside: Query Parameters** · 3:29

**Concept and mental model.** Query parameters control filtering and pagination, not identity; they are untrusted strings or parsed structures.

**Practice / active recall.** Inspect req.query for ?sector=ai and repeated parameters.

**My notes:** <!-- Add your own observations here. -->

### Lesson 242

**Filtering by Query Params** · 7:37

**Concept and mental model.** Validate query parameters and combine only supported filters. Prefer database predicates for large datasets.

**Practice / active recall.** Filter by a validated sector; test invalid and absent values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 243

**Aside: Path Parameters** · 4:02

**Concept and mental model.** Path parameters capture route segments and identify a specific resource. Validate format and return 404 when missing.

**Practice / active recall.** app.get('/startups/:id', ...); inspect req.params.id.

**My notes:** <!-- Add your own observations here. -->

### Lesson 244

**Add Path Parameters 1** · 4:03

**Concept and mental model.** Implement route matching with explicit parameter validation rather than coercion that accepts arbitrary values.

**Practice / active recall.** Test /startups/1, /startups/nope and an absent ID.

**My notes:** <!-- Add your own observations here. -->

### Lesson 245

**Path Params 2** · 3:37

**Concept and mental model.** Multiple path parameters represent nested resources; ensure parent-child ownership instead of looking up the child alone.

**Practice / active recall.** Design /companies/:companyId/products/:productId and test mismatched parents.

**My notes:** <!-- Add your own observations here. -->

### Lesson 246

**express.Router()** · 5:49

**Concept and mental model.** express.Router creates modular route groups and can share middleware. Mount paths combine with router-local paths.

**Practice / active recall.** app.use('/api/startups',router); router.get('/',list).

**My notes:** <!-- Add your own observations here. -->

### Lesson 247

**Modularise The Code** · 4:34

**Concept and mental model.** Organize routers, controllers and data access around responsibilities. Avoid circular imports and unnecessary abstraction.

**Practice / active recall.** Extract a router and pure filtering service; test filtering independently.

**My notes:** <!-- Add your own observations here. -->

### Lesson 248

**Route Not Found** · 3:22

**Concept and mental model.** Register a fallback after all routes. Unknown paths should return a consistent 404, not a successful empty body.

**Practice / active recall.** app.use((req,res)=>res.status(404).json({error:'Not found'})).

**My notes:** <!-- Add your own observations here. -->

### Lesson 249

**CORS** · 2:50

**Concept and mental model.** Configure CORS for explicitly trusted origins; CORS does not replace authentication or CSRF defenses.

**Practice / active recall.** Test allowed and denied origins with browser requests; inspect preflight headers.

**My notes:** <!-- Add your own observations here. -->

### Lesson 250

**Wrapping Things Up** · 1:39

**Concept and mental model.** Review routing, status, query/path validation, modularity and errors.

**Practice / active recall.** Create curl smoke tests for every endpoint and invalid input.

**My notes:** <!-- Add your own observations here. -->

## Express / Build a Fullstack Express App

### Lesson 251

**Intro** · 1:52

**Concept and mental model.** A full-stack Express app serves static files and API endpoints, backed by a database.

**Practice / active recall.** Draw browser → Express → SQLite, separating static and dynamic requests.

**My notes:** <!-- Add your own observations here. -->

### Lesson 252

**Aside: Middleware and express.static()** · 7:49

**Concept and mental model.** Middleware executes in registration order. express.static maps a directory to URLs and handles cache headers and MIME types.

**Practice / active recall.** app.use(express.static(publicDir)); ensure secrets and source files are outside publicDir.

**My notes:** <!-- Add your own observations here. -->

### Lesson 253

**Serve the Frontend Files** · 1:04

**Concept and mental model.** Serve HTML, CSS and JavaScript from a dedicated public directory.

**Practice / active recall.** Open the app and check all resources in the Network tab.

**My notes:** <!-- Add your own observations here. -->

### Lesson 254

**Setting up the Routes** · 6:24

**Concept and mental model.** Define API routes before a catch-all fallback. Separate resource endpoints from frontend paths.

**Practice / active recall.** Implement GET /api/products and GET /api/categories.

**My notes:** <!-- Add your own observations here. -->

### Lesson 255

**Aside: Creating a DB Table** · 5:11

**Concept and mental model.** Create tables with primary keys, types and constraints that enforce invariants. SQLite uses dynamic typing unless STRICT tables are used.

**Practice / active recall.** CREATE TABLE products(id INTEGER PRIMARY KEY,name TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0)).

**My notes:** <!-- Add your own observations here. -->

### Lesson 256

**Setting up the Database** · 4:59

**Concept and mental model.** Initialize database connections and migrations before accepting traffic. Keep development database files out of version control when they contain data.

**Practice / active recall.** Run a migration twice and confirm schema is stable.

**My notes:** <!-- Add your own observations here. -->

### Lesson 257

**sqlite3 Methods Overview** · 2:41

**Concept and mental model.** sqlite3 callback methods differ: run for mutations, get for one row, all for multiple rows. Handle callback errors and avoid unbounded results.

**Practice / active recall.** Compare db.get and db.all using the same parameterized SELECT.

**My notes:** <!-- Add your own observations here. -->

### Lesson 258

**Aside: Adding Data to the Database** · 5:25

**Concept and mental model.** Use parameterized INSERT statements; seed data should be reproducible and separate from production data.

**Practice / active recall.** db.run('INSERT INTO products(name,price) VALUES (?,?)',['Notebook',100]).

**My notes:** <!-- Add your own observations here. -->

### Lesson 259

**seedTable.js** · 3:48

**Concept and mental model.** A seed script populates fixtures for local development; transactions avoid partially seeded datasets.

**Practice / active recall.** Seed twice using a defined reset or conflict policy; check row counts.

**My notes:** <!-- Add your own observations here. -->

### Lesson 260

**Aside: Getting our Data** · 3:13

**Concept and mental model.** Read data using explicit columns and bound values. Separate driver-specific result handling from HTTP.

**Practice / active recall.** SELECT id,name,price FROM products ORDER BY id LIMIT 50.

**My notes:** <!-- Add your own observations here. -->

### Lesson 261

**Populate the Dropdown** · 5:20

**Concept and mental model.** Populate dropdown options from distinct categories, with an explicit default and empty/error states.

**Practice / active recall.** Fetch categories, create options with textContent, and handle failed requests.

**My notes:** <!-- Add your own observations here. -->

### Lesson 262

**Getting All Products** · 2:42

**Concept and mental model.** Expose the product collection with a stable schema, deterministic order and sensible limits.

**Practice / active recall.** Compare GET /api/products with a direct SQL query over fixtures.

**My notes:** <!-- Add your own observations here. -->

### Lesson 263

**Wire Up the Dropdown** · 2:21

**Concept and mental model.** A dropdown changes the active filter; URLSearchParams encodes the selected value.

**Practice / active recall.** Fetch products on change; cancel or ignore stale responses when users change rapidly.

**My notes:** <!-- Add your own observations here. -->

### Lesson 264

**Add Search Functionality** · 3:40

**Concept and mental model.** Search input should be bounded and parameterized; LIKE wildcards require explicit handling when literal matching is intended.

**Practice / active recall.** Query WHERE name LIKE ? with a bound pattern; debounce input and handle empty queries.

**My notes:** <!-- Add your own observations here. -->

### Lesson 265

**Outro** · 1:09

**Concept and mental model.** Review static serving, database setup, routing and client filters.

**Practice / active recall.** Build one additional filter and test injection-shaped input in a local fixture.

**My notes:** <!-- Add your own observations here. -->

## Express / Authentication

### Lesson 266

**Intro** · 2:44

**Concept and mental model.** Authentication establishes identity; authorization decides permitted actions. A session-backed shop must protect each user's data on the server.

**Practice / active recall.** Sketch registration, login, cart access and logout.

**My notes:** <!-- Add your own observations here. -->

### Lesson 267

**Create a users table** · 2:23

**Concept and mental model.** A users table needs a stable primary key, unique login identifier and password hash, not plaintext.

**Practice / active recall.** Create users with UNIQUE(email) and NOT NULL password_hash.

**My notes:** <!-- Add your own observations here. -->

### Lesson 268

**The /register Route** · 4:50

**Concept and mental model.** Registration is a POST operation that validates inputs, hashes credentials and inserts under a uniqueness constraint.

**Practice / active recall.** Specify 201, 400 and duplicate-account behavior; avoid leaking sensitive fields.

**My notes:** <!-- Add your own observations here. -->

### Lesson 269

**Aside: Validation** · 5:16

**Concept and mental model.** Validate untrusted input against explicit schemas and limits. Client-side checks are for UX; server validation is authoritative.

**Practice / active recall.** Reject malformed email, empty password and unexpected fields.

**My notes:** <!-- Add your own observations here. -->

### Lesson 270

**Validate the User** · 7:01

**Concept and mental model.** Normalize identifiers consistently, enforce password length policy, and let DB uniqueness handle races.

**Practice / active recall.** Test two simultaneous registrations with the same normalized email.

**My notes:** <!-- Add your own observations here. -->

### Lesson 271

**Add user to DB** · 6:05

**Concept and mental model.** Insert the user using parameterized SQL, map duplicate errors safely and return a public DTO.

**Practice / active recall.** Verify stored records contain a hash and response excludes it.

**My notes:** <!-- Add your own observations here. -->

### Lesson 272

**Aside: Hash & bcrypt** · 5:09

**Concept and mental model.** Password hashing uses a slow one-way function with salt; bcrypt includes a salt and cost in its encoded hash.

**Practice / active recall.** Compare hash and verify operations; remember bcrypt's 72-byte input limit and consider Argon2id.

**My notes:** <!-- Add your own observations here. -->

### Lesson 273

**bcryptjs Demo** · 5:23

**Concept and mental model.** bcryptjs exposes hash and compare; asynchronous APIs avoid blocking in one long synchronous call but still consume CPU.

**Practice / active recall.** Hash a disposable password and compare correct/incorrect candidates.

**My notes:** <!-- Add your own observations here. -->

### Lesson 274

**Hash the password** · 2:28

**Concept and mental model.** Hash passwords before persistence using a benchmarked cost. Never log plaintext credentials or return hashes.

**Practice / active recall.** const hash=await bcrypt.hash(password,12); benchmark under representative load.

**My notes:** <!-- Add your own observations here. -->

### Lesson 275

**Aside: express-session** · 3:02

**Concept and mental model.** express-session stores session data server-side and sends a signed session ID cookie. Default MemoryStore is not suitable for production.

**Practice / active recall.** Trace Set-Cookie on login and session lookup on a subsequent request.

**My notes:** <!-- Add your own observations here. -->

### Lesson 276

**Add express-session** · 7:21

**Concept and mental model.** Configure a session secret, secure/httpOnly/sameSite cookies and an appropriate shared store. Regenerate session ID after login.

**Practice / active recall.** Test session fixation prevention and logout across two app instances.

**My notes:** <!-- Add your own observations here. -->

### Lesson 277

**Environment Variables** · 6:52

**Concept and mental model.** Environment variables separate deployment config from code. Validate required configuration on startup and manage secrets outside Git.

**Practice / active recall.** Read process.env.SESSION_SECRET and fail startup if missing; do not print it.

**My notes:** <!-- Add your own observations here. -->

### Lesson 278

**Display a User's Name** · 6:34

**Concept and mental model.** Expose a minimal authenticated user view; never trust a name or user ID supplied by the client for ownership.

**Practice / active recall.** Return a public profile from session userId and render with textContent.

**My notes:** <!-- Add your own observations here. -->

### Lesson 279

**Login** · 7:48

**Concept and mental model.** Login locates the user, verifies password and establishes a new session. Use generic failure responses and throttling.

**Practice / active recall.** Test valid credentials, wrong password and absent user; compare outward responses.

**My notes:** <!-- Add your own observations here. -->

### Lesson 280

**Add Logout Functionality** · 3:37

**Concept and mental model.** Logout destroys server-side session and clears the matching cookie. Cookie deletion alone may leave a valid session.

**Practice / active recall.** Destroy the session, clear cookie with matching attributes, and verify protected routes reject it.

**My notes:** <!-- Add your own observations here. -->

### Lesson 281

**Adding Cart Functionality** · 3:59

**Concept and mental model.** Cart operations belong to the authenticated user. Use product IDs and quantities, calculate authoritative prices server-side.

**Practice / active recall.** Model cart items with user_id, product_id and quantity.

**My notes:** <!-- Add your own observations here. -->

### Lesson 282

**Adding to cart_table** · 7:46

**Concept and mental model.** Use a unique user/product pair and atomic insert/update to avoid duplicate rows and lost quantity updates.

**Practice / active recall.** Test two concurrent additions and ensure quantity is correct.

**My notes:** <!-- Add your own observations here. -->

### Lesson 283

**The Cart Count** · 2:53

**Concept and mental model.** Cart count may mean distinct products or total quantity; define the contract explicitly.

**Practice / active recall.** Compare COUNT(*) and COALESCE(SUM(quantity),0) filtered by user_id.

**My notes:** <!-- Add your own observations here. -->

### Lesson 284

**Cart Page Challenge 1** · 4:34

**Concept and mental model.** Design the cart page to fetch the current user's items and render an empty state.

**Practice / active recall.** Practice the query joining cart items to products, scoped by session userId.

**My notes:** <!-- Add your own observations here. -->

### Lesson 285

**Cart Page Challenge 2** · 3:48

**Concept and mental model.** Implement quantity changes with validated positive integers, safe upper bounds and server-derived ownership.

**Practice / active recall.** Test zero, negative and excessively large values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 286

**Cart Page Challenge 3** · 1:47

**Concept and mental model.** Compute totals using integer minor currency units or decimal arithmetic. Handle deletion, unavailable products and refresh consistency.

**Practice / active recall.** Test cart total after increment, removal and concurrent price change.

**My notes:** <!-- Add your own observations here. -->

### Lesson 287

**Aside: Protected Routes** · 5:36

**Concept and mental model.** Protected routes require authenticated identity; resource-level checks enforce authorization. Middleware must stop processing on failure.

**Practice / active recall.** Return 401 for no session and 403 or policy-consistent 404 for forbidden resources.

**My notes:** <!-- Add your own observations here. -->

### Lesson 288

**Protecting Cart Routes** · 4:05

**Concept and mental model.** Apply authentication consistently to every cart read/write route. Never accept another user's ID as authority.

**Practice / active recall.** Attempt cross-user cart reads and writes using two local test accounts.

**My notes:** <!-- Add your own observations here. -->

### Lesson 289

**Solo Project: Dungeon Dice Duel** · 5:05

**Concept and mental model.** Build the Dungeon Dice Duel independently: define game rules, validation, identity and persistence contracts before code.

**Practice / active recall.** Test deterministic game logic, invalid moves and unauthorized access; document assumptions.

**My notes:** <!-- Add your own observations here. -->

### Lesson 290

**Outro** · 1:15

**Concept and mental model.** Review registration, credential verification, sessions and ownership.

**Practice / active recall.** Explain why a protected frontend button is not an authorization boundary.

**My notes:** <!-- Add your own observations here. -->

## Express / TypeScript & Express

### Lesson 291

**Intro to Express & TypeScript** · 1:42

**Concept and mental model.** TypeScript adds compile-time contracts to Express handlers and domain services; request data still needs runtime validation.

**Practice / active recall.** Identify boundaries where unknown input becomes a typed domain object.

**My notes:** <!-- Add your own observations here. -->

### Lesson 292

**Setting up a Express and TypeScript Environment** · 3:03

**Concept and mental model.** Choose a consistent TS/Node module system and install Express types where required.

**Practice / active recall.** npm install express; npm install -D typescript @types/node @types/express; check dependency compatibility.

**My notes:** <!-- Add your own observations here. -->

### Lesson 293

**Set up your environment** · 1:54

**Concept and mental model.** Set strict compiler settings and a reproducible build command.

**Practice / active recall.** npx tsc --init; align module and moduleResolution with runtime imports.

**My notes:** <!-- Add your own observations here. -->

### Lesson 294

**Setting up an Express & TypeScript project** · 3:07

**Concept and mental model.** Keep source and compiled output separate; model route and service contracts explicitly.

**Practice / active recall.** Create src/server.ts and configure outDir for compiled JS.

**My notes:** <!-- Add your own observations here. -->

### Lesson 295

**Running an Express & TypeScript project** · 2:59

**Concept and mental model.** Run TS through a compatible development runner or compile then execute JS.

**Practice / active recall.** npx tsc --noEmit and npm run build; verify production start uses built output.

**My notes:** <!-- Add your own observations here. -->

### Lesson 296

**Typing Express data** · 2:14

**Concept and mental model.** Type data structures near their domain source; avoid any and broad casts.

**Practice / active recall.** Define Startup with id, name and sector; create a typed fixture.

**My notes:** <!-- Add your own observations here. -->

### Lesson 297

**Restarting the Express server** · 3:45

**Concept and mental model.** Use a development watcher to restart on code changes; run type checking separately if transpilation skips it.

**Practice / active recall.** Edit a route and verify both restart and tsc --noEmit.

**My notes:** <!-- Add your own observations here. -->

### Lesson 298

**Typing the real data** · 4:15

**Concept and mental model.** Derive types from stable schemas rather than assuming arbitrary JSON conforms.

**Practice / active recall.** Model optional fields and validate a fixture with a missing property.

**My notes:** <!-- Add your own observations here. -->

### Lesson 299

**Request and Response types** · 2:46

**Concept and mental model.** Express Request and Response generics describe params, body, query and response types. They do not enforce runtime values.

**Practice / active recall.** Annotate a handler's response type and test a malformed request independently.

**My notes:** <!-- Add your own observations here. -->

### Lesson 300

**cors and TypeScript** · 2:42

**Concept and mental model.** CORS middleware types must match installed Express dependencies; configure policy rather than weakening TypeScript.

**Practice / active recall.** Install matching @types/cors if needed and type-check app.use(cors(options)).

**My notes:** <!-- Add your own observations here. -->

### Lesson 301

**Typing the 404 catch-all** · 2:03

**Concept and mental model.** A catch-all route returns a typed error object and correct 404 status. Route-pattern syntax differs between Express versions.

**Practice / active recall.** Use app.use for fallback without a wildcard pattern.

**My notes:** <!-- Add your own observations here. -->

### Lesson 302

**Automating the server restart** · 1:35

**Concept and mental model.** Automate restarts with a watch runner and keep type checking in scripts/CI.

**Practice / active recall.** Add dev, typecheck, build and start scripts; run each.

**My notes:** <!-- Add your own observations here. -->

### Lesson 303

**A more specific Response** · 2:26

**Concept and mental model.** Specify Response<T> for the public contract, including error alternatives as needed.

**Practice / active recall.** type ApiResult={data:Startup[]}|{error:string}; annotate the handler.

**My notes:** <!-- Add your own observations here. -->

### Lesson 304

**A more specific Request** · 3:35

**Concept and mental model.** Specify Request generics for route parameters and query shape, then narrow or validate actual inputs.

**Practice / active recall.** type Params={id:string}; use Request<Params> with runtime checks.

**My notes:** <!-- Add your own observations here. -->

### Lesson 305

**Non-existent IDs** · 2:25

**Concept and mental model.** A valid-looking ID may not exist. Distinguish malformed format from missing resource and avoid unsafe non-null assertions.

**Practice / active recall.** Test unknown valid IDs and return 404.

**My notes:** <!-- Add your own observations here. -->

### Lesson 306

**String query params** · 3:09

**Concept and mental model.** Query values can be strings, arrays or nested objects depending on parser configuration. Reject unexpected forms.

**Practice / active recall.** Test ?q=a&q=b and define a single-value policy.

**My notes:** <!-- Add your own observations here. -->

### Lesson 307

**An even more specific Request** · 2:41

**Concept and mental model.** Use precise request types to document expected query parameters after validation.

**Practice / active recall.** Define a search schema and pass parsed data to a typed service.

**My notes:** <!-- Add your own observations here. -->

### Lesson 308

**Boolean query params** · 3:30

**Concept and mental model.** Parse booleans explicitly; Boolean('false') is true.

**Practice / active recall.** Accept only 'true' or 'false'; test missing, false and invalid values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 309

**Number query params** · 3:03

**Concept and mental model.** Parse numbers using a strict numeric policy, finite checks and bounds; avoid permissive parseInt on '10abc'.

**Practice / active recall.** Validate page as a positive safe integer and limit within 1–100.

**My notes:** <!-- Add your own observations here. -->

### Lesson 310

**Separating concerns with Router** · 5:06

**Concept and mental model.** Use routers to group related endpoints and common middleware.

**Practice / active recall.** Mount a typed startup router at /api/startups and test full paths.

**My notes:** <!-- Add your own observations here. -->

### Lesson 311

**Separating concerns with controllers** · 3:56

**Concept and mental model.** Controllers translate HTTP to domain calls; services own business rules and persistence interfaces.

**Practice / active recall.** Extract listStartups(filters) and unit-test it without Express.

**My notes:** <!-- Add your own observations here. -->

### Lesson 312

**Adding and typing middleware** · 5:37

**Concept and mental model.** Middleware receives req, res and next; async failure behavior depends on Express version. Extend request types safely or use res.locals.

**Practice / active recall.** Type an authentication context and test that errors reach central handling.

**My notes:** <!-- Add your own observations here. -->

### Lesson 313

**Your own middleware** · 4:34

**Concept and mental model.** Write custom middleware for correlation IDs, validation or authorization. Ensure it responds or calls next exactly once.

**Practice / active recall.** Validate a header and pass a request ID to downstream logging.

**My notes:** <!-- Add your own observations here. -->

### Lesson 314

**Congratulations!** · 0:57

**Concept and mental model.** Review strict types, runtime validation, routers, controllers and middleware.

**Practice / active recall.** Compile with no errors and exercise success and error cases.

**My notes:** <!-- Add your own observations here. -->

## Nest

### Lesson 315

**Why NestJS?** · 3:10

**Concept and mental model.** NestJS provides modules, controllers, providers and dependency injection over supported HTTP adapters. It trades boilerplate for consistent structure.

**Practice / active recall.** Compare Nest's module boundaries with a modular Express app.

**My notes:** <!-- Add your own observations here. -->

### Lesson 316

**DevMatch - A Dating App For Developers** · 1:25

**Concept and mental model.** Model DevMatch profiles as resources with clear fields and ownership.

**Practice / active recall.** Define profile create/update/read contracts and constraints.

**My notes:** <!-- Add your own observations here. -->

### Lesson 317

**Setup** · 2:11

**Concept and mental model.** Create a Nest practice app and inspect its module, controller and service files.

**Practice / active recall.** Use the project's chosen Nest CLI version; run tests and start the development server.

**My notes:** <!-- Add your own observations here. -->

### Lesson 318

**Modules & Decorators** · 2:54

**Concept and mental model.** Modules register providers and controllers; decorators attach framework metadata. Imports/exports define dependency visibility.

**Practice / active recall.** Draw AppModule importing ProfilesModule and exporting a service only when needed.

**My notes:** <!-- Add your own observations here. -->

### Lesson 319

**Controller (GET) All Profiles** · 4:39

**Concept and mental model.** A controller maps HTTP GET requests to service methods and returns representations.

**Practice / active recall.** @Get() findAll(){return this.profilesService.findAll()}.

**My notes:** <!-- Add your own observations here. -->

### Lesson 320

**Controller (GET) Single Profile** · 2:22

**Concept and mental model.** Single-resource GET uses a path parameter; apply parsing and return NotFoundException when absent.

**Practice / active recall.** @Get(':id') findOne(@Param('id',ParseIntPipe) id:number) { return this.service.findOne(id); }.

**My notes:** <!-- Add your own observations here. -->

### Lesson 321

**Controller (POST)** · 6:08

**Concept and mental model.** POST consumes a DTO and delegates creation; validation pipes enforce runtime shape.

**Practice / active recall.** @Post() create(@Body() dto:CreateProfileDto){return this.service.create(dto)}.

**My notes:** <!-- Add your own observations here. -->

### Lesson 322

**Controller (PUT)** · 2:42

**Concept and mental model.** PUT generally represents replacement; PATCH represents partial changes. Align validation and idempotency with the selected method.

**Practice / active recall.** Define update semantics and test repeated identical requests.

**My notes:** <!-- Add your own observations here. -->

### Lesson 323

**Controller (DELETE)** · 3:15

**Concept and mental model.** DELETE removes a resource or marks it deleted; enforce ownership and clear repeated-delete policy.

**Practice / active recall.** Return 204 on success if no representation is needed.

**My notes:** <!-- Add your own observations here. -->

### Lesson 324

**Service (Get All Profiles)** · 3:19

**Concept and mental model.** A service contains application logic and can be injected into controllers. Keep transport details outside core rules when practical.

**Practice / active recall.** Implement findAll with an in-memory fixture, then replace storage via a repository.

**My notes:** <!-- Add your own observations here. -->

### Lesson 325

**Service (Get Single Profile)** · 3:47

**Concept and mental model.** Single-profile lookup should return a valid record or a documented not-found result/error.

**Practice / active recall.** Unit-test existing and absent IDs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 326

**Service (Create Profile)** · 9:10

**Concept and mental model.** Creation validates invariants, assigns an ID and persists atomically. Return a public representation.

**Practice / active recall.** Test duplicate constraints and confirm client-supplied IDs cannot override generated IDs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 327

**Service (Update Profile)** · 5:16

**Concept and mental model.** Update operations merge or replace permitted fields and handle concurrent modifications.

**Practice / active recall.** Test unknown ID and attempts to modify protected fields.

**My notes:** <!-- Add your own observations here. -->

### Lesson 328

**Service (Remove Profile)** · 3:54

**Concept and mental model.** Removal enforces ownership and dependent-resource rules. Soft deletion requires filtering and retention policies.

**Practice / active recall.** Verify removed profiles disappear from listing and lookup.

**My notes:** <!-- Add your own observations here. -->

### Lesson 329

**Exception Filters - Bubbling Up** · 7:15

**Concept and mental model.** Nest exception filters translate unhandled exceptions into HTTP responses. Unexpected failures should not expose stack traces.

**Practice / active recall.** Throw NotFoundException and compare response with an ordinary Error.

**My notes:** <!-- Add your own observations here. -->

### Lesson 330

**Exception Filters - Challenges** · 4:23

**Concept and mental model.** Practice mapping domain errors to appropriate transport errors.

**Practice / active recall.** Test validation failure, not-found and unexpected failure; preserve useful logs without exposing internals.

**My notes:** <!-- Add your own observations here. -->

### Lesson 331

**Handling exceptions in the controller** · 3:06

**Concept and mental model.** Controller-specific handling can add context, but avoid duplicating centralized error translation.

**Practice / active recall.** Compare a local try/catch with an exception filter; keep error schemas consistent.

**My notes:** <!-- Add your own observations here. -->

### Lesson 332

**Pipes (Transformation)** · 4:46

**Concept and mental model.** Pipes transform or validate arguments before the controller executes. Built-in ParseIntPipe rejects invalid integer text.

**Practice / active recall.** Request /profiles/abc and verify a 400 before service execution.

**My notes:** <!-- Add your own observations here. -->

### Lesson 333

**Pipes (Validation)** · 5:41

**Concept and mental model.** ValidationPipe can validate decorated DTO classes; configure whitelist and forbidden extra properties appropriately.

**Practice / active recall.** Test missing, invalid and unexpected fields; TypeScript interfaces alone lack runtime metadata.

**My notes:** <!-- Add your own observations here. -->

### Lesson 334

**Intro To Guards** · 3:29

**Concept and mental model.** Guards determine whether a request may proceed, often using authentication and authorization context.

**Practice / active recall.** Implement a test guard and verify both authenticated and forbidden cases.

**My notes:** <!-- Add your own observations here. -->

### Lesson 335

**Outro** · 3:17

**Concept and mental model.** Review module boundaries, dependency injection, DTOs, controllers, services, pipes and guards.

**Practice / active recall.** Explain how an incoming POST reaches validation, business logic and persistence.

**My notes:** <!-- Add your own observations here. -->

