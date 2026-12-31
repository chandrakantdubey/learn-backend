# Getting started

## Requirements

- **Node.js 22.13 or newer** (`node --version`). The course uses only built-in modules (`node:test`, `node:http`, `node:sqlite`, `node:crypto`). There is nothing to `npm install`.
- **Python 3.11+** and **Go 1.22+**, only if you work through the [Python and Go tracks](../tracks/README.md). `npm run verify` skips a track whose toolchain is missing.
- A terminal and a code editor.
- Familiarity with JavaScript basics (functions, arrays, objects, `async`/`await`) and the command line.

## Install and verify

```bash
git clone https://github.com/chandrakantdubey/learn-backend.git
cd learn-backend
npm run list
```

## The lesson loop

Every lesson is a folder:

```text
lessons/04-http/03-router/
  README.md      the concept, the rules and your task
  exercise.mjs   starter code with TODOs: this is the only file you edit
  test.mjs       the tests that grade your code
  solution.mjs   a reference solution. Look only after you have tried
```

1. Read `README.md`.
2. Run the tests. They fail, and the failure tells you what is missing.

   ```bash
   npm run check -- 04.03
   ```

3. Edit `exercise.mjs` until the tests pass. Read each failing assertion; it shows expected and actual values.
4. When stuck, re-read the README rules, then `npm run solution -- 04.03` prints the path of the reference solution.

Check your overall progress at any time:

```bash
npm run progress
```

## Tips

- Run a single test file with `node --no-warnings --test lessons/04-http/03-router/test.mjs`. Use `--test-name-pattern="substring"` to run one test.
- `node --no-warnings` hides the `node:sqlite` experimental notice. `npm run check` already does this.
- To debug, add `console.log` inside `exercise.mjs` and rerun the check.
- Tests that start servers use port `0` (a free port chosen by the OS), so you can run them while another server is running.
- If a test hangs, a promise in your code never settles or a server was not closed. Interrupt with Ctrl+C and look for the missing `resolve`, `await` or `.end()`.

## After the lessons

Work through the [projects](projects.md). Each is graded by an acceptance suite:

```bash
npm run projects                       # list them
npm run project -- redis-server        # run the suite against starter/ (edit the files in starter/)
npm run project -- redis-server --reference    # run it against the reference solution
```

Then use the [guides](../guides/README.md), [cheat sheets](cheatsheets/tcp-udp-bytes.md) and [resources](resources.md) to go deeper.
