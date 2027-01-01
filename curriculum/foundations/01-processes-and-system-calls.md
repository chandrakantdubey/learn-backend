# Processes, the kernel and system calls

A backend program is a process: memory, a set of open files, a few numbers the kernel uses to schedule it, and a connection to the rest of the machine that runs through exactly one mechanism, the system call. Every byte a server reads from a socket, every log line it writes, every child it starts and every signal it receives passes through that mechanism. This chapter explains what a process is, where the boundary between your code and the kernel lies, how processes start and end, what the three standard streams are, and what signals do to a running server in Node.js, Python and Go.

All command output in this chapter comes from one machine: Fedora with Linux 7.3.10 on x86-64, `strace` 7.4, Node.js 22.23, Python 3.15 and Go 1.27. Command output is real unless it is labeled as illustrative. System call names, numbers and error codes are those of Linux. macOS and the BSDs have the same concepts with different numbers, and a few different names (`kqueue` instead of `epoll`, `dtruss` instead of `strace`). The reference for each call is the Linux manual pages, section 2 for system calls and section 7 for overviews such as `signal(7)`.

## How many system calls a program makes

The smallest useful program on Linux is `/usr/bin/true`: it starts and exits with status 0. Counting the system calls each of four programs makes before it exits, with `strace -f -c`, gives this:

```text
/usr/bin/true    29 calls
empty Go program 201 calls
python3 -c 0     421 calls
node -e 0        706 calls
```

Nothing in the three language programs does any work. The calls are the runtime starting up: mapping the shared libraries and the interpreter, reading locale and configuration files, creating threads (Node.js starts several: a thread pool and a V8 platform), setting up signal handlers and allocating memory. It is the reason a process start costs milliseconds, and the reason a process that is started per request, the model of old CGI programs, cannot serve a busy site.

Here is a server that does real work. It listens, accepts one HTTP request, answers and exits. The following `strace` output is from that server (`tiny-server.py --serve`, Python, shown in full below), with about 100 identical `close(3)` calls from interpreter start-up cut:

<!-- example:foundations/01-processes-and-system-calls/tiny-server-strace.txt -->
**Output** (`tiny-server-strace.txt`)

```text
$ strace -T -e trace=execve,socket,bind,listen,accept4,recvfrom,sendto,write,close,exit_group python3 tiny-server.py --serve
# (another terminal: curl -s http://127.0.0.1:45279/). The 100 close(3) calls of interpreter start-up between execve and socket are cut.
execve("/usr/bin/python3", ["python3", "tiny-server.py"], 0x7ffe03bcc940 /* 101 vars */) = 0 <0.000262>
socket(AF_INET, SOCK_STREAM|SOCK_CLOEXEC, IPPROTO_IP) = 3 <0.000049>
bind(3, {sa_family=AF_INET, sin_port=htons(0), sin_addr=inet_addr("127.0.0.1")}, 16) = 0 <0.000017>
listen(3, 128)                          = 0 <0.000009>
write(1, "listening on 127.0.0.1:45279\n", 29) = 29 <0.000036>
accept4(3, {sa_family=AF_INET, sin_port=htons(48250), sin_addr=inet_addr("127.0.0.1")}, [16], SOCK_CLOEXEC) = 4 <1.600865>
recvfrom(4, "GET / HTTP/1.1\r\nHost: 127.0.0.1:"..., 4096, 0, NULL, NULL) = 79 <0.000006>
sendto(4, "HTTP/1.1 200 OK\r\nContent-Length:"..., 63, 0, NULL, 0) = 63 <0.000027>
close(4)                                = 0 <0.000046>
close(3)                                = 0 <0.000011>
exit_group(0)                           = ?
+++ exited with 0 +++

$ strace -f -c <command> 2>&1 | tail -1      # total number of system calls, Linux 7.3.10, strace 7.4
/usr/bin/true    29 calls
empty Go program 201 calls
python3 -c 0     421 calls
node -e 0        706 calls
```
<!-- /example:foundations/01-processes-and-system-calls/tiny-server-strace.txt -->

Every line is one request to the kernel. `socket` creates an endpoint and returns descriptor 3. `bind` gives it the address `127.0.0.1` and port 0, which asks the kernel to choose a free port. `listen` marks it as accepting connections and sets the backlog to 128. `write(1, ...)` prints the port on standard output, descriptor 1. Then the process stops for 1.6 seconds inside `accept4`: the number in angle brackets is the time spent in the call. The process did nothing during that time. It was not scheduled, it consumed no CPU, and the kernel woke it when a client's connection completed the handshake. `recvfrom` and `sendto` move the request and the response, `close` releases descriptors, and `exit_group` ends the process.

The whole conversation between this program and the outside world is eleven lines. Any server, in any language, is a longer version of the same list. Reading such a list is the fastest way to answer "what is my process actually doing", and the rest of this chapter explains the vocabulary it uses.

The full program is short enough to read in one piece. By default it sends the request to itself and checks the answer. With `--serve` it waits for an outside client such as `curl`:

<!-- example:foundations/01-processes-and-system-calls/tiny-server.py -->
**Python** (`tiny-server.py`)

```python
# A server with no framework: the system calls it makes are the whole story. Used with strace in the chapter.
# It prints the port, answers one HTTP request and exits. By default it sends that request to itself and checks the answer.
# With --serve it waits for an outside client instead (for example curl), which is how the chapter traces it.
import socket
import sys
import threading
import urllib.request


def serve(listener):
    conn, _ = listener.accept()
    data = conn.recv(4096)
    body = b"hello\n"
    conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: %d\r\nConnection: close\r\n\r\n" % len(body) + body)
    conn.close()
    return data


listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
listener.bind(("127.0.0.1", 0))
listener.listen(128)
port = listener.getsockname()[1]
print(f"listening on 127.0.0.1:{port}", flush=True)

if "--serve" not in sys.argv:
    t = threading.Thread(target=serve, args=(listener,))
    t.start()
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/") as r:
        assert r.read() == b"hello\n"
    t.join()
    print("self-test ok")
else:
    serve(listener)
listener.close()
```
<!-- /example:foundations/01-processes-and-system-calls/tiny-server.py -->

## User space, kernel space and the system call

A CPU runs code in at least two privilege levels. On x86-64 they are ring 3 (user mode) and ring 0 (kernel mode). Code in user mode cannot touch hardware, cannot read memory that belongs to another process, and cannot change the page tables that decide which memory it sees. The kernel runs in kernel mode and can do all of that. Your Node.js server, the V8 engine, the Python interpreter and the Go runtime all run in user mode. So does every library they load, including `libc`.

*Figure: a process runs in user mode and reaches the kernel only through a system call, which returns a result or an error number.*

```mermaid
flowchart TB
  subgraph U["User space (ring 3)"]
    A["Your code: server.js, app.py, main.go"]
    B["Runtime: V8 + libuv, CPython, Go runtime"]
    C["libc wrappers: read, write, socket (Go calls the kernel directly)"]
  end
  D["syscall instruction"]
  subgraph K["Kernel space (ring 0)"]
    E["System call table: 400+ entries"]
    F["File systems, TCP/IP stack, scheduler, memory manager"]
  end
  G["Hardware: CPU, RAM, disk, network card"]
  A --> B --> C
  C -->|number + arguments in registers| D
  D --> E --> F --> G
  F -->|return value or -errno| C
```

The process cannot jump into kernel code by its own choice. It executes a special instruction (`syscall` on x86-64, `svc` on ARM64), which switches the CPU to kernel mode and jumps to an entry point the kernel registered at boot. The call number, in register `rax` on x86-64, selects a function from the system call table: 0 is `read`, 1 is `write`, 41 is `socket`, 231 is `exit_group`. The arguments travel in registers, and the result returns in `rax`. A small negative value means failure: the kernel returns `-errno`, and `libc` turns it into `-1` plus the variable `errno`. Runtimes turn that into an exception or an error value, which is where messages such as `ECONNREFUSED`, `ENOENT` and `EMFILE` come from. The kernel is the only place where those conditions are detected.

Three consequences follow.

**The kernel owns every shared resource.** Two processes can both hold "file descriptor 3" because descriptor 3 is an index into a table the kernel keeps for each process. The process never holds a pointer to a kernel object, only a small integer that the kernel looks up and validates on every call. That is the security boundary: a process cannot name a resource it was not given.

**Most of what a language offers is a thin layer over system calls.** `fs.readFile`, `open().read()`, `os.ReadFile`, `net.createServer().listen`, `socket.accept`, `net.Listen` and `time.Sleep` all end in a call you can see with `strace`. The path differs. Go on Linux does not use `libc` for most calls and issues the `syscall` instruction itself. CPython calls `libc`, which calls the kernel. Node.js calls libuv, which calls `libc`. The trace is the same.

**A system call is not free.** The CPU switches privilege level, the kernel validates arguments and, after the Spectre and Meltdown mitigations added in 2018, often switches page tables and flushes some CPU state. The example below calls `getppid` in a loop. That call does almost no kernel work, so the time measured is nearly all crossing cost, and it is set against a normal function call:

<!-- example:foundations/01-processes-and-system-calls/syscall-cost.mjs -->
**Node.js** (`syscall-cost.mjs`)

