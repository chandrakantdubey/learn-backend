# Node.js practice workbook

[Node lab](README.md) · [Node learning module](../../modules/05-nodejs.md)

Try the exercise before expanding the solution. For each one, create an isolated file and add assertions or a node:test case. Existing lab functions are reference implementations, not a restriction on how you solve a problem.

## Foundations and built-ins

| # | Exercise | Contract / acceptance |
| --- | --- | --- |
| 1 | Module boundary | Export add and multiply without console output on import; ESM and CJS adapter both work. |
| 2 | Byte validator | Reject strings over 4 UTF-8 bytes; 'A🌷' fails while '🌷' passes. |
| 3 | URL builder | Encode literal a&b and repeated tag values; parsing recovers originals. |
| 4 | Config loader | Missing PORT defaults to 3000, invalid text/0/65536 rejects. |
| 5 | Event subscriptions | on receives 2 events, once receives 1; off stops further calls. |
| 6 | File reader | Valid JSON loads, malformed JSON rejects, oversized file rejects, missing file reports ENOENT. |
| 7 | File fingerprint | Same bytes produce same digest; different bytes produce different digest. |
| 8 | Gzip safety | Round-trip equals original; existing destination unchanged after failure. |
| 9 | TCP client | Connect to your local ephemeral server, read framed line and close; no external probes. |
| 10 | Abort timer | Cancel before timer fires; rejected with AbortError and no work after cancellation. |
| 11 | Child process | Use fixed process.execPath and args, bound output and time; distinguish nonzero exit from missing executable. |
| 12 | Worker | Sum 0..1000 = 500500; negative and oversized n rejected; worker has a deadline. |

<details>
<summary>Hints and reference locations</summary>

1. See examples/math.mjs and examples/legacy.cjs.
2. Use Buffer.byteLength(text,'utf8'), not text.length.
3. URLSearchParams.append preserves repeated values, getAll reads them.
4. Use anchored decimal validation in src/domain.mjs.
5. Keep a function reference to remove with off.
6–8. See src/files.mjs, src/streams.mjs and test/files.test.mjs.
9. See examples/core.mjs; TCP has no implicit message framing.
10. Use node:timers/promises setTimeout with signal.
11. See src/system.mjs; never interpolate a shell command.
12. See src/worker-client.mjs; worker creation has overhead.

</details>

## General-purpose programming

| # | Exercise | Contract / acceptance |
| --- | --- | --- |
| 13 | Invoice total | Integer cents, positive safe quantities, overflow rejection, empty invoice 0. |
| 14 | Log report | Count errors by reason; timeout 2, database 1 on fixture; empty input zero; malformed counted. |
| 15 | Directory manifest | Stable sorted regular-file names, byte sizes, digest; exclude symlink entries. |
| 16 | File organizer dry-run | Group by extension, report conflicts without changing filesystem. |
| 17 | NDJSON transform | Validate id and price; emit valid records and rejected line numbers separately. |
| 18 | Async map | Concurrency ≤ 3, preserve input order, report rejection individually. |
| 19 | Retry | Fail twice then succeed, fake waits 25/50ms; invalid request never retried. |
| 20 | Task manager | add/list/done persists on restart, corrupt state fails, missing task reports error. |
| 21 | Nonoverlapping poller | Active task count never >1; abort prevents further starts. |
| 22 | CLI error handling | Unknown command returns nonzero with stderr; JSON output remains parseable. |

<details>
<summary>Hints and reference locations</summary>

13. See invoiceTotal and domain tests.
14–15. Use streaming file reading and bounded aggregation; see src/streams.mjs and src/files.mjs.
16. Separate planning from execution. Use extname and a Map; default to dry-run.
17. Use readline, JSON.parse in a per-line try/catch, validate fields; avoid silent skipping.
18–19. See src/concurrency.mjs. Inject clock/sleep and task to test deterministically.
20. See src/tasks.mjs. A single-writer JSON store cannot safely resolve concurrent writes without coordination.
21. Await task completion before scheduling next iteration.
22. Use child_process in tests with a fixed Node executable and explicit arguments.

</details>

## HTTP and backend engineering

| # | Exercise | Contract / acceptance |
| --- | --- | --- |
| 23 | Product filtering | q=pen returns Pen, repeated q rejected, limit=0 rejected, collection empty is 200. |
| 24 | HTTP errors | Unknown path 404, invalid ID 400, unsupported method 405 with Allow. |
| 25 | POST validation | Valid object 201 and Location, unknown key 400, malformed JSON 400, wrong type 415. |
| 26 | Bounded body | Body above 16 KiB returns 413 without storing a product. |
| 27 | Event delivery | Created event occurs only after accepted write; client disconnect cleans up. |
| 28 | Health and shutdown | Server binds loopback, health 200, SIGTERM closes listening socket and SSE clients. |
| 29 | Pagination design | Extend API with stable cursor; no duplicates on unchanged fixture. |
| 30 | Idempotency design | Same caller/key/payload returns original result, changed payload conflicts; do not claim durable behavior with memory. |

<details>
<summary>Hints and reference locations</summary>

23–28. Use src/http.mjs, src/server.mjs and test/http.test.mjs as reference. Test via ephemeral port; use fetch or curl. Do not expose the local unauthenticated server.
29. Use stable ID sort, strict positive cursor and bounded limit.
30. Persist idempotency key, request fingerprint and outcome transactionally with domain write. Scope key by authenticated caller; memory only is insufficient across replicas/restart.

</details>

## Mastery project

Pick a single project in the [Node project lab](../../projects/05-nodejs.md) and implement it from a blank directory. Deliver README, source, tests, error contract, observed behavior and known limitations. Do not check off a problem until you can explain its invariants and reproduce the output.
