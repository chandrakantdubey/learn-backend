# Projects

Seventeen projects, each graded by an acceptance suite you make pass. Every project folder has a `README.md` with background and the exact contract, and one folder per language: `node/`, `python/` and `go/`. Each language folder has a `README.md` with the API in that language, a `starter/` you edit, a `reference/` solution to compare with afterwards, and a `test/` suite.

```bash
npm run projects                          # list
npm run project -- websocket-server                  # Node.js: run the suite against node/starter/
npm run project -- websocket-server --lang python    # Python: python/starter/
npm run project -- websocket-server --lang go        # Go: go/starter/
npm run project -- websocket-server --reference      # run it against the reference solution
```

Difficulty is relative to the lessons: **M** needs the lessons listed and a few hours of focus, **H** is a day or more of work. Estimates assume you have done the prerequisite lessons.

## Protocols from raw bytes

| Project | You build | Level | Hours | Prerequisite lessons | Skills |
|---|---|---|---|---|---|
| [websocket-server](../projects/websocket-server/README.md) | RFC 6455 handshake, frame codec, masking, fragmentation, ping/pong, close handshake, a chat server | H | 8-12 | [03.05](../tracks/node/03-node/05-binary-framing), [04.01](../tracks/node/04-http/01-http-messages), [04.02](../tracks/node/04-http/02-raw-server) | binary parsing, state machines, `Buffer`, upgrade handshakes |
| [redis-server](../projects/redis-server/README.md) | RESP2 parser and a Redis-compatible server: strings, lists, hashes, TTLs, pipelining | M | 6-10 | [03.03](../tracks/node/03-node/03-streams), [03.05](../tracks/node/03-node/05-binary-framing) | incremental parsing, TCP, data structures, expiry |
| [dns-server](../projects/dns-server/README.md) | DNS message codec with name compression, an authoritative UDP server | H | 8-12 | [03.05](../tracks/node/03-node/05-binary-framing) | big-endian binary formats, UDP, defensive parsing |
| [smtp-mail](../projects/smtp-mail/README.md) | MIME message builder, raw SMTP client, retry queue | H | 8-12 | [02.03](../tracks/node/02-async/03-retry-with-backoff), [03.05](../tracks/node/03-node/05-binary-framing), [07.05](../tracks/node/07-security/05-untrusted-input) | text protocols, encodings, header injection, error taxonomy |
| [llm-client](../projects/llm-client/README.md) | SSE parser, streaming chat client, tool-calling agent loop, retries, structured output | M | 6-10 | [02.03](../tracks/node/02-async/03-retry-with-backoff), [02.04](../tracks/node/02-async/04-cancellation), [03.03](../tracks/node/03-node/03-streams) | streaming, cancellation, backoff, validating model output |
| [reverse-proxy](../projects/reverse-proxy/README.md) | Load-balancing HTTP proxy with health ejection, retries and streaming | H | 8-12 | [04.02](../tracks/node/04-http/02-raw-server), [09.02](../tracks/node/09-reliability/02-circuit-breaker), [09.04](../tracks/node/09-reliability/04-graceful-shutdown) | streams and backpressure, headers, failure handling |

## SaaS building blocks

