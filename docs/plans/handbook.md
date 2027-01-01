# Plan: the backend handbook

Status: **approved, in progress**. This plan replaces the thin concept pages in `curriculum/` with a handbook: parts and chapters that teach each subject in depth, with real wire captures, runnable code in every language, failure stories, exercises and references to the specifications.

## Why

The concept pages are 40 to 50 lines each. They list conclusions ("hash passwords with a slow, salted algorithm") without teaching the mechanism, the history, the numbers or the failure modes behind them. The headings "Ideas that hold in every language" and "Where languages differ" organize the page around the course's structure instead of the subject. Networking, text encodings and regular expressions, operating system basics and data formats are missing entirely, although every backend engineer uses them daily.

## Goals

1. **Deep.** A chapter teaches a subject from first principles to production practice. A reader who finishes the networking part can read a `tcpdump` capture, explain why a connection sits in `TIME_WAIT`, and debug a TLS handshake failure.
2. **Concrete.** Every claim is backed by a byte layout, a real command output, a number, a specification section or runnable code. No bullet list of conclusions without the reasoning.
3. **Runnable.** Code examples are real files in Node.js, Python and Go. `npm run verify` runs every one of them.
4. **Organized by subject.** Chapters have headings that name the subject ("The three-way handshake", "Catastrophic backtracking"). Language differences appear where they matter, as side-by-side code and short notes, never as a generic section.
5. **Practiced.** Every chapter ends with exercises and points to the lessons and projects that practice it. New lesson modules fill the gaps (networking, text and regular expressions, more security).
6. **Correct.** Every chapter is reviewed against the primary sources (RFCs, language documentation, vendor documentation) by a second author before it is merged.

## Structure

```text
curriculum/
  README.md                      the handbook: parts, chapters, reading paths, coverage table
  handbook.json                  order of parts and chapters, and which lesson module each part practices
  <part>/README.md               part overview: what it covers, chapter list, lessons table (generated)
  <part>/<NN-chapter>.md         one chapter
  <part>/examples/<NN-chapter>/  runnable examples: <name>.mjs, <name>.py, <name>.go
  diagrams/                      shared lesson diagrams (unchanged)
```

Part folders have names, not numbers (`networking/`, `http/`), because parts and lesson modules are not one to one. `handbook.json` defines the order and maps parts to lesson modules (`"http": ["04-http"]`), so `tools/coverage.mjs` knows where to write each generated lessons table. The old pages `curriculum/04-http.md` and the others move to `curriculum/http/README.md` and so on, with redirects on the site (`tools/site/redirects.json`) and every Markdown link in the repository updated.

### Guides

The topic guides in `guides/` (HTTP and API contracts, data and transactions, identity and authorization, and the rest) overlap with the handbook. Their content is merged into the matching chapters, then each guide page is replaced by a redirect to the chapter. The three long Node.js references (runtime, HTTP server, Express in production) stay in `guides/` as language references.

## Chapter template

Every chapter follows this order. Sections may be skipped when they do not apply, never renamed into generic headings.

