# HTTP services — projects

[Project index](README.md) · [Related module](../modules/05-nodejs.md) · [Course overview](../README.md) · [Runnable Node labs](../labs/nodejs/README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Wildlife observation REST API

**Lessons:** 068–087. Use the existing [Node wildlife practice project](../node_wild_explore/) as a reference or implement from scratch. Add GET /observations, GET /observations/:id, GET /observations?habitat=river&limit=10. Fixture: [{id:1,species:'Fox',habitat:'forest'},{id:2,species:'Otter',habitat:'river'}].

```js
export function selectObservations(items,params){
  for(const key of params.keys())
    if(!['habitat','limit'].includes(key)||params.getAll(key).length!==1)
      throw Error('Invalid query');
  const raw=params.get('limit')??'20';
  if(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>100)throw Error('Invalid limit');
  const habitat=params.get('habitat');
  return items.filter(x=>habitat===null||x.habitat===habitat).slice(0,Number(raw));
}
```

**Milestones:** module setup, pure filtering, HTTP routes, JSON/error envelope, 404/405, bounded list; write node:test for filters and fetch integration against ephemeral port. **Acceptance:** river returns Otter; limit=0 and repeated habitat return 400; unknown ID 404; unsupported method 405 with Allow; unknown routes 404. Stretch: cursor pagination and explicit origin policy.

## Project B — Live incident board with SSE

**Lessons:** 088–113. Build local API plus public UI: GET /api/incidents lists records; POST creates {title,severity}; GET /events streams new incident events. Use the full raw HTTP lab in [lesson 111](../modules/05-nodejs.md#lesson-111) as reference.

```js
export function validateIncident(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||
    Object.keys(input).some(k=>!['title','severity'].includes(k))||
    typeof input.title!=='string'||!input.title.trim()||input.title.length>120||
    !['low','medium','high'].includes(input.severity))throw Error('Invalid incident');
  return {title:input.title.trim(),severity:input.severity};
}
```

Use a bounded JSON parser (16 KiB), a server-generated ID, public/static allowlist, EventEmitter after accepted write, max stream count and disconnect cleanup. Browser renders title with textContent. **Acceptance:** invalid severity/title/oversize rejected; two local stream clients receive valid event; closing one removes listener; slow client cannot grow buffer indefinitely. Stretch: durable storage, replay IDs and transactional outbox; do not expose the unauthenticated lab publicly.

## Project C — Developer toolbox CLI

**Lessons:** CORE-01–17, GEN-01–12. **Reference:** [working CLI and libraries](../labs/nodejs/README.md).

Build a multi-command CLI with strict argument parsing, JSON stdout and diagnostic stderr. Commands: diagnostics, manifest, log-report, gzip, task-add, task-list and task-done. Use the reference code to understand each module; extend it with a new command independently.

### Implementation milestones

1. Define a command dispatch table and argument contract; implement --help and nonzero failure.
2. Keep pure library functions separate from entrypoint. Test import does not start CLI.
3. Add manifest using fs, path and crypto; include stable sorting and file digests.
4. Add streaming log report with byte/line/reason limits; compare fixture output.
5. Implement persistent tasks with versioned JSON, temporary replacement and explicit corruption handling.
6. Use a fixed child executable for runtime diagnostics; enforce timeout/output limits.

| Case | Expected |
| --- | --- |
| log fixture | timeout=2, database=1 |
| missing file | nonzero exit, stderr |
| gzip to existing destination | rejected, existing bytes unchanged |
| add task then list | saved ID and title visible |
| malformed state | explicit failure, not data reset |
| unknown command | nonzero exit and help guidance |

**Stretch:** add a read-only file organizer with dry-run, then deliberate safe apply mode in a disposable directory. For multi-writer task storage replace JSON with SQLite; do not claim rename alone prevents lost updates.

## Project D — Streaming backup and integrity tool

**Lessons:** CORE-02, 03, 05, 07–09, GEN-03–05. **Goal:** Build a non-destructive file archive workflow using streaming and cryptographic digests.

Input: an explicitly selected trusted practice directory with regular files. Output: a separate new destination directory containing compressed copies and a manifest with original path, byte count and SHA-256. Never write into input root and never overwrite existing files by default.

```js
import {createReadStream,createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {createGzip} from 'node:zlib';
await pipeline(createReadStream(source),createGzip(),createWriteStream(destination,{flags:'wx'}));
```

Use the lab's manifest and gzip functions as reference; plan destination names and reject collisions before writing. Verify decompressed data matches the manifest digest. Handle file errors, bounded file count, temporary output cleanup, symlink policy and partial backup reporting.

**Acceptance:** unchanged input, correct digest, round-trip equality, deterministic manifest order, rejected duplicate destinations, meaningful failure if input disappears. **Stretch:** incremental backups by digest, signed manifest, restore into a fresh sandbox, backup/restore runbook. Do not test destructive restore against real user data.

## Project E — Bounded async and CPU job runner

**Lessons:** CORE-06, 11, 15, 16, 17, GEN-06, 09. **Reference:** [concurrency module](../labs/nodejs/src/concurrency.mjs) and [worker client](../labs/nodejs/src/worker-client.mjs).

Create a scheduler accepting local job descriptors (id, kind, input). Supported kinds: simulated I/O and bounded integer summation. Reject arbitrary executable code. Use async concurrency for I/O and a small fixed worker pool for CPU jobs. Track queued/running/succeeded/failed/cancelled, report duration and expose safe event notifications.

| Scenario | Acceptance |
| --- | --- |
| 10 jobs, limit 3 | peak active ≤3 |
| one failed job | others continue according to policy |
| abort before start | no new job admitted |
| worker deadline | worker terminated, failure recorded |
| repeated run | result order follows contract |
| shutdown | stop admissions, drain/cancel with deadline |

Use fake clocks and deterministic inputs in tests. The existing worker creates one thread per operation for illustration; implement a reusable pool only after measuring overhead. **Stretch:** durable queue, leases and idempotency; document at-least-once semantics and resource budgets.

## Project F — NDJSON data processing pipeline

**Lessons:** CORE-02, 05, 07, 12, GEN-04–08. Build a small local ETL tool. Input consists of one JSON object per line; accept only positive safe integer id and nonnegative integer priceCents. Output valid records in original order and rejected line numbers/reasons separately.

Fixture:

```text
{"id":1,"priceCents":150}
not-json
{"id":2,"priceCents":-1}
{"id":3,"priceCents":500}
```

Expected valid IDs: 1,3; invalid lines: 2,3; total accepted price 650 cents. Stream input, cap bytes and line length, validate each row, and never overwrite source. Write output using a temporary path or exclusive creation. Preserve Unicode across chunks and document whether duplicate IDs are rejected or allowed.

**Acceptance:** empty file produces zero rows; malformed JSON is reported rather than crashing the entire job; oversized input fails safely; no unbounded result collection; output count reconciles with input count; existing output is preserved on collision. **Stretch:** add batch PostgreSQL insertion with transaction boundaries and idempotent replay; emit structured metrics.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
