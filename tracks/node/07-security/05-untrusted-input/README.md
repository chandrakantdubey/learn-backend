# Defending against untrusted input

Four classic vulnerabilities share one cause: a user-controlled string reaches a powerful interpreter (filesystem, browser, redirect, outbound HTTP) without being constrained. This lesson builds the small guard for each.

<!-- diagram:07-security/05-untrusted-input -->
*Figure: an outbound URL from a user is checked in order, and only a URL that passes every check is fetched. The classic SSRF target, the cloud metadata address, fails the last check.*

```mermaid
flowchart TD
    A["URL from the client"] --> B{"Parses, has a host,<br>valid port?"}
    B -- "no" --> E1["malformed"]
    B -- "yes" --> C{"Scheme http or https?"}
    C -- "no" --> E2["scheme"]
    C -- "yes" --> D{"No user:pass@<br>credentials?"}
    D -- "no" --> E3["userinfo"]
    D -- "yes" --> F{"Host on the allowlist<br>(when one is set)?"}
    F -- "no" --> E4["host_not_allowed"]
    F -- "yes" --> G{"Not localhost, private,<br>loopback or link-local<br>(169.254.169.254)?"}
    G -- "no" --> E5["private_address"]
    G -- "yes" --> OK["safe to fetch"]
```
<!-- /diagram:07-security/05-untrusted-input -->

## Path traversal

`GET /files?name=../../etc/passwd`. Joining user input onto a base directory lets `..` escape it. Resolve the final path and verify it is still inside the base directory (compare against `root + path.sep`, because `/srv/files-evil` starts with `/srv/files`). Reject NUL bytes. Symlinks can still escape; resolve with `fs.realpath` when the directory is writable by others.

## Cross-site scripting (XSS)

Untrusted text inserted into HTML must be escaped for that context: `& < > " '`. Prefer templating that escapes by default, and send API data as JSON with `Content-Type: application/json`.

## Open redirect

`/login?next=https://evil.example` redirects the user to an attacker after login. Allow only same-site relative paths (starting with a single `/`) or an explicit host allow-list. Beware `//evil.example` (protocol-relative), `/\evil.example` (browsers treat `\` as `/`), and `javascript:` URLs.

## SSRF

A feature that fetches a URL for the user (webhooks, link previews, image import) can be pointed at `http://169.254.169.254/` (cloud metadata), `http://localhost:5432/` or an internal admin service. Allow only `http(s)`, no embedded credentials, and refuse private, loopback, link-local and unique-local addresses. The WHATWG `URL` parser normalizes odd spellings (`http://2130706433/`, `http://0x7f.1/`) to dotted form, so check `url.hostname`. A hostname can still *resolve* to a private address, and DNS can change between check and use (rebinding), so production code also checks the resolved IP at connect time.

## Your task

- `safeJoin(root, userPath)` returns the absolute path inside `root`, or throws an `Error` with `code: 'EPATH'` for traversal, absolute user paths that leave `root`, or NUL bytes. `safeJoin(root, '')` and `'.'` return `root` itself.
- `escapeHtml(value)` converts `value` to a string and escapes `& < > " '` (use `&amp; &lt; &gt; &quot; &#39;`).
- `isSafeRedirect(target, { allowedHosts = [] } = {})` returns `true` for a path starting with a single `/` and containing no `\`, control characters or `//` at the start; or an absolute `https:` URL (any `http:` too) whose hostname is in `allowedHosts` (case-insensitive) and has no credentials. Otherwise `false`.
- `isPublicHttpUrl(input)` returns `true` only for `http:`/`https:` URLs without credentials whose host is not `localhost`/`*.localhost`/`*.local`/`*.internal` and is not a private, loopback, link-local, unspecified or unique-local IPv4/IPv6 address (including IPv4-mapped IPv6 such as `[::ffff:127.0.0.1]`). Invalid URLs return `false`.

## Run

```bash
npm run check -- 07.05
```

## Going deeper

[Identity and authorization](../../../../guides/identity-and-authorization.md).