```js
// Measure what one system call costs next to one ordinary function call.
// getppid() is the classic probe: it does almost no work in the kernel, so the time is the cost of crossing.
import assert from 'node:assert/strict';

const N = 200_000;
const noop = (x) => x + 1;

let sink = 0;
let t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++) sink += process.ppid; // reads the parent pid through getppid(2) on every access
const syscallNs = Number(process.hrtime.bigint() - t0) / N;

t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++) sink = noop(sink);
const callNs = Number(process.hrtime.bigint() - t0) / N;

console.log(`getppid() via process.ppid: ${syscallNs.toFixed(0)} ns per call`);
console.log(`plain function call       : ${callNs.toFixed(1)} ns per call`);
assert.ok(sink !== 0);
assert.ok(syscallNs > 0 && syscallNs < 100_000, 'a system call takes well under 100 microseconds');
assert.ok(syscallNs > callNs, 'crossing into the kernel costs more than a function call');
```
<!-- /example:foundations/01-processes-and-system-calls/syscall-cost.mjs -->
<!-- example:foundations/01-processes-and-system-calls/syscall-cost.py -->
**Python** (`syscall-cost.py`)

```python
# Measure what one system call costs next to one ordinary function call.
# getppid() is the classic probe: it does almost no work in the kernel, so the time is the cost of crossing.
import os
import time

N = 200_000


def noop(x):
    return x + 1


sink = 0
t0 = time.perf_counter_ns()
for _ in range(N):
    sink += os.getppid()  # one getppid(2) per iteration
syscall_ns = (time.perf_counter_ns() - t0) / N

t0 = time.perf_counter_ns()
for _ in range(N):
    sink = noop(sink)
call_ns = (time.perf_counter_ns() - t0) / N

print(f"getppid() via os.getppid: {syscall_ns:.0f} ns per call")
print(f"plain function call     : {call_ns:.1f} ns per call")
assert sink != 0
assert 0 < syscall_ns < 100_000, "a system call takes well under 100 microseconds"
# No ratio assertion for Python: interpreter overhead is in both loops and dominates the difference.
```
<!-- /example:foundations/01-processes-and-system-calls/syscall-cost.py -->
<!-- example:foundations/01-processes-and-system-calls/syscall-cost.go -->
**Go** (`syscall-cost.go`)

```go
// Measure what one system call costs next to one ordinary function call.
// getppid() is the classic probe: it does almost no work in the kernel, so the time is the cost of crossing.
package main

import (
	"fmt"
	"log"
	"syscall"
	"time"
)

const n = 2_000_000

//go:noinline
func noop(x int) int { return x + 1 }

func main() {
	sink := 0
	t0 := time.Now()
	for i := 0; i < n; i++ {
		sink += syscall.Getppid() // a raw getppid(2) per iteration
	}
	syscallNs := float64(time.Since(t0).Nanoseconds()) / n

	t0 = time.Now()
	for i := 0; i < n; i++ {
		sink = noop(sink)
	}
	callNs := float64(time.Since(t0).Nanoseconds()) / n

	fmt.Printf("getppid() via syscall.Getppid: %.0f ns per call\n", syscallNs)
	fmt.Printf("plain function call          : %.2f ns per call\n", callNs)
	if sink == 0 {
		log.Fatal("unexpected sink")
	}
	if syscallNs <= 0 || syscallNs > 100_000 {
		log.Fatalf("a system call should take well under 100 microseconds, got %.0f ns", syscallNs)
	}
	if syscallNs <= callNs {
		log.Fatal("crossing into the kernel should cost more than a function call")
	}
}
```
<!-- /example:foundations/01-processes-and-system-calls/syscall-cost.go -->

On the test machine the three programs print about 500 ns (Node.js), 690 ns (Python) and 250 ns (Go) per call, against 20 ns, 370 ns and 4 ns for a plain function call. The interpreter overhead explains why Python's ratio is small: its loop body costs hundreds of nanoseconds whatever it calls. The Go figure, 250 ns, is the closest to the real price of crossing on this machine. Numbers of this size are why the rules of fast servers are about the count of calls: read 64 KiB once instead of 64 times, write a batch instead of each line, let the kernel do one `sendfile` instead of a `read`/`write` loop.

Some calls never cross at all. Reading the clock is so common that Linux maps a small piece of kernel code, the **vDSO**, into every process, and `clock_gettime` runs there without a mode switch. `strace` confirms it: a Python loop of 1,000 `time.time()` calls and 1,000 `os.getppid()` calls produced 1,000 traced `getppid` calls and none for the clock.

### Seeing system calls

`strace` attaches to a process through the `ptrace` system call and prints every call and its result. The options you use daily:

| Command | Effect |
|---|---|
| `strace -f -o out.txt prog args` | Follow child processes and threads (`-f`) and write to a file, so the program's own output stays readable. |
| `strace -p PID` | Attach to a running process. It may need root, or `kernel.yama.ptrace_scope=0`, or the same user. |
| `strace -e trace=network` | Show only a class of calls: `network`, `file`, `process`, `signal`, `memory`, `desc`. Or name calls: `-e trace=read,write`. |
| `strace -c` | Count calls and time per call name, and print a summary table on exit. |
| `strace -T` | Print the time spent inside each call. |
| `strace -tt` or `-r` | Print absolute or relative timestamps. |
| `strace -s 200` | Print up to 200 bytes of each string argument. The default is 32. |

`strace` stops the process at every system call, twice, and slows it by a factor of 10 to 100 for call-heavy programs. Do not attach it to a production process with traffic. Use `perf trace` or an eBPF tool such as `bpftrace`, which cost far less. On macOS the tools are `dtruss` and `fs_usage`. For Go and Node.js programs `strace -f` is needed because the runtimes use several threads, and a single-thread trace shows almost nothing.

A summary table is often enough to find a problem. Here is the top of the `-c` output for the self-test mode of the tiny server:

```text
% time     seconds  usecs/call     calls    errors syscall
------ ----------- ----------- --------- --------- ------------------
 20.91    0.000587           1       422        86 newfstatat
 16.57    0.000465          58         8           munmap
 14.71    0.000413           4        96           mmap
 10.79    0.000303           1       182           read
 10.26    0.000288           2       122         7 openat
  4.81    0.000135           1       118           close
...
100.00    0.002807           1      1428       104 total
```

The `errors` column shows calls that returned an error, 104 of 1,428 here. Most are harmless: the interpreter searches a list of directories for each module (`newfstatat` with `ENOENT`). A server that shows thousands of failed `openat` calls per second is searching for a file on every request, and a flood of `EAGAIN` in `read` means the program is polling instead of waiting for readiness (chapter 2).

## What a process is

A process is the kernel's record of a running program. The record holds:

| Part | Content | Where to see it |
|---|---|---|
| Process id (PID) | Number identifying the process, unique among living processes | `echo $$`, `ps -p PID` |
| Parent PID (PPID) | The process that started it, and the one that must collect its exit status | `ps -o pid,ppid` |
| Address space | Virtual memory: code, data, heap, stacks, mapped files and libraries | `/proc/PID/maps`, `/proc/PID/status` |
| Descriptor table | Open files, sockets and pipes, numbered from 0 | `ls -l /proc/PID/fd` |
| Credentials | User and group ids, capabilities | `/proc/PID/status` (`Uid`, `Gid`) |
| Working directory and root | Base for relative paths | `ls -l /proc/PID/cwd` |
| Environment and arguments | Strings copied from the parent at start | `/proc/PID/environ`, `/proc/PID/cmdline` |
| Signal state | Which signals are blocked, ignored or caught, and which are pending | `/proc/PID/status` (`SigBlk`, `SigIgn`, `SigCgt`) |
| Limits | Caps on open files, stack size, processes, CPU time | `/proc/PID/limits` |
| Threads | One or more schedulable units sharing the address space | `ls /proc/PID/task`, `Threads:` in `status` |

On Linux the scheduler does not distinguish a process from a thread. Both are "tasks". A thread is a task that shares the address space and descriptor table with others in the same process, created with `clone(CLONE_VM | CLONE_FILES | ...)`. Chapter 5 treats threads. Chapter 3 treats the address space. The descriptor table is the subject of chapter 2.

The states a task can be in, as `ps` prints them in the `STAT` column:

| State | Meaning | Typical cause |
|---|---|---|
| `R` | Running or runnable | Using CPU or waiting for a CPU |
| `S` | Interruptible sleep | Waiting in `accept`, `read`, `epoll_wait`, `sleep` (the normal state of an idle server) |
| `D` | Uninterruptible sleep | Waiting on disk or a network file system. It ignores signals, even `SIGKILL`, until the I/O finishes. Counts in the load average. |
| `T` | Stopped | `SIGSTOP`, `Ctrl-Z` or a debugger |
| `Z` | Zombie | Exited, not yet collected by the parent |

A process stuck in `D` for minutes means a storage or NFS problem, not an application bug, and `kill -9` will not help.

## Starting a process: fork and exec

Unix starts a program with two separate calls.

`fork` (implemented today as `clone`) creates a child that is a copy of the caller: same code, same variables, same open descriptors. It returns twice: the child's PID in the parent, and 0 in the child. The copy is cheap because the kernel shares the memory pages and copies a page only when one side writes to it (copy-on-write).

`execve` replaces the calling process's program with a new one. The PID stays the same. The address space is discarded and rebuilt from the executable file, and the arguments and environment are set from the call. Descriptors stay open unless they carry the close-on-exec flag.

A shell runs `ls /nonexistent` by forking itself and calling `execve("/usr/bin/ls", ...)` in the child. The trace of `sh -c 'ls /nonexistent; echo status=$?'`, restricted to the relevant calls (`strace -f -e trace=clone,execve,wait4,exit_group`), with the leading number being the PID:

