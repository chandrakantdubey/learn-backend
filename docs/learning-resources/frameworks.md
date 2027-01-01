# Frameworks

This repository teaches the pieces that every backend framework is built from. Once you can write a router, validator, middleware chain and token check yourself, a framework stops being magic and becomes a set of defaults you can judge. Learn one framework per language from its official documentation, then read its source for the parts you wrote here.

Official documentation for common frameworks:

| Language | Framework | Notes |
|---|---|---|
| Python | [FastAPI](https://fastapi.tiangolo.com/) | type-hint driven, async, OpenAPI docs generated |
| Python | [Django](https://docs.djangoproject.com/en/stable/) | batteries included: ORM, admin, auth, migrations |
| Python | [Flask](https://flask.palletsprojects.com/) | small and explicit |
| Node.js | [Express](https://expressjs.com/) | the baseline most Node tutorials use ([guide](../../guides/express-production-guide.md)) |
| Node.js | [Fastify](https://fastify.dev/) | schema-driven, fast |
| Node.js | [NestJS](https://nestjs.com/) | structured, TypeScript first |
| Node.js | [Hono](https://hono.dev/) | small, runs on many runtimes |
| Go | standard library [`net/http`](https://pkg.go.dev/net/http) | enough for many services |
| Go | [Gin](https://gin-gonic.com/), [Echo](https://echo.labstack.com/) | routers and middleware |
| Java | [Spring guides](https://spring.io/guides) | the dominant enterprise framework |
| Rust | [Axum](https://docs.rs/axum/latest/axum/) | built on Tokio and Tower |
| C# | [ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/) | |
| Ruby | [Rails](https://rubyonrails.org/) | |
| PHP | [Laravel](https://laravel.com/docs) | |

## How to learn one

1. Build the same small API you built here (notes, validation, auth, pagination) in the framework.
2. Map every framework feature to the lesson that shows its mechanism: routing ([04.03](../../tracks/node/04-http/03-router/README.md)), middleware ([04.05](../../tracks/node/04-http/05-middleware-compose/README.md)), validation ([05.01](../../tracks/node/05-api-design/01-input-validation/README.md)), auth ([07](../../curriculum/security/README.md)), migrations ([06.08](../../tracks/node/06-databases/08-migrations/README.md)).
3. Find what the framework does not do for you: authorization checks per resource, idempotency, timeouts, graceful shutdown, observability.
4. Read how it fails: error handling, request size limits, default timeouts, what is logged.

Framework-specific tracks can be added later: see [adding a language or framework](../adding-a-language.md).
