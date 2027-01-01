# Length-prefixed binary frames

TCP is a byte stream, not a message stream. One `Write` of 100 bytes can arrive as two reads of 50, and two writes can arrive glued together. Protocols add **framing**: here, a 4-byte big-endian length followed by that many payload bytes.

```text
00 00 00 05  68 65 6c 6c 6f      -> payload "hello"
```

## Your task

- `EncodeFrame(payload []byte) []byte` returns the length prefix plus the payload.
- `NewDecoder(maxSize int) *Decoder` with `Feed(data []byte) ([][]byte, error)`, returning every payload completed by the new bytes (possibly none, possibly several). Partial frames are buffered for the next call. A zero-length frame is valid and yields an empty, non-nil slice. Pass `0` for `maxSize` to mean the default of 1 MiB.
- If a length prefix announces more than `maxSize`, return `ErrFrameTooLarge` as soon as the 4 header bytes are known. Do not wait for, or buffer, the oversized payload.
- Handle every split point: the test feeds one byte at a time. Returned payloads must not alias your internal buffer.

## Run

```bash
npm run go -- check 03.05
```

Background: [JavaScript version](../../../node/03-node/05-binary-framing/README.md), [TCP, UDP and bytes cheat sheet](../../../../docs/cheatsheets/tcp-udp-bytes.md).