```text
1091252 execve("/usr/bin/sh", ["sh", "-c", "ls /nonexistent; echo status=$?"], 0x7ffc72e2c478 /* 101 vars */) = 0
1091252 clone(child_stack=NULL, flags=CLONE_CHILD_CLEARTID|CLONE_CHILD_SETTID|SIGCHLD, ...) = 1091253
1091252 wait4(-1 <unfinished ...>
1091253 execve("/usr/bin/ls", ["ls", "/nonexistent"], 0x561d48565ff0 /* 101 vars */) = 0
ls: cannot access '/nonexistent': No such file or directory
1091253 exit_group(2)                   = ?
1091253 +++ exited with 2 +++
1091252 <... wait4 resumed>, [{WIFEXITED(s) && WEXITSTATUS(s) == 2}], 0, NULL) = 1091253
1091252 --- SIGCHLD {si_signo=SIGCHLD, si_code=CLD_EXITED, si_pid=1091253, si_uid=1000, si_status=2, ...} ---
status=2
```

*Figure: a parent forks, the child replaces its program with exec and exits, and the parent collects the status with wait.*

```mermaid
sequenceDiagram
  participant P as Parent (sh)
  participant K as Kernel
  participant C as Child
  P->>K: clone()
  K-->>P: returns child PID
  K-->>C: returns 0 (a copy of the parent)
  P->>K: wait4()
  C->>K: execve("/usr/bin/ls", args, env)
  Note over C: same PID, new program
  C->>K: exit_group(2)
  K-->>P: SIGCHLD, wait4 returns the status
```

Why two calls instead of one "run this program" call? Between `fork` and `exec` the child can rearrange its own state: redirect descriptors 0, 1 and 2 to a file or a pipe, change directory, drop privileges, set limits. That is how a shell implements `>`, `|` and `cd`-like prefixes, with no special support in `exec`.

The language libraries hide the two calls behind one function, and each picks a different way to make the fork cheap or safe:

| Runtime | API | What `strace` shows (Linux, versions above) |
|---|---|---|
| Node.js | `child_process.spawn` (libuv) | `clone(... SIGCHLD)` in the parent, then `execve` in the child |
| Python | `subprocess.Popen` | `vfork()` then `execve` (3.10 and later on Linux, when no preexec function is given) |
| Go | `os/exec` | `clone(CLONE_VM\|CLONE_VFORK\|SIGCHLD)` then `execve` |

`vfork` and `CLONE_VM` run the child in the parent's memory until it calls `exec`, and pause the parent for that time. They skip the page-table copy, which matters for a parent with gigabytes of memory: a plain `fork` of a 10 GB process has to copy the page tables (tens of milliseconds), and it can fail with `ENOMEM` under strict memory accounting. Calling Python's raw `os.fork()` from a multi-threaded program is unsafe: only the calling thread exists in the child, and a lock held by another thread stays locked forever. Since Python 3.12 the interpreter warns about it. Go has no `fork` at all, for the same reason.

### Arguments and environment

A program receives two arrays of strings: `argv` (the command line) and `envp` (the environment, `NAME=value` pairs). The kernel puts them on the new process's stack. They are copies: changing the environment of the parent afterwards does not change the child's.

| | Node.js | Python | Go |
|---|---|---|---|
| Arguments | `process.argv` (`[execPath, script, ...args]`) | `sys.argv` (`[script, ...args]`) | `os.Args` (`[program, ...args]`) |
| One variable | `process.env.NAME` | `os.environ["NAME"]` | `os.Getenv("NAME")`, `os.LookupEnv` |
| All variables | `process.env` | `os.environ` | `os.Environ()` |
| Explicit child environment | `spawn(..., { env })` | `Popen(..., env=)` | `cmd.Env = []string{...}` |

If you do not set the child's environment, it inherits the whole parent environment. That includes secrets such as `AWS_SECRET_ACCESS_KEY` or `DATABASE_URL`. A server that spawns helper programs (`convert`, `git`, `ffmpeg`) should pass the smallest environment that works. Go's `cmd.Env = nil` means "inherit", and an empty non-nil slice means "empty", a difference that causes surprises.

Configuration through the environment (the twelve-factor convention) works because it is simple, but it has limits. The kernel caps the combined size of `argv` and `envp` (`getconf ARG_MAX` prints 2097152 bytes here, a quarter of the 8 MiB stack limit). The environment is readable by the same user in `/proc/PID/environ`, and the command line is readable by every user in `ps` and `/proc/PID/cmdline`. Never pass a password as an argument. The lesson [Config from the environment](../../tracks/node/03-node/01-config-from-env/README.md) practices the validation side.

### Standard streams

Every process starts with three open descriptors that its parent chose:

| Descriptor | Name | Use |
|---|---|---|
| 0 | standard input (stdin) | Data the program reads |
| 1 | standard output (stdout) | Results and normal output |
| 2 | standard error (stderr) | Diagnostics and logs |

There is nothing special about these numbers except convention. A program calls `write(1, ...)` and does not know whether descriptor 1 is a terminal, a file, a pipe to another process or a socket. The shell decides: `prog > out.txt` makes 1 a file, `prog | other` makes it a pipe, `prog 2>&1` makes 2 a copy of 1. This is the reason a containerized server "logs to stdout": the container runtime gives descriptor 1 a pipe and collects what comes out, and the program needs no log-file code.

Looking at descriptors 0, 1 and 2 of a command inside a pipeline shows what the shell set up (here `ls -l /proc/self/fd | cat`, run from a non-interactive session):

```text
lr-x------. 1 bluebrabbit bluebrabbit 64 Jan  1 21:36 0 -> /dev/null
l-wx------. 1 bluebrabbit bluebrabbit 64 Jan  1 21:36 1 -> pipe:[2850392]
lrwx------. 1 bluebrabbit bluebrabbit 64 Jan  1 21:36 2 -> socket:[2849584]
lr-x------. 1 bluebrabbit bluebrabbit 64 Jan  1 21:36 3 -> /proc/1091264/fd
```

Here stdin is `/dev/null`, stdout is a pipe (to `cat`), and stderr is a socket (the tool session that ran the command). Descriptor 3 is the directory handle that `ls` itself opened to list the directory.

Two practical effects of what the descriptors are:

- **Buffering depends on the target.** A program writing to a terminal flushes by line. A program writing to a pipe or file usually buffers in blocks of 4 to 64 KiB, so a log line can sit in a buffer for minutes and be lost if the process is killed. Python does this (`print` to a pipe is block-buffered, set `PYTHONUNBUFFERED=1` or `flush=True`). Node.js does not buffer by line: it writes files and terminals synchronously on Linux, and pipes and sockets asynchronously, so `process.exit()` right after a `console.log` to a pipe can drop the output (Node.js documentation, "A note on process I/O"). Go's `os.Stdout` is unbuffered: each `fmt.Println` is one `write`. Programs detect a terminal with `isatty`: in Node.js `process.stdout.isTTY` is `undefined` when piped, and in Python `sys.stdout.isatty()` returns `False`.
- **Closing stdin is a message.** `cat` and a thousand other programs read until end of file, and they see it only when every write end of the pipe is closed. A parent that starts a child and forgets to close the child's stdin pipe hangs forever, each waiting for the other. The example below closes it.

<!-- example:foundations/01-processes-and-system-calls/spawn-child.mjs -->
**Node.js** (`spawn-child.mjs`)

```js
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
```
<!-- /example:foundations/01-processes-and-system-calls/spawn-child.mjs -->
<!-- example:foundations/01-processes-and-system-calls/spawn-child.py -->
**Python** (`spawn-child.py`)

```python
# Start a child process and look at everything the kernel gives it: arguments, environment,
# three standard streams and an exit status. subprocess.Popen is fork() + exec() in one call.
import os
import subprocess

script = 'echo "arg=$1 env=$GREETING"; cat; echo oops >&2; exit 3'
child = subprocess.Popen(
    ["sh", "-c", script, "sh", "alpha"],
    env={"GREETING": "hello", "PATH": os.environ["PATH"]},  # the child sees only what we pass
    stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,  # fd 0, 1, 2 become pipes
    text=True,
)
# communicate() writes stdin, closes it (so cat sees end of file), reads both outputs, then waits.
stdout, stderr = child.communicate("from the parent\n")
print({"pid": child.pid, "returncode": child.returncode, "stdout": stdout, "stderr": stderr})

assert stdout == "arg=alpha env=hello\nfrom the parent\n"
assert stderr == "oops\n"
assert child.returncode == 3
```
<!-- /example:foundations/01-processes-and-system-calls/spawn-child.py -->
<!-- example:foundations/01-processes-and-system-calls/spawn-child.go -->
**Go** (`spawn-child.go`)

```go
// Start a child process and look at everything the kernel gives it: arguments, environment,
// three standard streams and an exit status. os/exec starts a child with fork() + exec().
package main

import (
	"bytes"
	"errors"
	"fmt"
	"log"
	"os"
	"os/exec"
	"strings"
)

func main() {
	script := `echo "arg=$1 env=$GREETING"; cat; echo oops >&2; exit 3`
	cmd := exec.Command("sh", "-c", script, "sh", "alpha")
	cmd.Env = []string{"GREETING=hello", "PATH=" + os.Getenv("PATH")} // the child sees only what we pass
	cmd.Stdin = strings.NewReader("from the parent\n")                // Go copies this into a pipe and closes it
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr

	err := cmd.Run() // Start + Wait
	var exitErr *exec.ExitError
	if !errors.As(err, &exitErr) {
		log.Fatalf("expected an ExitError, got %v", err)
	}
	fmt.Printf("pid=%d code=%d stdout=%q stderr=%q\n", cmd.Process.Pid, exitErr.ExitCode(), stdout.String(), stderr.String())

	if stdout.String() != "arg=alpha env=hello\nfrom the parent\n" {
		log.Fatalf("stdout = %q", stdout.String())
	}
	if stderr.String() != "oops\n" {
		log.Fatalf("stderr = %q", stderr.String())
	}
	if exitErr.ExitCode() != 3 {
		log.Fatalf("exit code = %d", exitErr.ExitCode())
	}
}
```
<!-- /example:foundations/01-processes-and-system-calls/spawn-child.go -->