1. **Title and a one-paragraph lead:** what the subject is and the production problem it solves.
2. **A concrete opening:** an incident, a capture or a measurement that shows why the subject matters (for example, a `curl -v` trace of a request that hangs for exactly 75 seconds).
3. **The mechanism, in subject headings:** byte layouts, state machines, algorithms, with diagrams. Cite the specification section (`RFC 9293, section 3.5`).
4. **Worked examples:** real command output (`dig`, `openssl s_client`, `tcpdump`, `EXPLAIN`), annotated line by line.
5. **In code:** the same example in Node.js, Python and Go, included from `examples/` and run by `npm run verify`. Language notes follow the code when behavior differs (for example, Go's RE2 has no backreferences).
6. **Failure modes:** a table of symptom, cause and fix.
7. **Production checklist:** the short list of settings and checks to apply.
8. **Exercises:** 3 to 6 tasks, from a command to run to a small program to write. Links to the lessons and projects that practice the chapter.
9. **Check yourself:** 4 to 8 questions with answers in `<details>` blocks.
10. **References:** specifications first, then books and articles. Every link is checked.

Length: usually 400 to 900 lines of Markdown. A chapter longer than about 1,000 lines is split.

Style: the rules in [CONTRIBUTING.md](../../CONTRIBUTING.md) apply. Plain technical prose, numbers and mechanisms, no filler, no emojis. Diagrams follow the diagram rules (caption line, about 12 nodes at most).

## Runnable examples

- An example is one self-contained file per language: `curriculum/<part>/examples/<NN-chapter>/<name>.{mjs,py,go}`. Standard library only. It checks its own results with assertions (`node:assert`, `assert`, a `panic` on mismatch) and exits 0. Network examples listen on `127.0.0.1` port 0 and finish in under 5 seconds.
- A chapter includes an example between markers, like the shared diagrams:

  ```text
  <!-- example:networking/02-tcp/echo-server.mjs -->
  ...copied file, in a fenced block...
  <!-- /example:networking/02-tcp/echo-server.mjs -->
  ```

- `tools/examples.mjs` copies the files into the chapters (`npm run examples`). With `--check` it fails on a stale copy or a missing file. With `--run` it runs every example with an installed toolchain (`node`, `python3`, `go run`) and fails on a non-zero exit. `npm run verify` runs both.
- A chapter shows the three languages one after another, each under a short label (`Node.js`, `Python`, `Go`). On the website they render as tabs.

## Website

- The sidebar shows the handbook as collapsible parts with their chapters, in `handbook.json` order.
- Every chapter page gets previous and next links, the part name, an estimated reading time and the "On this page" outline (already present).
- Language example groups render as tabs. The chosen language is remembered (`localStorage`) and applies to every page.
- The home page leads with the handbook.

## Parts and chapters

Each entry lists what the chapter must teach. Chapter numbers are local to the part.

### Part 1. Foundations: how a server runs (`foundations/`)

1. **Processes, the kernel and system calls.** User space and kernel space, a system call as the only door, `strace` output of a tiny server, process lifecycle (`fork`/`exec`, exit codes, zombies), environment, arguments, stdin/stdout/stderr, signals (`SIGTERM`, `SIGKILL`, `SIGINT`, `SIGHUP`, `SIGPIPE`) and what each runtime does by default.
2. **File descriptors and I/O.** Everything is a descriptor: files, sockets, pipes. Limits (`ulimit -n`, `EMFILE`), blocking and non-blocking I/O, readiness (`select`, `poll`, `epoll`, `kqueue`), completion (`io_uring`), why an event loop exists.
3. **Memory.** Virtual memory, pages, stack and heap, RSS versus heap size, garbage collection in V8, CPython (reference counting plus cycle collector) and Go (concurrent mark and sweep, `GOGC`, `GOMEMLIMIT`), leaks in garbage-collected languages, the OOM killer and container memory limits.
4. **Files and durability.** The page cache, `write` versus `fsync`, `O_APPEND`, atomic rename, directory `fsync`, what survives a power cut, inodes, permissions and `umask`, temporary files done safely.
5. **Concurrency models.** Threads and their cost, the C10k problem, event loops (libuv, asyncio), goroutines and the Go scheduler (M:N, work stealing), async/await as a state machine, CPU-bound versus I/O-bound work, the GIL and free-threaded Python, worker threads and processes.
6. **Shared state.** Race conditions with a reproducible example in each language, mutexes, read-write locks, atomics, memory visibility, deadlocks and lock ordering, channels and message passing, when to choose which.
7. **Containers and isolation.** Namespaces, cgroups (CPU quota and throttling, memory limit), images and layers, PID 1 and signal forwarding, why a container runtime's CPU count misleads runtimes, health of a process inside a container.

### Part 2. Networking (`networking/`)

1. **Layers, packets and addresses.** Encapsulation from Ethernet frame to application bytes, with a hex dump; MTU and fragmentation; IPv4 and IPv6 headers; CIDR and subnetting with worked examples; private ranges; routing tables (`ip route`); ARP and neighbor discovery; NAT and why it breaks inbound connections; ports and the 5-tuple.
2. **TCP in depth.** The segment header byte by byte; the three-way handshake with sequence numbers; the state machine (`LISTEN` to `TIME_WAIT`) with `ss` output for each state; retransmission and RTO; flow control and the receive window; congestion control (slow start, congestion avoidance, Reno, CUBIC, BBR); Nagle's algorithm and delayed ACK and the 40 ms stall; half-close; `RST` and when it is sent; `TIME_WAIT` and port exhaustion; keepalive; the accept backlog and SYN cookies.
3. **TCP is a byte stream.** Why a `read` returns part of a message or two messages at once; framing with length prefixes and delimiters; partial writes and backpressure; a framed protocol in each language.
4. **UDP and QUIC.** Datagram semantics, no connection, loss and reordering, when UDP fits (DNS, metrics, games, media), amplification attacks, QUIC as reliable streams over UDP with built-in TLS.
5. **The sockets API.** `socket`, `bind`, `listen`, `accept`, `connect`, `read`, `write`, `close` with their errors (`ECONNREFUSED`, `ECONNRESET`, `EPIPE`, `ETIMEDOUT`, `EADDRINUSE`); socket options (`SO_REUSEADDR`, `SO_REUSEPORT`, `TCP_NODELAY`, `SO_KEEPALIVE`, linger); how `node:net`, `socket`/`asyncio` and `net` map onto it; ephemeral ports.
6. **DNS.** The hierarchy (root, TLD, authoritative), recursive resolvers, the message format with a hex dump, record types (A, AAAA, CNAME, MX, TXT, NS, SOA, SRV, CAA), TTLs and caching, negative caching, `dig +trace` walkthrough, resolver configuration (`/etc/resolv.conf`, `ndots` and its cost in Kubernetes), how each runtime resolves names (`getaddrinfo` thread pool in Node.js, the Go resolver), DNS failures in production, DNSSEC in brief.
7. **TLS.** What TLS guarantees; the TLS 1.3 handshake message by message; certificates, chains, roots and intermediates; X.509 fields that matter (SAN, validity, key usage); SNI and ALPN; verification failures and how to read them; `openssl s_client` walkthrough; session resumption and 0-RTT risks; mutual TLS; certificate rotation and ACME; cipher suites and forward secrecy; TLS termination.
8. **Proxies, load balancers and CDNs.** Forward and reverse proxies; L4 versus L7 load balancing; balancing algorithms (round robin, least connections, consistent hashing, power of two choices); health checks; connection draining; `X-Forwarded-For`, `Forwarded` and the PROXY protocol; sticky sessions; anycast; what a CDN caches and how it connects to the origin.
9. **Latency, bandwidth and timeouts.** Latency numbers every engineer should know, with the speed of light; bandwidth-delay product; why the first request on a new connection is slow (DNS + TCP + TLS round trips, measured with `curl -w`); connect, read, write and idle timeouts; deadlines across hops; tail latency.
10. **Debugging the network.** A runbook: `ping`, `traceroute`/`mtr`, `ss`, `lsof`, `tcpdump` filters with annotated output, Wireshark basics, `curl -v` and `--resolve`, `nc`, `dig`; diagnosing refused, reset, timeout, slow and TLS errors step by step.

### Part 3. Text, encodings and regular expressions (`text/`)

1. **Bytes and characters.** ASCII; Unicode code points, planes and surrogates; UTF-8 byte layout with a table and a decoder walkthrough; UTF-16 and why JavaScript string length surprises; invalid sequences and replacement characters; BOM; normalization (NFC, NFD, NFKC) and why two equal-looking strings differ; grapheme clusters; case folding and the Turkish I; how Node.js, Python and Go represent strings (UTF-16 code units, code points, bytes).
2. **Encodings on the wire.** Hex, base64 and base64url byte by byte, percent-encoding and which characters each URL part allows, HTML entity escaping, JSON string escaping, quoted-printable, line endings (`CRLF` in HTTP and SMTP), `Content-Type` charsets.
3. **Regular expressions from zero.** Literals, classes, quantifiers, anchors, groups, alternation, backreferences, lookahead and lookbehind, flags (case, multiline, dotall, Unicode, sticky), greedy versus lazy, named groups, with each construct tested in the three languages.
4. **A regular expression cookbook for backends.** Log line parsing, route patterns, semantic versions, ISO dates, UUIDs, slugs, splitting key-value headers, and where each pattern fails; tests for every pattern.
5. **Dialects.** JavaScript, Python `re` and Go `regexp` (RE2) compared in a table: syntax, Unicode classes, lookaround, backreferences, named groups, matching API, performance guarantees.
6. **How regex engines work.** From pattern to NFA (Thompson construction), simulating an NFA, DFAs and their size, backtracking engines, why RE2 is linear time, a tiny matcher in each language.
7. **Catastrophic backtracking and ReDoS.** Nested quantifiers, measured blow-up (timings as input grows), real incidents, how to spot dangerous patterns, atomic groups and possessive quantifiers, timeouts and input limits, choosing RE2.
8. **When not to use regular expressions.** Email addresses, URLs, HTML, JSON, nested structures; tokenizers and recursive descent parsers; the standard library parsers to use instead.
9. **Data formats.** JSON in depth (numbers and 2^53, big integers, duplicate keys, `NaN`, streaming parsers), CSV per RFC 4180 and its traps, XML basics and XXE, Protocol Buffers and varints byte by byte, MessagePack, choosing a format.
10. **Dates and times.** UTC, offsets and time zones, the tz database, ISO 8601 and RFC 3339, Unix time, leap seconds, daylight saving traps, monotonic versus wall clocks, storing and comparing times, what each language's time API does.

### Part 4. HTTP (`http/`, practiced in lesson module 04)

1. **HTTP messages byte by byte.** Request line, request-target forms, header fields and their syntax (RFC 9110, RFC 9112), case-insensitivity, whitespace rules, obsolete line folding, a raw exchange with `nc`, how each runtime exposes headers.
2. **Message framing and request smuggling.** `Content-Length`, chunked transfer coding with a hex dump, trailers, `Connection: close` framing, what happens when framing is ambiguous, CL.TE and TE.CL smuggling with a reproducible example, how servers must reject ambiguous messages.
3. **Connections.** Persistent connections, pipelining and head-of-line blocking, connection pools on the client (Node.js `Agent`, Python `http.client` and `urllib3` pools, Go `Transport`), pool exhaustion, idle timeouts and the keep-alive race that causes `ECONNRESET`, `Expect: 100-continue`.
4. **Methods and status codes.** Safe, idempotent and cacheable methods; every status code class with the codes that matter and when to use each; `Retry-After`; redirects (301, 302, 303, 307, 308) and what clients do with the method.
5. **Headers that carry meaning.** `Host`, `Content-Type` and parameters, `Accept` and content negotiation with quality values, `Vary`, `Content-Encoding` versus `Transfer-Encoding`, compression (gzip, brotli) and its costs, `Range` requests and `206`.
6. **HTTP caching.** Freshness (`max-age`, `s-maxage`, `Expires`, heuristic freshness), validation (`ETag` strong and weak, `Last-Modified`, `304`), `no-cache` versus `no-store`, `private` versus `public`, `stale-while-revalidate` and `stale-if-error`, cache keys and `Vary`, CDN behavior and purging, caching authenticated responses safely.
7. **Cookies and state.** `Set-Cookie` syntax and attributes (`Domain`, `Path`, `Expires`, `Max-Age`, `Secure`, `HttpOnly`, `SameSite`, `Partitioned`), prefixes (`__Host-`, `__Secure-`), size limits, third-party cookie changes, sessions built on cookies.
8. **HTTP/2.** Binary framing (frame header byte layout), streams and multiplexing, HPACK with a worked example, flow control, priorities, server push and why it was removed from browsers, TCP head-of-line blocking, how to enable it in each runtime.
9. **HTTP/3 and QUIC.** Streams over UDP, connection IDs and migration, 0-RTT, QPACK, `Alt-Svc` discovery, operational differences (UDP blocked networks, load balancing).
10. **Real-time HTTP.** Polling, long polling, server-sent events (format and reconnection), WebSockets (upgrade, framing summary, proxies), webhooks; a decision table.
11. **Inside a web framework.** Routing data structures (linear lists, tries, radix trees), middleware pipelines, request context, error handling, body parsing limits, how Express, FastAPI and `net/http` handlers differ in shape; building one (lesson 04.06).
12. **Running HTTP servers in production.** Timeouts on servers (header, body, idle, keep-alive, slowloris), limits, graceful shutdown, behind a proxy (trusting forwarded headers), HTTP server settings per runtime with the defaults that bite.

### Part 5. API design (`api-design/`, lesson module 05)

1. **Modeling resources.** Nouns and identifiers, collections and items, sub-resources, REST constraints and what they buy, when RPC-style endpoints are right.
2. **Requests, responses and errors.** Consistent JSON shapes, envelopes or not, field naming, nulls versus absence, problem details (RFC 9457), error codes that clients can switch on, partial failures.
3. **Validation at the boundary.** Parsing versus validating, schemas, coercion rules, unknown fields, limits, error messages that help without leaking.
4. **Pagination, filtering and sorting.** Offset versus cursor pagination with a worked example under concurrent inserts, opaque cursors, stable sort keys, filter syntax, total counts and their cost.
5. **Evolution and versioning.** Compatible and breaking changes in a table, tolerant readers, versioning in the URL, header or media type, deprecation headers (`Deprecation`, `Sunset`), running two versions.
6. **Idempotency.** Idempotency keys end to end, storing responses, concurrent duplicates, key scope and expiry, what happens on partial failure (lesson 05.04).
7. **Concurrency control.** Lost updates, optimistic concurrency with `ETag` and `If-Match`, `412` and `428`, version columns, pessimistic locking when needed (lesson 05.06).
8. **Rate limiting.** Fixed window, sliding window log and counter, token bucket, leaky bucket, with simulations; headers (`RateLimit`, `Retry-After`); distributed rate limiting; per-tenant fairness (lesson 05.05).
9. **Long-running operations.** `202 Accepted`, operation resources, polling and callbacks, cancellation, progress.
10. **Webhooks.** Delivery, retries with backoff, signatures with timestamps, replay protection, ordering, endpoint verification, consumer design (lesson 07.07).
11. **Bulk and batch operations.** Batch endpoints, partial success reporting, limits, transactional or not.
12. **gRPC and Protocol Buffers.** Service definitions, HTTP/2 transport, streaming kinds, deadlines, status codes, compatibility rules for fields, when to choose gRPC.
13. **GraphQL.** Schema, resolvers, the N+1 problem and batching, query cost limits, caching challenges, when it fits.
14. **Describing and documenting APIs.** OpenAPI documents, examples, generated clients, contract tests, changelogs.

### Part 6. Databases (`databases/`, lesson module 06)

1. **The relational model and SQL basics.** Relations, keys, `SELECT` evaluation order, `NULL` and three-valued logic (lesson 06.01).
2. **Joins and aggregation.** Join kinds with worked tables, join algorithms (nested loop, hash, merge), `GROUP BY`, `HAVING`, subqueries (lessons 06.02, 06.03).
3. **Advanced SQL.** Window functions, common table expressions, recursive queries, upserts, `RETURNING`, JSON columns.
4. **Schema design.** Normalization to third normal form with a worked example, when to denormalize, constraints as the last line of defense, surrogate versus natural keys, soft deletes, multi-tenant schemas (lesson 06.04).
5. **Indexes.** B-tree structure with a page diagram, composite index column order, covering indexes, partial and expression indexes, index costs on writes, when an index is not used (lesson 06.07).
6. **Query planning.** How a planner chooses, statistics, reading `EXPLAIN` and `EXPLAIN ANALYZE` in SQLite and PostgreSQL, common slow query patterns and fixes.
7. **Transactions.** ACID precisely, the write-ahead log, commit and rollback, savepoints, transaction scope in application code (lesson 06.06).
8. **Isolation levels and anomalies.** Dirty read, non-repeatable read, phantom, lost update, write skew, each with a two-session timeline; what each isolation level prevents in PostgreSQL and MySQL; `SELECT ... FOR UPDATE`; serialization failures and retries.
9. **Locking and MVCC.** Row versions, snapshots, vacuum, lock types, deadlock detection, long transactions and their cost.
10. **Migrations.** Versioned migrations, locking during DDL, expand and contract, backfills in batches, zero-downtime column changes (lesson 06.08).
11. **Databases from application code.** Connection pools and sizing, prepared statements, the N+1 problem, ORMs and query builders, the repository pattern, timeouts and cancellation (lesson 06.05).
12. **Storage engines.** Pages, B-trees versus LSM trees, write and read amplification, compaction, the write-ahead log and checkpoints (project kv-store).
13. **Replication.** Leader and followers, synchronous versus asynchronous, replication lag and read-your-writes, failover, logical replication and change data capture.
14. **Partitioning and sharding.** Range, hash and list partitioning, shard keys, hot spots, resharding, cross-shard queries.
15. **Beyond relational.** Key-value, document, wide-column, graph, time-series and search engines: data model, consistency, when each fits, with examples.
16. **Caching in front of a database.** Cache-aside, read-through, write-through, write-behind, invalidation strategies, stampedes, consistency windows (lesson 09.03).

### Part 7. Security (`security/`, lesson module 07)

1. **Thinking about threats.** Assets, attackers, trust boundaries, STRIDE with a worked example on a small service, defense in depth, secure defaults.
2. **Cryptography for engineers.** Hash functions, MACs, symmetric encryption and AEAD (AES-GCM, ChaCha20-Poly1305), nonces, public key cryptography, signatures, key exchange, what never to build yourself, with code in each language.
3. **Randomness and secrets.** CSPRNGs versus `Math.random`, token length and entropy, constant-time comparison and the timing attack it prevents, storing secrets.
4. **Passwords.** Why fast hashes fail, salts, key derivation functions (PBKDF2, scrypt, Argon2, bcrypt) with parameters, password policies per current guidance, breached password checks, upgrading hashes on login (lesson 07.01).
5. **Sessions and cookies.** Server-side sessions, session fixation, rotation on login, idle and absolute timeouts, logout everywhere (lesson 07.02).
6. **Tokens and JWT.** Token structure, HS256 versus RS256 and EdDSA, `alg` confusion, `none`, key rotation with `kid`, expiry and revocation, refresh token rotation and reuse detection (lesson 07.03, project auth-service).
7. **OAuth 2.0 and OpenID Connect.** Roles, the authorization code flow with PKCE message by message, client credentials, scopes, ID tokens, common implementation mistakes.
8. **Authorization models.** Role-based, attribute-based and relationship-based access control, policy evaluation, object-level checks, tenant isolation, returning 404 versus 403 (lesson 07.04).
9. **Injection.** SQL injection with exploited and fixed examples in each language, command injection, template injection, header injection (CRLF), log injection, parameterization as the fix.
10. **Cross-site scripting.** Reflected, stored and DOM XSS, context-aware output encoding, templating engines, Content Security Policy with nonces.
11. **Cross-site request forgery.** How CSRF works, `SameSite`, synchronizer tokens, double-submit cookies, `Origin` checks, the `Sec-Fetch-*` headers.
12. **Server-side request forgery.** Internal networks and cloud metadata endpoints, DNS rebinding, redirect following, allowlists and resolution checks (lesson 07.05).
13. **Files and paths.** Path traversal with encoded variants, upload handling, content type sniffing, archive bombs and zip slip, storing uploads safely.
14. **Unsafe parsing.** Insecure deserialization, XML external entities, prototype pollution in JavaScript, YAML loaders, size and depth limits.
15. **CORS in depth.** Same-origin policy, simple and preflighted requests, credentials, common misconfigurations and their exploits (lesson 07.06).
16. **Security headers and TLS configuration.** HSTS and preload, CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, frame protections, TLS settings and certificate management.
17. **Secrets and key management.** Environment variables versus secret stores, encryption at rest, envelope encryption, rotation without downtime, leaked secret response.
18. **Supply chain.** Dependencies and lockfiles, integrity hashes, typosquatting, build provenance, minimal images, scanning.
19. **Abuse and account security.** Credential stuffing, rate limits per identity and IP, account lockout trade-offs, bots, enumeration, multi-factor authentication (TOTP per RFC 6238).
20. **Audit logging and detection.** What to log for security, tamper evidence, alerting on suspicious patterns, privacy and retention.

### Part 8. Testing (`testing/`, lesson module 08)

1. **What tests are for.** Confidence per cost, the test pyramid and its critics, choosing the level for each behavior.
2. **Unit tests and test doubles.** Fakes, stubs, mocks and spies, dependency injection, testing behavior instead of implementation.
3. **Testing HTTP services.** In-process handlers versus real servers, port 0, fixtures, asserting on status, headers and bodies.
4. **Testing with databases.** Real databases in tests, transactions per test, fixtures and factories, migrations in test setup.
5. **Time, randomness and concurrency.** Injected clocks, seeded random generators, testing races, deterministic simulation testing.
6. **Property-based testing and fuzzing.** Properties, generators, shrinking, built-in fuzzing in Go, fuzzing parsers.
7. **Contract and integration tests.** Consumer-driven contracts, testing against fakes of third-party APIs, recorded responses and their risks.
8. **Coverage and mutation testing.** What coverage measures, mutation testing as a check on assertions (lesson 08.01).
9. **Testing distributed workflows.** Sagas, outboxes, retries and failure injection (lesson 08.02).
10. **Load and soak testing.** Open versus closed workload models, coordinated omission, realistic data, reading results.
11. **Flaky tests.** Causes (time, order, shared state, network), diagnosis, quarantine policy.

### Part 9. Reliability (`reliability/`, lesson module 09)

1. **How systems fail.** Crash, omission, timing and Byzantine failures, partial failure, cascading failure with a worked example, blast radius.
2. **Timeouts and deadlines.** Choosing values from percentiles, deadline propagation across services, cancellation.
3. **Retries.** When retrying is safe, exponential backoff with jitter (simulated), retry budgets, retry storms and amplification across layers.
4. **Circuit breakers, bulkheads and load shedding.** State machines, thresholds, isolating resources, rejecting early, priority shedding (lesson 09.02).
5. **Backpressure.** Bounded queues, what happens with unbounded ones, propagating pressure upstream, streams.
6. **Queues and background jobs.** Visibility timeouts, acknowledgments, poison messages and dead-letter queues, scheduling, exactly-once is an illusion (lesson 09.01).
7. **Outbox, inbox and sagas.** Dual-write problem, the transactional outbox, idempotent consumers, sagas with compensation (lesson 09.05).
8. **Caching for reliability.** Stale data as a fallback, single-flight, stampede protection, negative caching (lesson 09.03).
9. **Graceful shutdown and deploys.** Signals, draining connections, readiness during shutdown, in-flight jobs (lesson 09.04).
10. **Designing for recovery.** Backups and restore drills, RPO and RTO, disaster recovery, chaos experiments.

### Part 10. Operations and observability (`operations/`, lesson module 10)

1. **Logs.** Structured logging, levels, correlation IDs, redaction of secrets and personal data, log volume and cost (lesson 10.01).
2. **Metrics.** Counters, gauges and histograms, RED and USE methods, labels and cardinality, the Prometheus exposition format (lesson 10.02).
3. **Tracing.** Spans and traces, W3C `traceparent`, context propagation in each runtime, sampling, OpenTelemetry (lesson 10.04).
4. **Health checks.** Liveness, readiness and startup probes, dependency checks and their danger (lesson 10.03).
5. **SLIs, SLOs and alerting.** Choosing indicators, error budgets, burn-rate alerts with worked numbers, alert fatigue.
6. **Incidents.** Detection, roles, communication, mitigation first, blameless postmortems, runbooks.
7. **Configuration and feature flags.** Twelve-factor configuration, validation at startup, flag types and cleanup.
8. **Deployments.** Rolling, blue-green, canary with automated analysis, rollbacks, database changes during deploys.
9. **Continuous integration and delivery.** Pipelines, caching, reproducible builds, trunk-based development.
10. **Capacity planning.** Load forecasting, headroom, autoscaling signals and their lag.

### Part 11. Distributed systems (`distributed/`, lesson module 11)

1. **Why distribution is hard.** The fallacies of distributed computing, partial failure, the two generals problem, FLP in plain terms.
2. **Time and order.** Clock skew and NTP, Lamport clocks, vector clocks, hybrid logical clocks (lesson 11.03).
3. **Replication.** Single-leader, multi-leader and leaderless replication, quorums, read repair, anti-entropy.
4. **Consistency models.** Linearizability, sequential, causal and eventual consistency with timelines, read-your-writes, CAP and PACELC stated precisely.
5. **Consensus.** Raft in depth (elections, log replication, safety, membership changes) and Paxos in outline (project raft-consensus).
6. **Partitioning.** Consistent hashing with virtual nodes, rendezvous hashing, rebalancing (lesson 11.01).
7. **Distributed transactions.** Two-phase commit and its blocking problem, sagas, when to avoid both.
8. **Conflict-free replicated data types.** Counters, registers, sets, merge functions, when CRDTs fit (lesson 11.04).
9. **Messaging semantics.** At-most-once, at-least-once, effectively-once, ordering and partitions in log-based brokers, consumer groups, offsets.
10. **Leases, locks and fencing.** Leader election, leases, why distributed locks need fencing tokens, worked failure timelines.

### Part 12. Performance (`performance/`, lesson module 12)

1. **Measuring latency.** Percentiles, histograms, averages that lie, coordinated omission (lesson 12.01).
2. **Queueing.** Little's law, utilization and latency curves, M/M/1 intuition with a simulation (lesson 12.02).
3. **Profiling.** CPU profiles and flame graphs in each runtime (`--cpu-prof`, `cProfile`/`py-spy`, `pprof`), allocation profiles, reading them.
4. **Memory performance.** Allocation rate, GC pauses, object pools, streaming instead of buffering.
5. **I/O and database performance.** Batching, connection reuse, round trips, query tuning in context.
6. **Caching strategies.** Where to cache, hit ratio math, eviction policies (LRU, LFU, TinyLFU), TTL choice.
7. **Parallelism limits.** Amdahl's law, contention, the universal scalability law.
8. **Estimation.** Back-of-the-envelope numbers and worked sizing examples (with the architecture estimation primer).

### Part 13. AI backends (`ai/`, lesson module 13)

1. **How model APIs work.** Tokens, context windows, sampling parameters, pricing and limits, request and response shapes.
2. **Streaming responses.** Server-sent events from model APIs, parsing, cancellation, relaying streams to clients (project llm-client).
3. **Structured output.** JSON modes and schemas, validation, repair loops, refusal handling.
4. **Tool calling and agent loops.** Tool schemas, the loop, step limits, idempotent tools, human approval (lesson 13.03).
5. **Embeddings and vector search.** Embeddings, similarity measures, exact search, approximate indexes (HNSW, IVF), filtering (lesson 13.01).
6. **Retrieval-augmented generation.** Chunking (lesson 13.02), retrieval, reranking, citations, freshness.
7. **Evaluating AI features.** Test sets, graders, regression gates, online metrics (lesson 13.04).
8. **Safety.** Prompt injection direct and indirect, data exfiltration through tools, output handling, least privilege for agents.
9. **Cost and latency.** Caching (prompt and response), model routing, batching, rate limits and retries.
10. **An LLM gateway.** Keys, quotas, logging with redaction, fallbacks, observability (with the architecture write-up).

## New lessons

New shared lesson modules, in all three languages, with the same rules as existing lessons (starter, solution, tests, README with the exact task):

| Module | Lessons |
|---|---|
| 14 Networking | 14.01 length-prefixed framing over TCP, 14.02 a DNS query encoder and response decoder over UDP, 14.03 a client connection pool with idle timeout, 14.04 deadlines on socket reads and writes, 14.05 a TCP proxy with half-close and backpressure |
| 15 Text and regular expressions | 15.01 a UTF-8 decoder with error handling, 15.02 a regular expression cookbook graded by tests, 15.03 a Thompson NFA matcher, 15.04 detecting and rewriting catastrophic patterns, 15.05 a tokenizer instead of a regular expression |

Added to existing modules:

| Lesson | Topic |
|---|---|
| 04.08 | chunked transfer coding parser that rejects ambiguous framing |
| 04.09 | `Set-Cookie` serializer and `Cookie` parser with attribute validation |
| 07.08 | context-aware output encoding and a CSP nonce |
| 07.09 | CSRF protection with `Origin` and `Sec-Fetch-Site` checks and tokens |
| 07.10 | safe file upload paths and archive extraction (zip slip) |

Lesson ids stay stable. Modules 14 and 15 are numbered after 13, and the study plan places them where they belong in reading order (networking before HTTP, text before API design).

## Tooling

| Tool | Change |
|---|---|
| `tools/examples.mjs` (new) | sync examples into chapters, `--check`, `--run` |
| `tools/coverage.mjs` | read `curriculum/handbook.json`, write lesson tables into part pages |
| `tools/build-site.mjs` | handbook navigation, previous and next links, reading time, language tabs |
| `tools/site/theme.mjs` | tab styles and script, remembered language |
| `tools/cli.mjs verify` | run `examples.mjs --check --run` |
| `tools/site/redirects.json` | old concept page and guide URLs to new chapters |

## Review process

Each chapter is written by one author and reviewed by another, against this checklist:

1. Every technical claim is correct and matches the cited specification or documentation. Numbers are checked.
2. Every example runs, and its output in the text is the real output.
3. The chapter follows the template and the style rules, with subject headings only.
4. Exercises are doable with what the chapter taught; answers to "Check yourself" are right.
5. Links resolve.

## Phases

1. **Tooling:** `handbook.json`, folders, moved module pages and redirects, `tools/examples.mjs`, coverage and site changes, one pilot chapter (Networking 2, TCP in depth) end to end.
2. **Foundations, networking and text** (27 chapters), with lesson modules 14 and 15.
3. **HTTP, API design and security** (46 chapters), with lessons 04.08, 04.09, 07.08 to 07.10.
4. **Databases, testing, reliability and operations** (48 chapters).
5. **Distributed systems, performance and AI** (28 chapters).
6. **Guides merged into chapters**, redirects, study plan and README rewritten around the handbook.
7. **Review pass** over every chapter, then `npm run verify` and the diagram render check.

Writing is split into many parallel tasks, one to three chapters each, with a separate review task per part.

## Size

About 146 chapters (roughly 80,000 to 110,000 lines of Markdown), about 400 runnable examples, and 40 new lessons (10 new topics and 5 additions, in 3 languages, with Go skipping none: every new lesson is standard library only in all three).
