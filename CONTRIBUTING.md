# Contributing

## Adding a language or framework

See [adding a language or framework](docs/adding-a-language.md). A new track is a folder with a `track.json` and lessons; no tooling changes are needed.

## Adding a lesson to the Python or Go track

Same contract as below, different files. Python: `README.md`, `exercise.py`, `solution.py`, `test_lesson.py` (uses `loader.load(__file__)`, `unittest`). Go: `README.md`, `exercise.go`, `solution.go.txt`, `lesson_test.go` (package `lesson`). Stubs raise `NotImplementedError` or call `panic("TODO")`, inject clocks and sleeps, and never start real servers. `npm run verify` checks that every solution passes and every starter fails.

## Adding or changing a lesson

A lesson is `lessons/<NN-module>/<NN-slug>/` with four files:

| File | Rule |
|---|---|
| `README.md` | Starts with a `# Title`. Sections: concepts, your task (exact function signatures and edge cases), run command, going deeper. State every behavior the tests check; a learner must never need to read `test.mjs` to know what to build. |
| `exercise.mjs` | Exports with the final signatures. Bodies throw `new Error('TODO: ...')`. |
| `solution.mjs` | Passes every test. Clear code a learner can study. |
| `test.mjs` | Loads code with `await load(import.meta.url)` from `tools/load.mjs`, so the same tests grade the exercise and the solution. |

Test rules:

- Built-ins only: `node:test`, `node:assert/strict`.
- Tests that start servers use port `0` and close the server in `t.after`, even when the starter throws, so a failing starter never hangs.
- Inject clocks and sleeps; never wait on real timers for more than a few milliseconds.
- Test the contract and the failure modes (hostile input, boundaries, cleanup), not the learner's implementation details.

## Adding or changing a project

A project is `projects/<name>/` with:

| Path | Rule |
|---|---|
| `README.md` | Starts with a `# Title`. Explain the background (byte layouts, protocol rules, state machines), give the exact contract (every behavior the tests check), tips, and stretch goals. |
| `starter/index.mjs` | Exports with the final signatures, bodies throw `TODO`. A starter must fail the suite and must never hang it. |
| `reference/index.mjs` | A complete solution that passes every test. |
| `test/acceptance.test.mjs` | Loads code with `await loadProject(import.meta.url)` from `tools/project.mjs` (starter by default, reference with `PROJECT_TARGET=reference`). Helpers such as fake servers live next to it in `test/`. |

Test hygiene: close servers and destroy sockets in `t.after` or a file-level `after`; inject clocks, sleeps and randomness; verify against real tools (`git`, `node:dns`) where they exist, skipping with a reason otherwise; run `node --no-warnings --test --test-timeout=20000 <file>` while developing so a hang fails fast.

## Checks

```bash
npm run verify
```

This runs every lesson twice (solution must pass, starter must fail), runs every project against its reference (must pass) and its starter (must fail), and checks that relative links in Markdown files resolve. CI runs the same command.

## Style

Plain technical prose. Say what a mechanism does and why, with numbers and code. No filler, no emojis.
