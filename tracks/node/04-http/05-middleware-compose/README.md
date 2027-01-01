# Middleware composition

Middleware is a function that runs before and after the rest of the pipeline: logging, auth, body parsing, error handling, timing. Express and Koa both reduce a list of such functions into one. Koa's form is the clearest: `async (ctx, next) => { ...before; await next(); ...after }`.

<!-- diagram:04-http/05-middleware-compose -->
*Figure: middleware runs like an onion. Each layer runs code before calling `next`, the handler runs in the middle, and the layers finish in reverse order. A layer that does not call `next` short-circuits the rest.*

```mermaid
sequenceDiagram
    participant C as Client
    participant L as logging
    participant A as auth
    participant H as handler
    C->>L: request
    L->>A: next()
    A->>H: next()
    H-->>A: response
    A-->>L: returns
    L-->>C: response (and log line)
    Note over A: without a valid token,<br>auth returns 401 and never calls next()
```
<!-- /diagram:04-http/05-middleware-compose -->

## Concepts

- `next()` runs the rest of the chain and returns a promise. Code after `await next()` runs on the way back out, in reverse order ("onion" model).
- A middleware that does not call `next()` ends the chain; later middleware never run.
- Calling `next()` twice in one middleware is a bug (the rest of the chain would run twice). Detect it and reject.
- A synchronous throw and a rejected promise must both end up as a rejection of the composed function, so one `try/catch` in an outer middleware can handle both.
- `compose(list)` returns `(ctx, last) => Promise`. `last` is an optional function run after the final middleware (the route handler).

```js
app.use(async (ctx, next) => { const t = Date.now(); await next(); ctx.ms = Date.now() - t; });
```

## Your task

Implement `compose(middlewares)`:

- Throws `TypeError` immediately if `middlewares` is not an array of functions.
- Returns `async function run(ctx, last)`; `last(ctx)` is called as the terminal `next` if provided.
- `next()` called twice in the same middleware rejects with an `Error` whose message contains `next() called multiple times`.
- Errors thrown by any middleware (sync or async) reject the whole call and can be caught by an earlier middleware around `await next()`.

## Run

```bash
npm run check -- 04.05
```

## Going deeper

[Raw HTTP server guide](../../../../guides/node-http-server-guide.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
