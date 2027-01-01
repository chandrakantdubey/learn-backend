# Roadmap

The course is complete as published: 62 Node.js lessons in 13 modules, 17 projects, Python (45) and Go (42) lesson tracks, guides, 12 system design write-ups, templates and a curated resource library. This file lists what is deliberately left for later, so contributions have a clear target.

## Open work

| Area | What is missing | Notes |
|---|---|---|
| Projects in other languages | The 17 [projects](projects/) exist only in Node.js | Their READMEs describe byte formats, protocols and contracts in language-neutral terms. A port needs its own acceptance tests. Good first ports: `cron-scheduler`, `kv-store`, `redis-server`, `raft-consensus` |
| SQL in Go | Go has no SQL lessons | Needs a driver (for example `modernc.org/sqlite`), which breaks the no-dependency rule. Could live in an optional track (`"optional": true` in `track.json`) |
| Remaining Node.js-only lessons | Promises, the event loop, raw `node:http` server and request body lessons have no Python or Go twin | The closest equivalents are already covered: `asyncio` and `context` (34), WSGI and `net/http` (38) |
| More languages | TypeScript, Rust, Java, Kotlin, C#, Ruby, PHP, Elixir | Follow [adding a language or framework](docs/adding-a-language.md) |
| Framework tracks | FastAPI, Django, Express, Fastify, NestJS, Gin, Spring Boot, Axum | Use optional tracks so `npm run verify` stays dependency-free |
| More AI lessons | Reranking and hybrid search fusion, prompt injection test suites, token budgeting, semantic caching | Extend module 13 and the Python and Go tracks together |
| Links | Some sites block automated checks or were unreachable when last checked | See the notes in [docs/resources.md](docs/resources.md) and re-run a link check before each release |

## How to contribute

Read [CONTRIBUTING.md](CONTRIBUTING.md). Every lesson needs a README with exact behavior, a starter that fails, a solution that passes and deterministic tests. `npm run verify` must pass.
