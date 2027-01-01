# Plan: diagrams across the course

Status: **done**. The plan below is kept as the record of what was built and why.

## Outcome

- Format: `mermaid` code blocks. GitHub renders them natively. The site loads a vendored, pinned copy of Mermaid 11.17.2 from `tools/site/vendor/mermaid/` (MIT license, integrity hash checked against npm) only on pages that contain a diagram, and re-renders them when the reader switches between the light and dark themes.
- Byte layouts (DNS header, WebSocket frame, RESP, record formats) stay as `text` blocks.
- 285 diagrams in total. 39 of them are shared lesson diagrams in `curriculum/diagrams/`, each synced into the Node.js, Python and Go lessons that cover the topic.
- Checks: `node tools/diagrams.mjs --check` (part of `npm run verify`) fails on a stale synced copy, a marker with no source, a missing caption or a `;` in a sequence diagram. `node tools/check-diagrams.mjs` renders every built page in headless Chrome and fails on any Mermaid error. CI runs it in both themes.

## Goal

Add diagrams wherever a picture explains faster than prose: request flows, state machines, data flows, protocol exchanges and system architectures. Diagrams **supplement** the text. Every page must still make sense without them.

## Requirements

1. **Renders on GitHub and on the website.** Most readers arrive through GitHub.
2. **Diagrams are text in the repository.** Reviewable in pull requests, easy to change, no binary design files to keep in sync.
3. **No install for learners.** The repository keeps its "standard library only" rule for everything a learner runs.
4. **One source per diagram.** A diagram for a shared topic, such as the router, is written once and shown in the Node.js, Python and Go lessons and on the concept page.
5. **Accessible.** Every diagram has a one-sentence caption that states its point. It works in the light and dark site themes.
6. **Checked.** `npm run verify` fails on a broken diagram reference, a missing caption or an out-of-date synced copy.

## Format decision

| Option | Renders on GitHub | Renders on the site | Authoring | Fit |
|---|---|---|---|---|
| **Mermaid code blocks** | yes, natively | needs Mermaid's JavaScript in the browser | text, widely known, live editor at mermaid.live | **recommended** |
| Hand-written SVG files | yes (as images) | yes | slow to write and review | for the few diagrams Mermaid cannot draw |
| ASCII in `text` blocks (today) | yes | yes | quick | keep for byte layouts and tiny sketches |
| A custom diagram language and SVG generator in `tools/` | only if the SVG is committed | yes | new syntax to learn, maintenance cost | rejected |
| Mermaid CLI producing committed SVG | yes | yes | needs Puppeteer and Chromium for maintainers | rejected: heavy toolchain, generated files in every PR |

**Proposal:** write diagrams as `mermaid` code blocks. On the website, load a pinned copy of Mermaid (MIT license) from `tools/site/vendor/mermaid.min.js`, only on pages that contain a diagram. Without JavaScript the reader sees the Mermaid source, which is still readable. Keep `text` blocks for byte layouts such as DNS headers, WebSocket frames and RESP, because exact bit offsets read better as tables.

Decision for the maintainer: vendor the Mermaid file (about 3 MB in the repository, fully offline) or load it from a CDN with a pinned version and subresource integrity hash (no file in the repository, needs network access for the site only). **Recommended: vendor it**, so the site and its screenshots work offline and in CI.

## Diagram kinds

| Kind | Mermaid type | Use for |
|---|---|---|
| Sequence | `sequenceDiagram` | request and response exchanges, retries, webhooks, OAuth-style flows, SMTP, outbox relay, saga compensation |
| State machine | `stateDiagram-v2` | circuit breaker, job lifecycle, Raft roles, subscription billing, WebSocket close handshake, payment states |
| Flow | `flowchart LR` or `flowchart TD` | middleware onion, request pipeline, decision rules (authorization, CORS), RAG ingestion and query |
| Architecture | `flowchart` with `subgraph` | system designs, service boundaries, data stores, queues |
| Timeline | `gantt` or sequence | latency breakdown, rollout steps, migration expand and contract |
| Structure | `classDiagram` or `erDiagram` | database schemas (06), entity relations in projects |