Each program starts `sh -c 'echo "arg=$1 env=$GREETING"; cat; echo oops >&2; exit 3' sh alpha` with an explicit environment, feeds a line to its stdin, and asserts the separate stdout, the separate stderr and the exit code 3. The `sh` after the script is `$0`, so `alpha` becomes `$1`. Output of the Go version:

```text
pid=1072615 code=3 stdout="arg=alpha env=hello\nfrom the parent\n" stderr="oops\n"
```

Reading both output streams while the child runs matters. A pipe holds 64 KiB (chapter 2 measures it). If the parent waits for the child to exit before reading, and the child writes more than 64 KiB, the child blocks on a full pipe and the parent waits for the child: a deadlock. `communicate()` in Python, the `data` handlers in Node.js and the buffers assigned to `cmd.Stdout` in Go all read while waiting, which avoids it.

## Ending a process: exit status, zombies and orphans

A process ends in one of two ways: it calls `exit_group(code)`, or a signal kills it. The kernel then frees the memory and descriptors, but it keeps a small record, the PID and the way the process ended, until the parent asks for it with `wait4`/`waitpid`. The parent gets one integer, the **wait status**:

```text
 bits 15..8        bit 7      bits 6..0
 exit code (0-255) core dump  signal number that killed the process (0 if it exited)
```

Only the low 8 bits of an exit code survive: `exit(256)` is seen as 0, and `exit(-1)` as 255. Shells report the status in `$?`, and invent a convention for the signal case: `128 + signal number`. Real values from `sh`:

```text
$ sh -c 'exit 3';            echo $?      3
$ sh -c 'kill -9 $$';        echo $?      137     (128 + 9, SIGKILL)
$ sh -c 'nosuchcmd';         echo $?      127     (command not found)
$ sh -c '/etc/passwd';       echo $?      126     (found, not executable)
```

The conventional exit codes that container and process managers show:

