# A UTF-8 decoder and encoder

Text on the wire is bytes. UTF-8 turns each Unicode code point into one to four bytes, and every service that reads user input, files or network data has to turn those bytes back into code points. Input is untrusted: a decoder that accepts overlong encodings or surrogates has been used to bypass path and security filters, and a decoder that crashes on one bad byte loses the whole message. In this lesson you write the encoder and decoder by hand, without the language's built-in decoder.

## Concepts

**Byte layout.** A code point `U+XXXX` is stored in the fewest bytes that fit it:

```text
U+0000..U+007F     0xxxxxxx
U+0080..U+07FF     110xxxxx 10xxxxxx
U+0800..U+FFFF     1110xxxx 10xxxxxx 10xxxxxx
U+10000..U+10FFFF  11110xxx 10xxxxxx 10xxxxxx 10xxxxxx
```

**What is not valid.** A scalar value is a code point that is not a surrogate (`U+D800..U+DFFF`) and is at most `U+10FFFF`. A decoder must reject:

- a continuation byte (`80..BF`) or a byte `F5..FF` where a sequence should start, and the lead bytes `C0` and `C1`, which could only start overlong two-byte forms;
- overlong forms, such as `E0 80 80` for `U+0000`, because each code point has exactly one valid encoding;
- surrogates, such as `ED A0 80` for `U+D800`;
- values above `U+10FFFF`, such as `F4 90 80 80`;
- truncated sequences: a lead byte followed by too few continuation bytes, either because a non-continuation byte came first or because the input ended.

**Valid ranges of the second byte.** All of the rules above are checked by narrowing the allowed range of the byte after the lead, and later bytes always allow `80..BF`:

| Lead byte | Second byte | Why |
|---|---|---|
| `E0` | `A0..BF` | no overlong three-byte forms |
| `ED` | `80..9F` | no surrogates |
| `F0` | `90..BF` | no overlong four-byte forms |
| `F4` | `80..8F` | nothing above `U+10FFFF` |
| other leads | `80..BF` | |

**Replacement and the maximal subpart.** In replacement mode, each ill-formed sequence becomes one `U+FFFD`. The Unicode standard (and the WHATWG Encoding Standard, which browsers follow) defines the ill-formed sequence as the *maximal subpart*: the longest prefix of the bytes that could still begin a valid sequence. The byte that broke the sequence is not part of it. It is read again as the start of the next item. Examples:

```text
E2 82 41     -> U+FFFD U+0041        E2 82 is one maximal subpart
E2 82 C3 A9  -> U+FFFD U+00E9        the C3 that ends it starts the next character
41 E2 82 EOF -> U+0041 U+FFFD        truncated at the end of input: one replacement
E0 80 80     -> U+FFFD U+FFFD U+FFFD E0 cannot be followed by 80, so E0 stands alone
ED A0 80     -> U+FFFD U+FFFD U+FFFD the same for surrogates
C0 80        -> U+FFFD U+FFFD        C0 is never a valid lead
```

Because each byte is judged by the bytes before it, the decoder is a small state machine: the number of continuation bytes still needed, the partial code point, and the allowed range for the next byte. That state is also what makes **incremental decoding** possible. A network read can end in the middle of a character, so the decoder keeps its state between `write` calls and emits a code point only when it is complete. Only `end` decides that a pending sequence is truncated.

**Byte offsets.** A strict (fatal) decoder reports where the problem is: the offset, counted from the first byte ever given to the decoder since it was created or last ended, of the first byte of the maximal subpart.

## Your task

Edit `exercise.go`. The error type is provided; implement the rest.

```go
var ErrInvalidCodePoint = errors.New("not a Unicode scalar value")

type DecodeError struct{ Offset int }   // implements error, provided in the starter

func Encode(codePoints []rune) ([]byte, error)          // wraps ErrInvalidCodePoint
func Decode(data []byte, fatal bool) ([]rune, error)    // *DecodeError in fatal mode

type Decoder struct{ /* your state */ }
func NewDecoder(fatal bool) *Decoder
func (d *Decoder) Write(chunk []byte) ([]rune, error)
func (d *Decoder) End() ([]rune, error)
```

In fatal mode `Write` and `End` return the code points decoded before the bad sequence together with a `*DecodeError` (`errors.As` must find it). `Encode` returns `nil` bytes and an error that satisfies `errors.Is(err, ErrInvalidCodePoint)`. Use `[]rune` for code points, but do not use `unicode/utf8` or `string(rune)` in the solution: the point is to write the byte logic yourself (the tests use them as the reference).

Behaviors (all of them are tested):

- **Encoding.** Each code point becomes its shortest UTF-8 form. `encode` of an empty list returns no bytes. A value that is not a scalar value (negative, a surrogate, above `U+10FFFF`, or not an integer) is an error and nothing is returned.
- **Decoding, replacement mode** (the default). Follow the maximal subpart rule above. `U+FEFF` is an ordinary code point: do not strip a byte order mark. The result never contains a surrogate and re-encoding it always gives valid UTF-8.
- **Decoding, fatal mode.** Instead of emitting `U+FFFD`, fail with a decode error that carries `offset` (defined above). Valid input decodes the same in both modes.
- **Incremental decoder.** `write(chunk)` returns the code points completed by that chunk, possibly none. Any way of splitting the input into chunks, including empty chunks and one byte per chunk, gives exactly the same output as decoding the whole input at once. A byte that ends a pending sequence is processed again as the start of a new one, even when it arrives in the next chunk. `end()` returns one `U+FFFD` (or fails in fatal mode, with the offset of the start of the truncated sequence) if a sequence is pending, and nothing otherwise. After `end()`, or after a fatal error, the decoder starts over with offset 0 and can be reused. In fatal mode the bytes after the error in the same chunk are discarded.
- The one-shot decode function is the incremental decoder fed the whole input followed by `end()`.

In the tests, the decoder is compared with the language's built-in decoder on thousands of generated byte strings, valid and hostile, split into random chunks.

## Run

```bash
npm run go -- check 15.01
```

## Same lesson in other languages

- [Node.js](../../../node/15-text/01-utf8-decoder/README.md)
- [Python](../../../python/15-text/01-utf8-decoder/README.md)
- [Go](../../../go/15-text/01-utf8-decoder/README.md)

Handbook part: [Text and regular expressions](../../../../curriculum/text/README.md).

## Going deeper

- [Unicode Standard, chapter 3, section 3.9 "Unicode Encoding Forms"](https://www.unicode.org/versions/latest/core-spec/chapter-3/) (Table 3-7 lists the well-formed byte sequences, and the text on U+FFFD replacement defines the maximal subpart).
- [WHATWG Encoding Standard: UTF-8 decoder](https://encoding.spec.whatwg.org/#utf-8-decoder).
- [RFC 3629: UTF-8](https://www.rfc-editor.org/rfc/rfc3629).
