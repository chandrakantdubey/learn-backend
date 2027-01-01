# JSON at the boundaries

`encoding/json` is lenient by default in ways that matter at a trust boundary. It ignores unknown fields (so a typo like `"emial"` silently does nothing), it accepts trailing data after the first value, and when encoding it escapes `<`, `>` and `&` as `\u003c` and similar, which breaks signatures and surprises clients. Be strict on input and deliberate on output.

## Concepts

- `json.NewDecoder(r)` plus `dec.DisallowUnknownFields()` rejects unknown object keys when decoding into a struct.
- After `dec.Decode(&v)`, a second `dec.Decode(&struct{}{})` returning `io.EOF` proves there was nothing else in the input. Anything else means trailing data.
- Decoding JSON `null` into a struct is not an error: it leaves the struct unchanged. Check for it when a body is required.
- `json.Marshal` sorts map keys but escapes HTML characters. An `Encoder` with `SetEscapeHTML(false)` does not. `Encode` adds a newline, which you may need to trim.

## Your task

- `DecodeStrict(data []byte, dst any) error` decodes one JSON value into `dst`. It returns an error for invalid JSON, unknown fields, trailing data (anything except whitespace after the value), and a top-level `null` (`ErrNull`). Use `errors.Is(err, ErrTrailingData)` for the trailing-data case.
- `DecodeObject(data []byte) (map[string]any, error)` returns the top-level JSON object, or `ErrNotObject` if the value is valid JSON but not an object (an array, string, number, `null`). Trailing data is rejected here too.
- `Canonical(v any) ([]byte, error)` returns compact JSON with sorted map keys, **no** HTML escaping and no trailing newline. Struct fields keep their declared order.

## Run

```bash
npm run go -- check 01.03
```

Background: [Node.js version](../../../node/01-javascript/03-json-boundaries/README.md), [`encoding/json`](https://pkg.go.dev/encoding/json).
