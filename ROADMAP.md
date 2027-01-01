# Roadmap

The course is complete as published: a shared curriculum of 13 modules taught in Node.js (62 lessons), Python (62) and Go (55), 17 projects, guides, 12 system design write-ups, templates and a curated resource library. This file lists what is deliberately left for later, so contributions have a clear target.

## Open work

| Area | What is missing | Notes |
|---|---|---|
| Projects in other languages | The 17 [projects](projects/) exist only in Node.js | Their READMEs describe byte formats, protocols and contracts in language-neutral terms. A port needs its own acceptance tests. Good first ports: `cron-scheduler`, `kv-store`, `redis-server`, `raft-consensus` |
| SQL in Go | Go has no lessons 06.01 to 06.07 | Needs a driver (for example `modernc.org/sqlite`), which breaks the no-dependency rule. Could live in an optional track (`"optional": true` in `track.json`) |
| More languages | TypeScript, Rust, Java, Kotlin, C#, Ruby, PHP, Elixir | Follow [adding a language or framework](docs/adding-a-language.md) |
| Framework tracks | FastAPI, Django, Express, Fastify, NestJS, Gin, Spring Boot, Axum | Use optional tracks so `npm run verify` stays dependency-free |
| More AI lessons | Reranking and hybrid search fusion, prompt injection test suites, token budgeting, semantic caching | Extend module 13 and the Python and Go tracks together |
| Diagrams | Sequence, state and architecture diagrams across lessons, guides, designs and projects | Planned in [docs/plans/diagrams.md](docs/plans/diagrams.md) |
| Links | Some sites block automated checks or were unreachable when last checked | See the notes in [docs/resources.md](docs/resources.md) and re-run a link check before each release |

## How to contribute

Read [CONTRIBUTING.md](CONTRIBUTING.md). Every lesson needs a README with exact behavior, a starter that fails, a solution that passes and deterministic tests. `npm run verify` must pass.
