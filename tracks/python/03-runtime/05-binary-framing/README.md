# Length-prefixed binary frames

TCP is a byte stream, not a message stream. One `send` of 100 bytes can arrive as two reads of 50, and two sends can arrive glued together. Protocols add **framing**: here, a 4-byte big-endian length followed by that many payload bytes.

```text
00 00 00 05  68 65 6c 6c 6f      -> payload b"hello"
```

## Your task

- `encode_frame(payload)` returns the length prefix plus the payload.
- `FrameDecoder(max_size=1_048_576)` with `feed(data)` returning a list of every payload completed by the new bytes (possibly empty, possibly several). Partial frames are buffered for the next call. A zero-length frame is valid and yields `b""`.
- If a length prefix announces more than `max_size`, raise `FrameError` as soon as the 4 header bytes are known. Do not wait for, or buffer, the oversized payload. An attacker could otherwise make you allocate gigabytes.
- Handle every split point: the test feeds one byte at a time.

## Run

```bash
npm run py -- check 03.05
```

Background: [JavaScript version](../../../node/03-node/05-binary-framing/README.md), [TCP, UDP and bytes cheat sheet](../../../../docs/cheatsheets/tcp-udp-bytes.md).
