// Start a child process and look at everything the kernel gives it: arguments, environment,
// three standard streams and an exit status. spawn() is fork() + exec() in one call.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const script = 'echo "arg=$1 env=$GREETING"; cat; echo oops >&2; exit 3';
const child = spawn('sh', ['-c', script, 'sh', 'alpha'], {
  env: { GREETING: 'hello', PATH: process.env.PATH }, // the child sees only what we pass, not our environment
  stdio: ['pipe', 'pipe', 'pipe'], // fd 0, 1 and 2 become pipes to the parent
});

let stdout = '', stderr = '';
child.stdout.setEncoding('utf8').on('data', (d) => (stdout += d));
child.stderr.setEncoding('utf8').on('data', (d) => (stderr += d));
child.stdin.end('from the parent\n'); // closing fd 0 is what lets cat see end of file

const [code, signal] = await new Promise((resolve) => child.on('close', (c, s) => resolve([c, s])));
console.log({ pid: child.pid, code, signal, stdout, stderr });

assert.equal(stdout, 'arg=alpha env=hello\nfrom the parent\n');
assert.equal(stderr, 'oops\n');
assert.equal(code, 3);
assert.equal(signal, null);
