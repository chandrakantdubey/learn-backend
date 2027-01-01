# Porting a project to another language

Every project has one language-neutral specification (`projects/<name>/README.md`) and one folder per language. This page is the contract for a language folder. Follow it exactly, so that `npm run project`, `npm run verify` and the website pick the port up with no tool changes.

## Layout

```text
projects/<name>/
  README.md               specification: background, byte formats, behavior, tips, stretch goals,
                          and the API in JavaScript ("What to build")
  node/
    starter/index.mjs     what the learner edits
    reference/index.mjs   a complete solution
    test/acceptance.test.mjs
  python/
    README.md
    starter/<module>.py   module name: the project name with "_" for "-" (cron_scheduler.py)
    reference/<module>.py
    test/test_acceptance.py
  go/
    README.md
    starter/*.go          package name: the project name without "-" (package cronscheduler)
    reference/*.go        same package name, same exported API
    test/project_test.go  same package; may add more *_test.go files and a testdata/ folder
```

`PROJECT_TARGET=reference` selects the reference, anything else selects the starter.

| Language | How the runner tests it | Run it yourself |
|---|---|---|
| Node.js | `node --test node/test/acceptance.test.mjs` | `npm run project -- <name>` |
| Python | `python3 -m unittest test_acceptance` with `python/test/` as the working directory | `npm run project -- <name> --lang python` |
| Go | copies the target's `.go` files and `test/` into a scratch module (`module project`, `go 1.22`) and runs `go test -race -count=1 -timeout 90s .` | `npm run project -- <name> --lang go` |

Add `--reference` to run the suite against the reference.

## Rules for every port

1. **Same behavior, idiomatic API.** The port implements every behavior the specification and the Node.js suite check: the same inputs, outputs, error cases, byte formats and edge cases. Names and shapes follow the language (`parse_cron` and dataclasses in Python, `ParseCron` and structs with error returns in Go). The language README lists the exact API.
2. **The port's suite is as strict as the Node.js suite.** Translate every Node.js test, one for one where possible. A behavior the Node.js suite checks must be checked in the port. Do not weaken a test to make a reference pass.
3. **Standard library only.** Python 3.12 and Go 1.22 are what CI runs: do not use APIs added later (for example Go's `iter`, `maps.Keys` returning an iterator, `testing.T.Context`, `strings.Lines`, or Python 3.13's `copy.replace`).
4. **The starter fails every test and never hangs.** Python starter functions and methods `raise NotImplementedError("TODO: <name>")`. Go starter functions `panic("TODO: <Name>")`. Types, constants, error values and helpers that the specification says are provided are given in full in the starter. A suite must finish within a few seconds against the starter: no server left listening, no goroutine or thread blocking the exit.
5. **Tests clean up.** Servers listen on port 0 on `127.0.0.1`. Close listeners, connections and temporary directories in `tearDown`/`addCleanup` (Python) or `t.Cleanup` (Go), also when the starter raised or panicked. Give every network read a timeout (`socket.settimeout`, `SetDeadline`).
6. **Inject time and randomness.** Never wait on real timers for more than about 50 ms. Use the clock, sleep and random hooks that the specification defines.
7. **Go must pass `-race`.** Guard shared state with a mutex or channels.
8. **Concurrency model.** Python ports use threads (`socketserver`, `threading`, `http.server`) for servers, like the Python lessons, unless the specification is about an event loop; then use `asyncio`, and test it with `unittest.IsolatedAsyncioTestCase`. Go ports use goroutines and `context.Context` for cancellation.
9. **External tools are optional.** A test that needs a tool (`git`) skips with a clear reason when the tool is missing (`self.skipTest`, `t.Skip`).

## The language README

`projects/<name>/<lang>/README.md` is short. It contains:

- A one-line link back to the specification (`../README.md`) and the run commands.
- The exact API in that language: every function, type, method, error and option, with the mapping from the specification's names when they differ. The specification's "What to build" section is written in JavaScript names; the language README translates it.
- Language-specific notes: which standard library modules to use, how errors are reported, how concurrency and cancellation work, and anything the Node.js text says that does not apply.

## Checks

```bash
npm run project -- <name> --lang <lang> --reference   # must pass
npm run project -- <name> --lang <lang>               # must fail, quickly
npm run verify                                        # runs all of it for every project and language
```
