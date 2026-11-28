# Cross-module runnable examples

[All labs](../README.md) · [Course](../../README.md)

## Dependency-free examples

Use Node 22/24 and Bash where indicated. Run from this directory.

```bash
node 01-runtime-check.mjs
bash 02-log-report.sh ../nodejs/fixtures/app.log
npm test
```

Expected log report: timeout 2, database 1. Tests cover asynchronous failure handling, scoped access, fake-clock rate limiting, binary search, prefix sums, graph traversal and exhaustive comparison of a monotonic-stack implementation with a reference on small arrays.

Start the [Node HTTP lab](../nodejs/README.md#lab-2--raw-http-api-and-live-events) in another terminal, then run:

```bash
bash 03-http-diagnostics.sh http://127.0.0.1:3000/health
bash 03-http-diagnostics.sh http://127.0.0.1:3000/missing
```

Expected status 200 then 404. Stop the server and observe a transport failure. Timings depend on the machine; don't mistake the HTTP code for curl's exit status.

```bash
bash 07-git-sandbox.sh
```

This creates a fresh local remote and two clones under a temporary directory, prepares a divergent change and prints the command for the expected conflict. No existing repo is modified. Resolve the conflict in the printed sandbox and inspect git log --graph --oneline --all.

## Labs requiring a local dependency or service

- [SQL](sql/README.md): local PostgreSQL, schema and transaction queries.
- [TypeScript](typescript/README.md): compiler, strict domain types and runtime guard tests.
- [Express](express/README.md): route implementation and integration test.

The SQL and dependency-based labs are separate from the dependency-free npm test. Run their commands independently. These exercises and the [module projects](../../projects/README.md) are designed for local practice; complete their acceptance criteria before extending them.
