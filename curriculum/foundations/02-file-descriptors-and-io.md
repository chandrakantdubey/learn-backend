# File descriptors and I/O

A process talks to everything outside itself through small integers called file descriptors. The same integer type names a file on disk, a TCP connection, a pipe to a child process, a terminal, a timer and the kernel's own event queue. A backend server is, at its core, a program that holds thousands of these integers and decides which one to look at next. This chapter explains what a descriptor is, why the supply of them is limited and how a process runs out, the difference between blocking and non-blocking I/O, the kernel interfaces that report which descriptors are ready (`select`, `poll`, `epoll`, `kqueue`), the newer completion interface `io_uring`, and why every modern runtime is built around an event loop.

All command output in this chapter comes from one machine: Fedora with Linux 7.3.10 on x86-64, Node.js 22.23 (libuv 1.51.0), Python 3.15 and Go 1.27, `strace` 7.4, `lsof` and `ss` from the distribution. Names and numbers are Linux's. The equivalents on macOS and the BSDs are named where they differ. The reference pages are the Linux manual pages (section 2 for calls, section 7 for overviews such as `epoll(7)`, `pipe(7)` and `io_uring(7)`) and POSIX.1-2024 for the portable subset.

## A server that stops accepting connections

A service runs for weeks. One day the connection count rises during a traffic peak, and from that moment every new request fails, although CPU use is 5%, memory is fine and the database is healthy. The log shows one line, repeated thousands of times:

```text
Error: accept EMFILE: too many open files
```

The kernel refuses to create one more descriptor because the process has reached its limit. Existing connections keep working. New ones are turned away, and the listening socket is still open, so the load balancer's health check (a new connection) fails in a confusing pattern. A process that is restarted works again, until the same count is reached.

