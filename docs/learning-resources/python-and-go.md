# Python and Go

Resources for working through the [Python and Go tracks](../../tracks/README.md). Both languages are used for backend services for different reasons: Python for fast iteration, data work and a huge library ecosystem; Go for simple deployment, predictable performance and first-class concurrency. Learn one well first, then read the other to see which ideas carry over.

## Python

What to learn, in order: the language and data model, packaging and virtual environments, the standard library (`json`, `sqlite3`, `hashlib`, `hmac`, `asyncio`, `logging`, `unittest`), type hints, WSGI and ASGI, then a framework.

- [The Python tutorial](https://docs.python.org/3/tutorial/) and the [standard library reference](https://docs.python.org/3/library/index.html): the official, free starting point.
- [`asyncio` tasks and timeouts](https://docs.python.org/3/library/asyncio-task.html): the reference for the [timeouts lesson](../../tracks/python/34-timeouts-and-cancellation/README.md).
- [`sqlite3`](https://docs.python.org/3/library/sqlite3.html): used by the SQL lessons 39 to 41.
- [`hashlib`](https://docs.python.org/3/library/hashlib.html), [`hmac`](https://docs.python.org/3/library/hmac.html) and [`secrets`](https://docs.python.org/3/library/secrets.html): password hashing, signing and tokens.
- [PEP 3333 (WSGI)](https://peps.python.org/pep-3333/): the contract behind lesson 38 and every Python web framework. [`wsgiref`](https://docs.python.org/3/library/wsgiref.html) is the reference server.
- [Logging HOWTO](https://docs.python.org/3/howto/logging.html), [`unittest`](https://docs.python.org/3/library/unittest.html) and [pytest](https://docs.pytest.org/en/stable/).
- [PEP 8](https://peps.python.org/pep-0008/) (style), [PEP 20](https://peps.python.org/pep-0020/) (the Zen of Python) and [PEP 484](https://peps.python.org/pep-0484/) (type hints).
- [Architecture Patterns with Python](https://www.cosmicpython.com/book/preface.html): free online book on repositories, units of work, events and message buses, directly relevant to the outbox lesson.
- [FastAPI](https://fastapi.tiangolo.com/): a modern framework built on type hints and ASGI. Read it after you can write the WSGI lesson by hand.
- Videos: [mCoding](https://www.youtube.com/@mCoding) (language internals and good practice), [ArjanCodes](https://www.youtube.com/@ArjanCodes) (design), [anthonywritescode](https://www.youtube.com/@anthonywritescode) (tooling and testing).

## Go

What to learn, in order: the tour, the type system and interfaces, errors as values, goroutines and channels, `context`, `net/http`, testing and benchmarks, then profiling.

- [A Tour of Go](https://go.dev/tour/), [Go documentation](https://go.dev/doc/) and [Effective Go](https://go.dev/doc/effective_go).
- [Go by Example](https://gobyexample.com/): short runnable snippets for every standard feature.
- [Learn Go with Tests](https://quii.gitbook.io/learn-go-with-tests): the same tests-first style as this course.
- [100 Go Mistakes](https://100go.co/): common bugs and their fixes, indexed by topic.
- [Go Proverbs](https://go-proverbs.github.io/) for the design taste behind the language.
- Concurrency: [Go Concurrency Patterns](https://go.dev/talks/2012/concurrency.slide), [Concurrency is not parallelism](https://go.dev/blog/waza-talk), [Pipelines and cancellation](https://go.dev/blog/pipelines), [Go Concurrency Patterns: Context](https://go.dev/blog/context) and the [race detector](https://go.dev/doc/articles/race_detector) (used by the track's `verify`).
- [`net/http`](https://pkg.go.dev/net/http) and [`net/http/httptest`](https://pkg.go.dev/net/http/httptest): the standard server and how to test handlers without sockets (lesson 38).
- [`context`](https://pkg.go.dev/context), [`testing`](https://pkg.go.dev/testing), [`log/slog`](https://pkg.go.dev/log/slog) and its [announcement](https://go.dev/blog/slog), [`crypto/hmac`](https://pkg.go.dev/crypto/hmac).
- [Accessing relational databases](https://go.dev/doc/database/): `database/sql` and drivers, which the standard library leaves to third-party packages.
- [Organizing a Go module](https://go.dev/doc/modules/layout) and [Go security best practices](https://go.dev/doc/security/best-practices).
- Videos: [GopherCon and Gopher Academy talks](https://www.youtube.com/@GopherAcademy).

## Practice in this repository

| Topic | Python | Go |
|---|---|---|
| Concurrency and cancellation | [10](../../tracks/python/10-bounded-concurrency/README.md), [34](../../tracks/python/34-timeouts-and-cancellation/README.md) | [10](../../tracks/go/10-bounded-concurrency/README.md), [34](../../tracks/go/34-timeouts-and-cancellation/README.md) |
| HTTP | [16](../../tracks/python/16-http-request-parser/README.md), [38](../../tracks/python/38-http-api-handler/README.md) | [16](../../tracks/go/16-http-request-parser/README.md), [38](../../tracks/go/38-http-api-handler/README.md) |
| Security | [03](../../tracks/python/03-signed-tokens/README.md), [26](../../tracks/python/26-safe-paths-and-urls/README.md), [31](../../tracks/python/31-password-hashing/README.md) | [03](../../tracks/go/03-signed-tokens/README.md), [26](../../tracks/go/26-safe-paths-and-urls/README.md), [31](../../tracks/go/31-password-hashing/README.md) |
| Reliability | [08](../../tracks/python/08-circuit-breaker/README.md), [18](../../tracks/python/18-job-queue/README.md), [33](../../tracks/python/33-outbox-and-inbox/README.md) | [08](../../tracks/go/08-circuit-breaker/README.md), [18](../../tracks/go/18-job-queue/README.md), [33](../../tracks/go/33-outbox-and-inbox/README.md) |
| Databases | [39 to 41](../../tracks/python/39-sql-queries/README.md), [37](../../tracks/python/37-migrations-runner/README.md) | [37](../../tracks/go/37-migrations-runner/README.md) |