| Project | You build | Level | Hours | Prerequisite lessons | Skills |
|---|---|---|---|---|---|
| [reservation-api](../projects/reservation-api/README.md) | Oversell-proof, idempotent inventory API | M | 8-12 | [05.04](../tracks/node/05-api-design/04-idempotency), [06.06](../tracks/node/06-databases/06-transactions), [07.04](../tracks/node/07-security/04-authorization) | transactions, idempotency, authorization, pagination |
| [auth-service](../projects/auth-service/README.md) | Sign-up, verification, login lockout, refresh-token rotation, password reset, TOTP 2FA, API keys, organizations with roles | H | 16-24 | [07.01](../tracks/node/07-security/01-password-hashing) to [07.04](../tracks/node/07-security/04-authorization), [06.06](../tracks/node/06-databases/06-transactions) | the whole identity stack, secrets at rest, RBAC, tenant isolation |
| [billing](../projects/billing/README.md) | Subscriptions, trials, proration, account credit, dunning | M | 8-12 | [05.04](../tracks/node/05-api-design/04-idempotency), [09.05](../tracks/node/09-reliability/05-outbox-and-inbox) | state machines, money as integers, idempotent charging |
| [cron-scheduler](../projects/cron-scheduler/README.md) | Cron parser, next-run calculation, overlap-safe scheduler | M | 5-8 | [02.03](../tracks/node/02-async/03-retry-with-backoff), [09.01](../tracks/node/09-reliability/01-job-queue) | calendar arithmetic, injected clocks, job isolation |

## Data systems

| Project | You build | Level | Hours | Prerequisite lessons | Skills |
|---|---|---|---|---|---|
| [raft-consensus](../projects/raft-consensus/README.md) | Raft node: leader election, log replication, persistence | H | 14-24 | [11.03](../tracks/node/11-distributed/03-logical-clocks), [09.01](../tracks/node/09-reliability/01-job-queue) | consensus, terms and quorums, log matching, crash recovery, deterministic simulation |
| [kv-store](../projects/kv-store/README.md) | Append-only key-value database with checksums, crash recovery, compaction | M | 5-8 | [03.02](../tracks/node/03-node/02-files-and-atomic-writes), [03.05](../tracks/node/03-node/05-binary-framing) | storage formats, CRC, torn writes, atomic rename |
| [mini-git](../projects/mini-git/README.md) | Content-addressable object store compatible with real Git | M | 6-10 | [03.02](../tracks/node/03-node/02-files-and-atomic-writes) | hashing, zlib, trees, commits, interoperability |
| [search-engine](../projects/search-engine/README.md) | Inverted index, BM25 ranking, phrase and boolean queries, snippets | M-H | 8-12 | [01.01](../tracks/node/01-javascript/01-reshaping-data) | information retrieval, ranking maths, text analysis |
| [order-book](../projects/order-book/README.md) | Matching engine, funds ledger, candlesticks | M-H | 8-12 | [06.06](../tracks/node/06-databases/06-transactions), [05.01](../tracks/node/05-api-design/01-input-validation) | price-time priority, invariants, property-style testing |

## Languages and games

| Project | You build | Level | Hours | Prerequisite lessons | Skills |
|---|---|---|---|---|---|
| [interpreter](../projects/interpreter/README.md) | A scripting language: scanner, parser, closures, sandbox limits | H | 12-20 | [01.02](../tracks/node/01-javascript/02-error-model), [01.04](../tracks/node/01-javascript/04-closures-and-caching) | recursive descent, environments, error reporting, sandboxing |
| [multiplayer-game](../projects/multiplayer-game/README.md) | Authoritative deterministic game server with snapshots and interest management | H | 10-16 | [03.05](../tracks/node/03-node/05-binary-framing), [05.05](../tracks/node/05-api-design/05-rate-limiting) | simulation, determinism, netcode, anti-cheat |

## Suggested orders

- **Networking first:** redis-server, websocket-server, reverse-proxy, dns-server, smtp-mail.
- **Product backend:** reservation-api, auth-service, billing, cron-scheduler, llm-client.
- **Computer science depth:** kv-store, mini-git, search-engine, interpreter, order-book.
- **Distributed systems:** kv-store, then raft-consensus, then read the [distributed systems guide](../guides/distributed-systems.md).
- **Real-time:** websocket-server, then multiplayer-game (swap its TCP transport for your WebSocket server as a stretch).

## Working method

1. Read the project README fully, then run the suite once to see every test fail.
2. Implement in the order the README lists the pieces. Run the suite after each piece; read failures top to bottom.
3. When the suite is green, read the `reference/` folder of your language and note one thing it does differently. Then pick a stretch goal.
