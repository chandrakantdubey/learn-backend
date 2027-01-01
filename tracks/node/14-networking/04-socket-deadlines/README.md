# Socket deadlines

A blocking network call with no deadline can wait forever: a peer that accepts a connection and then says nothing holds your thread, your socket and your caller for as long as the kernel allows, which is often hours. Every connect, read and write needs a time limit, and a request that makes several calls needs one limit shared by all of them. This lesson builds the small toolkit for that: a deadline value, reads that stop at a deadline, and a request helper that spends one budget across connect, write and read.

## Concepts

- **Timeout versus deadline.** A timeout is a duration for one operation. A deadline is a point in time for the whole job. If three operations each get a 1 s timeout, the job can take 3 s. With one deadline, each operation gets whatever is left (`remaining`), so the total stays bounded. Passing the deadline down through every call is called deadline propagation.
- **Three different ways a read can fail.** They need different handling, so never merge them:
  - *Timeout*: nothing wrong was observed, the peer is just slow. The connection may still be fine and the bytes that did arrive are still valid.
  - *Closed* (EOF): the peer called close or shutdown and sent a FIN. If EOF arrives after a complete message it is a clean end. If it arrives in the middle of a message, the message is truncated, and the bytes received so far are reported as `partial`.
  - *Reset* (RST): the peer (or a middlebox) aborted the connection, for example by closing a socket that still had unread data, or after a crash. Buffered data is discarded and the error is `ECONNRESET`. Retrying on a fresh connection is usually right.
- **TCP is a byte stream.** One `write` on the sender can arrive as several chunks, and several writes can arrive as one. A reader therefore keeps a buffer: bytes beyond the current request stay for the next call, and bytes received before a timeout are not thrown away.
- **Bound everything you buffer.** A line reader that waits for `\n` without a limit lets a peer make you allocate until you run out of memory. Enforce `maxLength`.
- **A timed-out write leaves the stream in an unknown state.** Some of the bytes may be sent. Close the connection instead of reusing it.
- **A sub-budget.** `child` gives one step (for example connect) at most a fixed share without ever exceeding what the parent has left.

## Semantics (all languages)

- A deadline is created from a duration and a clock. The clock is injectable so tests can move time without sleeping. `remaining` is never negative. A deadline is expired when nothing remains. A negative duration gives an already expired deadline.
- `child(d)` returns a deadline with `min(d, parent.remaining())` left, on the same clock. The parent is not changed.
- Reads loop over the same steps, in this order:
  1. If the buffer already satisfies the request, return it, even when the deadline is expired.
  2. If the connection failed earlier (reset or another error), raise the same error again.
  3. If the peer closed, raise the closed error. Its `partial` is every buffered byte, which is removed from the buffer. With nothing buffered, `partial` is empty. Repeating the read raises the closed error again with an empty `partial`.
  4. If the deadline is expired, raise the deadline error without touching the socket.
  5. Otherwise wait for more bytes for at most `remaining`, then go back to step 1. When the wait runs out, raise the deadline error. Bytes that arrived stay buffered, and the reader can be used again with a new deadline.
- A read error that is `ECONNRESET` becomes the reset error. Any other socket error is passed through unchanged.
- The line reader splits on `\n` and removes one `\r` before it. It returns the line without the terminator. `maxLength` counts the bytes before `\n` (including a `\r`). If the buffered bytes before the first `\n`, or all buffered bytes when there is no `\n` yet, exceed `maxLength`, raise the line-too-long error immediately, without waiting for more data.
- Bytes are decoded as UTF-8 for lines.

## Your task

Implement `exercise.mjs`. The error classes are provided: `DeadlineError` (`code` `'DEADLINE'`), `ClosedError` (`code` `'PEER_CLOSED'`, property `partial`, a `Buffer`), `ResetError` (`code` `'RESET'`) and `LineTooLongError` (`code` `'LINE_TOO_LONG'`). Times are in milliseconds.

- `deadlineAfter(ms, now = Date.now)` returns `{ at, remaining(), expired(), child(ms) }`. `at` is `now() + ms`.
- `createReader(socket)` returns `{ readExactly(n, deadline), readLine(deadline, { maxLength = 1024 } = {}) }`. It attaches its own listeners to the socket when it is created, so call it once per socket, before data can be lost. `readExactly` resolves with a `Buffer` of exactly `n` bytes (`n = 0` resolves with an empty buffer). `readLine` resolves with a string. Both follow the steps in "Semantics". The wait in step 5 uses a real `setTimeout` of `deadline.remaining()` ms and must clear it when it finishes.
- `writeAll(socket, data, deadline)` resolves once the data has been handed to the operating system (the callback of `socket.write`). If the deadline is already expired it rejects with `DeadlineError` without writing. If the deadline passes first it rejects with `DeadlineError` (the socket is left open, the caller closes it). `ECONNRESET` and `EPIPE` become `ResetError`. Clear your timer in every case.
- `connectWithin(host, port, deadline)` resolves with a connected `net.Socket`. If the deadline is already expired it rejects with `DeadlineError` without dialing. If it passes before the connection is established, destroy the socket and reject with `DeadlineError`. Other errors, such as `ECONNREFUSED`, are passed through unchanged.
- `request(host, port, payload, deadline)` connects, writes `payload`, reads one line and resolves with it. One `deadline` covers all three steps. It always destroys the socket before returning or throwing, including on failure. Errors from the steps are passed through (`DeadlineError`, `ClosedError`, `ResetError`).

## Run

```bash
npm run node -- check 14.04
```

## Going deeper

This lesson in other languages: [Python](../../../python/14-networking/04-socket-deadlines/README.md), [Go](../../../go/14-networking/04-socket-deadlines/README.md). Background: [networking concepts](../../../../curriculum/networking/README.md).
