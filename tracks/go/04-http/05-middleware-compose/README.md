# Middleware composition

Web frameworks run a request through a chain of functions (logging, auth, parsing) and then a final handler. Each middleware receives the context and a `next` function. Code before `next()` runs on the way in, code after it runs on the way out. This is the "onion" model of Express, Koa and Go's `func(http.Handler) http.Handler` wrappers.

## Your task

```go
type Ctx = map[string]any
type Next func() error
type Middleware func(ctx Ctx, next Next) error
func Compose(middlewares []Middleware, final func(ctx Ctx) error) func(ctx Ctx) error
```

- A middleware calls `next()` to run the rest of the chain and returns its error. It may return without calling `next()` to short-circuit.
- `final(ctx)` runs after the last middleware. With no middleware, the composed function just calls `final`.
- Calling `next()` twice from one middleware returns `ErrNextTwice` the second time (and must not run the rest of the chain again).
- Errors propagate outward through every layer, so an outer middleware can inspect or replace an error from an inner one.
- The composed function can be reused for many requests.

## Run

```bash
npm run go -- check 04.05
```

Background: [JavaScript version](../../../node/04-http/05-middleware-compose/README.md), [Express in production](../../../../guides/express-production-guide.md).
