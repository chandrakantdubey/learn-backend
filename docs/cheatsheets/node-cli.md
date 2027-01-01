# Node.js command line

## Running code

```bash
node file.mjs                  # run an ES module
node -e "console.log(1 + 1)"   # evaluate
node -p "process.versions"     # evaluate and print
node --watch file.mjs          # restart on change
node --env-file=.env file.mjs  # load environment variables from a file
node --inspect file.mjs        # debugger (chrome://inspect)
node --inspect-brk file.mjs    # pause on the first line
node --no-warnings file.mjs    # hide experimental warnings (node:sqlite)
```

## Built-in test runner

```bash
node --test                          # find and run *.test.mjs files
node --test file.test.mjs
node --test --test-name-pattern="router"
node --test --test-timeout=10000     # fail tests that hang
node --test --experimental-test-coverage
```

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('adds', async (t) => {
  t.after(() => cleanup());                       // always runs, even on failure
  assert.equal(1 + 1, 2);
  assert.deepEqual({ a: [1] }, { a: [1] });
  assert.throws(() => JSON.parse('{'), SyntaxError);
  await assert.rejects(Promise.reject(new Error('x')), /x/);
});
```

## Diagnostics

```bash
node --cpu-prof file.mjs                 # writes a .cpuprofile for Chrome DevTools
node --heap-prof file.mjs
node --trace-warnings file.mjs           # where a warning came from
node --stack-trace-limit=50 file.mjs
NODE_DEBUG=http,net node file.mjs        # internal debug logs
```

In code: `process.memoryUsage()`, `performance.now()`, `perf_hooks.monitorEventLoopDelay()`, `process.on('SIGTERM', ...)`.

## Useful built-ins

| Task | Module |
|---|---|
| HTTP server/client | `node:http`, global `fetch` |
| TCP / UDP | `node:net`, `node:dgram` |
| DNS | `node:dns` |
| files, paths | `node:fs/promises`, `node:path` |
| streams | `node:stream`, `node:stream/promises` |
| crypto, hashing, random | `node:crypto` |
| compression | `node:zlib` |
| SQLite | `node:sqlite` (experimental) |
| workers, child processes | `node:worker_threads`, `node:child_process` |
| arguments | `node:util` `parseArgs` |

## npm

```bash
npm run <script> -- --flag value    # pass arguments to the script
npm ls --depth=0                    # direct dependencies
npm outdated
npm audit
npx <tool>                          # run a package binary
```

## Environment

`process.env.X` is always a string or `undefined`. Validate and convert once at startup ([lesson 03.01](../../tracks/node/03-node/01-config-from-env)).
