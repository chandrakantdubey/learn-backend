# Text, encodings and regular expressions

Every backend reads text it did not write: request lines, headers, JSON bodies, log lines, file names, user names. Text reaches a program as bytes, and many production bugs come from a wrong guess about how those bytes map to characters, how a value must be escaped for the place it lands in, or what a pattern does on input that is longer or stranger than the test data. This part covers the byte-level and character-level facts, the encodings used on the wire, regular expressions from syntax to engine internals, the data formats that carry text, and dates and times.

## How to read this part

Read the chapters in order the first time, because each one uses the terms of the one before it. Chapters 1 and 2 stand on their own and are the base for the HTTP part. Chapters 3 to 8 go from writing patterns to knowing when not to write them, and chapter 7 needs only the idea of a quantifier from chapter 3. Every chapter has runnable examples in Node.js, Python and Go that assert their own results, and exercises at the end. Run the examples, change them and break them.

## Chapters

<!-- generated:chapters -->
- **7.** [Catastrophic backtracking and ReDoS](07-catastrophic-backtracking.md)
<!-- /generated:chapters -->

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| A UTF-8 decoder and encoder | [15.01](../../tracks/node/15-text/01-utf8-decoder/README.md) | [15.01](../../tracks/python/15-text/01-utf8-decoder/README.md) | [15.01](../../tracks/go/15-text/01-utf8-decoder/README.md) |
| A regular expression cookbook | [15.02](../../tracks/node/15-text/02-regex-cookbook/README.md) | [15.02](../../tracks/python/15-text/02-regex-cookbook/README.md) | [15.02](../../tracks/go/15-text/02-regex-cookbook/README.md) |
| A Thompson NFA matcher | [15.03](../../tracks/node/15-text/03-nfa-matcher/README.md) | [15.03](../../tracks/python/15-text/03-nfa-matcher/README.md) | [15.03](../../tracks/go/15-text/03-nfa-matcher/README.md) |
| Regular expression safety | [15.04](../../tracks/node/15-text/04-regex-safety/README.md) | [15.04](../../tracks/python/15-text/04-regex-safety/README.md) | [15.04](../../tracks/go/15-text/04-regex-safety/README.md) |
| A tokenizer and parser for filter expressions | [15.05](../../tracks/node/15-text/05-tokenizer/README.md) | [15.05](../../tracks/python/15-text/05-tokenizer/README.md) | [15.05](../../tracks/go/15-text/05-tokenizer/README.md) |
<!-- /generated:lessons -->