## Style guide (to add to CONTRIBUTING.md in phase 0)

- One idea per diagram. At most about 12 nodes. Split larger diagrams.
- Left-to-right for flows, top-down for hierarchies and state machines.
- Label every arrow with what travels on it (`POST /orders`, `200 + ETag`, `event order.placed`).
- Use the same names as the text and the code (`Router`, `resolve`, `token bucket`).
- Show the failure path, not only the happy path, when the lesson is about failure.
- Do not set colors in the source. The site applies one theme for light and dark mode.
- A caption line directly above the block: `*Figure: the breaker opens after 3 failures and probes once after the timeout.*`

## Single source for shared diagrams

A diagram that belongs to a shared topic lives in one file and is copied into every page that needs it, using the same generated-section mechanism as the coverage tables:

```text
curriculum/diagrams/04-http/03-router.md        the caption and the mermaid block (source of truth)

tracks/node/04-http/03-router/README.md          <!-- diagram:04-http/03-router -->
tracks/python/04-http/03-router/README.md        ...copied content...
tracks/go/04-http/03-router/README.md            <!-- /diagram:04-http/03-router -->
curriculum/04-http.md
```

`tools/diagrams.mjs` copies each source into every marked section (`npm run diagrams`). With `--check`, used by `npm run verify`, it fails when a copy is stale, a marker names a missing source, or a source has no caption. Language-specific diagrams (modules 01 to 03, or a Go-only pipeline picture) are written directly in the page.

## Phases

### Phase 0: foundations

- `tools/site/vendor/mermaid.min.js` (pinned version, license file next to it). The site builder detects `mermaid` blocks, emits `<pre class="mermaid">` and adds the script only on those pages. It also adds a theme hook for light and dark mode.
- `tools/diagrams.mjs` with sync and `--check`. Hook it into `npm run verify` and `npm run coverage`.
- Style guide section in `CONTRIBUTING.md` and a diagram template in `tracks/_template/`.
- One pilot diagram end to end (09.02 circuit breaker state machine), checked on GitHub, on the site in both themes, on mobile width and with JavaScript disabled.
- Exit criterion: the pilot renders in all four views and `npm run verify` catches a deliberately broken copy.

### Phase 1: orientation (about 4 diagrams)

- Root `README.md` and `curriculum/README.md`: how curriculum, tracks, lessons and projects fit together.
- `docs/study-plan.md`: the learning path from modules to projects.
- `docs/adding-a-language.md`: what a contributor adds and which tools pick it up.

### Phase 2: curriculum concept pages (10 pages, 10 to 15 diagrams)

| Page | Diagram |
|---|---|
| 04 HTTP | one request through parse, route, middleware, handler and response |
| 05 API design | request validation and idempotency-key decision flow |
| 06 Databases | the shop schema as an ER diagram, transaction boundary around a transfer |
| 07 Security | authentication versus authorization, where each check happens |
| 08 Testing | system under test with injected fakes, saga compensation path |
| 09 Reliability | retry, breaker and queue around a failing dependency |
| 10 Operations | logs, metrics and health checks flowing to their consumers |
| 11 Distributed | hash ring with virtual nodes, vector clock exchange |
| 12 Performance | latency versus utilization curve (as a table plus a chart image or `xychart-beta`) |
| 13 AI | RAG ingestion and query, agent loop with validation |

### Phase 3: architecture write-ups (12 designs, about 3 each, 36 diagrams)

Every design in `docs/architecture/` gets the same three: **system context** (components, stores, queues), **the key flow** as a sequence diagram, and **the main failure path** (what happens when the critical dependency is down). The estimation primer gets a table-to-diagram of request volume to capacity.

### Phase 4: guides (18 guides, about 40 diagrams)

