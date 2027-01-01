# Foundations: how a server runs

A backend service is a process that the operating system schedules, feeds with bytes through file descriptors, limits with memory and CPU quotas, and stops with signals. Most production puzzles that look like application bugs start here: a server that stops accepting connections because it ran out of descriptors, a container killed for using memory the heap profile does not show, a deploy that drops requests because the process ignored `SIGTERM`, a file that is empty after a power cut. This part explains those mechanisms with real `strace` and `/proc` output and runnable code in Node.js, Python and Go.

## How to read this part

Read chapters 1 and 2 first: processes, system calls and file descriptors are the vocabulary of every later chapter, including the networking part. Chapters 3 and 4 (memory, files and durability) can be read in either order. Chapters 5 and 6 (concurrency models and shared state) explain why Node.js, Python and Go look so different when they serve many requests at once. Chapter 7 puts it all inside a container. The examples use Linux interfaces such as `/proc`; most ideas carry over to macOS, but the commands and files differ.

## Chapters

<!-- generated:chapters -->
- **1.** [Processes, the kernel and system calls](01-processes-and-system-calls.md)
- **2.** [File descriptors and I/O](02-file-descriptors-and-io.md)
- **3.** [Memory](03-memory.md)
- **5.** [Concurrency models](05-concurrency-models.md)
- **6.** [Shared state](06-shared-state.md)
<!-- /generated:chapters -->

## Lessons

The language-specific modules 01 to 03 of each track practice this part: data and errors, async or concurrency, and runtime, files and I/O. See the [Node.js](../../tracks/node/README.md), [Python](../../tracks/python/README.md) and [Go](../../tracks/go/README.md) tracks.
