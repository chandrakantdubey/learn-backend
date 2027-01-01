# Resources

Primary references only: specifications, official documentation and a few books that are free to read online. Check the version of anything you copy from them.

## Node.js and JavaScript

- [Node.js API documentation](https://nodejs.org/docs/latest/api/): `http`, `net`, `dgram`, `stream`, `crypto`, `zlib`, `fs`, `sqlite`, `test`.
- [Node.js Learn](https://nodejs.org/learn): runtime, diagnostics, testing and security guides.
- [Node.js release schedule](https://nodejs.org/en/about/previous-releases): choose a supported LTS line.
- [MDN JavaScript guide](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide) and [MDN Web APIs](https://developer.mozilla.org/en-US/docs/Web/API): `fetch`, `AbortController`, `URL`, `TextDecoder`, `WebSocket`.
- [WHATWG Fetch Standard](https://fetch.spec.whatwg.org/) and [WHATWG Streams Standard](https://streams.spec.whatwg.org/).
- [Express guide](https://expressjs.com/en/guide/) and [Express version support](https://expressjs.com/en/support/).

## HTTP and APIs

- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html), [RFC 9111: HTTP Caching](https://www.rfc-editor.org/rfc/rfc9111.html), [RFC 9112: HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112.html).
- [RFC 5789: PATCH](https://www.rfc-editor.org/rfc/rfc5789.html), [RFC 7396: JSON Merge Patch](https://www.rfc-editor.org/rfc/rfc7396.html), [RFC 9457: Problem Details](https://www.rfc-editor.org/rfc/rfc9457.html).
- [MDN HTTP overview](https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview) and [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS).
- [OpenAPI Specification](https://spec.openapis.org/oas/latest.html).
- [Server-Sent Events (HTML Standard)](https://html.spec.whatwg.org/multipage/server-sent-events.html).

## Protocols from raw bytes

- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455.html).
- [RFC 1035: Domain Names, Implementation and Specification](https://www.rfc-editor.org/rfc/rfc1035.html).
- [RFC 5321: SMTP](https://www.rfc-editor.org/rfc/rfc5321.html), [RFC 5322: Internet Message Format](https://www.rfc-editor.org/rfc/rfc5322.html), [RFC 2045: MIME Part One](https://www.rfc-editor.org/rfc/rfc2045.html), [RFC 2047: MIME encoded words](https://www.rfc-editor.org/rfc/rfc2047.html), [RFC 4954: SMTP AUTH](https://www.rfc-editor.org/rfc/rfc4954.html).
- [Redis serialization protocol (RESP)](https://redis.io/docs/latest/develop/reference/protocol-spec/) and [Redis commands](https://redis.io/docs/latest/commands/).
- [RFC 4648: Base16, Base32, Base64](https://www.rfc-editor.org/rfc/rfc4648.html).
- [Git internals (Pro Git, chapter 10)](https://git-scm.com/book/en/v2/Git-Internals-Plumbing-and-Porcelain) and [Git object format](https://git-scm.com/docs/gitformat-pack).

## Databases

- [SQLite documentation](https://www.sqlite.org/docs.html), including [`EXPLAIN QUERY PLAN`](https://www.sqlite.org/eqp.html), [foreign keys](https://www.sqlite.org/foreignkeys.html) and [transactions](https://www.sqlite.org/lang_transaction.html).
- [PostgreSQL documentation](https://www.postgresql.org/docs/current/): [explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html), [`UPDATE`](https://www.postgresql.org/docs/current/sql-update.html), [`EXPLAIN`](https://www.postgresql.org/docs/current/using-explain.html), [transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html).
- [Use The Index, Luke](https://use-the-index-luke.com/): how indexes work, free online. Also the [publisher page](https://www.cambridge.org/core/books/introduction-to-information-retrieval/669D108D20F556C5C30957D63B5AB65C). The Stanford site was unreachable when links were last checked.
- [Bitcask design paper](https://riak.com/assets/bitcask-intro.pdf): the append-only log store behind the kv-store project.
- [Introduction to Information Retrieval](https://nlp.stanford.edu/IR-book/) (Manning, Raghavan, Schütze): inverted indexes and ranking, free online.

## Security and identity

- [OWASP API Security Project](https://owasp.org/API-Security/) and [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/).
- [RFC 7519: JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519.html), [RFC 8725: JWT Best Current Practices](https://www.rfc-editor.org/rfc/rfc8725.html).
- [RFC 4226: HOTP](https://www.rfc-editor.org/rfc/rfc4226.html) and [RFC 6238: TOTP](https://www.rfc-editor.org/rfc/rfc6238.html).
- [RFC 9700: OAuth 2.0 Security Best Current Practice](https://www.rfc-editor.org/rfc/rfc9700.html) and [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html).
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## Reliability and operations

- [Google SRE book: monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/) and [alerting on SLOs](https://sre.google/workbook/alerting-on-slos/).
- [Kubernetes probes](https://kubernetes.io/docs/concepts/workloads/pods/probes/): liveness, readiness, startup.
- [OpenTelemetry documentation](https://opentelemetry.io/docs/).
- [Prometheus exposition formats](https://prometheus.io/docs/instrumenting/exposition_formats/).
- [AWS transactional outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).
- [RabbitMQ acknowledgements and publisher confirms](https://www.rabbitmq.com/docs/confirms).
- [Docker Compose documentation](https://docs.docker.com/compose/).

## Languages, games and large-system design

- [Crafting Interpreters](https://craftinginterpreters.com/) (Robert Nystrom): the design behind the interpreter project, free online.
- [Gaffer On Games](https://gafferongames.com/): networked physics, snapshots and state synchronization.
- [Valve: Source Multiplayer Networking](https://developer.valvesoftware.com/wiki/Source_Multiplayer_Networking): authoritative servers, interpolation, lag compensation.
- [Fix Your Timestep](https://gafferongames.com/post/fix_your_timestep/): fixed-step simulation.
- [Stripe API: idempotent requests](https://docs.stripe.com/api/idempotent_requests) and [Stripe Billing: subscriptions](https://docs.stripe.com/billing/subscriptions/overview): real-world designs for the billing and idempotency material.
- [OpenAI API reference: chat](https://developers.openai.com/api/reference/resources/chat) (including streaming): the wire format the llm-client project follows.
- [crontab(5) manual page](https://man7.org/linux/man-pages/man5/crontab.5.html): the reference for cron expressions.

Use the [guides](../guides/README.md) to connect these references to the lessons and projects.