The limit is a single number per process, and it is often lower than people expect. On a default Linux shell it is 1024. Reading it takes one command, and the lowering-and-failing behavior takes a few lines. Here is what the [`emfile`](#limits-and-how-a-process-runs-out) example prints when it lowers the limit to 64 and opens `/dev/null` until the call fails, in Node.js, Python and Go:

```text
opened 43 files, then: EMFILE (EMFILE: too many open files)
opened 61 files, then: EMFILE (Too many open files)
opened 60 files, then: too many open files
```

The three runtimes already hold between 3 and 21 descriptors before user code runs (standard streams, event-loop objects), so they reach the limit at different counts. The rest of this chapter explains what those descriptors are, how to count them in a running process and what to change.

## Everything is a descriptor

A **file descriptor** is a non-negative integer that indexes the process's descriptor table. Each entry of the table points to a kernel object called an **open file description**, which records what was opened, the current offset, and the flags. That object points to the real thing: a file (an inode), a socket, a pipe, a device.

*Figure: two descriptors in one process, and one in a child, pointing at kernel objects.*

```mermaid
flowchart LR
  subgraph P["Process A: descriptor table"]
    A0["fd 0"]
    A3["fd 3"]
    A4["fd 4"]
  end
  subgraph C["Child of A: descriptor table"]
    C3["fd 3"]
  end
  D1["open file description: /var/log/app.log, offset 8192"]
  D2["open file description: TCP socket 10.0.0.5:443"]
  I1["inode of app.log"]
  S1["socket"]
  A3 --> D1
  C3 --> D1
  A4 --> D2
  D1 --> I1
  D2 --> S1
```

Three rules follow from this structure.

**The number is a handle, not a pointer.** The process holds 3, and the kernel looks it up on every call and checks that the process may use it. A number that is not in the table gives `EBADF`. This is why descriptors can be passed safely between programs: the number means nothing outside the table that owns it.

**The kernel assigns the lowest unused number.** `open` returns the smallest free integer, and `close` frees it for reuse. The first three are by convention standard input, output and error ([chapter 1](01-processes-and-system-calls.md)). This rule has consequences. A program that closes descriptor 1 and opens a file gets the file as its new standard output. A descriptor that is closed in one thread while another thread still uses the number can end up talking to an unrelated file or socket that got the same number, which is a classic cause of data written to the wrong connection.

**Copies share the description.** `dup` and `fork` create a second descriptor for the same open file description. Both share the offset: if the parent reads 100 bytes, the child's next read starts at byte 100. Two processes that call `open` separately get independent descriptions and independent offsets. The object disappears only when the last descriptor that points to it is closed, so a socket whose descriptor leaked into a child process is not closed when the parent calls `close`, and the peer sees no end of file.

The kinds of object a descriptor can name, with what `/proc/PID/fd` shows for each:

| Kind | Created by | `/proc/PID/fd` target | Ready to read when |
|---|---|---|---|
| Regular file | `open` | `/path/to/file` | Always (disk reads block, but the file never says "not ready") |
| Directory | `open` with `O_DIRECTORY` | `/path/to/dir` | Not readable as bytes. Read with `getdents`. |
| Pipe | `pipe`, shell `\|` | `pipe:[inode]` | Bytes in the buffer, or all writers closed |
| Named pipe (FIFO) | `mkfifo`, then `open` | `/path/to/fifo` | As a pipe |
| TCP, UDP, Unix socket | `socket`, `accept` | `socket:[inode]` | Bytes arrived, a connection is waiting, or the peer closed |
| Terminal | `open("/dev/tty")` | `/dev/pts/3` | A line or key was typed |
| `epoll` instance | `epoll_create1` | `anon_inode:[eventpoll]` | Some watched descriptor is ready |
| `eventfd`, `timerfd`, `signalfd` | the same-named calls | `anon_inode:[eventfd]` and so on | Counter non-zero, timer fired, signal pending |
| `io_uring` instance | `io_uring_setup` | `anon_inode:[io_uring]` | Completions are queued |

The last rows matter: the kernel's event-waiting machinery is itself a descriptor, and timers and signals can be turned into descriptors, so a single waiting call can watch all of them. That uniformity is what lets an event loop handle sockets, timers and signals in one place.

### Seeing descriptors

`/proc/PID/fd` lists the table of a running process, one symbolic link per descriptor. This is a Node.js server with three client connections to itself, listed with `ls -l /proc/PID/fd` (columns trimmed):

```text
0 -> /dev/null
1 -> /tmp/stx/port.txt
2 -> socket:[2981432]
3 -> anon_inode:[eventpoll]
4 -> anon_inode:[io_uring]
5 -> pipe:[2997286]
6 -> pipe:[2997286]
7 -> pipe:[2997287]
...
9 -> anon_inode:[eventfd]
10 -> anon_inode:[eventpoll]
...
20 -> /dev/null
21 -> socket:[2997294]
22 -> socket:[2997295]
...
27 -> socket:[2997300]
```

`ls /proc/PID/fd | wc -l` gave 28. Of those, 21 (descriptors 0 to 20) exist before the server opens anything: the `epoll` instances, `io_uring` rings, pipes and `eventfd`s that libuv and Node.js's helper threads use to run the loop and to wake it from other threads. Each of three connections costs two descriptors because the client and the server side live in the same process. `lsof` gives the same list with the addresses decoded:

```text
$ lsof -a -p 1158665 -i -n -P
COMMAND     PID        USER FD   TYPE  DEVICE SIZE/OFF NODE NAME
node    1158665 bluebrabbit 21u  IPv4 2997294      0t0  TCP 127.0.0.1:44579 (LISTEN)
node    1158665 bluebrabbit 22u  IPv4 2997295      0t0  TCP 127.0.0.1:51616->127.0.0.1:44579 (ESTABLISHED)
node    1158665 bluebrabbit 23u  IPv4 2997296      0t0  TCP 127.0.0.1:51622->127.0.0.1:44579 (ESTABLISHED)
...
```

The `u` after the number means open for reading and writing. The `DEVICE` column is the socket's inode number, which is the same number as in `socket:[2997294]`, so the two tools can be matched. `ss -tanp` shows the same connections with TCP states, as described in [TCP in depth](../networking/02-tcp.md).

The next example opens a file, a named pipe and a listening socket, and shows what each one adds to `/proc/self/fd`, then demonstrates the lowest-number rule and `EBADF`:

<!-- example:foundations/02-file-descriptors-and-io/fd-table.mjs -->
**Node.js** (`fd-table.mjs`)

```js
// A file descriptor is an index into the process's descriptor table. Open a file, a FIFO and a listening
// socket and watch what /proc/self/fd shows for each, then see the "lowest free number" rule and EBADF.
import assert from 'node:assert/strict';
import { closeSync, constants, existsSync, mkdtempSync, openSync, readdirSync, readlinkSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!existsSync('/proc/self/fd')) { console.log('skipped: needs /proc (Linux)'); process.exit(0); }

// Map of descriptor number -> what it points to, read from /proc/self/fd.
function table() {
  const out = new Map();
  for (const name of readdirSync('/proc/self/fd')) {
    try { out.set(Number(name), readlinkSync(`/proc/self/fd/${name}`)); } catch { /* the directory handle itself */ }
  }
  return out;
}
const fresh = (before, after) => [...after].filter(([n]) => !before.has(n));

const dir = mkdtempSync(join(tmpdir(), 'fd-'));
const fifo = join(dir, 'queue');
execFileSync('mkfifo', [fifo]);

let before = table();
const file = openSync(join(dir, 'data.txt'), constants.O_CREAT | constants.O_WRONLY);
const [[fileFd, fileTarget]] = fresh(before, table());
console.log(`file   -> fd ${fileFd}: ${fileTarget}`);
assert.equal(fileFd, file);
assert.ok(fileTarget.endsWith('data.txt'));

before = table();
const pipe = openSync(fifo, constants.O_RDWR | constants.O_NONBLOCK);
const [[pipeFd, pipeTarget]] = fresh(before, table());
console.log(`fifo   -> fd ${pipeFd}: ${pipeTarget}`);
assert.equal(pipeFd, pipe);

before = table();
const server = createServer();
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const sockets = fresh(before, table()).filter(([, t]) => t.startsWith('socket:'));
console.log(`socket -> fd ${sockets[0][0]}: ${sockets[0][1]}`);
assert.equal(sockets.length, 1, 'one listening socket, one descriptor');

// The kernel hands out the lowest unused number.
closeSync(file);
const again = openSync(join(dir, 'data.txt'), constants.O_RDONLY);
console.log(`closed ${file}, next open returns ${again}`);
assert.equal(again, file);
closeSync(again);

// A closed number is invalid: EBADF.
assert.throws(() => closeSync(again), { code: 'EBADF' });

closeSync(pipe);
server.close();
rmSync(dir, { recursive: true });
```
<!-- /example:foundations/02-file-descriptors-and-io/fd-table.mjs -->
<!-- example:foundations/02-file-descriptors-and-io/fd-table.py -->
**Python** (`fd-table.py`)

```python
# A file descriptor is an index into the process's descriptor table. Open a file, a FIFO and a listening
# socket and watch what /proc/self/fd shows for each, then see the "lowest free number" rule and EBADF.
import errno
import os
import socket
import sys
import tempfile

if not os.path.exists("/proc/self/fd"):
    print("skipped: needs /proc (Linux)")
    sys.exit(0)


def table():
    """Map of descriptor number -> what it points to, read from /proc/self/fd."""
    out = {}
    for name in os.listdir("/proc/self/fd"):
        try:
            out[int(name)] = os.readlink(f"/proc/self/fd/{name}")
        except OSError:
            pass  # the directory handle used by listdir itself
    return out


def fresh(before, after):
    return {n: t for n, t in after.items() if n not in before}


with tempfile.TemporaryDirectory() as d:
    fifo = os.path.join(d, "queue")
    os.mkfifo(fifo)

    before = table()
    file = os.open(os.path.join(d, "data.txt"), os.O_CREAT | os.O_WRONLY)
    (file_fd, file_target), = fresh(before, table()).items()
    print(f"file   -> fd {file_fd}: {file_target}")
    assert file_fd == file and file_target.endswith("data.txt")

    before = table()
    pipe = os.open(fifo, os.O_RDWR | os.O_NONBLOCK)
    (pipe_fd, pipe_target), = fresh(before, table()).items()
    print(f"fifo   -> fd {pipe_fd}: {pipe_target}")
    assert pipe_fd == pipe

    before = table()
    server = socket.socket()
    server.bind(("127.0.0.1", 0))
    server.listen()
    sockets = {n: t for n, t in fresh(before, table()).items() if t.startswith("socket:")}
    (sock_fd, sock_target), = sockets.items()
    print(f"socket -> fd {sock_fd}: {sock_target}")
    assert sock_fd == server.fileno()

    # The kernel hands out the lowest unused number.
    os.close(file)
    again = os.open(os.path.join(d, "data.txt"), os.O_RDONLY)
    print(f"closed {file}, next open returns {again}")
    assert again == file
    os.close(again)

    # A closed number is invalid: EBADF.
    try:
        os.close(again)
    except OSError as e:
        assert e.errno == errno.EBADF
    else:
        raise AssertionError("expected EBADF")

    os.close(pipe)
    server.close()
```
<!-- /example:foundations/02-file-descriptors-and-io/fd-table.py -->
<!-- example:foundations/02-file-descriptors-and-io/fd-table.go -->
**Go** (`fd-table.go`)

```go
// A file descriptor is an index into the process's descriptor table. Open a file, a FIFO and a listening
// socket and watch what /proc/self/fd shows for each, then see the "lowest free number" rule and EBADF.
package main

import (
	"errors"
	"fmt"
	"log"
	"net"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
)

// table maps descriptor number -> what it points to, read from /proc/self/fd.
func table() map[int]string {
	out := map[int]string{}
	entries, _ := os.ReadDir("/proc/self/fd")
	for _, e := range entries {
		n, _ := strconv.Atoi(e.Name())
		if target, err := os.Readlink("/proc/self/fd/" + e.Name()); err == nil {
			out[n] = target
		}
	}
	return out
}

func fresh(before, after map[int]string) map[int]string {
	out := map[int]string{}
	for n, t := range after {
		if _, ok := before[n]; !ok {
			out[n] = t
		}
	}
	return out
}

func main() {
	if _, err := os.Stat("/proc/self/fd"); err != nil {
		fmt.Println("skipped: needs /proc (Linux)")
		return
	}
	dir, err := os.MkdirTemp("", "fd-")
	if err != nil {
		log.Fatal(err)
	}
	defer os.RemoveAll(dir)
	fifo := filepath.Join(dir, "queue")
	if err := syscall.Mkfifo(fifo, 0o600); err != nil {
		log.Fatal(err)
	}

	before := table()
	file, err := syscall.Open(filepath.Join(dir, "data.txt"), syscall.O_CREAT|syscall.O_WRONLY, 0o600)
	if err != nil {
		log.Fatal(err)
	}
	for n, t := range fresh(before, table()) {
		fmt.Printf("file   -> fd %d: %s\n", n, t)
		if n != file || !strings.HasSuffix(t, "data.txt") {
			log.Fatal("file descriptor not found in /proc/self/fd")
		}
	}

	before = table()
	pipe, err := syscall.Open(fifo, syscall.O_RDWR|syscall.O_NONBLOCK, 0)
	if err != nil {
		log.Fatal(err)
	}
	for n, t := range fresh(before, table()) {
		fmt.Printf("fifo   -> fd %d: %s\n", n, t)
		if n != pipe {
			log.Fatal("fifo descriptor not found")
		}
	}

	before = table()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	sockets := 0
	for n, t := range fresh(before, table()) {
		if strings.HasPrefix(t, "socket:") {
			fmt.Printf("socket -> fd %d: %s\n", n, t)
			sockets++
		}
	}
	if sockets != 1 {
		log.Fatalf("expected one socket descriptor, got %d", sockets)
	}

	// The kernel hands out the lowest unused number.
	syscall.Close(file)
	again, _ := syscall.Open(filepath.Join(dir, "data.txt"), syscall.O_RDONLY, 0)
	fmt.Printf("closed %d, next open returns %d\n", file, again)
	if again != file {
		log.Fatal("expected the lowest free number to be reused")
	}
	syscall.Close(again)

	// A closed number is invalid: EBADF.
	if err := syscall.Close(again); !errors.Is(err, syscall.EBADF) {
		log.Fatalf("expected EBADF, got %v", err)
	}
	syscall.Close(pipe)
	ln.Close()
}
```
<!-- /example:foundations/02-file-descriptors-and-io/fd-table.go -->

On the test machine the Python version prints descriptors 3, 4 and 5 (`file`, `fifo`, `socket`), the Go version prints 4, 5 and 6, and the Node.js version prints 21, 22 and 23. The offset is the number of descriptors the runtime opened for itself. Code that hard-codes a number, or assumes that `accept` returns 4, breaks when anything else in the process changes.

### Inheritance across `exec`

A child process created with `fork` gets a copy of the table, and `exec` keeps the table. A descriptor survives into the new program unless it has the **close-on-exec** flag (`O_CLOEXEC`, or `FD_CLOEXEC` set with `fcntl`). Historically the flag was off, and every open file leaked into every child. A database password file or a client's socket ended up readable by a `convert` or `git` subprocess. All three runtimes now open descriptors with the flag set:

| Runtime | Default | How to pass a descriptor on purpose |
|---|---|---|
| Node.js | `O_CLOEXEC` on every file and socket (libuv) | `spawn(cmd, args, { stdio: ['ignore', 'pipe', 'inherit', fd] })`: the child's descriptor 3 |
| Python | Non-inheritable since 3.4 (PEP 446) | `subprocess.run(..., pass_fds=(fd,))`, or `os.set_inheritable(fd, True)` |
| Go | `O_CLOEXEC` on every file and socket | `cmd.ExtraFiles = []*os.File{f}`: the child's descriptor 3 onward |

Passing a descriptor on purpose is a real technique. A parent that owns the listening socket can start a new version of the server, hand it the socket as descriptor 3 and let the old version finish its requests, so a deploy drops no connections. `systemd` socket activation does the same with the `LISTEN_FDS` environment variable. The example checks both directions: a file that the child must not see by default, and one that it receives on purpose:

<!-- example:foundations/02-file-descriptors-and-io/fd-inheritance.mjs -->
**Node.js** (`fd-inheritance.mjs`)

```js
// A child does not get our descriptors unless we pass them: runtimes open files with close-on-exec set.
// 1. A file we opened is invisible to a child started normally.
// 2. Passing it explicitly (here as fd 3) is how a parent hands a listening socket to a child.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'inherit-'));
const path = join(dir, 'secret-file.txt');
writeFileSync(path, 'contents of the file\n');
const fd = openSync(path, 'r');

const listing = spawnSync('sh', ['-c', 'ls -l /proc/self/fd'], { encoding: 'utf8' }).stdout;
console.log(`child sees secret-file.txt by default: ${listing.includes('secret-file.txt')}`);
assert.equal(listing.includes('secret-file.txt'), false);

const passed = spawnSync('sh', ['-c', 'cat <&3'], { stdio: ['ignore', 'pipe', 'inherit', fd], encoding: 'utf8' });
console.log(`child read through the passed descriptor: ${JSON.stringify(passed.stdout)}`);
assert.equal(passed.stdout, 'contents of the file\n');

closeSync(fd);
rmSync(dir, { recursive: true });
```
<!-- /example:foundations/02-file-descriptors-and-io/fd-inheritance.mjs -->
<!-- example:foundations/02-file-descriptors-and-io/fd-inheritance.py -->
**Python** (`fd-inheritance.py`)

```python
# A child does not get our descriptors unless we pass them: Python opens files non-inheritable (PEP 446).
# 1. A file we opened is invisible to a child started normally.
# 2. Passing it explicitly (pass_fds) is how a parent hands a listening socket to a child.
import os
import subprocess
import tempfile

with tempfile.TemporaryDirectory() as d:
    path = os.path.join(d, "secret-file.txt")
    with open(path, "w") as f:
        f.write("contents of the file\n")
    fd = os.open(path, os.O_RDONLY)
    assert os.get_inheritable(fd) is False

    listing = subprocess.run(["sh", "-c", "ls -l /proc/self/fd"], capture_output=True, text=True).stdout
    print(f"child sees secret-file.txt by default: {'secret-file.txt' in listing}")
    assert "secret-file.txt" not in listing

    passed = subprocess.run(["sh", "-c", f"cat <&{fd}"], pass_fds=(fd,), capture_output=True, text=True)
    print(f"child read through the passed descriptor: {passed.stdout!r}")
    assert passed.stdout == "contents of the file\n"

    os.close(fd)
```
<!-- /example:foundations/02-file-descriptors-and-io/fd-inheritance.py -->
<!-- example:foundations/02-file-descriptors-and-io/fd-inheritance.go -->
**Go** (`fd-inheritance.go`)

```go
// A child does not get our descriptors unless we pass them: Go opens files with close-on-exec set.
// 1. A file we opened is invisible to a child started normally.
// 2. Passing it explicitly (ExtraFiles, which becomes fd 3) is how a parent hands a listening socket to a child.
package main

import (
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

func main() {
	dir, err := os.MkdirTemp("", "inherit-")
	if err != nil {
		log.Fatal(err)
	}
	defer os.RemoveAll(dir)
	path := filepath.Join(dir, "secret-file.txt")
	if err := os.WriteFile(path, []byte("contents of the file\n"), 0o600); err != nil {
		log.Fatal(err)
	}
	f, err := os.Open(path)
	if err != nil {
		log.Fatal(err)
	}
	defer f.Close()

	listing, _ := exec.Command("sh", "-c", "ls -l /proc/self/fd").Output()
	seen := strings.Contains(string(listing), "secret-file.txt")
	fmt.Printf("child sees secret-file.txt by default: %v\n", seen)
	if seen {
		log.Fatal("the descriptor leaked into the child")
	}

	cmd := exec.Command("sh", "-c", "cat <&3")
	cmd.ExtraFiles = []*os.File{f} // ExtraFiles[0] becomes descriptor 3 in the child
	out, err := cmd.Output()
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("child read through the passed descriptor: %q\n", out)
	if string(out) != "contents of the file\n" {
		log.Fatalf("unexpected output %q", out)
	}
}
```
<!-- /example:foundations/02-file-descriptors-and-io/fd-inheritance.go -->

## Limits, and how a process runs out

Three separate limits apply to descriptors.

| Limit | Scope | Read it | Raise it | Error when exceeded |
|---|---|---|---|---|
| `RLIMIT_NOFILE` soft | One process | `ulimit -Sn`, `/proc/PID/limits` | Up to the hard limit, by the process itself | `EMFILE` |
| `RLIMIT_NOFILE` hard | One process and its descendants | `ulimit -Hn` | Only root can raise it. Anyone can lower it. | `EPERM` from `setrlimit` when the soft limit is raised above it |
| `fs.nr_open` | Ceiling for the hard limit | `sysctl fs.nr_open` (2,147,483,584 here) | `sysctl -w` | `EPERM` from `setrlimit` |
| `fs.file-max` | The whole machine | `sysctl fs.file-max`, `/proc/sys/fs/file-nr` | `sysctl -w fs.file-max=...` | `ENFILE` |

On the test machine:

```text
$ ulimit -n ; ulimit -Hn
524288
524288
$ cat /proc/sys/fs/file-nr     # allocated, unused, system maximum
7807	0	9223372036854775807
```

The kernel's own default for a process is 1024 soft and 4096 hard (the values `init` starts with). `systemd` sets 1024 soft and 524288 hard for services (`LimitNOFILE=`), and the test machine's 524,288 comes from a desktop session that raised it. A container inherits whatever the container runtime sets, which varies from 1024 to more than a billion, so **check the number inside the container** (`cat /proc/1/limits | grep 'open files'`) before trusting it.

Why the soft/hard split? The soft limit is what the kernel enforces. The hard limit is the ceiling that an unprivileged process may raise the soft limit to. A server can safely run `setrlimit(RLIMIT_NOFILE, (hard, hard))` at start. Go does it for you since version 1.19: programs that import `os` raise the soft limit to the hard limit at start-up (Go 1.19 release notes). Node.js and Python do not. The reason for the small default is old: `select` cannot watch a descriptor numbered 1024 or higher (see below), and a program with a very high limit may give such a number to code that uses `select`, so programs kept the limit low.

The example lowers the soft limit and provokes `EMFILE` in a controlled way:

<!-- example:foundations/02-file-descriptors-and-io/emfile.mjs -->
**Node.js** (`emfile.mjs`)

```js
// Run out of descriptors on purpose: lower the soft limit to 64 and open files until open() fails with EMFILE.
// Node.js has no setrlimit, so the program starts itself again under `ulimit -n 64`, as a shell script would.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

if (process.argv[2] === 'child') {
  const fds = [];
  let error;
  try { for (;;) fds.push(openSync('/dev/null', 'r')); } catch (e) { error = e; }
  console.log(`opened ${fds.length} files, then: ${error.code} (${error.message.split(',')[0]})`);
  assert.equal(error.code, 'EMFILE');
  // Closing one descriptor makes room for exactly one more.
  closeSync(fds.pop());
  fds.push(openSync('/dev/null', 'r'));
  console.log('after close(), open() works again');
} else {
  const self = fileURLToPath(import.meta.url);
  const r = spawnSync('sh', ['-c', 'ulimit -n 64 && exec "$0" --no-warnings "$1" child', process.execPath, self], { encoding: 'utf8' });
  process.stdout.write(r.stdout);
  process.stderr.write(r.stderr);
  assert.equal(r.status, 0);
}
```
<!-- /example:foundations/02-file-descriptors-and-io/emfile.mjs -->
<!-- example:foundations/02-file-descriptors-and-io/emfile.py -->
**Python** (`emfile.py`)

```python
# Run out of descriptors on purpose: lower the soft limit to 64 and open files until open() fails with EMFILE.
import errno
import os
import resource

soft, hard = resource.getrlimit(resource.RLIMIT_NOFILE)
print(f"limits before: soft={soft} hard={hard}")
resource.setrlimit(resource.RLIMIT_NOFILE, (64, hard))  # lowering the soft limit needs no privilege

fds = []
try:
    while True:
        fds.append(os.open("/dev/null", os.O_RDONLY))
except OSError as e:
    print(f"opened {len(fds)} files, then: {errno.errorcode[e.errno]} ({e.strerror})")
    assert e.errno == errno.EMFILE

# Closing one descriptor makes room for exactly one more.
os.close(fds.pop())
fds.append(os.open("/dev/null", os.O_RDONLY))
print("after close(), open() works again")
```
<!-- /example:foundations/02-file-descriptors-and-io/emfile.py -->
<!-- example:foundations/02-file-descriptors-and-io/emfile.go -->
**Go** (`emfile.go`)

```go
// Run out of descriptors on purpose: lower the soft limit to 64 and open files until open() fails with EMFILE.
package main

import (
	"errors"
	"fmt"
	"log"
	"syscall"
)

func main() {
	var lim syscall.Rlimit
	if err := syscall.Getrlimit(syscall.RLIMIT_NOFILE, &lim); err != nil {
		log.Fatal(err)
	}
	fmt.Printf("limits before: soft=%d hard=%d\n", lim.Cur, lim.Max)
	lim.Cur = 64 // lowering the soft limit needs no privilege
	if err := syscall.Setrlimit(syscall.RLIMIT_NOFILE, &lim); err != nil {
		log.Fatal(err)
	}

	var fds []int
	var err error
	for {
		var fd int
		if fd, err = syscall.Open("/dev/null", syscall.O_RDONLY, 0); err != nil {
			break
		}
		fds = append(fds, fd)
	}
	fmt.Printf("opened %d files, then: %v\n", len(fds), err)
	if !errors.Is(err, syscall.EMFILE) {
		log.Fatalf("expected EMFILE, got %v", err)
	}

	// Closing one descriptor makes room for exactly one more.
	syscall.Close(fds[len(fds)-1])
	if _, err := syscall.Open("/dev/null", syscall.O_RDONLY, 0); err != nil {
		log.Fatal(err)
	}
	fmt.Println("after close(), open() works again")
}
```
<!-- /example:foundations/02-file-descriptors-and-io/emfile.go -->

Node.js has no `setrlimit`, so the program starts itself again through `sh -c 'ulimit -n 64 && exec ...'`. That is also how you set the limit for a service that you start from a script. In production the settings live in the unit file (`LimitNOFILE=65536`), in the container runtime (`docker run --ulimit nofile=65536:65536`, or the Kubernetes container runtime's defaults) or in `/etc/security/limits.conf` for login sessions.

### What counts against the limit

Every open file, socket, pipe and `epoll` instance counts, in every thread, because the table belongs to the process. A proxy that holds one connection from a client and one to a backend uses two descriptors per request. A server that serves static files with `sendfile` adds one descriptor per file while the transfer runs. An HTTP client with connection pooling keeps descriptors while connections are idle. Cost accounting for a service has the form:

```text
descriptors ≈ runtime baseline (20 to 30)
            + listening sockets
            + client connections
            + upstream connections (pool size per backend × backends)
            + open files (logs, data files, temp files)
            + headroom for bursts (at least 20%)
```

A limit of 1024 allows roughly 900 client connections for a service that has no upstream pool. A proxy with 1024 allows 450. That arithmetic explains why production services are configured with 65,536 or more.

### Leaks

A **descriptor leak** is a code path that opens and does not close: an error branch that returns before `close`, a response body that is never read or closed in an HTTP client (in Go, forgetting `resp.Body.Close()` keeps the connection open), a stream that is abandoned without `destroy()`. It shows as a count that rises without limit and then `EMFILE`. The diagnosis is mechanical:

1. Count: `ls /proc/PID/fd | wc -l`, sampled every minute, or the `process_open_fds` metric that Prometheus client libraries export (chapter on metrics in the operations part).
2. Group by type: `ls -l /proc/PID/fd | awk '{print $11}' | sed 's/\[.*//' | sort | uniq -c | sort -rn` shows whether the growth is `socket:`, `pipe:` or a file path.
3. For sockets, `ss -tanp | grep PID` groups them by state and peer. A thousand `CLOSE-WAIT` sockets is the signature of a leak: the peer closed and the program never called `close`. (`TIME_WAIT` sockets belong to the kernel and use no descriptor of your process.)
4. For files, the paths in the list show which file.

`EMFILE` on `accept` deserves special care. When `accept` fails with `EMFILE`, the connection stays in the kernel's accept queue, the listening socket stays readable, and a naive loop spins at 100% CPU calling `accept` again and again. Node.js reports it as an `'error'` event on the server. Go's `net/http` server sees a temporary error and sleeps with a doubling delay (5 ms up to 1 s) before retrying. The long-term fix is a higher limit and a cap on concurrent connections. Reserving one spare descriptor (a file kept open on `/dev/null`) so that the process can close it, `accept` and immediately close the new connection, is the classic trick to shed load instead of hanging the client.

`ENFILE` (the whole machine is out of file handles) is rare, and it points at a runaway process or a misconfigured `fs.file-max`.

## Blocking I/O

By default, a descriptor is **blocking**. A `read` on a socket with no data does not return: the kernel puts the thread to sleep (state `S`) and wakes it when data arrives. The call `accept4` in the chapter 1 trace took 1.6 seconds for that reason. A blocking `write` sleeps when the destination buffer is full. The programming model is simple, because the code reads top to bottom:

```python
while True:
    conn, _ = listener.accept()     # sleeps until a client arrives
    data = conn.recv(4096)          # sleeps until the client sends
    conn.sendall(handle(data))      # sleeps if the client reads slowly
```

The cost is that one thread can do one thing at a time. To serve 1,000 clients at once in this style, start 1,000 threads, one for each connection. A thread costs:

- **Memory**: a stack. Linux reserves 8 MiB of virtual address space per thread by default (`ulimit -s`), of which only touched pages are resident, often under 100 KiB at first. Thousands of threads use hundreds of MiB.
- **Scheduler work**: the kernel switches between runnable threads, and each switch costs a few microseconds plus cache misses.
- **Synchronization**: threads that share state need locks (chapter 6).

Ten thousand mostly idle connections, the C10k problem that Dan Kegel described in 1999, were too many for this model on the hardware of that year. Today a machine can run tens of thousands of threads, and the model still works for moderate load, but the memory and switching cost of an idle thread is much higher than that of an idle entry in an event loop. The alternatives are non-blocking I/O with an event loop, or lightweight threads that the runtime schedules itself (goroutines, asyncio tasks), covered in chapter 5.

## Non-blocking I/O

A descriptor in **non-blocking** mode (`O_NONBLOCK`) never sleeps. If the call cannot finish now, it returns at once with the error `EAGAIN` (also named `EWOULDBLOCK`, the same value on Linux): "not now, ask later". A read on an empty socket gives `EAGAIN`. A write to a full buffer gives `EAGAIN` or a **short write**, fewer bytes than asked. An `accept` with no pending connection gives `EAGAIN`. A `connect` starts the handshake and returns `EINPROGRESS`, and completion is reported later as "writable".

The pipe is a convenient laboratory because its buffer is small and visible. The example below sets a named pipe non-blocking and shows three facts: reading an empty pipe gives `EAGAIN`, writing into a full pipe gives `EAGAIN` after a fixed number of bytes, and one read makes room for the next write.

<!-- example:foundations/02-file-descriptors-and-io/nonblocking-fifo.mjs -->
**Node.js** (`nonblocking-fifo.mjs`)

```js
// Non-blocking I/O on a pipe: a read with no data and a write into a full pipe both fail at once with EAGAIN
// instead of sleeping. The write test also measures the pipe's capacity. A FIFO is used so that
// all three languages can make the same test.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { closeSync, constants, mkdtempSync, openSync, readSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'fifo-'));
const path = join(dir, 'p');
execFileSync('mkfifo', [path]);
const reader = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
const writer = openSync(path, constants.O_WRONLY | constants.O_NONBLOCK);

const code = (fn) => { try { fn(); } catch (e) { return e.code; } return 'ok'; };
const buf = Buffer.alloc(4096);

// 1. Empty pipe, writer still open: a blocking read would sleep, a non-blocking read says EAGAIN.
assert.equal(code(() => readSync(reader, buf)), 'EAGAIN');
console.log('read on empty pipe  -> EAGAIN');

// 2. Fill the pipe 1 KiB at a time until the kernel says it is full.
const chunk = Buffer.alloc(1024, 'x');
let capacity = 0;
for (;;) {
  try { capacity += writeSync(writer, chunk); } catch (e) { assert.equal(e.code, 'EAGAIN'); break; }
}
console.log(`write on full pipe  -> EAGAIN after ${capacity} bytes`);
assert.ok(capacity >= 4096 && capacity % 4096 === 0, 'capacity is a whole number of 4 KiB pages');

// 3. Reading frees space, so the writer can continue: this is backpressure.
assert.equal(readSync(reader, buf), 4096);
assert.equal(code(() => writeSync(writer, chunk)), 'ok');
console.log('after one read      -> the next write succeeds');

closeSync(reader); closeSync(writer);
rmSync(dir, { recursive: true });
```
<!-- /example:foundations/02-file-descriptors-and-io/nonblocking-fifo.mjs -->
<!-- example:foundations/02-file-descriptors-and-io/nonblocking-fifo.py -->
**Python** (`nonblocking-fifo.py`)

```python
# Non-blocking I/O on a pipe: a read with no data and a write into a full pipe both fail at once with EAGAIN
# instead of sleeping. The write test also measures the pipe's capacity. A FIFO is used so that
# all three languages can make the same test.
import errno
import os
import tempfile

with tempfile.TemporaryDirectory() as d:
    path = os.path.join(d, "p")
    os.mkfifo(path)
    reader = os.open(path, os.O_RDONLY | os.O_NONBLOCK)
    writer = os.open(path, os.O_WRONLY | os.O_NONBLOCK)

    # 1. Empty pipe, writer still open: a blocking read would sleep, a non-blocking read says EAGAIN.
    try:
        os.read(reader, 4096)
    except BlockingIOError as e:
        assert e.errno == errno.EAGAIN
    else:
        raise AssertionError("expected EAGAIN")
    print("read on empty pipe  -> EAGAIN")

    # 2. Fill the pipe 1 KiB at a time until the kernel says it is full.
    chunk = b"x" * 1024
    capacity = 0
    while True:
        try:
            capacity += os.write(writer, chunk)
        except BlockingIOError as e:
            assert e.errno == errno.EAGAIN
            break
    print(f"write on full pipe  -> EAGAIN after {capacity} bytes")
    assert capacity >= 4096 and capacity % 4096 == 0, "capacity is a whole number of 4 KiB pages"

    # 3. Reading frees space, so the writer can continue: this is backpressure.
    assert len(os.read(reader, 4096)) == 4096
    assert os.write(writer, chunk) == 1024
    print("after one read      -> the next write succeeds")

    os.close(reader)
    os.close(writer)
```
<!-- /example:foundations/02-file-descriptors-and-io/nonblocking-fifo.py -->
<!-- example:foundations/02-file-descriptors-and-io/nonblocking-fifo.go -->
**Go** (`nonblocking-fifo.go`)

```go
// Non-blocking I/O on a pipe: a read with no data and a write into a full pipe both fail at once with EAGAIN
// instead of sleeping. The write test also measures the pipe's capacity. A FIFO is used so that
// all three languages can make the same test.
package main

import (
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"syscall"
)

func main() {
	dir, err := os.MkdirTemp("", "fifo-")
	if err != nil {
		log.Fatal(err)
	}
	defer os.RemoveAll(dir)
	path := filepath.Join(dir, "p")
	if err := syscall.Mkfifo(path, 0o600); err != nil {
		log.Fatal(err)
	}
	reader, err := syscall.Open(path, syscall.O_RDONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		log.Fatal(err)
	}
	writer, err := syscall.Open(path, syscall.O_WRONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		log.Fatal(err)
	}
	defer syscall.Close(reader)
	defer syscall.Close(writer)

	// 1. Empty pipe, writer still open: a blocking read would sleep, a non-blocking read says EAGAIN.
	buf := make([]byte, 4096)
	if _, err := syscall.Read(reader, buf); !errors.Is(err, syscall.EAGAIN) {
		log.Fatalf("expected EAGAIN, got %v", err)
	}
	fmt.Println("read on empty pipe  -> EAGAIN")

	// 2. Fill the pipe 1 KiB at a time until the kernel says it is full.
	chunk := make([]byte, 1024)
	capacity := 0
	for {
		n, err := syscall.Write(writer, chunk)
		if err != nil {
			if !errors.Is(err, syscall.EAGAIN) {
				log.Fatal(err)
			}
			break
		}
		capacity += n
	}
	fmt.Printf("write on full pipe  -> EAGAIN after %d bytes\n", capacity)
	if capacity < 4096 || capacity%4096 != 0 {
		log.Fatal("capacity should be a whole number of 4 KiB pages")
	}

	// 3. Reading frees space, so the writer can continue: this is backpressure.
	if n, _ := syscall.Read(reader, buf); n != 4096 {
		log.Fatalf("read %d bytes", n)
	}
	if n, err := syscall.Write(writer, chunk); err != nil || n != 1024 {
		log.Fatalf("write after read: %d, %v", n, err)
	}
	fmt.Println("after one read      -> the next write succeeds")
}
```
<!-- /example:foundations/02-file-descriptors-and-io/nonblocking-fifo.go -->

All three print the same result:

```text
read on empty pipe  -> EAGAIN
write on full pipe  -> EAGAIN after 65536 bytes
after one read      -> the next write succeeds
```

65,536 bytes is the default Linux pipe capacity: 16 pages of 4 KiB (`fcntl(F_GETPIPE_SZ)` reports it, `F_SETPIPE_SZ` changes it, and `/proc/sys/fs/pipe-max-size`, 1 MiB here, caps the request for unprivileged processes; `pipe(7)`). The same mechanism operates inside every socket: a TCP socket has a send buffer and a receive buffer, and the bytes that fit are the bytes a non-blocking `write` accepts. This fullness is **backpressure**: a slow reader makes the writer's `write` fail with `EAGAIN` (or block, in blocking mode), and the writer must stop producing. Node.js streams express it as `write()` returning `false` and a later `'drain'` event. Go's blocking-looking `Write` parks the goroutine. Python's asyncio has `drain()`. The lesson [Streams](../../tracks/node/03-node/03-streams/README.md) practices it.

Writes to a pipe of up to `PIPE_BUF` bytes (4096 on Linux) are atomic: they are never interleaved with another process's write to the same pipe. Larger writes may be split. Two processes that log to the same pipe are safe when each line is shorter than 4096 bytes and written with one `write` call.

### Regular files are always ready

Non-blocking mode does not help with files on disk. A regular file is always "ready" in the sense of the readiness calls below: `epoll_ctl` refuses to register it (`EPERM`), and `poll` reports it readable at once. A `read` on a file that is not in the page cache blocks the thread until the disk answers, whatever flags the descriptor has. Measured here:

```text
>>> ep.register(file_fd, select.EPOLLIN)
PermissionError: [Errno 1] Operation not permitted
>>> p.register(file_fd, select.POLLIN); p.poll(0)
[(4, 1)]          # POLLIN reported immediately
```

Runtimes handle this by moving file work to a **thread pool**. libuv does so for Node.js: `fs.readFile`, `fs.stat`, DNS lookups with `getaddrinfo` and some crypto run on four worker threads by default (`UV_THREADPOOL_SIZE`, at most 1024) and post the result back to the loop. Python's asyncio does it with `run_in_executor`. Go blocks the calling thread in the system call, and the scheduler starts another thread so other goroutines continue. An application that issues many slow file or DNS calls at once can therefore fill the four worker threads and delay unrelated work, including name lookups for new connections. Raise `UV_THREADPOOL_SIZE` (set before the first use, at process start) if that is the cause. Since Linux 5.1, `io_uring` gives the kernel a way to do file I/O asynchronously, described at the end of this chapter.

## Readiness: waiting for many descriptors at once

With non-blocking descriptors, a server faces a new question: which of my 10,000 sockets should I try now? Polling each in a loop would burn CPU on `EAGAIN`. The kernel answers with a **readiness** interface: pass a set of descriptors and the events you care about ("readable", "writable"), sleep until at least one is ready, and get back the ready ones. Four interfaces exist.

| Interface | Year | Where | How the set is given | Cost of one wait | Limit |
|---|---|---|---|---|---|
| `select` | 1983 (4.2BSD) | All POSIX systems | Three bitmaps of descriptors, rebuilt for every call | Proportional to the highest descriptor number | `FD_SETSIZE`, 1024 in glibc: a descriptor numbered 1024 or more cannot be used |
| `poll` | 1986 (System V) | All POSIX systems | An array of `struct pollfd`, passed on every call | Proportional to the array length | None, except memory |
| `epoll` | 2002 (Linux 2.5.44) | Linux | Registered once with `epoll_ctl`, held in the kernel | Proportional to the number of *ready* descriptors | None |
| `kqueue` | 2000 (FreeBSD 4.1) | macOS, FreeBSD, OpenBSD, NetBSD | Registered once with `kevent`, held in the kernel | Proportional to the number of ready events | None |

(Windows has I/O completion ports, a completion model described below, plus a `select` call for sockets only. Solaris has event ports. Runtimes hide all of them.)

The difference between the first two and the last two is visible in a measurement. The script `poll-scaling.py` watches N pipes, exactly one of which is readable, and times one wait call (300 calls averaged):

<!-- example:foundations/02-file-descriptors-and-io/poll-scaling.py -->
**Python** (`poll-scaling.py`)

```python
# Cost of one wait call as the number of watched descriptors grows, with exactly one descriptor ready.
# select() and poll() pass the whole list to the kernel on every call, so their cost grows with the list.
# epoll keeps the list inside the kernel and returns only the ready descriptors.
# (Python only: Node.js and Go do not expose these three calls in their standard libraries.)
import os
import resource
import select
import time

soft, hard = resource.getrlimit(resource.RLIMIT_NOFILE)
resource.setrlimit(resource.RLIMIT_NOFILE, (min(hard, 100_000), hard))

ROUNDS = 300
FD_SETSIZE = 1024  # fixed size of the bit set behind select(), glibc on Linux
results = {}


def measure(fn):
    t0 = time.perf_counter()
    for _ in range(ROUNDS):
        fn()
    return (time.perf_counter() - t0) / ROUNDS * 1e6  # microseconds per call


for n in (10, 100, 400, 1000, 10_000):
    pipes = [os.pipe() for _ in range(n)]  # (read end, write end): nothing to read until we write
    readers = [r for r, _ in pipes]
    os.write(pipes[-1][1], b"x")  # exactly one ready descriptor (level-triggered: stays ready)

    if max(readers) < FD_SETSIZE:  # select() cannot watch a descriptor number >= 1024
        results[("select", n)] = measure(lambda: select.select(readers, [], [], 0))

    p = select.poll()
    for r in readers:
        p.register(r, select.POLLIN)
    results[("poll", n)] = measure(lambda: p.poll(0))

    ep = select.epoll()
    for r in readers:
        ep.register(r, select.EPOLLIN)
    results[("epoll", n)] = measure(lambda: ep.poll(0))

    ep.close()
    for r, w in pipes:
        os.close(r)
        os.close(w)

print(f"{'watched':>8} {'select':>10} {'poll':>10} {'epoll':>10}   (microseconds per call, 1 ready)")
for n in (10, 100, 400, 1000, 10_000):
    cells = [f"{results[(k, n)]:>10.1f}" if (k, n) in results else f"{'n/a':>10}" for k in ("select", "poll", "epoll")]
    print(f"{n:>8} " + " ".join(cells))

# epoll barely notices the list size, poll and select grow with it.
assert results[("poll", 10_000)] > 20 * results[("poll", 10)]
assert results[("epoll", 10_000)] < 5 * results[("epoll", 10)] + 5
assert results[("epoll", 10_000)] * 10 < results[("poll", 10_000)]
```
<!-- /example:foundations/02-file-descriptors-and-io/poll-scaling.py -->

Output on the test machine:

```text
 watched     select       poll      epoll   (microseconds per call, 1 ready)
      10        1.0        0.6        0.5
     100        4.1        1.8        0.5
     400       14.7        5.5        0.5
    1000        n/a       20.0        0.5
   10000        n/a      263.4        0.6
```

`epoll` costs 0.5 µs at 10 descriptors and at 10,000, because the kernel keeps the interest list and a ready list, and returns only the ready entries. `poll` grows from 0.6 µs to 263 µs: the kernel walks the entire array on each call, and the program rebuilds or copies it. A loop that waits 10,000 times a second over 10,000 idle connections with `poll` would spend 2.6 seconds of every second in the wait call. (Python's `select.select` converts lists, so part of its cost is Python's own. The trend is the point. Exact numbers differ per machine.) `select` is `n/a` from 1000 because descriptor numbers are 2 per pipe here and pass 1024: the limit is real.

### How epoll works

`epoll` has three calls.

| Call | Purpose |
|---|---|
| `epoll_create1(flags)` | Create an epoll instance. Returns a descriptor. |
| `epoll_ctl(epfd, op, fd, event)` | Add (`EPOLL_CTL_ADD`), change (`MOD`) or remove (`DEL`) a descriptor in the interest list, with the events wanted (`EPOLLIN`, `EPOLLOUT`, ...) and a user-data value returned with the event. |
| `epoll_wait(epfd, events, max, timeout)` | Sleep until something is ready or the timeout passes (ms, -1 for forever). Fills an array of ready events. |

The kernel attaches a callback to each registered descriptor's wait queue. When a packet arrives on a socket, the network stack runs the callback, which puts the entry on the instance's ready list and wakes the sleeping thread. That is why the cost follows the number of ready descriptors and not the number watched.

Two delivery modes exist:

- **Level-triggered** (the default): `epoll_wait` keeps reporting a descriptor as long as it is ready. If you read only part of the data, the next wait reports it again. It is forgiving and it is what `poll` does.
- **Edge-triggered** (`EPOLLET`): the descriptor is reported once when its state *changes* to ready. You must read until `EAGAIN`, or you will not hear about the remaining data until more arrives, which stalls a connection silently. It saves wakeups for very busy sockets and it is harder to use correctly. Go's netpoller registers every descriptor edge-triggered and drains it until `EAGAIN`. libuv (Node.js) and Python's `selectors` and `asyncio` use level-triggered mode.

Other flags exist for special cases. `EPOLLONESHOT` disarms a descriptor after one event so that only one thread handles it. `EPOLLEXCLUSIVE` (Linux 4.5) wakes only one of several epoll instances that watch the same listening socket, which avoids the **thundering herd** in which every worker process wakes for one new connection and all but one go back to sleep.

`kqueue` has the same shape: `kqueue()` creates the queue, and one call `kevent()` both changes the registrations and waits. Its filters cover more than sockets (file changes, process exit, timers, signals) in one interface.

### The trace of a real loop

The trace below is Node.js 22.23 serving one request to itself (`strace -f`, main thread only, cut to the lines of interest). Descriptor 15 is the epoll instance, 21 the listening socket, 22 the client's socket and 23 the accepted socket:

<!-- example:foundations/02-file-descriptors-and-io/event-loop-strace.txt -->
**Output** (`event-loop-strace.txt`)

```text
$ strace -f -e trace=listen,io_uring_enter,epoll_ctl,epoll_pwait,accept4,read,write,close node server-and-client.mjs
# Node.js 22.23 (libuv 1.51), main thread only, one request. fd 21 listens, 22 is the client socket, 23 the accepted socket, 15 the epoll instance.
# The EPOLL_CTL_ADD calls do not appear as epoll_ctl: libuv submits them in batches through io_uring_enter.
listen(21, 511)                 = 0
io_uring_enter(16, 4, 4, IORING_ENTER_GETEVENTS, NULL, 0) = 4
epoll_pwait(15, [{events=EPOLLIN, data=0x15}, {events=EPOLLOUT, data=0x16}], 1024, 0, NULL, 8) = 2
accept4(21, NULL, NULL, SOCK_CLOEXEC|SOCK_NONBLOCK) = 23
write(23, "pong\n", 5)          = 5
write(22, "ping\n", 5)          = 5
io_uring_enter(16, 2, 2, IORING_ENTER_GETEVENTS, NULL, 0) = 2
io_uring_enter(16, 1, 1, IORING_ENTER_GETEVENTS, NULL, 0) = 1
epoll_pwait(15, [{events=EPOLLIN, data=0x16}, {events=EPOLLIN, data=0x17}], 1024, 0, NULL, 8) = 2
read(22, "pong\n", 65536)       = 5
epoll_ctl(15, EPOLL_CTL_DEL, 22, 0x7ffdf08ad584) = 0
close(22)                       = 0
epoll_ctl(15, EPOLL_CTL_DEL, 21, 0x7ffdf08ad7e4) = 0
close(21)                       = 0
read(23, "ping\n", 65536)       = 5
epoll_pwait(15, [{events=EPOLLIN|EPOLLHUP, data=0x17}], 1024, 0, NULL, 8) = 1
read(23, "", 65536)             = 0
epoll_ctl(15, EPOLL_CTL_DEL, 23, 0x7ffdf08b21a4) = 0
close(23)                       = 0
epoll_ctl(15, EPOLL_CTL_DEL, 2, 0x7ffdf08b21a4) = -1 ENOENT (No such file or directory)

$ strace -f -c -e trace=epoll_ctl,epoll_wait,epoll_pwait,accept4 ...     # 300 echo connections
                  Node.js   Python (selectors)     Go
epoll_wait/pwait      308                   3   1181
epoll_ctl             603                1501   1205
accept4               300                 301    301
```
<!-- /example:foundations/02-file-descriptors-and-io/event-loop-strace.txt -->

Reading it: `epoll_pwait` returns two events, descriptor 21 readable (a connection is waiting) and 22 writable (the client's `connect` has completed). The server `accept4`s with `SOCK_NONBLOCK` set on the new socket, so it is born non-blocking, and then writes and reads without ever sleeping. The next `epoll_pwait` reports two more events. When a connection ends, `read` returns 0 (end of file) and the loop removes the descriptor from the interest list with `EPOLL_CTL_DEL`. The `epoll_ctl` calls that add the descriptors are missing from the list: libuv 1.51 submits them in batches through `io_uring_enter`, as its change log says ("always use io_uring for epoll batching"). That batching saves system calls when many sockets are added at once. Sockets are still waited on with `epoll`.

The counts of relevant calls for 300 concurrent echo connections, from the `event-loop-echo` example below (`strace -f -c`):

| | Node.js | Python (`selectors`) | Go |
|---|---|---|---|
| `epoll_wait` or `epoll_pwait` | 308 | 3 | 1181 |
| `epoll_ctl` | 603 | 1501 | 1205 |
| `accept4` | 300 | 301 | 301 |

The Python loop wakes only 3 times because every client and server socket became ready while the program was handling earlier ones, and each wakeup returned a long list. Go wakes more often, because it has several threads and its scheduler runs other goroutines between waits. Counts vary from run to run. What they show is that 300 connections cost a few hundred waits, not 300 threads.

## The event loop

An **event loop** is a loop around one readiness call:

```text
register interest in listening socket
loop forever:
    events = wait_for_ready(timeout = time until next timer)
    for each ready descriptor:
        run the code registered for it (accept, read, write, close)
    run expired timers
    run queued callbacks
```

All the application's code runs in the loop's thread, in callbacks that must return quickly. One thread handles thousands of connections because at any moment almost all of them are idle, and handling a ready one takes microseconds. There are no locks for shared state, since two callbacks never run at the same time.

*Figure: one thread waits in the kernel for readiness, then runs a short callback for each ready descriptor.*

```mermaid
flowchart TD
  A["epoll_wait: sleep until ready or timer due"] --> B{"What is ready?"}
  B -->|listening socket| C["accept, register the new socket"]
  B -->|client socket readable| D["read, parse, run handler"]
  B -->|socket writable| E["flush buffered output"]
  B -->|timer due| F["run timer callbacks"]
  C --> G["run queued callbacks and promise jobs"]
  D --> G
  E --> G
  F --> G
  G --> A
```

The same design appears under different names:

| Runtime | Loop | Readiness call on Linux / macOS | Language-level form |
|---|---|---|---|
| Node.js | libuv, phases: timers, pending, poll, check, close | `epoll` / `kqueue` | Callbacks, promises, `async`/`await` |
| Python | `asyncio` event loop (`selectors.DefaultSelector`) | `epoll` / `kqueue` | Coroutines (`async def`), tasks |
| Go | Netpoller inside the runtime scheduler | `epoll` / `kqueue` | Goroutines that appear to block |
| nginx, Redis, HAProxy | Hand-written loops | `epoll` / `kqueue` | C callbacks and state machines |

Go hides the loop. A goroutine calls `conn.Read`, the runtime sees `EAGAIN`, registers the descriptor with the netpoller, parks the goroutine and runs another. When `epoll` reports the socket readable, the goroutine becomes runnable again. The programmer writes blocking-style code, and the machine behind it is the same event loop. Python's `selectors` module is the loop without the coroutine layer, and Node.js makes the loop the whole execution model. The lesson [Event loop order](../../tracks/node/02-async/05-event-loop-order/README.md) practices how Node.js orders timers, promise jobs and I/O callbacks within one turn.

The next example runs 300 concurrent connections in one process in each language. Node.js uses `net` on libuv's loop. Python uses a hand-written `selectors` loop that drives the server and the 300 clients on one thread, with every socket non-blocking. Go starts one goroutine per connection. Every client sends a unique string and must get it back:

<!-- example:foundations/02-file-descriptors-and-io/event-loop-echo.mjs -->
**Node.js** (`event-loop-echo.mjs`)

```js
// One thread serves 300 concurrent connections. The server and the 300 clients are all in this process,
// and JavaScript runs them on a single thread: libuv waits in epoll_wait and calls back when sockets are ready.
import assert from 'node:assert/strict';
import net from 'node:net';

const CLIENTS = 300;
let accepted = 0;
const server = net.createServer((socket) => {
  accepted++;
  socket.on('data', (d) => socket.end(d)); // echo, then close our side
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();

const t0 = process.hrtime.bigint();
const replies = await Promise.all(Array.from({ length: CLIENTS }, (_, i) => new Promise((resolve, reject) => {
  const c = net.connect(port, '127.0.0.1');
  let got = '';
  c.setEncoding('utf8').on('data', (d) => (got += d)).on('end', () => resolve(got)).on('error', reject);
  c.write(`client-${i}`);
})));
const ms = Number(process.hrtime.bigint() - t0) / 1e6;

console.log(`${replies.length} echoes in ${ms.toFixed(0)} ms, ${accepted} connections accepted`);
replies.forEach((r, i) => assert.equal(r, `client-${i}`));
assert.equal(accepted, CLIENTS);
server.close();
```
<!-- /example:foundations/02-file-descriptors-and-io/event-loop-echo.mjs -->
<!-- example:foundations/02-file-descriptors-and-io/event-loop-echo.py -->
**Python** (`event-loop-echo.py`)

```python
# One thread serves 300 concurrent connections. The server and the 300 clients are all in this process,
# driven by one selectors loop (epoll on Linux, kqueue on macOS): wait until sockets are ready, then act.
import selectors
import socket
import time

CLIENTS = 300
sel = selectors.DefaultSelector()
print("selector:", type(sel).__name__)

listener = socket.socket()
listener.bind(("127.0.0.1", 0))
listener.listen(CLIENTS)
listener.setblocking(False)
sel.register(listener, selectors.EVENT_READ, "accept")
port = listener.getsockname()[1]

for i in range(CLIENTS):  # non-blocking connect returns at once, completion shows up as "writable"
    c = socket.socket()
    c.setblocking(False)
    c.connect_ex(("127.0.0.1", port))
    sel.register(c, selectors.EVENT_WRITE, ("client", i))

accepted, replies = 0, {}
t0 = time.perf_counter()
while len(replies) < CLIENTS:
    for key, events in sel.select(timeout=5):
        sock, what = key.fileobj, key.data
        if what == "accept":
            while True:  # drain the accept queue
                try:
                    conn, _ = sock.accept()
                except BlockingIOError:
                    break
                accepted += 1
                conn.setblocking(False)
                sel.register(conn, selectors.EVENT_READ, "echo")
        elif what == "echo":
            data = sock.recv(4096)
            if data:
                sock.sendall(data)  # small message, fits the send buffer
            sel.unregister(sock)
            sock.close()
        elif events & selectors.EVENT_WRITE:  # client connected: send, then wait for the reply
            sock.send(f"client-{what[1]}".encode())
            sel.modify(sock, selectors.EVENT_READ, ("reply", what[1]))
        else:  # client readable: the reply
            replies[what[1]] = sock.recv(4096).decode()
            sel.unregister(sock)
            sock.close()
ms = (time.perf_counter() - t0) * 1000
print(f"{len(replies)} echoes in {ms:.0f} ms, {accepted} connections accepted")
assert all(replies[i] == f"client-{i}" for i in range(CLIENTS))
assert accepted == CLIENTS
listener.close()
sel.close()
```
<!-- /example:foundations/02-file-descriptors-and-io/event-loop-echo.py -->
<!-- example:foundations/02-file-descriptors-and-io/event-loop-echo.go -->
**Go** (`event-loop-echo.go`)

```go
// 300 concurrent connections, one goroutine each. The goroutines look like blocking code, but the Go runtime
// parks them and waits for all sockets in one epoll_wait (the "netpoller"), so few threads are needed.
package main

import (
	"fmt"
	"io"
	"log"
	"net"
	"sync"
	"sync/atomic"
	"time"
)

func main() {
	const clients = 300
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()

	var accepted atomic.Int64
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			accepted.Add(1)
			go func() {
				defer conn.Close()
				io.Copy(conn, conn) // echo until the client closes its write side
			}()
		}
	}()

	replies := make([]string, clients)
	var wg sync.WaitGroup
	t0 := time.Now()
	for i := 0; i < clients; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			c, err := net.Dial("tcp", ln.Addr().String())
			if err != nil {
				log.Print(err)
				return
			}
			defer c.Close()
			fmt.Fprintf(c, "client-%d", i)
			c.(*net.TCPConn).CloseWrite()
			b, _ := io.ReadAll(c)
			replies[i] = string(b)
		}()
	}
	wg.Wait()
	fmt.Printf("%d echoes in %d ms, %d connections accepted\n", clients, time.Since(t0).Milliseconds(), accepted.Load())
	for i, r := range replies {
		if r != fmt.Sprintf("client-%d", i) {
			log.Fatalf("reply %d = %q", i, r)
		}
	}
	if accepted.Load() != clients {
		log.Fatalf("accepted %d", accepted.Load())
	}
}
```
<!-- /example:foundations/02-file-descriptors-and-io/event-loop-echo.go -->

Typical output: `300 echoes in 118 ms` (Node.js, includes JIT warm-up), `18 ms` (Python), `27 ms` (Go). The Python program prints `selector: EpollSelector`, which confirms what `DefaultSelector` chose on Linux. On macOS it is `KqueueSelector`. The projects [redis-server](../../projects/redis-server/README.md) and [websocket-server](../../projects/websocket-server/README.md) are built on such a loop.

### What breaks the loop

A single-threaded loop has one weakness: a callback that takes 200 ms stops all other connections for 200 ms. The causes:

- **CPU-bound work in a callback**: a large `JSON.parse`, a regular expression with catastrophic backtracking, a synchronous hash (`bcrypt` in its sync form), sorting a million-element array.
- **Synchronous system calls**: `fs.readFileSync`, `execSync`, Python's `time.sleep` in an `async def`, `requests.get` in a coroutine. Each blocks the thread inside the kernel.
- **Unbounded loops over the ready set**: handling one busy connection until it is empty before serving any other.

The symptom is **event-loop lag**: timers fire late, latency of unrelated requests rises together, and CPU stays at 100% of one core while the machine looks idle. Measure it: `perf_hooks.monitorEventLoopDelay()` in Node.js, `loop.slow_callback_duration` in asyncio debug mode (`PYTHONASYNCIODEBUG=1` logs callbacks slower than 100 ms), and the `go tool trace` scheduler latency for Go. The remedy is to move the work off the loop: worker threads or processes (chapter 5), a thread pool for blocking calls, or smaller steps that yield. Chapter 5 of this part treats the trade-offs, and the performance part returns to measuring lag.

## Completion: `io_uring`

Readiness interfaces tell you *when to try* an operation. The program then makes the system call itself: `read` after "readable", `write` after "writable". That is two steps per operation, a wait and an action, and for regular files the wait step does not exist. A **completion** interface reverses it: the program *submits* the operation ("read 4096 bytes from descriptor 7 into this buffer"), the kernel performs it, possibly in the background, and the program later collects the **result**. Windows I/O completion ports work this way. Linux gained a general completion interface in version 5.1 (2019), `io_uring` (Jens Axboe).

`io_uring` consists of two ring buffers that the process and the kernel share in memory:

| Ring | Written by | Content |
|---|---|---|
| Submission queue (SQ) | The program | Entries: operation code (read, write, accept, connect, send, recv, openat, fsync, timeout, ...), descriptor, buffer address, and a user tag |
| Completion queue (CQ) | The kernel | Entries: the user tag and the result (bytes or `-errno`) |

*Figure: the program fills submission entries in shared memory and makes one call. The kernel posts results to the completion queue.*

```mermaid
sequenceDiagram
  participant A as Application
  participant R as Shared rings
  participant K as Kernel
  A->>R: write N submission entries
  A->>K: io_uring_enter(submit N, wait for 1)
  K->>K: run operations, some in the background
  K->>R: write completion entries
  K-->>A: return
  A->>R: read completions, match by tag
```

Gains come from three properties. **Batching**: one `io_uring_enter` submits many operations, so the per-operation cost of crossing into the kernel (see the chapter 1 measurement of 250 to 700 ns) is shared. **Real asynchronous file I/O**: a read of a file on disk no longer needs a blocked thread. **Fewer steps for sockets**: `accept` and `recv` complete without a separate readiness round. With an optional polling thread in the kernel (`SQPOLL`), a busy program can submit and reap without any system call at all.

The costs are real. The programming model is different: buffers must stay valid until completion, cancellation is explicit, and the error handling is per operation. The interface has changed through many kernel versions, so behavior depends on the kernel (`strace` shows flags such as `IORING_FEAT_NODROP`, and the available operations differ by version). `io_uring` has also been a source of kernel security vulnerabilities, and some environments disable it: the sysctl `kernel.io_uring_disabled` (Linux 6.6 and later) takes 0 (allowed), 1 (only privileged processes or a given group) or 2 (disabled), and some container runtimes and sandboxes block it with a seccomp profile. Production use needs a fallback.

What runtimes do today:

- **Node.js**: libuv 1.51 creates `io_uring` rings on Linux, as the traces above show (`io_uring_setup` appears three times at start-up, and `epoll_ctl` registrations flow through `io_uring_enter`). Its change log records "disable SQPOLL io_uring by default" and a long list of kernel-specific exclusions. Sockets remain on `epoll`. Whether `fs` operations use the ring depends on libuv's version and kernel, so measure before you rely on it.
- **Python and Go**: the standard libraries of the versions used here use `epoll` and threads for blocking calls, and no `io_uring`. Third-party libraries exist (`liburing` bindings, `iouring` packages for Go) and are not part of the runtimes.
- **Databases and storage engines**: some use `io_uring` directly where file I/O dominates. TigerBeetle uses it as its I/O interface on Linux.

For most backend code the decision is made by the runtime, and the useful knowledge is what the trace shows: readiness and completion both end in the same loop structure, a wait that returns work. `epoll` remains the mechanism under almost every network server today.

## Failure modes

| Symptom | Cause | Fix |
|---|---|---|
| `Error: accept EMFILE: too many open files`, `OSError: [Errno 24] Too many open files`, Go `accept tcp ...: too many open files` | Process reached `RLIMIT_NOFILE` | Raise the soft limit (up to the hard limit, at start-up or in the unit file), find leaks, cap concurrency. |
| `EMFILE` spin: 100% CPU, thousands of identical log lines | `accept` fails, the connection stays queued, the loop retries immediately | Back off after `EMFILE`, use the reserve-descriptor trick, or stop listening until descriptors are free. |
| Descriptor count rises steadily, many `CLOSE-WAIT` sockets (`ss -tan state close-wait`) | Peer closed, the program never called `close` (missing `destroy()`, unread response body, error path without `finally`) | Close in every path. In Go, `defer resp.Body.Close()` after the error check. |
| `ENFILE: file table overflow` in `dmesg` or logs | System-wide `fs.file-max` reached | Find the process with the most descriptors (`lsof \| awk '{print $2}' \| sort \| uniq -c \| sort -rn`), raise `fs.file-max`. |
| `ValueError: filedescriptor out of range in select()` | Python `select.select` given a descriptor of 1024 or more | Use `selectors.DefaultSelector` (`epoll`), or `poll`. |
| Data for one connection appears on another | A descriptor number closed in one thread and reused while another still writes to the old number | Never share a raw descriptor number across threads without ownership rules. Close exactly once. |
| Listener stops reading new connections after a child restart | The listening socket was inherited by an old child and is held open, or was closed by `exec` (close-on-exec) | Pass listening sockets explicitly (`ExtraFiles`, `pass_fds`, `LISTEN_FDS`). Close the others. |
| Every request gets slower at the same moment, CPU low | The event loop is blocked by a synchronous call, or the libuv thread pool (4 threads) is saturated by file, DNS or crypto calls | Remove the blocking call. Raise `UV_THREADPOOL_SIZE`. Measure loop lag. |
| Child process hangs reading stdin forever | A write end of its stdin pipe is still open in another process (inherited) | Close unused pipe ends in the parent after `fork`. Use close-on-exec. |
| Edge-triggered handler stalls a connection | The handler stopped reading before `EAGAIN` | Read until `EAGAIN` each time, or use level-triggered mode. |
| `read` returns 0 bytes in a loop at 100% CPU | End of file treated as "no data yet" | Zero bytes from `read` on a stream means the peer closed. Close the descriptor and stop. |
| `write` returns fewer bytes than asked | Non-blocking mode or a full buffer | Loop until every byte is written, or use the runtime's `sendall` / `Write` that does. |
| `EPERM` on `epoll_ctl` | Trying to register a regular file or directory | Use a thread pool for file I/O. |

## Production checklist

- `LimitNOFILE` (or the container's ulimit) is at least 65,536 for network services and the value is verified inside the running container through `/proc/1/limits`.
- The service exports its open-descriptor count (`process_open_fds` with `process_max_fds`), and an alert fires at 80% of the limit.
- A cap on concurrent connections is below the descriptor limit, with margin for upstream connections, files and the runtime baseline.
- Every open has a matching close on every path (`try/finally`, `with`, `defer`). HTTP response bodies and streams are consumed or destroyed.
- Descriptors are close-on-exec. Descriptors meant for a child are passed explicitly.
- Idle connection pools have a maximum size and an idle timeout, so they cannot hold descriptors without bound.
- No synchronous I/O in request handlers on an event-loop runtime. Event-loop lag is measured and alerted on.
- `UV_THREADPOOL_SIZE` is set on purpose for Node.js services that do heavy file, DNS or crypto work, at process start.
- Code that uses `select` directly is replaced by `poll` or `epoll`, since 1024 is a hard ceiling.
- If `io_uring` is a dependency (a database, a library), the deployment platform is checked: kernel version, `kernel.io_uring_disabled`, seccomp profile. A fallback exists.

## Exercises

1. Start any server, find its PID and run `ls -l /proc/PID/fd`, `cat /proc/PID/limits` and `lsof -p PID`. Identify the listening socket, the epoll instance and each pipe. Then open ten connections with `nc` and list again.
2. Run the `emfile` example, then change the limit from 64 to 200. Predict the number of files each language opens before the error, then check. Explain the difference between languages with `ls /proc/self/fd` at the start of a program.
3. Write a program that leaks descriptors: open a file per request and never close it. Run it under a 256-descriptor limit, then find the leak with `ls -l /proc/PID/fd | awk '{print $11}' | sort | uniq -c`.
4. Change `poll-scaling.py` to use sockets from `socket.socketpair()` instead of pipes, and add a case with 100 ready descriptors out of 10,000. Which of `poll` and `epoll` is cheaper now, and why?
5. Write a TCP echo server with non-blocking sockets and `selectors` in Python, without `asyncio`. Make it keep working when a client sends 10 MB and reads slowly: buffer pending output per connection and register for writability only while the buffer is not empty. Check it with `nc` and `strace -c`.
6. In Node.js, start a server whose handler calls `fs.readFileSync` on a large file and another whose handler calls `fs.readFile`. Use `autocannon` or a simple client loop to measure latency of a trivial `/ping` route while a large read is in progress. Then block the thread pool: run eight concurrent `crypto.pbkdf2` calls and time a DNS lookup, with and without `UV_THREADPOOL_SIZE=16`.
7. Write a program that receives a listening socket from its parent as descriptor 3 (`ExtraFiles` in Go, `pass_fds` in Python, the `stdio` array in Node.js), accepts one connection and exits. Have the parent start two generations of the child while the socket stays open, to build the core of a zero-downtime restart.

The lessons [Streams](../../tracks/node/03-node/03-streams/README.md), [Event loop order](../../tracks/node/02-async/05-event-loop-order/README.md) and [Socket deadlines](../../tracks/node/14-networking/04-socket-deadlines/README.md) practice the neighboring skills. The projects [redis-server](../../projects/redis-server/README.md), [websocket-server](../../projects/websocket-server/README.md) and [reverse-proxy](../../projects/reverse-proxy/README.md) each hold thousands of descriptors in a single event loop.

## Check yourself

<details>
<summary>What is the difference between a file descriptor and an open file description?</summary>

The descriptor is an integer in the process's own table. It points to an open file description, a kernel object that holds the offset, the flags and the reference to the file or socket. `dup` and `fork` create several descriptors for one description, so they share the offset. Two separate `open` calls create two descriptions with independent offsets.
</details>

<details>
<summary>A server's <code>ulimit -n</code> is 1024. Roughly how many clients can a reverse proxy serve, and why?</summary>

About 450 to 500 at most. Each proxied request holds one descriptor to the client and one to the backend, and the runtime itself uses 20 to 30 for the event loop, threads, logs and listening sockets. The exact number also depends on connection pooling to the backend.
</details>

<details>
<summary>Why does <code>epoll</code> scale to 100,000 connections while <code>poll</code> does not?</summary>

`poll` receives the full array of descriptors on every call and the kernel checks each entry, so the cost of a wait grows with the number watched, even when nothing is ready. `epoll` keeps the interest list inside the kernel, attaches callbacks to the descriptors' wait queues, and returns only the ready ones, so the cost follows the number of events. The `poll-scaling.py` measurement shows 0.5 µs for `epoll` at both 10 and 10,000 descriptors, and 263 µs for `poll` at 10,000.
</details>

<details>
<summary>A non-blocking <code>read</code> returns <code>EAGAIN</code>. What does the program do next, and what does it not do?</summary>

It stops reading that descriptor, returns to the event loop, and waits for the readiness call to report the descriptor readable again. It must not retry in a loop, which burns CPU, and it must not treat `EAGAIN` as an error that closes the connection. A read that returns 0 bytes is different: that is end of file, and the peer closed.
</details>

<details>
<summary>Why can a regular file not be made asynchronous with <code>O_NONBLOCK</code> and <code>epoll</code>?</summary>

A regular file is always reported ready, and `epoll` refuses to register it (`EPERM`). The `read` itself blocks until the disk delivers the data if it is not in the page cache, whatever the flag says. Runtimes therefore use a thread pool for file I/O, or, on recent Linux kernels, `io_uring`.
</details>

<details>
<summary>What is the essential difference between readiness and completion interfaces?</summary>

With readiness (`select`, `poll`, `epoll`, `kqueue`) the kernel says "you can now read or write without blocking", and the program performs the operation with its own system call. With completion (`io_uring`, Windows IOCP) the program submits the whole operation and the kernel reports the result when it is done, which allows batching and real asynchronous file I/O. The first model needs a wait plus an action per operation, the second can submit many operations with one call.
</details>

<details>
<summary>A Node.js service has 1% CPU use and p99 latency of 3 seconds for every route at the same moments. What do you check first?</summary>

Whether the event loop is blocked or the libuv thread pool is saturated. A synchronous call in a handler (`readFileSync`, a large `JSON.parse`, a sync crypto call) stops every connection for its duration. Four slow `getaddrinfo` or `pbkdf2` calls can fill the default thread pool and delay everything that needs it. Measure event-loop delay with `monitorEventLoopDelay()` and check which calls run on the pool.
</details>

## References

Manual pages and specifications:

- [`epoll(7)`](https://man7.org/linux/man-pages/man7/epoll.7.html): the interface, level-triggered and edge-triggered behavior, and the `EPOLLEXCLUSIVE` and `EPOLLONESHOT` flags
- [`select(2)`](https://man7.org/linux/man-pages/man2/select.2.html) (including `FD_SETSIZE`) and [`poll(2)`](https://man7.org/linux/man-pages/man2/poll.2.html)
- [`io_uring(7)`](https://man7.org/linux/man-pages/man7/io_uring.7.html) and [`io_uring_setup(2)`](https://man7.org/linux/man-pages/man2/io_uring_setup.2.html)
- [`pipe(7)`](https://man7.org/linux/man-pages/man7/pipe.7.html): capacity, `PIPE_BUF` and atomicity. [`fcntl(2)`](https://man7.org/linux/man-pages/man2/fcntl.2.html): `F_GETPIPE_SZ`, `FD_CLOEXEC`, `O_NONBLOCK`.
- [`open(2)`](https://man7.org/linux/man-pages/man2/open.2.html) and [`dup(2)`](https://man7.org/linux/man-pages/man2/dup.2.html): open file descriptions and the lowest-number rule
- [`getrlimit(2)`](https://man7.org/linux/man-pages/man2/getrlimit.2.html) (`RLIMIT_NOFILE`) and [`setrlimit(2)`](https://man7.org/linux/man-pages/man2/setrlimit.2.html)
- [Linux kernel documentation: `fs.*` sysctls](https://docs.kernel.org/admin-guide/sysctl/fs.html) (`file-max`, `file-nr`, `nr_open`, `pipe-max-size`) and [`kernel.*` sysctls](https://docs.kernel.org/admin-guide/sysctl/kernel.html) (`io_uring_disabled`)
- [`kqueue(2)`](https://man.freebsd.org/cgi/man.cgi?query=kqueue), FreeBSD manual
- [POSIX.1-2024: `poll`](https://pubs.opengroup.org/onlinepubs/9799919799/functions/poll.html) and [`open`](https://pubs.opengroup.org/onlinepubs/9799919799/functions/open.html)

Runtime documentation:

- [libuv design overview](https://docs.libuv.org/en/v1.x/design.html) and [thread pool work scheduling](https://docs.libuv.org/en/v1.x/threadpool.html) (`UV_THREADPOOL_SIZE`)
- [Node.js: The Node.js Event Loop](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick) and [`fs`](https://nodejs.org/docs/latest-v22.x/api/fs.html)
- [Python `selectors`](https://docs.python.org/3.12/library/selectors.html), [`select`](https://docs.python.org/3.12/library/select.html) and [asyncio event loop](https://docs.python.org/3.12/library/asyncio-eventloop.html)
- [Go `net`](https://pkg.go.dev/net) and the [Go 1.19 release notes](https://go.dev/doc/go1.19) (raising the open-file limit at start-up)

Books and articles:

- Dan Kegel, "The C10K problem", 1999. The page that named the problem and compared the strategies (kegel.com/c10k.html, not link-checked because the site rejects automated requests).
- Jens Axboe, ["Efficient IO with io_uring"](https://kernel.dk/io_uring.pdf), 2019. The design document by the author.
- Shuveb Hussain, ["Lord of the io_uring"](https://unixism.net/loti/). A practical tutorial with code.
- Michael Kerrisk, *The Linux Programming Interface*, No Starch Press, 2010. Chapters 4 to 5 (file I/O), 63 (alternative I/O models) and 36 (resource limits).
