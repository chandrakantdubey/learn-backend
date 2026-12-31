# Adding a language or framework

The repository is built so that a new language or framework can be added without touching the Node.js course or the tooling. A **track** is a folder under `tracks/` with a `track.json` and numbered lesson folders. The runner (`tools/track.mjs`) and `npm run verify` read the config, so a new track is checked on every pull request automatically.

## 1. Create the track

```bash
cp -r tracks/_template tracks/rust        # then edit
mv tracks/rust/track.json.example tracks/rust/track.json
rm -r tracks/rust/lesson                   # after you have copied its contents into 01-...
```

## 2. Describe it in `track.json`

| Field | Meaning |
|---|---|
| `name`, `title` | folder name and display name |
| `tool`, `versionArgs` | the executable that must exist and how to print its version. If it is missing, `verify` skips the track with a notice |
| `shortcut` | optional npm script name (`npm run py`). Without one use `npm run track -- <name> ...` |
| `edit`, `solution` | the file the learner edits, and the reference solution file inside each lesson folder |
| `files` | every file a lesson must contain. `verify` fails if one is missing |
| `mode` | `env`: run the test command with `SOLUTIONS=1` and let the test loader pick the solution file (Python style). `swap`: copy the lesson to a scratch folder, replace the edit file with the solution, and run the tests there (Go style, for compiled languages) |
| `test` | the command and arguments that run one lesson's tests in its folder |
| `env` | extra environment variables for the test command |
| `optional` | `true` to skip the track in `npm run verify` unless `VERIFY_OPTIONAL=1` |

A solution file must not be built by the learner's test run. Give it an extension the toolchain ignores (`solution.go.txt`) or keep it where the build does not look, and use `mode: "swap"`.

## 3. Write lessons

Each lesson folder `NN-slug/` has the files listed in `files`. The rules that keep the course consistent:

- The README states every behavior the tests check, with exact signatures.
- Tests inject clocks, randomness and sleeps. No real network, no fixed ports, nothing slower than about 50 ms of real waiting.
- The starter must **fail** with a clear message and must never hang or leave a background process behind. The solution must pass.
- Standard library only where the language allows. If a lesson needs a dependency (a database driver), explain why in the README or skip it and say so in the track README.
- Each lesson links to the matching Node.js lesson and guide, so learners can compare.

Good first lessons, in order: routing, validation, signed tokens, token bucket, LRU cache, retry with backoff, idempotency, circuit breaker, pagination, bounded concurrency. See [tracks/README.md](../tracks/README.md) for the full list of topics already covered.

## 4. Verify and document

```bash
npm run track -- rust verify    # solutions pass, starters fail
npm run verify                  # everything, including links and the site build
```

Then add the track to `tracks/README.md`, the root `README.md` and `docs/learning-resources/` (a page with official docs and a few verified resources), and add `tracks/<name>/README.md` with its lesson table.

## Adding a framework

A framework track teaches how the same service looks in that framework: routing, validation, auth, persistence, background work, tests. Use `tracks/<framework>/` with the same layout. Lessons can be larger and may need dependencies. Two options:

1. **Dependency-free lessons** that test a pure function or handler the framework calls (like the WSGI and `http.Handler` lessons). These need no installation.
2. **Project-style lessons** with their own `package.json`, `pyproject.toml` or `go.mod`. Set `tool` to the package manager and `test` to the command that installs nothing and runs offline tests, or set `files` accordingly and document how to install. Keep them out of the default `npm run verify` path by setting `"optional": true` in `track.json`. `npm run verify` then skips the track unless `VERIFY_OPTIONAL=1` is set, so CI can run it in a separate job with the framework installed.

Candidates for later: FastAPI, Django, Flask, Express, Fastify, NestJS, Hono, Gin, Echo, Spring Boot, Axum, ASP.NET Core, Rails, Laravel. For each, the matching [learning resources page](learning-resources/README.md) should link the official documentation.

## Languages that are good candidates

TypeScript (types over the Node.js lessons), Rust, Java and Kotlin, C#, Ruby, PHP, Elixir. A new language needs only its toolchain and a test runner.
