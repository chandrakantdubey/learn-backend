# Middleware composition

Web frameworks run a request through a chain of functions (logging, auth, parsing) and then a final handler. Each middleware receives the context and a `next` function. Code before `next()` runs on the way in, code after it runs on the way out. This is the "onion" model of Express, Koa and ASGI/WSGI stacks.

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

## Your task

`compose(middlewares, final)` returns a function `run(ctx)`:

- A middleware is `mw(ctx, next)`. Calling `next()` runs the rest of the chain and returns its result. A middleware may return without calling `next()` to short-circuit. What the middleware returns is the result of its layer.
- `final(ctx)` runs after the last middleware.
- With no middleware, `run(ctx)` returns `final(ctx)`.
- Calling `next()` twice in the same middleware raises `RuntimeError("next() called multiple times")`.
- Exceptions propagate outward through every layer, so an outer middleware can catch an error raised by an inner one.
- `compose` must not copy or alter `ctx`. The same `run` can be used for many requests.

## Run

```bash
npm run py -- check 04.05
```

Background: [JavaScript version](../../../node/04-http/05-middleware-compose/README.md), [Express in production](../../../../guides/express-production-guide.md).
