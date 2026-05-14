**Node.js under the hood (concise notes)**

Node.js is an asynchronous, event-driven JavaScript runtime built on the V8 engine. It is implemented as a C++ application that embeds V8 and exposes system capabilities through native libraries.

---

**CPU and machine code**

CPUs execute machine code specific to an architecture (x86, x64, ARM64, ARM32, MIPS, IA-32). Binaries are not portable across architectures without recompilation or emulation.

---

**Language execution levels**

Machine code runs directly on the CPU.

Assembly language is a readable form of machine instructions. Assembler → object files → linker → executable (OS + CPU specific).

C/C++ are compiled ahead of time into native binaries tied to a target OS and architecture.

JavaScript and Python are high-level languages executed by runtimes using interpretation plus JIT compilation.

---

**Executable discovery**

The OS locates executables (e.g. `node`) by searching directories listed in the `PATH` environment variable.

---

**JavaScript execution model**

Source code → parsing → AST → bytecode / intermediate representation → JIT compilation of hot paths → optimized machine code. Execution is dynamic and runtime-optimized.

---

**V8 engine**

V8 is a JavaScript and WebAssembly engine written in C++. It implements ECMAScript and provides:

* Parsing and execution
* JIT compilation and optimization
* Garbage collection and memory management

V8 does not handle I/O, networking, timers, or filesystem access.

---

**Node.js native components**

Node.js layers system functionality on top of V8 using native libraries:

* libuv: event loop, async I/O, thread pool
* OpenSSL: cryptography and TLS
* zlib: compression
* c-ares: async DNS
* llhttp: HTTP parsing
* npm: package management (CLI)

---

**libuv**

libuv is a C library providing:

* Event loop
* Non-blocking network and file I/O
* Timers and scheduling
* DNS resolution
* Pipes and streams
* Child processes and signals
* Worker thread pool (default size: 4, configurable via `UV_THREADPOOL_SIZE`)

---

**System stack**

Hardware → Operating system → Processes (Node.js, databases, services)

Node.js process internals:

* V8 (JS execution)
* Event loop (task orchestration)
* libuv (OS abstraction)
* Native modules (HTTP, crypto, compression)

---

**Concurrency and execution model**

JavaScript in Node.js runs on a single main thread:

* Call stack execution
* Event loop coordination

Blocking synchronous code blocks the entire process.

---

**Offloading work**

* Network I/O: handled asynchronously by the OS
* File system, DNS, crypto, compression: offloaded to libuv thread pool
* CPU-heavy tasks must be explicitly moved off the main thread (e.g. worker threads)

---

**Execution flow**

Outbound:
JavaScript → V8 → event loop → libuv → OS → hardware

Inbound:
Hardware → OS → libuv → event loop → V8 → JavaScript callbacks/promises

The Node.js process remains alive while the event loop has pending work.

---

**Core principle**

V8 and the event loop run on a single thread. Do not block it. Node.js scalability comes from non-blocking I/O and minimizing main-thread work.
