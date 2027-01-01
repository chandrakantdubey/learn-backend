# Language tracks

Each folder here is one language. All tracks share the same module numbers and topic folders, so a lesson id such as `04.03` (the router) means the same thing in every language. The concepts behind each module are in the [curriculum](../curriculum/README.md), and its [coverage table](../curriculum/README.md#coverage) shows which topics each language has.

| Track | Lessons | Run | Needs |
|---|---|---|---|
| [Node.js](node/README.md) | 62 | `npm run check -- 04.03` | Node.js 22.13+ |
| [Python](python/README.md) | 62 | `npm run py -- check 04.03` | Python 3.11+ |
| [Go](go/README.md) | 55 | `npm run go -- check 04.03` | Go 1.22+ |

`npm run tracks` prints the same list from the files on disk. Every command also works as `npm run track -- <name> <command>`, which is what new languages use until they get a shortcut.

## Layout of a track

```text
tracks/<language>/
  track.json                 how to run this language's tests (see below)
  README.md                  overview; its lesson list is generated
  01-<language>/             language-specific: data, errors, JSON, closures
  02-async | 02-concurrency/ language-specific: the concurrency model
  03-runtime/                language-specific: config, files, streams, framing
  04-http/ ... 13-ai/        shared modules, same folders in every language
    README.md                module intro; its lesson table is generated
    03-router/
      README.md              the task
      exercise.*             the file the learner edits
      solution.*             reference solution
      test*                  tests that grade both
```

Modules 01 to 03 teach the language itself, so their lessons differ by language: Node.js covers promises and the event loop, Python covers `asyncio` and its event loop, Go covers goroutines, channels, pipelines and error groups. Modules 04 to 13 are the backend topics, and their contracts match across languages, adjusted only where the language forces it (Go returns errors, Python raises exceptions).

## track.json

```json
{
  "name": "python",
  "title": "Python",
  "order": 2,
  "tool": "python3",
  "versionArgs": ["--version"],
  "runner": "npm run py --",
  "edit": "exercise.py",
  "solution": "solution.py",
  "files": ["README.md", "exercise.py", "solution.py", "test_lesson.py"],
  "mode": "env",
  "test": ["python3", "-m", "unittest", "test_lesson.py"],
  "env": { "PYTHONDONTWRITEBYTECODE": "1" }
}
```

The full field reference and a step-by-step guide are in [adding a language or framework](../docs/adding-a-language.md). [`_template/`](_template/README.md) is a starting point.

## Where the tracks differ on purpose

| Topic | Node.js | Python | Go |
|---|---|---|---|
| 06.01 to 06.07 SQL | `node:sqlite` | `sqlite3` | not included: no driver in the standard library |
| 04.06 mini framework | router and handler on `node:http` | a WSGI application | an `http.Handler` tested with `httptest` |
| 02 concurrency | promises, `AbortSignal`, event loop order | `asyncio`, a bounded queue, event loop order | `context`, channel pipelines, error groups |
| 09.03 cache | LRU with TTL and single-flight | the same, thread-safe | the same, race-free under `-race` |
