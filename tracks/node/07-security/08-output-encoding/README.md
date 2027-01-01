# Output encoding and CSP

Cross-site scripting (XSS) happens when data controlled by an attacker reaches a browser as markup or code. The fix is not one "sanitize" function. The same string needs different encoding depending on where it lands in the page: the right escape for element text is wrong inside a JavaScript string, and a URL needs validation as well as escaping. A Content-Security-Policy (CSP) with a per-response nonce is the second layer: if an injection slips through, the browser refuses to run scripts that do not carry the nonce.

## Concepts

- **Context decides the encoding.** HTML text, quoted or unquoted attribute values, JavaScript string literals inside `<script>`, and URLs each have different special characters.
- **Escape on output, not on input.** Store the original value and encode when you write it into a page.
- **`</script>` ends a script block** even inside a JavaScript string, because the HTML parser runs before the JavaScript parser. U+2028 and U+2029 were line terminators inside string literals in older JavaScript and still break string literals in other parsers.
- **`javascript:` in `href`** runs code when the link is clicked. Browsers ignore tab, CR and LF inside a URL, trim leading control characters and spaces, compare the scheme case-insensitively, and decode character references in attribute values, so `java&#x09;script:` and `JaVa\tScRiPt:` are the same scheme. Validate with an allowlist of schemes, never a denylist.
- **CSP nonce.** A fresh random value per response goes into the header and into each `<script nonce="...">`. An injected `<script>` has no valid nonce and does not run. `'strict-dynamic'` lets nonce-approved scripts load further scripts, `object-src 'none'` and `base-uri 'none'` close two common bypasses.

## Your task

Implement the functions below. Every behavior the tests check is listed here.

Signatures:

```js
escapeHtml(value)                       // string
escapeAttr(value)                       // string
escapeJsString(value)                   // string
safeUrl(url)                            // string, or null when rejected
renderTemplate(template, data)          // string; throws Error on a malformed template
generateNonce(random = (n) => crypto.randomBytes(n))   // string
buildCsp({ nonce, imgSrc = [], connectSrc = [], reportUri })  // string; throws Error
```

### HTML text

`escapeHtml(value)` replaces `&` with `&amp;`, `<` with `&lt;`, `>` with `&gt;`, `"` with `&quot;` and `'` with `&#39;`. Other characters, including non-ASCII, are unchanged. Already-escaped input is escaped again (`&lt;` becomes `&amp;lt;`). Non-strings are converted with `String`; `null` and `undefined` become an empty string. The same applies to the other escape functions and to `safeUrl` (where they are rejected).

### Attribute values

`escapeAttr(value)` keeps ASCII letters, digits and the characters `,` `.` `_` `-` and every non-ASCII character. It replaces every other character, including space, quotes, backtick, `=`, `<`, `>`, `&`, `/`, `:` and control characters, with a numeric entity `&#xHH;` using **uppercase** hex digits and no leading zeros (`"` becomes `&#x22;`, tab becomes `&#x9;`, newline becomes `&#xA;`). The result is safe in quoted and unquoted attributes.

### JavaScript string literals

`escapeJsString(value)` returns text that is safe inside a quoted JavaScript string literal (single, double or backtick) that sits inside a `<script>` element. The function does not add quotes. A backslash becomes `\\` (two backslashes). These characters become `\uXXXX` with **uppercase** hex and exactly four digits: `'` `"` `` ` `` `<` `>` `&` `$`, every control character U+0000 to U+001F (so a newline is `\u000A`), U+007F, U+2028 and U+2029. Everything else, including `/`, is unchanged. Consequently `</script>` becomes `\u003C/script\u003E` and `<!--` becomes `\u003C!--`. Evaluating the quoted result gives back the original string.

### URLs

`safeUrl(url)` returns the cleaned URL when it is allowed and a "rejected" value otherwise. Apply these steps in order:

1. Remove every tab, CR and LF. Then trim leading and trailing characters U+0000 to U+0020.
2. Reject if the result is empty or still contains a control character (U+0000 to U+001F, U+007F).
3. Take the prefix before the first `/`, `?` or `#` (or the whole string if none). Reject if the prefix contains `&`: this rejects character references such as `&#106;avascript:`, `&colon;` and `&Tab;` without decoding them. (A bare `&` after the first `/`, `?` or `#` is fine.)
4. If the prefix contains no `:`, the URL is a relative reference (`/path`, `../x`, `?q=1`, `#top`, `page.html`, `//host/path`) and is allowed.
5. Otherwise the scheme is the text before the first `:`, compared case-insensitively. Allow only `http`, `https` and `mailto`. Reject everything else (`javascript`, `data`, `vbscript`, `file`, unknown schemes, and schemes with stray characters such as `\u00a0javascript`).

The returned URL is the cleaned string from step 1 with its original case. It is still not HTML-escaped: escape it for the attribute you put it in.

### Template renderer

`renderTemplate(template, data)` fills `{{ ... }}` tags. A tag is `{{ path }}` or `{{ context : path }}`, with optional whitespace around each part. The contexts are:

| Context | Output |
|---|---|
| `html` (default) | escape for HTML text |
| `attr` | escape for an attribute value |
| `js` | escape for a JavaScript string literal (the template supplies the quotes) |
| `url` | `safeUrl(url)`, then attribute escaping. A rejected URL renders as `#` (escaped, so `&#x23;`) |

- A `path` is one or more identifiers joined by dots (`user.name`). Identifiers match `[A-Za-z_][A-Za-z0-9_]*`. Lookup uses only the data's own keys: names such as `constructor`, `toString` or `__proto__` and properties of a string such as `length` resolve to nothing. A missing key, a `null` value or a path through a non-object renders as an empty string. Values are strings or integers (an integer renders as its decimal digits). Other value types are not tested.
- Text outside tags is copied unchanged. Rendered values are never scanned for tags again.
- Raise an error for: a `{{` without a closing `}}`, a context other than the four above, and an invalid path (empty, `a b`, `a..b`, more than one `:`).

### CSP nonce and header

`generateNonce(random)` reads exactly 16 bytes from the random source and returns them Base64-encoded (standard alphabet, with padding: 24 characters). If the source returns a different number of bytes, raise an error. The default source is the operating system's cryptographic generator. The random source is injectable so tests are deterministic.

`buildCsp({ nonce, imgSrc, connectSrc, reportUri })` returns a `Content-Security-Policy` header value: directives joined by `"; "`, in this order, with no trailing separator:

```text
default-src 'self'; script-src 'nonce-<nonce>' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

Then, only when given and non-empty, in this order: `img-src 'self' <sources...>`, `connect-src 'self' <sources...>` and `report-uri <uri>`. Validation (raise an error):

- The nonce must be Base64: at least 22 characters from `A-Z a-z 0-9 + /`, optionally followed by up to two `=`. Anything else (short, empty, missing, quotes, semicolons, newlines) is an error, because the nonce goes straight into a header.
- Each source and the report URI must be non-empty and contain no whitespace, `;`, `,` or control characters.

## Run

```bash
npm run node -- check 07.08
```

Background: [Python version](../../../python/07-security/08-output-encoding/README.md), [Go version](../../../go/07-security/08-output-encoding/README.md), [the security handbook part](../../../../curriculum/security/README.md).