| Code | Meaning |
|---|---|
| 0 | Success |
| 1 | Generic failure (an uncaught exception in Node.js, Python and Go's `log.Fatal` all give 1) |
| 2 | Misuse of a command, or a Go runtime panic exit (`panic` exits with 2) |
| 126, 127 | Command not executable, command not found (shell convention) |
| 130 | 128 + 2: killed by `SIGINT` (Ctrl-C) |
| 137 | 128 + 9: killed by `SIGKILL`. In Kubernetes and Docker this is most often the out-of-memory killer (chapter 3). |
| 139 | 128 + 11: `SIGSEGV`, a crash in native code |
| 143 | 128 + 15: `SIGTERM`. A clean stop shows 143 when the program had no handler, and 0 when it handled the signal and exited normally. |

A supervisor that only tests "exit code is not 0" conflates them. An exit by signal has no code at all, and each runtime reports it differently:

| Runtime | Killed by `SIGKILL` | Exited with 7 |
|---|---|---|
| Node.js `exit` event | `code = null, signal = 'SIGKILL'` | `code = 7, signal = null` |
| Python `returncode` | `-9` | `7` |
| Go `ProcessState` | `ExitCode() == -1`, `WaitStatus.Signaled()` true | `ExitCode() == 7` |

### Zombies

Between the child's exit and the parent's `wait`, the child is a **zombie**: it uses no memory and no CPU, but its PID and exit status remain in the process table. `ps` marks it `Z` and `<defunct>`. Here a Python parent forked a child that exited immediately, and did not call `wait`:

```text
    PID    PPID STAT COMMAND
1091261 1091258 Z    python3 <defunct>
1091258 1091248 S    python3
```

After `os.waitpid`, the same `ps -p` prints nothing: the entry is gone. A zombie cannot be killed, because it is already dead. The fix is in the parent, which must call `wait`, or exit so that the child is adopted. A server that forks children and never waits fills the table slowly. The limit is `kernel.pid_max` (4,194,304 on this machine, 32,768 on older defaults), and when it is exhausted `fork` fails with `EAGAIN`, new processes cannot start, and the machine needs a reboot or a repair of the leaking parent.

The example below shows both endings and the zombie. Node.js cannot show a zombie: libuv installs a `SIGCHLD` handler and waits for each child as soon as it exits, so by the time the `exit` event fires the entry is gone. Python and Go leave the child unwaited until you call `wait`, so the `Z` state is visible.

<!-- example:foundations/01-processes-and-system-calls/exit-status-and-zombie.mjs -->
**Node.js** (`exit-status-and-zombie.mjs`)

```js
// A child that exits stays in the process table as a zombie until its parent calls wait().
// Node.js differs: libuv waits for every child as soon as SIGCHLD arrives, so no zombie is visible.
// Also shows the two ways a process ends: an exit code, or a signal.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { once } from 'node:events';

// 1. Killed by a signal: there is no exit code, only a signal name.
const sleeper = spawn('sleep', ['30']);
sleeper.kill('SIGKILL');
const [code, signal] = await once(sleeper, 'exit');
console.log(`killed child: code=${code} signal=${signal}`);
assert.equal(code, null);
assert.equal(signal, 'SIGKILL');

// 2. Exited normally: after the 'exit' event the kernel no longer has an entry for the pid.
const quick = spawn('sh', ['-c', 'exit 7']);
const [code2] = await once(quick, 'exit');
console.log(`exited child: code=${code2}`);
assert.equal(code2, 7);
if (existsSync('/proc/self/stat')) {
  assert.equal(existsSync(`/proc/${quick.pid}`), false, 'libuv already reaped the child, so no zombie remains');
  console.log(`/proc/${quick.pid} exists: false (reaped)`);
}
```
<!-- /example:foundations/01-processes-and-system-calls/exit-status-and-zombie.mjs -->
<!-- example:foundations/01-processes-and-system-calls/exit-status-and-zombie.py -->
**Python** (`exit-status-and-zombie.py`)

```python
# A child that exits stays in the process table as a zombie until its parent calls wait().
# Also shows the two ways a process ends: an exit code, or a signal.
import os
import signal
import subprocess
import time


def state(pid):
    """Return the state letter from /proc/<pid>/stat, or None if the process is gone."""
    try:
        with open(f"/proc/{pid}/stat") as f:
            return f.read().rsplit(")", 1)[1].split()[0]
    except FileNotFoundError:
        return None


# 1. Killed by a signal: Python reports it as a negative return code.
sleeper = subprocess.Popen(["sleep", "30"])
sleeper.kill()  # SIGKILL
sleeper.wait()
print(f"killed child: returncode={sleeper.returncode}")
assert sleeper.returncode == -signal.SIGKILL

# 2. Exited normally, but not yet waited for: a zombie.
quick = subprocess.Popen(["sh", "-c", "exit 7"])
if os.path.exists("/proc/self/stat"):
    deadline = time.monotonic() + 2
    while state(quick.pid) != "Z" and time.monotonic() < deadline:
        time.sleep(0.005)
    print(f"before wait(): state={state(quick.pid)}")
    assert state(quick.pid) == "Z", "an exited, unwaited child is a zombie"
quick.wait()  # waitpid(2): the kernel frees the process table entry
print(f"after wait(): returncode={quick.returncode} state={state(quick.pid)}")
assert quick.returncode == 7
if os.path.exists("/proc/self/stat"):
    assert state(quick.pid) is None
```
<!-- /example:foundations/01-processes-and-system-calls/exit-status-and-zombie.py -->
<!-- example:foundations/01-processes-and-system-calls/exit-status-and-zombie.go -->
**Go** (`exit-status-and-zombie.go`)

```go
// A child that exits stays in the process table as a zombie until its parent calls wait().
// Also shows the two ways a process ends: an exit code, or a signal.
package main

import (
	"fmt"
	"log"
	"os"
	"os/exec"
	"strings"
	"syscall"
	"time"
)

// state returns the state letter from /proc/<pid>/stat, or "" if the process is gone.
func state(pid int) string {
	b, err := os.ReadFile(fmt.Sprintf("/proc/%d/stat", pid))
	if err != nil {
		return ""
	}
	s := string(b)
	return strings.Fields(s[strings.LastIndex(s, ")")+1:])[0]
}

func main() {
	// 1. Killed by a signal: the wait status carries the signal, there is no exit code.
	sleeper := exec.Command("sleep", "30")
	if err := sleeper.Start(); err != nil {
		log.Fatal(err)
	}
	sleeper.Process.Kill() // SIGKILL
	_ = sleeper.Wait()
	ws := sleeper.ProcessState.Sys().(syscall.WaitStatus)
	fmt.Printf("killed child: signaled=%v signal=%v exitcode=%d\n", ws.Signaled(), ws.Signal(), sleeper.ProcessState.ExitCode())
	if !ws.Signaled() || ws.Signal() != syscall.SIGKILL {
		log.Fatal("expected SIGKILL")
	}

	// 2. Exited normally, but not yet waited for: a zombie.
	quick := exec.Command("sh", "-c", "exit 7")
	if err := quick.Start(); err != nil {
		log.Fatal(err)
	}
	_, procfs := os.Stat("/proc/self/stat")
	if procfs == nil {
		deadline := time.Now().Add(2 * time.Second)
		for state(quick.Process.Pid) != "Z" && time.Now().Before(deadline) {
			time.Sleep(5 * time.Millisecond)
		}
		fmt.Printf("before Wait(): state=%s\n", state(quick.Process.Pid))
		if state(quick.Process.Pid) != "Z" {
			log.Fatal("an exited, unwaited child is a zombie")
		}
	}
	_ = quick.Wait() // wait4(2): the kernel frees the process table entry
	fmt.Printf("after Wait(): exitcode=%d state=%q\n", quick.ProcessState.ExitCode(), state(quick.Process.Pid))
	if quick.ProcessState.ExitCode() != 7 {
		log.Fatal("expected exit code 7")
	}
	if procfs == nil && state(quick.Process.Pid) != "" {
		log.Fatal("the process entry should be gone after Wait")
	}
}
```
<!-- /example:foundations/01-processes-and-system-calls/exit-status-and-zombie.go -->

### Orphans and PID 1

If the parent exits first, its children are **orphans**. The kernel re-parents them to PID 1, or to the nearest ancestor that declared itself a "subreaper" (`prctl(PR_SET_CHILD_SUBREAPER)`). That process's job is to call `wait` for adopted children. `systemd` and `init` do it. An application that happens to be PID 1 does not, and this is the central problem with containers: the first process in a container is PID 1 of its PID namespace. If it is `node server.js` and the server spawns helpers, exited helpers stay zombies. PID 1 also gets special signal treatment: the kernel drops a signal sent to it unless the process installed a handler for that signal, and the default action (terminate) never applies to it. Tested here with `unshare --user --pid --fork --map-root-user --mount-proc` so that the program is PID 1 of a new namespace, then `kill -TERM` from outside: a Node.js program survived `SIGTERM`, a Python program survived it, and a Go program exited. Node.js installs its own handler, which resets the signal to its default and raises it again, and the kernel ignores that raise in PID 1. Go's runtime has a fallback that exits after the re-raise fails. A program that survives is killed after the timeout with `SIGKILL`, which is the 10-second delay of `docker stop`. Chapter 7 covers the consequences and the small init programs (`tini`, `--init`) that solve them.

The same orphan effect appears with shell wrappers. `sh -c 'sleep 31; echo done'` with `SIGTERM` sent to the shell kills the shell, and leaves `sleep` running, adopted by PID 1:

```text
$ sh -c 'sleep 31; echo done' &  P=$!;  kill -TERM $P;  ps -o pid,ppid,stat,cmd -C sleep
    PID    PPID STAT CMD
1093150       1 S    sleep 31
```

With `exec`, the shell replaces itself with the program, the PID stays the same and the signal reaches the real program: `sh -c 'exec sleep 32'` leaves nothing behind. In a Dockerfile or a start script, `exec node server.js` as the last line is the difference between a graceful shutdown and a 10-second wait followed by `SIGKILL`. The same is true of `npm start` and `yarn start`, which run your script as a child and may not forward signals: run `node server.js` directly in the container command.

## Signals

A signal is a small message the kernel delivers to a process, asynchronously. It carries only its number. Signals come from the kernel (a crash, a closed pipe, a child exit, the terminal), from other processes through `kill(2)`, and from the process itself.

The signals a backend engineer meets, with Linux x86-64 numbers:

| Signal | No. | Default action | Catchable | Sent when |
|---|---|---|---|---|
| `SIGHUP` | 1 | Terminate | Yes | The controlling terminal closed. By convention daemons reload configuration on it (nginx, Postfix, Prometheus). |
| `SIGINT` | 2 | Terminate | Yes | Ctrl-C in the terminal, to the foreground process group |
| `SIGQUIT` | 3 | Terminate and core dump | Yes | Ctrl-\ in the terminal. Go prints all goroutine stacks on it. |
| `SIGKILL` | 9 | Terminate | **No** | `kill -9`, the OOM killer, `docker kill`, the grace period ending |
| `SIGUSR1`, `SIGUSR2` | 10, 12 | Terminate | Yes | Application-defined. Node.js starts its inspector on `SIGUSR1`. |
| `SIGSEGV` | 11 | Terminate and core dump | Yes | Invalid memory access in native code |
| `SIGPIPE` | 13 | Terminate | Yes | A write to a pipe or socket with no reader |
| `SIGALRM` | 14 | Terminate | Yes | Timer set with `alarm(2)` |
| `SIGTERM` | 15 | Terminate | Yes | A polite request to stop: `kill PID`, `systemctl stop`, `docker stop`, Kubernetes pod deletion |
| `SIGCHLD` | 17 | Ignore | Yes | A child exited, stopped or continued |
| `SIGCONT` | 18 | Continue | Yes | Resume a stopped process |
| `SIGSTOP` | 19 | Stop | **No** | `kill -STOP`, a debugger |

`SIGKILL` and `SIGSTOP` cannot be caught, blocked or ignored. The kernel acts on them without running any code of the process. That is why `SIGKILL` always works (except on a process in `D` state, which takes it when the I/O completes) and why a process gets no chance to clean up: no `finally`, no `defer`, no exit handlers, no flush of buffers, no release of locks or lock files.

What happens on delivery is the signal's **disposition**, one of three: the default action, ignore, or run a handler. A process can also **block** a signal, which leaves it pending until unblocked. Standard signals do not queue: if `SIGTERM` is sent three times while blocked, it is delivered once. Do not use signals to count events.

Where a signal goes depends on how it was sent. Ctrl-C makes the terminal driver send `SIGINT` to every process in the foreground **process group**, which includes the shell's children and their children. `kill PID` goes to one process. `kill -TERM -PGID` (negative number) goes to a whole group. `docker stop` and Kubernetes send `SIGTERM` to the container's PID 1 only, and after the grace period send `SIGKILL` to all processes.

### What each runtime does by default

A runtime starts before your code does, and it sets up its own signal state. The example below reads `SigIgn` (ignored signals) and `SigCgt` (signals with a handler) from `/proc/self/status` and prints each runtime's disposition for five signals:

<!-- example:foundations/01-processes-and-system-calls/signal-defaults.mjs -->
**Node.js** (`signal-defaults.mjs`)

```js
// What does this runtime do with each signal before the program asks for anything?
// Linux reports it in /proc/self/status: SigIgn is the mask of ignored signals, SigCgt the mask of
// signals with a handler installed. A signal in neither mask has the kernel default (terminate).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

if (!existsSync('/proc/self/status')) {
  console.log('skipped: needs /proc (Linux)');
  process.exit(0);
}
const NUMBERS = { SIGHUP: 1, SIGINT: 2, SIGPIPE: 13, SIGTERM: 15, SIGUSR1: 10 };
const status = readFileSync('/proc/self/status', 'utf8');
const mask = (name) => BigInt('0x' + status.match(new RegExp(`^${name}:\\s*([0-9a-f]+)`, 'm'))[1]);
const ign = mask('SigIgn'), cgt = mask('SigCgt');

const disposition = {};
for (const [name, n] of Object.entries(NUMBERS)) {
  const bit = 1n << BigInt(n - 1);
  disposition[name] = ign & bit ? 'ignored' : cgt & bit ? 'handler' : 'default';
}
console.log('Node.js', process.version, disposition);

assert.equal(disposition.SIGPIPE, 'ignored', 'Node ignores SIGPIPE, so a broken pipe is an EPIPE error');
// Node installs its own handlers for SIGINT and SIGTERM (to restore the terminal), then re-raises
// the signal with the default action. The process still dies from the signal. SIGUSR1 starts the inspector.
assert.equal(disposition.SIGINT, 'handler');
assert.equal(disposition.SIGTERM, 'handler');
assert.equal(disposition.SIGUSR1, 'handler');
assert.equal(disposition.SIGHUP, 'default');
```
<!-- /example:foundations/01-processes-and-system-calls/signal-defaults.mjs -->
<!-- example:foundations/01-processes-and-system-calls/signal-defaults.py -->
**Python** (`signal-defaults.py`)

```python
# What does this runtime do with each signal before the program asks for anything?
# Linux reports it in /proc/self/status: SigIgn is the mask of ignored signals, SigCgt the mask of
# signals with a handler installed. A signal in neither mask has the kernel default (terminate).
import os
import re
import sys

if not os.path.exists("/proc/self/status"):
    print("skipped: needs /proc (Linux)")
    sys.exit(0)

NUMBERS = {"SIGHUP": 1, "SIGINT": 2, "SIGPIPE": 13, "SIGTERM": 15, "SIGUSR1": 10}
status = open("/proc/self/status").read()


def mask(name):
    return int(re.search(rf"^{name}:\s*([0-9a-f]+)", status, re.M).group(1), 16)


ign, cgt = mask("SigIgn"), mask("SigCgt")
disposition = {}
for name, n in NUMBERS.items():
    bit = 1 << (n - 1)
    disposition[name] = "ignored" if ign & bit else "handler" if cgt & bit else "default"
print("Python", sys.version.split()[0], disposition)

assert disposition["SIGPIPE"] == "ignored", "Python ignores SIGPIPE, so a broken pipe is BrokenPipeError"
assert disposition["SIGINT"] == "handler", "Python installs a SIGINT handler that raises KeyboardInterrupt"
assert disposition["SIGTERM"] == "default", "without a handler SIGTERM kills the process"
assert disposition["SIGHUP"] == "default"
```
<!-- /example:foundations/01-processes-and-system-calls/signal-defaults.py -->
<!-- example:foundations/01-processes-and-system-calls/signal-defaults.go -->
**Go** (`signal-defaults.go`)

```go
// What does this runtime do with each signal before the program asks for anything?
// Linux reports it in /proc/self/status: SigIgn is the mask of ignored signals, SigCgt the mask of
// signals with a handler installed. A signal in neither mask has the kernel default (terminate).
package main

import (
	"fmt"
	"log"
	"os"
	"regexp"
	"runtime"
	"strconv"
)

func main() {
	b, err := os.ReadFile("/proc/self/status")
	if err != nil {
		fmt.Println("skipped: needs /proc (Linux)")
		return
	}
	mask := func(name string) uint64 {
		m := regexp.MustCompile(`(?m)^` + name + `:\s*([0-9a-f]+)`).FindSubmatch(b)
		v, _ := strconv.ParseUint(string(m[1]), 16, 64)
		return v
	}
	ign, cgt := mask("SigIgn"), mask("SigCgt")
	numbers := []struct {
		name string
		n    uint
	}{{"SIGHUP", 1}, {"SIGINT", 2}, {"SIGPIPE", 13}, {"SIGTERM", 15}, {"SIGUSR1", 10}}
	disposition := map[string]string{}
	for _, s := range numbers {
		bit := uint64(1) << (s.n - 1)
		switch {
		case ign&bit != 0:
			disposition[s.name] = "ignored"
		case cgt&bit != 0:
			disposition[s.name] = "handler"
		default:
			disposition[s.name] = "default"
		}
	}
	fmt.Println("Go", runtime.Version(), disposition)

	// The Go runtime installs a handler for every signal. It then emulates the default action itself.
	for _, name := range []string{"SIGHUP", "SIGINT", "SIGPIPE", "SIGTERM"} {
		if disposition[name] != "handler" {
			log.Fatalf("%s: expected the Go runtime's handler, got %s", name, disposition[name])
		}
	}
}
```
<!-- /example:foundations/01-processes-and-system-calls/signal-defaults.go -->

Output on the test machine:

```text
Node.js v22.23.4 { SIGHUP: 'default', SIGINT: 'handler', SIGPIPE: 'ignored', SIGTERM: 'handler', SIGUSR1: 'handler' }
Python 3.15.3    { 'SIGHUP': 'default', 'SIGINT': 'handler', 'SIGPIPE': 'ignored', 'SIGTERM': 'default', 'SIGUSR1': 'default' }
Go go1.27.5      { SIGHUP: handler, SIGINT: handler, SIGPIPE: handler, SIGTERM: handler, SIGUSR1: handler }
```

A handler present at start does not mean the program survives. What the process does on receiving the signal, with no code of yours installed, is the effective default:

| Signal | Node.js | Python | Go |
|---|---|---|---|
| `SIGTERM` | Terminates, and Node restores the terminal first. Exit by signal. | Terminates immediately (kernel default). Exit by signal. `finally` blocks and `atexit` handlers do not run. | Terminates. The runtime re-raises the signal with the default action. |
| `SIGINT` | Terminates, as for `SIGTERM`. | Raises `KeyboardInterrupt` in the main thread, so `finally` and `atexit` run. An uncaught one ends the process by `SIGINT` since Python 3.8. | Terminates. |
| `SIGHUP` | Terminates (kernel default). | Terminates (kernel default). | Terminates. |
| `SIGPIPE` | Ignored. A write fails with `EPIPE`. | Ignored at start-up. A write raises `BrokenPipeError`. | A write to a broken pipe on descriptor 1 or 2 kills the program. On other descriptors the write returns `EPIPE`. |
| `SIGQUIT` | Terminates with a core dump (kernel default). | Terminates with a core dump. | Prints a stack trace of all goroutines, exits with status 2. |
| `SIGUSR1` | Starts the inspector (debugger) on port 9229. | Terminates (kernel default). | Caught and ignored. Go's documentation: other signals "will be caught but no action will be taken". |

The next example sends `SIGHUP`, `SIGINT` and `SIGTERM` to a copy of the same runtime that has no handlers, and asserts how each copy ends. The child is the same file, started again with the argument `child`:

<!-- example:foundations/01-processes-and-system-calls/default-death.mjs -->
**Node.js** (`default-death.mjs`)

```js
// Send SIGHUP, SIGINT and SIGTERM to a copy of this same runtime that installed no handlers,
// and report how each copy ended. The child is this file started again with the argument "child".
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

if (process.argv[2] === 'child') {
  console.log('ready');
  setInterval(() => {}, 1000); // stay alive, no handlers
} else {
  const results = {};
  for (const sig of ['SIGHUP', 'SIGINT', 'SIGTERM']) {
    const child = spawn(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), 'child'], { stdio: ['ignore', 'pipe', 'inherit'] });
    await once(child.stdout, 'data'); // wait for "ready": handlers and loop are set up
    child.kill(sig);
    const [code, signal] = await once(child, 'exit');
    results[sig] = { code, signal };
  }
  console.log(results);
  for (const sig of Object.keys(results)) {
    assert.equal(results[sig].signal, sig, `${sig} ends Node.js by the same signal`);
    assert.equal(results[sig].code, null);
  }
}
```
<!-- /example:foundations/01-processes-and-system-calls/default-death.mjs -->
<!-- example:foundations/01-processes-and-system-calls/default-death.py -->
**Python** (`default-death.py`)

```python
# Send SIGHUP, SIGINT and SIGTERM to a copy of this same runtime that installed no handlers,
# and report how each copy ended. The child is this file started again with the argument "child".
import signal
import subprocess
import sys
import time

if len(sys.argv) > 1 and sys.argv[1] == "child":
    print("ready", flush=True)
    time.sleep(30)  # no handlers installed by this program
else:
    results = {}
    for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
        child = subprocess.Popen([sys.executable, __file__, "child"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        child.stdout.readline()  # wait for "ready"
        child.send_signal(sig)
        child.wait()
        child.stdout.close()
        results[sig.name] = child.returncode  # negative: ended by that signal number
    print(results)
    for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
        # Since Python 3.8 an unhandled KeyboardInterrupt re-raises SIGINT, so the parent sees the signal too.
        assert results[sig.name] == -sig, f"{sig.name} ends Python by the same signal, got {results[sig.name]}"
```
<!-- /example:foundations/01-processes-and-system-calls/default-death.py -->
<!-- example:foundations/01-processes-and-system-calls/default-death.go -->
**Go** (`default-death.go`)

```go
// Send SIGHUP, SIGINT and SIGTERM to a copy of this same runtime that installed no handlers,
// and report how each copy ended. The child is this binary started again with the argument "child".
package main

import (
	"bufio"
	"fmt"
	"log"
	"os"
	"os/exec"
	"syscall"
	"time"
)

func main() {
	if len(os.Args) > 1 && os.Args[1] == "child" {
		fmt.Println("ready")
		time.Sleep(30 * time.Second) // no signal.Notify call anywhere
		return
	}
	self, err := os.Executable()
	if err != nil {
		log.Fatal(err)
	}
	for _, sig := range []syscall.Signal{syscall.SIGHUP, syscall.SIGINT, syscall.SIGTERM} {
		cmd := exec.Command(self, "child")
		out, _ := cmd.StdoutPipe()
		if err := cmd.Start(); err != nil {
			log.Fatal(err)
		}
		bufio.NewReader(out).ReadString('\n') // wait for "ready"
		cmd.Process.Signal(sig)
		_ = cmd.Wait()
		ws := cmd.ProcessState.Sys().(syscall.WaitStatus)
		fmt.Printf("%-8v signaled=%v signal=%v\n", sig, ws.Signaled(), ws.Signal())
		if !ws.Signaled() || ws.Signal() != sig {
			log.Fatalf("%v should end Go by the same signal", sig)
		}
	}
}
```
<!-- /example:foundations/01-processes-and-system-calls/default-death.go -->

All three runtimes die by the signal in all three cases, and the parent sees `signal` set and no exit code (`-1`, `-2`, `-15` in Python). Node.js documents its `SIGINT` and `SIGTERM` behavior as "exit with code 128 + signal number" after resetting the terminal. What a parent observes in practice on Linux is termination by the signal itself, which a shell then shows as `128 + n`. The consequence is the same: **a process with no handler runs no cleanup on `SIGTERM`**. In-flight requests are cut, buffered logs are lost and database transactions are rolled back by the server when it sees the connection drop.

### Handling signals

Each runtime turns a signal into its own concurrency primitive, because very little is safe inside a real signal handler (a handler may interrupt the program in the middle of `malloc`):

| Runtime | API | How the handler runs |
|---|---|---|
| Node.js | `process.on('SIGTERM', fn)` | libuv catches the signal, writes to a pipe, and the event loop calls `fn` as an ordinary callback. A loop blocked by a synchronous computation delays the handler. |
| Python | `signal.signal(sig, fn)` | The C handler sets a flag. The interpreter runs `fn` in the main thread between bytecodes. A long C call (a regex, a blocking `recv`) delays it, although `EINTR` often interrupts the call. Handlers run only in the main thread. |
| Go | `signal.Notify(ch, sigs...)` or `signal.NotifyContext` | The runtime handler forwards the signal to channels. Any goroutine can receive it. |

Here is a program that sends the three signals to itself and checks that each one is delivered and observed in order, and that `SIGKILL` cannot be caught:

<!-- example:foundations/01-processes-and-system-calls/signal-handlers.mjs -->
**Node.js** (`signal-handlers.mjs`)

```js
// Install handlers for SIGHUP, SIGINT and SIGTERM, send each to this process, and check delivery.
// In Node.js a handler is an ordinary callback on the event loop, not code running inside the signal.
import assert from 'node:assert/strict';

const received = [];
for (const sig of ['SIGHUP', 'SIGINT', 'SIGTERM']) process.on(sig, (name) => received.push(name));

for (const sig of ['SIGHUP', 'SIGINT', 'SIGTERM']) {
  process.kill(process.pid, sig); // kill(2) to ourselves
  await new Promise((r) => setTimeout(r, 20)); // the callback runs on a later turn of the loop
}
console.log('received in order:', received);
assert.deepEqual(received, ['SIGHUP', 'SIGINT', 'SIGTERM']);

// SIGKILL and SIGSTOP cannot be caught, so Node refuses to listen for them.
assert.throws(() => process.on('SIGKILL', () => {}), /EINVAL/);
```
<!-- /example:foundations/01-processes-and-system-calls/signal-handlers.mjs -->
<!-- example:foundations/01-processes-and-system-calls/signal-handlers.py -->
**Python** (`signal-handlers.py`)

```python
# Install handlers for SIGHUP, SIGINT and SIGTERM, send each to this process, and check delivery.
# In Python the C-level handler only sets a flag. The Python function runs between bytecodes in the main thread.
import os
import signal
import time

received = []
for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
    signal.signal(sig, lambda signum, frame: received.append(signal.Signals(signum).name))

for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
    os.kill(os.getpid(), sig)  # kill(2) to ourselves
    time.sleep(0.02)
print("received in order:", received)
assert received == ["SIGHUP", "SIGINT", "SIGTERM"]

# SIGKILL and SIGSTOP cannot be caught.
try:
    signal.signal(signal.SIGKILL, lambda *a: None)
except OSError as e:
    print("SIGKILL:", e)
else:
    raise AssertionError("SIGKILL must not be catchable")
```
<!-- /example:foundations/01-processes-and-system-calls/signal-handlers.py -->
<!-- example:foundations/01-processes-and-system-calls/signal-handlers.go -->
**Go** (`signal-handlers.go`)

```go
// Install handlers for SIGHUP, SIGINT and SIGTERM, send each to this process, and check delivery.
// In Go, signal.Notify forwards the signal to a channel. The runtime's handler does the delivery.
package main

import (
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	ch := make(chan os.Signal, 3)
	signal.Notify(ch, syscall.SIGHUP, syscall.SIGINT, syscall.SIGTERM)

	want := []syscall.Signal{syscall.SIGHUP, syscall.SIGINT, syscall.SIGTERM}
	var got []os.Signal
	for _, sig := range want {
		if err := syscall.Kill(os.Getpid(), sig); err != nil { // kill(2) to ourselves
			log.Fatal(err)
		}
		select {
		case s := <-ch:
			got = append(got, s)
		case <-time.After(time.Second):
			log.Fatalf("no delivery for %v", sig)
		}
	}
	fmt.Println("received in order:", got)
	for i, sig := range want {
		if got[i] != sig {
			log.Fatalf("got %v at position %d, want %v", got[i], i, sig)
		}
	}
}
```
<!-- /example:foundations/01-processes-and-system-calls/signal-handlers.go -->

Installing a handler changes the meaning of the signal: **the default action is gone**. A Node.js server with `process.on('SIGTERM', ...)` that never calls `process.exit` or closes its server does not stop at all on `SIGTERM`. It runs until the supervisor's timeout sends `SIGKILL`. The handler's job is to start a shutdown that ends, with a deadline. The lesson [Graceful shutdown](../../tracks/node/09-reliability/04-graceful-shutdown/README.md) builds one, and the reliability part of this handbook covers the design: stop accepting, fail the readiness check, drain in-flight requests, close pools, exit with a timer as a backstop.

### Broken pipes

`SIGPIPE` exists for command lines such as `yes | head -1`. Once `head` exits, the next write by `yes` would otherwise continue pointlessly, so the kernel kills it. For a server the default is wrong: a client that disconnects while the server writes must not kill the server. Node.js and Python ignore `SIGPIPE` at start-up, so the write returns `EPIPE` and the error goes through normal error handling. Go kills the process only for descriptors 1 and 2, which protects `mygoprogram | head`, and returns `EPIPE` for sockets and other files. The example writes to a named pipe whose reader has closed, and asserts `EPIPE` without the process dying:

<!-- example:foundations/01-processes-and-system-calls/broken-pipe.mjs -->
**Node.js** (`broken-pipe.mjs`)

```js
// Write to a pipe whose reader has gone away. Because Node.js ignores SIGPIPE, the write fails with EPIPE
// and the process lives on. A named pipe (FIFO) is used so all three languages can run the same test.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { closeSync, constants, mkdtempSync, openSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'fifo-'));
const path = join(dir, 'p');
execFileSync('mkfifo', [path]);
const reader = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK); // must exist before the writer opens
const writer = openSync(path, constants.O_WRONLY);
closeSync(reader); // nobody can read any more

let error;
try { writeSync(writer, 'hello'); } catch (e) { error = e; }
console.log('write error:', error?.code);
assert.equal(error?.code, 'EPIPE');
console.log('the process is still running');
closeSync(writer);
rmSync(dir, { recursive: true });
```
<!-- /example:foundations/01-processes-and-system-calls/broken-pipe.mjs -->
<!-- example:foundations/01-processes-and-system-calls/broken-pipe.py -->
**Python** (`broken-pipe.py`)

```python
# Write to a pipe whose reader has gone away. Because Python ignores SIGPIPE, the write fails with EPIPE
# and the process lives on. A named pipe (FIFO) is used so all three languages can run the same test.
import errno
import os
import tempfile

with tempfile.TemporaryDirectory() as d:
    path = os.path.join(d, "p")
    os.mkfifo(path)
    reader = os.open(path, os.O_RDONLY | os.O_NONBLOCK)  # must exist before the writer opens
    writer = os.open(path, os.O_WRONLY)
    os.close(reader)  # nobody can read any more

    try:
        os.write(writer, b"hello")
    except BrokenPipeError as e:
        print("write error:", errno.errorcode[e.errno])
        assert e.errno == errno.EPIPE
    else:
        raise AssertionError("expected EPIPE")
    print("the process is still running")
    os.close(writer)
```
<!-- /example:foundations/01-processes-and-system-calls/broken-pipe.py -->
<!-- example:foundations/01-processes-and-system-calls/broken-pipe.go -->
**Go** (`broken-pipe.go`)

```go
// Write to a pipe whose reader has gone away. For descriptors other than 1 and 2, the Go runtime
// lets the write fail with EPIPE and the process lives on. (A broken pipe on stdout or stderr kills the program.)
// A named pipe (FIFO) is used so all three languages can run the same test.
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
	reader, err := syscall.Open(path, syscall.O_RDONLY|syscall.O_NONBLOCK, 0) // must exist before the writer opens
	if err != nil {
		log.Fatal(err)
	}
	writer, err := syscall.Open(path, syscall.O_WRONLY, 0)
	if err != nil {
		log.Fatal(err)
	}
	syscall.Close(reader) // nobody can read any more

	_, err = syscall.Write(writer, []byte("hello"))
	fmt.Println("write error:", err)
	if !errors.Is(err, syscall.EPIPE) {
		log.Fatalf("expected EPIPE, got %v", err)
	}
	fmt.Println("the process is still running")
	syscall.Close(writer)
}
```
<!-- /example:foundations/01-processes-and-system-calls/broken-pipe.go -->

The same program in C, or any language that does not ignore `SIGPIPE`, would terminate silently on the `write`. If you call `write` on a socket from a C extension, or embed a server library written in C, pass `MSG_NOSIGNAL` to `send`, or ignore the signal.

### Differences that matter

- **`SIGINT` is a different event in Python.** It becomes an exception, so a `try/finally` or a context manager runs on Ctrl-C, and a broad `except Exception` does not swallow it (`KeyboardInterrupt` derives from `BaseException`). `SIGTERM` does nothing of the sort, so Python services install a handler for it that raises `SystemExit`, or stop a loop.
- **Go needs `Notify` before the signal arrives.** Signals that arrive before the call get the runtime's default. Register early in `main`, before starting servers.
- **Node.js runs handlers on the event loop.** A handler cannot run while a synchronous function has the thread, so a `while(true)` loop can only be ended by `SIGKILL`.
- **Threads.** A process-wide signal goes to any thread that does not block it. Python delivers it to the main thread only. Go picks any thread and hands it to the channel.

## Failure modes

| Symptom | Cause | Fix |
|---|---|---|
| Container stops only after 10 or 30 seconds, exit code 137 | The process is PID 1 and the kernel drops the default `SIGTERM` action for it (Node.js and Python programs without their own handler). Or a shell or `npm` wrapper did not forward the signal. | Install a handler that exits. Start the program with `exec`, or run it without a wrapper. Add an init process (`docker run --init`, `tini`). |
| Exit code 143 on every deploy | No handler: the process was killed by `SIGTERM` in the middle of requests. | Handle `SIGTERM` and drain, then exit 0. |
| Thousands of `<defunct>` entries in `ps`, later `fork: Resource temporarily unavailable` | The parent spawns children and never waits, or PID 1 does not reap orphans. | Call `wait` for every child (`Popen.wait()` in Python, `cmd.Wait()` in Go). Use an init process as PID 1. |
| Child process hangs, parent hangs | Pipe deadlock: the parent waits for exit and the child blocks writing to a full stdout or stderr pipe. Or the parent did not close the child's stdin. | Read stdout and stderr while waiting. Close stdin. Or redirect to a file or `/dev/null`. |
| Process dies silently with no log line when a client disconnects | `SIGPIPE` on a runtime or library that does not ignore it (C extension, Go writing to stdout) | Ignore `SIGPIPE`, or use `MSG_NOSIGNAL`. In Go, write to sockets, not descriptor 1. |
| `Error: write EPIPE` or `BrokenPipeError: [Errno 32] Broken pipe` in logs | Writing to a peer that has closed. Expected under load. | Handle it per connection. Do not treat it as a server failure. |
| Logs missing after a crash | Block-buffered stdout to a pipe (Python), not flushed before `SIGKILL` | `PYTHONUNBUFFERED=1`, `print(..., flush=True)`, or `logging` with a `StreamHandler`. |
| Process stays in `D` state, `kill -9` has no effect | Waiting on storage, often a hung NFS mount or a failing disk | Fix the storage. Check `dmesg`, `cat /proc/PID/stack` (root) and the mount. |
| `spawn E2BIG`, `Argument list too long` | Arguments plus environment exceed `ARG_MAX` | Pass data through stdin or a file, not arguments. |
| `Error: spawn ENOENT` in Node.js | The executable or its `cwd` is missing, or it is not in `PATH`. The message hides which. | Check both the command and the `cwd` option. Use an absolute path. |
| Child sees secrets it should not | Default inheritance of the full environment | Pass an explicit `env`. |
| `strace: Operation not permitted` on attach | `ptrace_scope`, a missing capability or a seccomp profile in the container | Run as the same user with `kernel.yama.ptrace_scope=0`, or add `SYS_PTRACE` to a debug container. |

## Production checklist

- The process handles `SIGTERM` and exits within the supervisor's grace period (default 30 s in Kubernetes via `terminationGracePeriodSeconds`, 10 s for `docker stop`). The handler stops accepting work, drains and exits 0.
- The container command is `exec`-form (`CMD ["node", "server.js"]`), not a shell string. The container has an init process if the service spawns children.
- Exit codes are meaningful: 0 for a clean stop, non-zero for a failure, and the supervisor alerts on 137, not only on a restart count.
- `SIGHUP` either reloads configuration or does nothing on purpose. It must not kill a service that runs under `nohup` or a terminal multiplexer.
- Children are waited for and their stdout and stderr are read. Each child runs with an explicit, minimal environment and with a timeout that ends in `SIGKILL` after `SIGTERM`.
- No secret travels in `argv`. Secrets in the environment are acceptable only if the same user cannot be an adversary. Otherwise use files with `0400` permissions or a secret manager.
- Logs go to stdout and stderr, one line per event, flushed at each line.
- Whoever runs the service can attach `strace -f -p` (or `perf trace`) in staging, and the runbook says which calls to look for: `accept4` not returning, `epoll_wait` spinning, `futex` waits, `openat` failing.
- Alerts exist for the process count (`kernel.pid_max` usage) and for zombie processes (`ps -eo stat | grep -c Z`, or the `node_processes_state` metric of the optional `processes` collector of `node_exporter`).

## Exercises

1. Run `strace -f -c node -e 0`, `strace -f -c python3 -c 0` and `strace -f -c ./your-go-binary`. Compare the totals, then repeat with `-e trace=file` and list which files the runtimes open at start-up.
2. Write a three-line server in your language that accepts one connection and sends back `hello`. Run it under `strace -T -e trace=network,read,write` and find the system call that blocks while waiting for a client. Which call does it return from, and how long did it wait?
3. Start `sleep 100` in a shell, then from another terminal send it `SIGSTOP`, look at the `STAT` column of `ps`, send `SIGCONT`, and then `SIGTERM`. Repeat with `SIGKILL`. In a second shell run `sh -c 'sleep 100; true'` and send `SIGTERM` to the shell only. Find the surviving `sleep` and its parent.
4. Change `default-death` so the child installs a `SIGTERM` handler that prints a line and keeps running. Show that the parent now needs `SIGKILL`. Then change the handler to exit with code 0 and observe the exit code instead of the signal.
5. Write a program that spawns 200 children that exit at once and does not wait for them, and watch `ps -eo stat,comm | grep -c Z`. Fix it in each language (in Python, `subprocess.Popen` and `wait()`, in Go `cmd.Wait()`), and explain why the Node.js version never shows zombies.
6. Write a small supervisor: it starts a command, forwards `SIGTERM` and `SIGINT` to it, waits for its exit, and exits with the child's code (or `128 + n` if it was killed by signal `n`). Test it with `sh -c 'sleep 30'` and with a child that ignores `SIGTERM`: after a 2-second deadline the supervisor sends `SIGKILL`. This is what `tini` does, in 30 lines.

The lessons [Graceful shutdown](../../tracks/node/09-reliability/04-graceful-shutdown/README.md) and [Streams](../../tracks/node/03-node/03-streams/README.md) practice shutdown handling and pipes. The project [reverse-proxy](../../projects/reverse-proxy/README.md) needs signal-based reload and graceful drain, and [cron-scheduler](../../projects/cron-scheduler/README.md) starts and supervises child processes.

## Check yourself

<details>
<summary>Why can a process not call a kernel function directly?</summary>

The CPU runs it in user mode, which forbids access to hardware and to other processes' memory, and the kernel's code is mapped only in kernel mode. The one way across is the `syscall` instruction, which jumps to an entry point the kernel set at boot and switches the privilege level. The kernel then validates every argument, so a process can only use resources it was given, named by descriptor numbers in its own table.
</details>

<details>
<summary>A Node.js server has <code>process.on('SIGTERM', () => console.log('bye'))</code> and nothing else. What happens on <code>kill PID</code>?</summary>

The handler prints "bye" and the process keeps running. Installing a handler removes the default "terminate" action, and nothing in the handler stops the server or the event loop. The process ends only when the supervisor escalates to `SIGKILL`, which cannot be caught.
</details>

<details>
<summary>What is a zombie process, and why does <code>kill -9</code> not remove it?</summary>

It is a child that has exited, whose parent has not yet called `wait`. The kernel keeps its PID and exit status in the process table so the parent can read them. It is already dead, so no signal has any effect. Calling `wait` in the parent, or the parent exiting so that PID 1 adopts and reaps the child, removes it.
</details>

<details>
<summary>The exit status of a command is 137. What probably happened?</summary>

137 is 128 + 9, so the process was killed by `SIGKILL`. In a container that is usually the kernel's out-of-memory killer or the runtime's `SIGKILL` after the grace period expired without a clean stop. The cause appears in `dmesg` (`Out of memory: Killed process`) or in the container's `OOMKilled` flag.
</details>

<details>
<summary>Why does <code>docker stop</code> take 10 seconds for a container that runs <code>sh -c "node server.js"</code>?</summary>

`SIGTERM` goes to PID 1, which is the shell. The shell does not forward it to `node`, and as PID 1 with no handler it does not die from it either. After the 10-second timeout Docker sends `SIGKILL`. Starting the program with `exec node server.js`, or in exec form in the `CMD`, makes `node` the PID 1 that receives the signal, provided it handles it.
</details>

<details>
<summary>Why is a read of the clock cheaper than a read of a file?</summary>

On Linux the clock read can be served by the vDSO, a piece of kernel code mapped into user space, which reads a time value the kernel keeps updated, and needs no switch to kernel mode. A file read is a real system call, with the mode switch, argument validation and page-cache lookup, and a few hundred nanoseconds at minimum.
</details>

<details>
<summary>A parent starts a child with <code>cat</code> and a stdin pipe, writes data, and waits. Why does it hang?</summary>

`cat` reads until end of file, which it only sees when every write end of the pipe is closed. The parent still holds the write end open, so `cat` waits for more input and the parent waits for `cat` to exit. Closing the child's stdin (`child.stdin.end()`, `communicate()`, or passing a reader that ends) breaks the cycle.
</details>

## References

Specifications and manual pages:

- [`syscalls(2)`](https://man7.org/linux/man-pages/man2/syscalls.2.html): the list of Linux system calls. [`syscall(2)`](https://man7.org/linux/man-pages/man2/syscall.2.html) describes the calling convention per architecture.
- [`fork(2)`](https://man7.org/linux/man-pages/man2/fork.2.html), [`execve(2)`](https://man7.org/linux/man-pages/man2/execve.2.html), [`wait(2)`](https://man7.org/linux/man-pages/man2/wait.2.html), [`clone(2)`](https://man7.org/linux/man-pages/man2/clone.2.html) and [`exit_group(2)`](https://man7.org/linux/man-pages/man2/exit_group.2.html)
- [`signal(7)`](https://man7.org/linux/man-pages/man7/signal.7.html): signal numbers, default actions, delivery, and the PID 1 rule. [`kill(2)`](https://man7.org/linux/man-pages/man2/kill.2.html) and [`sigaction(2)`](https://man7.org/linux/man-pages/man2/sigaction.2.html).
- [`vdso(7)`](https://man7.org/linux/man-pages/man7/vdso.7.html), [`proc(5)`](https://man7.org/linux/man-pages/man5/proc.5.html) (`/proc/PID/status`, `fd`, `environ`, `limits`) and [`strace(1)`](https://man7.org/linux/man-pages/man1/strace.1.html)
- [POSIX.1-2024, `wait` and Signal Concepts](https://pubs.opengroup.org/onlinepubs/9799919799/functions/wait.html)

Language documentation:

- [Node.js `process`: signal events](https://nodejs.org/docs/latest-v22.x/api/process.html#signal-events) and [`child_process`](https://nodejs.org/docs/latest-v22.x/api/child_process.html)
- [Python `signal`](https://docs.python.org/3.12/library/signal.html) and [`subprocess`](https://docs.python.org/3.12/library/subprocess.html)
- [Go `os/signal`](https://pkg.go.dev/os/signal) and [`os/exec`](https://pkg.go.dev/os/exec)

Books and articles:

- Michael Kerrisk, *The Linux Programming Interface*, No Starch Press, 2010. Chapters 24 to 28 (processes) and 20 to 22 (signals).
- Brendan Gregg, *Systems Performance*, 2nd edition, Addison-Wesley, 2020. Chapter 3 (operating systems) and the `strace` and `perf trace` sections.
