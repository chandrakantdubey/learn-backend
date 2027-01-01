# Getting started

## Requirements

- **Node.js 22.13 or newer** (`node --version`). It runs the tooling for every language, and the Node.js track uses only built-in modules (`node:test`, `node:http`, `node:sqlite`, `node:crypto`). There is nothing to `npm install`.
- **Python 3.11+** for the Python track, **Go 1.22+** for the Go track. You only need the languages you study. `npm run verify` skips a track whose toolchain is missing.
- A terminal and a code editor.
- Basic familiarity with one of the languages (functions, collections, errors) and the command line.

## Choose a language

Every language covers the same backend concepts with the same lesson ids, so pick the one you want to work in and switch or compare any time. The concepts are explained once in the [curriculum](../curriculum/README.md).

| Language | Lessons | Commands |
|---|---|---|
| [Node.js](../tracks/node/README.md) | 62 | `npm run list`, `npm run check -- 04.03`, `npm run progress` |
| [Python](../tracks/python/README.md) | 62 | `npm run py -- list`, `npm run py -- check 04.03`, `npm run py -- progress` |
| [Go](../tracks/go/README.md) | 55 | `npm run go -- list`, `npm run go -- check 04.03`, `npm run go -- progress` |

`npm run tracks` lists every installed language.

## Install and verify

```bash
git clone https://github.com/chandrakantdubey/learn-backend.git
cd learn-backend
npm run tracks
```

## The lesson loop

Every lesson is a folder, `tracks/<language>/<NN-module>/<NN-topic>/`. For example, the Node.js router:

```text
tracks/node/04-http/03-router/
  README.md      the concept, the rules and your task
  exercise.mjs   starter code with TODOs: this is the only file you edit
  test.mjs       the tests that grade your code
  solution.mjs   a reference solution. Look only after you have tried
```

The Python version is `tracks/python/04-http/03-router/` with `exercise.py`, and the Go version is `tracks/go/04-http/03-router/` with `exercise.go`.

1. Read `README.md`.
2. Run the tests. They fail, and the failure tells you what is missing.

   ```bash
   npm run check -- 04.03          # Node.js
   npm run py -- check 04.03       # Python
   npm run go -- check 04.03       # Go
   ```

3. Edit the exercise file until the tests pass. Read each failing assertion; it shows expected and actual values.
4. When stuck, re-read the README rules and the module's concept page, then `npm run solution -- 04.03` (or `npm run py -- solution 04.03`) prints the path of the reference solution.

Check your overall progress at any time:

```bash
npm run progress
```

## Tips

- Run a single Node.js test file with `node --no-warnings --test tracks/node/04-http/03-router/test.mjs`. Use `--test-name-pattern="substring"` to run one test. In Python, `python3 -m unittest -k name test_lesson.py`. In Go, `go test -run Name .`.
- `node --no-warnings` hides the `node:sqlite` experimental notice. `npm run check` already does this.
- To debug, print inside the exercise file (`console.log`, `print`, `fmt.Println`) and rerun the check.
- Tests that start servers use port `0` (a free port chosen by the OS), so you can run them while another server is running.
- If a test hangs, a promise in your code never settles or a server was not closed. Interrupt with Ctrl+C and look for the missing `resolve`, `await` or `.end()`.

## After the lessons

Work through the [projects](projects.md). Each is graded by an acceptance suite:

```bash
npm run projects                       # list them
npm run project -- redis-server                # Node.js: edit projects/redis-server/node/starter/
npm run project -- redis-server --lang python  # Python: edit projects/redis-server/python/starter/
npm run project -- redis-server --lang go      # Go: edit projects/redis-server/go/starter/
npm run project -- redis-server --reference    # run it against the reference solution
```

Then use the [guides](../guides/README.md), [cheat sheets](cheatsheets/tcp-udp-bytes.md) and [resources](resources.md) to go deeper.