Priority order: resilience patterns, async work and messaging, distributed systems, identity and authorization, data and transactions, observability and SLOs, AI backends, storage engines (B-tree versus LSM), scalability and caching, delivery and migrations (expand and contract timeline), then the rest. Each guide gets 2 to 4 diagrams where a section describes a flow or a state.

### Phase 5: lessons (shared sources, about 35 diagrams, each shown in 2 or 3 languages)

Only lessons where a flow, state or structure is the point. Written once in `curriculum/diagrams/`, synced into every language:

| Module | Lessons with a diagram |
|---|---|
| 04 HTTP | 01 message on the wire, 03 route matching and 404 versus 405, 04 body checks in order, 05 middleware onion, 07 conditional request and 304 |
| 05 API design | 02 cursor pagination versus offset under inserts, 04 idempotency key states, 05 token bucket refill, 06 merge patch and version conflict |
| 06 Databases | 02 join types, 04 schema ER, 06 transfer transaction and rollback, 07 index lookup versus scan, 08 migration runner decisions |
| 07 Security | 01 hash and verify with salt, 02 cookie attributes and where they apply, 03 token sign and verify, 04 authorization decision order, 05 SSRF check order, 06 CORS preflight, 07 webhook signature and replay window |
| 08 Testing | 01 mutants and the checks that kill them, 02 checkout saga with compensation |
| 09 Reliability | 01 job lifecycle with visibility timeout, 02 breaker states, 03 cache miss with single-flight, 04 shutdown drain, 05 outbox relay and inbox dedup |
| 10 Operations | 01 log redaction pipeline, 03 liveness versus readiness |
| 11 Distributed | 01 hash ring, 03 vector clocks, 04 OR-Set merge |
| 12 Performance | 01 histogram buckets, 02 queue simulation timeline |
| 13 AI | 01 filtered vector search, 02 overlapping chunks, 03 agent loop, 04 eval gate |

Language-specific modules 01 to 03 get diagrams per language where useful: Node.js and Python event loop order (02.05), Go pipeline stages and cancellation (02.04), error group cancellation (02.05), atomic write via temp file and rename (03.02, all three).

### Phase 6: projects (17 projects, about 35 diagrams)

| Project | Diagrams |
|---|---|
| websocket-server | handshake sequence, close handshake state machine (frame layout stays a byte table) |
| redis-server | command pipeline, expiry on read |
| dns-server | query and response flow, name compression pointer example |
| smtp-mail | SMTP dialogue sequence, retry queue states |
| llm-client | SSE stream parsing, tool-call loop |
| reverse-proxy | request routing with health ejection and retry |
| auth-service | sign-up and verification, refresh-token rotation and reuse detection, password reset |
| billing | subscription state machine, dunning timeline |
| reservation-api | hold, confirm and expire states |
| cron-scheduler | tick loop with overlap protection |
| kv-store | append log, index and compaction |
| raft-consensus | role state machine, election sequence, log replication |
| mini-git | object graph (blob, tree, commit) |
| search-engine | indexing and query pipeline |
| order-book | matching flow and book structure |
| interpreter | scanner, parser, evaluator pipeline |
| multiplayer-game | tick, input and snapshot loop |

### Phase 7: review

- Read every page with diagrams on GitHub, the site (light and dark), mobile width and without JavaScript.
- Check captions against the text: a diagram that contradicts its page is a bug.
- Update `ROADMAP.md` and mark this plan done.

## Size and order

About 170 diagrams in total. A practical order is 0, 1, 2, then 5 (lessons are where learners spend their time), then 3, 4 and 6. Phases 2 to 6 split cleanly into pull requests per page or per module, which makes them good contributor tasks.

## Decisions taken

1. Mermaid is vendored in the repository, not loaded from a CDN.
2. CI renders every diagram in headless Chrome with `tools/check-diagrams.mjs`, which uses the same vendored Mermaid as the site. No Mermaid CLI or Puppeteer is needed.
3. Byte layouts stay as `text` blocks.
