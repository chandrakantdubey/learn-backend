# Contributing

This is an open-source course meant to grow: more lessons, more languages, more frameworks. The structure is designed so that adding any of them needs no change to the tooling.

## How the repository is organized

| Path | What goes there |
|---|---|
| `curriculum/` | One language-neutral concept page per shared module (04 to 13), plus the coverage table. Explain ideas, not code. |
| `tracks/<language>/` | One folder per language with a `track.json` and lessons in `<NN-module>/<NN-topic>/`. |
| `tracks/<language>/01-03` | Language-specific modules. Each language teaches what is idiomatic for it (data and errors, async or concurrency, runtime and I/O). |
| `tracks/<language>/04-13` | Shared modules. Same module folders and topic folder names in every language, so lesson ids match. |
| `projects/` | Larger systems with language-neutral specifications. |
| `guides/`, `docs/` | Mental models, system designs, resources and templates. |

## Adding a lesson to an existing language

1. Pick a gap: every "not yet" cell in the [coverage table](curriculum/README.md#coverage) is one.
2. Copy the same topic from another language as the reference, and keep its **folder name** (`04-http/03-router`), so the id matches.
3. Write the four files the track's `track.json` lists (`files`). For example, Node.js uses `README.md`, `exercise.mjs`, `solution.mjs`, `test.mjs`. Python uses `exercise.py`, `solution.py`, `test_lesson.py`. Go uses `exercise.go`, `solution.go.txt`, `lesson_test.go`.
4. Run `npm run coverage` to refresh the tables, then `npm run verify`.

A new **shared topic** (one that does not exist in any language yet) is added to one track first, then described in the module's concept page under `curriculum/`. Other languages can follow.

## Lesson rules (every language)

| File | Rule |
|---|---|
| `README.md` | Starts with a `# Title`. Sections: concepts, your task (exact signatures and edge cases), run command, background links. State every behavior the tests check: a learner must never need to read the tests to know what to build. Link the same lesson in another language and the concept page. |
| starter (`exercise.*`) | The final signatures. Bodies fail loudly (`throw new Error('TODO')`, `raise NotImplementedError`, `panic("TODO")`). |
| solution | Passes every test. Clear code a learner can study. |
| tests | Grade both files with the same tests (`SOLUTIONS=1` or the track's swap mode). |

Test rules:

- Standard library only. If a topic needs a dependency, say so in the README and consider an optional track (`"optional": true` in `track.json`).
- Inject clocks, randomness and sleeps. Never wait on real timers for more than a few milliseconds.
- Servers listen on port `0` and are closed in teardown, even when the starter fails, so a failing starter never hangs.
- Test the contract and the failure modes (hostile input, boundaries, cleanup), not implementation details.
- Go lessons must pass `go test -race`.

## Adding a language or framework

See [adding a language or framework](docs/adding-a-language.md). In short: copy `tracks/_template/`, fill in `track.json`, add lessons, write module READMEs. The runner, `npm run verify`, the coverage tables and the website discover the new track automatically.

## Adding or changing a project

A project is `projects/<name>/` with:

| Path | Rule |
|---|---|
| `README.md` | Starts with a `# Title`. Explain the background (byte layouts, protocol rules, state machines) in language-neutral terms, give the exact contract, tips and stretch goals. |
| `<language>/starter/` | The final signatures, bodies fail with `TODO`. A starter must fail the suite and must never hang it. |
| `<language>/reference/` | A complete solution that passes every test. |
| `<language>/test/` | The acceptance suite. It tests the starter by default and the reference with `PROJECT_TARGET=reference`. |
| `<language>/README.md` | The API in that language (Node.js uses the project README's "What to build" section). |

Every project exists in Node.js, Python and Go. [Porting a project](docs/porting-projects.md) is the contract for a language folder: layout, how the runner tests each language, and the rules a port must follow. A behavior change to a project updates every language's suite.

## Checks

```bash
npm run coverage   # regenerate the coverage and lesson tables
npm run verify     # everything below
```

`verify` runs every lesson in every installed language twice (the solution must pass, the starter must fail), runs every project against its reference and its starter, checks that the generated tables and synced diagrams are current and that every relative Markdown link resolves, and builds the website. A track whose toolchain is not installed is skipped with a notice. CI installs Node.js, Python and Go and runs the same command.

## Diagrams

Diagrams are `mermaid` code blocks. GitHub renders them, and the website renders them with a vendored copy of Mermaid in both themes. Keep byte layouts as `text` blocks.

- Put a caption line directly above the block that states the diagram's point: `*Figure: the breaker opens after 3 failures and probes once after the timeout.*`
- One idea per diagram, at most about 12 nodes. Label arrows with what travels on them, and use the same names as the text and the code.
- Do not set colors. Do not use `;` inside a `sequenceDiagram` message: Mermaid treats it as a line break. Use a comma.
- A diagram for a shared topic (modules 04 to 13) is written once in `curriculum/diagrams/<module>/<topic>.md` and copied into each lesson between `<!-- diagram:<module>/<topic> -->` and `<!-- /diagram:<module>/<topic> -->` markers. Run `npm run diagrams` after editing a source.
- `npm run verify` checks captions and synced copies. `node tools/check-diagrams.mjs` (after `npm run verify` has built `_site/`) renders every page in headless Chrome or Chromium and reports syntax errors. Add `--theme dark` to check the dark theme.

## Style

Plain technical prose. Say what a mechanism does and why, with numbers and code. No filler, no emojis.
