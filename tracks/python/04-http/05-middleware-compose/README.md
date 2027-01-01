# Middleware composition

Web frameworks run a request through a chain of functions (logging, auth, parsing) and then a final handler. Each middleware receives the context and a `next` function. Code before `next()` runs on the way in, code after it runs on the way out. This is the "onion" model of Express, Koa and ASGI/WSGI stacks.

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
