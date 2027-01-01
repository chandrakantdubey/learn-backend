# Set-Cookie and Cookie headers

A cookie is two headers with strict grammars. The server sends `Set-Cookie` with a name, a value and attributes. The browser stores the cookie and sends back `Cookie: name=value; name2=value2`, with no attributes. Most cookie bugs are header bugs: a value with a `;` that starts a new attribute, a value with a newline that injects a second header, a `SameSite=None` cookie the browser silently drops because it lacks `Secure`, or a server that reads the wrong one of two cookies with the same name. In this lesson you write a serializer that refuses to produce a bad header and a parser that reads the `Cookie` header without guessing.

The lesson follows RFC 6265 and, where noted, the rfc6265bis draft (cookie name prefixes, `SameSite`, size limits) plus the `Partitioned` attribute from the CHIPS specification. Sessions, ids and storage are in [07.02 cookies and sessions](../../07-security/02-cookies-and-sessions/README.md). This lesson is only about the header format and its rules.

## Concepts

- **Name** is an HTTP token: one or more of `A-Z a-z 0-9 ! # $ % & ' * + - . ^ _ ` | ~`. Space, `;`, `=`, `,`, quotes, parentheses, control characters and non-ASCII bytes are not allowed.
- **Value** is a sequence of *cookie-octets*: ASCII `0x21`, `0x23-0x2B`, `0x2D-0x3A`, `0x3C-0x5B`, `0x5D-0x7E`. That excludes control characters, space, `"`, `,`, `;`, `\` and everything above `0x7E`. The whole value may be wrapped in one pair of double quotes, and the quotes are part of the value. `=` is allowed inside a value, so base64 padding works. A serializer does no encoding. If you need arbitrary text, encode it first (percent-encoding or base64url).
- **Injection**: `;` ends the value and starts an attribute, and `\r` or `\n` ends the header line. A serializer that does not reject them lets attacker-controlled data add attributes or whole headers.
- **Attributes**: `Expires` (an IMF-fixdate such as `Sun, 06 Nov 1994 08:49:37 GMT`, always GMT), `Max-Age` (integer seconds; zero or negative deletes the cookie and wins over `Expires`), `Domain`, `Path`, `Secure`, `HttpOnly`, `SameSite` and `Partitioned`.
- **Domain**: without it the cookie is *host-only* (sent to that exact host). With it, the cookie also goes to every subdomain. A leading dot is ignored by browsers, so `.example.com` and `example.com` mean the same.
- **SameSite** (bis): `Strict`, `Lax` or `None`. `None` only works together with `Secure`; browsers reject it otherwise.
- **Partitioned** (CHIPS): the cookie is stored separately per top-level site. It has to be `Secure`.
- **Prefixes** (bis, compared case-insensitively): a name starting with `__Secure-` must have `Secure`. A name starting with `__Host-` must have `Secure` and `Path=/` and must not have `Domain`. Browsers drop violating cookies, and a prefixed cookie can only be set by a secure origin, so a sibling subdomain or a plain-HTTP attacker cannot overwrite it.
- **Size** (bis): the name and value together are at most 4096 bytes, and each attribute value (`Domain`, `Path`) at most 1024 bytes. Browsers silently drop larger cookies.
- **Request side**: the `Cookie` header is `name=value` pairs joined by `; `. The same name can appear more than once, for example from different paths. The browser sends longer paths first, and the server must not assume which one it wants. A parser therefore returns all pairs, in order.

## Your task

Implement the following in `exercise.go` (package `lesson`).

```go
type Options struct {
	Expires     time.Time // zero value: not set
	MaxAge      *int64    // nil: not set
	Domain      string    // "": not set
	Path        string    // "": not set
	Secure      bool
	HttpOnly    bool
	SameSite    string    // "": not set
	Partitioned bool
}

type Pair struct{ Name, Value string }

func SetCookie(name, value string, o Options) (string, error)
func ParseCookieHeader(header string) []Pair
```

### `SetCookie`

Returns the `Set-Cookie` header value, or `"", err` when anything is invalid. Flags are written only when `true`. An empty `Domain`, `Path` or `SameSite` means "not set".

Output is `name=value` followed by the attributes in this order, each preceded by `; `:

`Expires=<IMF-fixdate>`, `Max-Age=<n>`, `Domain=<d>`, `Path=<p>`, `Secure`, `HttpOnly`, `SameSite=<Strict|Lax|None>`, `Partitioned`.

Rules, every one of which makes `SetCookie` return a non-nil error (and an empty string) when broken:

1. `name` must be a non-empty token (see above).
2. `value` must be a string of cookie-octets, optionally wrapped in one pair of `"`. The empty string is allowed. Do not encode or trim it.
3. `len(name) + len(value)` must be at most 4096 (the `=` does not count, quotes do).
4. `Expires`, when not the zero `time.Time`, must have a UTC year from 1601 to 9999. Convert it to UTC first. Format it as `Www, DD Mon YYYY HH:MM:SS GMT` with English three-letter names and zero-padded numbers.
5. `MaxAge`, when not nil, is written as given. Zero and negative values are allowed (`Max-Age=-1`).
6. `Domain` must be a non-empty host name made of dot-separated labels of letters, digits and hyphens; a label does not start or end with a hyphen and is not empty. Remove one leading dot before writing. It must not exceed 1024 bytes.
7. `Path` must start with `/`, contain only printable ASCII (`0x20-0x7E`) and no `;`, and be at most 1024 bytes.
8. `SameSite` is matched case-insensitively against `strict`, `lax` and `none` and written as `Strict`, `Lax` or `None`. Anything else is an error. `None` requires `Secure`.
9. `Partitioned` requires `Secure`.
10. A name starting with `__Secure-` (any letter case) requires `Secure`. A name starting with `__Host-` (any letter case) requires `Secure`, `Path` equal to `/`, and no `Domain`.

Example:

```go
max := int64(3600)
SetCookie("__Host-sid", "abc123", Options{Secure: true, HttpOnly: true, Path: "/", SameSite: "lax", MaxAge: &max})
// "__Host-sid=abc123; Max-Age=3600; Path=/; Secure; HttpOnly; SameSite=Lax", nil
```

### `ParseCookieHeader`

Parses the value of a request `Cookie` header into a `[]Pair`, in the order the pairs appear, duplicates included. An empty header gives an empty (or nil) slice. It never panics.

1. Split on `;`. Empty pieces (`;;`, a trailing `;`) are ignored.
2. In each piece, split at the **first** `=`. Spaces and tabs around the name and around the value are trimmed.
3. If the trimmed value starts and ends with `"` and has at least two characters, remove that one pair of quotes.
4. Skip the piece (and keep parsing the others) when it has no `=`, when the name is not a valid token, when the value (after unquoting) contains anything other than cookie-octets, or when `len(name) + len(value)` is more than 4096. The size is measured on the trimmed value before the quotes are removed, as in the serializer.
5. The value is returned as sent. Do not percent-decode.

```go
ParseCookieHeader(`a=1; a=2; b="x"; bad name=3; c=d=e`)
// []Pair{{"a", "1"}, {"a", "2"}, {"b", "x"}, {"c", "d=e"}}
```

## Run

```bash
npm run go -- check 04.09
```

## Other languages

- [JavaScript version](../../../node/04-http/09-cookies/README.md)
- [Python version](../../../python/04-http/09-cookies/README.md)

Handbook part: [HTTP](../../../../curriculum/http/README.md). Related lesson: [07.02 cookies and sessions](../../07-security/02-cookies-and-sessions/README.md).
