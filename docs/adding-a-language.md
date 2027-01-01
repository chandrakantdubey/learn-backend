# Adding a language or framework

The repository is built so that a new language or framework can be added without touching the existing tracks or the tooling. A **track** is a folder under `tracks/` with a `track.json` and lessons in `<NN-module>/<NN-topic>/`. The runner (`tools/track.mjs`), `npm run verify`, the coverage generator (`tools/coverage.mjs`) and the website builder all discover tracks from `track.json`, so a new track is listed, tested and published on every pull request automatically.

Node.js, Python and Go are tracks like any other. Read one of them (start with [tracks/python](../tracks/python/README.md)) before writing your own.

*Figure: a new track is a folder with a `track.json` and lessons. Every tool reads the same config, so nothing in `tools/` changes.*

```mermaid
flowchart LR
    T["tracks/rust/track.json"] --> R["tools/track.mjs<br>list, check, progress, verify"]
    T --> C["tools/coverage.mjs<br>coverage and lesson tables"]
    T --> S["tools/build-site.mjs<br>website pages and navigation"]
    L["tracks/rust/NN-module/NN-topic/<br>README, starter, solution, tests"] --> R
    L --> C
    L --> S
    R --> V["npm run verify in CI"]
```

## 1. Create the track

```bash
cp -r tracks/_template tracks/rust        # then edit
mv tracks/rust/track.json.example tracks/rust/track.json
mkdir -p tracks/rust/04-http/03-router     # then copy tracks/rust/lesson/* into it and write the lesson
rm -r tracks/rust/lesson
```

## 2. Describe it in `track.json`

| Field | Meaning |
|---|---|
| `name`, `title` | folder name and display name |
| `tool`, `versionArgs` | the executable that must exist and how to print its version. If it is missing, `verify` skips the track with a notice |
| `order` | position in listings (Node.js 1, Python 2, Go 3) |
| `runner` | the command prefix shown to learners, for example `npm run py --`. Without a shortcut script use `npm run track -- <name>` |
| `edit`, `solution` | the file the learner edits, and the reference solution file inside each lesson folder |
| `files` | every file a lesson must contain. `verify` fails if one is missing |
| `mode` | `env`: run the test command with `SOLUTIONS=1` and let the test loader pick the solution file (Python style). `swap`: copy the lesson to a scratch folder, replace the edit file with the solution, and run the tests there (Go style, for compiled languages) |
| `test` | the command and arguments that run one lesson's tests in its folder |
| `env` | extra environment variables for the test command |
| `optional` | `true` to skip the track in `npm run verify` unless `VERIFY_OPTIONAL=1` |

A solution file must not be built by the learner's test run. Give it an extension the toolchain ignores (`solution.go.txt`) or keep it where the build does not look, and use `mode: "swap"`.

## 3. Write lessons

Lessons live in `<NN-module>/<NN-topic>/` and have the files listed in `files`. Modules 01 to 03 are yours to design for the language (its data model and errors, its concurrency model, its runtime and I/O). For modules 04 to 13, **use the same module and topic folder names as the other tracks** (`04-http/03-router`), so ids match and the coverage table lines up. Add a `README.md` to each module folder with an intro and the generated-section markers:

```markdown
## Lessons

<!-- generated:lessons -->
<!-- /generated:lessons -->
```

Then run `npm run coverage` to fill in the tables. The rules that keep the course consistent:

- The README states every behavior the tests check, with exact signatures.
- Tests inject clocks, randomness and sleeps. No real network, no fixed ports, nothing slower than about 50 ms of real waiting.
- The starter must **fail** with a clear message and must never hang or leave a background process behind. The solution must pass.
- Standard library only where the language allows. If a lesson needs a dependency (a database driver), explain why in the README or skip it and say so in the track README.
- Each lesson links to the matching Node.js lesson and guide, so learners can compare.

Good first lessons, in order: 04.03 router, 05.01 validation, 07.03 signed tokens, 05.05 rate limiting, 09.03 cache, 02.03 retry with backoff, 05.04 idempotency, 09.02 circuit breaker, 05.02 pagination, 02.02 bounded concurrency. The [coverage table](../curriculum/README.md#coverage) lists every topic.

## 4. Verify and document

```bash
npm run track -- rust verify    # solutions pass, starters fail
npm run coverage                # regenerate the coverage and lesson tables
npm run verify                  # everything, including links and the site build
```

Then add the track to the table in `tracks/README.md`, to the curriculum table in the root `README.md`, add an npm shortcut to `package.json` if you like, and add a page to `docs/learning-resources/` with official docs and a few checked resources. Add `tracks/<name>/README.md` with the generated-section markers, and install the toolchain in `.github/workflows/verify.yml` so CI checks the track.

## Projects in the new language

Projects are ported separately from lessons. Add the language to `LANGUAGES` in `tools/projects.mjs` (how to run a suite against `starter/` or `reference/`), then port projects one at a time following [porting a project](porting-projects.md). `npm run verify` and the website pick up every port automatically.

## Adding a framework

A framework track teaches how the same service looks in that framework: routing, validation, auth, persistence, background work, tests. Use `tracks/<framework>/` with the same layout. Lessons can be larger and may need dependencies. Two options:

1. **Dependency-free lessons** that test a pure function or handler the framework calls (like the WSGI and `http.Handler` lessons). These need no installation.
2. **Project-style lessons** with their own `package.json`, `pyproject.toml` or `go.mod`. Set `tool` to the package manager and `test` to the command that installs nothing and runs offline tests, or set `files` accordingly and document how to install. Keep them out of the default `npm run verify` path by setting `"optional": true` in `track.json`. `npm run verify` then skips the track unless `VERIFY_OPTIONAL=1` is set, so CI can run it in a separate job with the framework installed.

Candidates for later: FastAPI, Django, Flask, Express, Fastify, NestJS, Hono, Gin, Echo, Spring Boot, Axum, ASP.NET Core, Rails, Laravel. For each, the matching [learning resources page](learning-resources/README.md) should link the official documentation.

## Languages that are good candidates

TypeScript (types over the Node.js lessons), Rust, Java and Kotlin, C#, Ruby, PHP, Elixir. A new language needs only its toolchain and a test runner.
