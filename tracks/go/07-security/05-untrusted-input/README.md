# Path traversal and SSRF guards

Two classic bugs come from trusting a client-supplied string:

- **Path traversal**: `GET /files?name=../../etc/passwd` escapes the upload directory.
- **Server-side request forgery (SSRF)**: `POST /fetch {"url": "http://169.254.169.254/..."}` makes your server call internal services, including cloud metadata endpoints.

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

## Your task

- `SafeJoin(base, userPath string) (string, error)` returns `base + "/" + cleaned` as a normalized slash path, or the cleaned `base` when `cleaned` is empty or `.`. Treat `\` as `/`. Return `ErrUnsafePath` when `userPath` is absolute (starts with `/`), contains a NUL byte, or after `path.Clean` equals `..` or starts with `../`. Paths like `a/../b` are fine and become `b`. This works on strings only: it does not touch the filesystem. (A real server must also resolve symlinks.)
- `CheckURL(rawURL string, allowedHosts []string) error` returns `nil` when the URL is acceptable and a `*UnsafeURLError` with `Reason` otherwise. A `nil` `allowedHosts` means "no allowlist". Check in this order:
  1. `"malformed"`: it cannot be parsed (use `url.Parse`), has no host, or has an invalid port.
  2. `"scheme"`: not `http` or `https`.
  3. `"userinfo"`: it contains `user:pass@` credentials (the trick `http://allowed.com@evil.com/`).
  4. `"host_not_allowed"`: an allowlist is given and the lower-case host is not in it (compare case-insensitively).
  5. `"private_address"`: the host is `localhost` (or ends in `.localhost`), or an IP literal that is private, loopback, link-local, unspecified, multicast or otherwise not globally routable (`net/netip`: `IsPrivate`, `IsLoopback`, `IsLinkLocalUnicast`, `IsLinkLocalMulticast`, `IsUnspecified`, `IsMulticast`).

Resolving DNS names and re-checking the IPs (to stop DNS rebinding) is a stretch goal; it needs network access.

## Run

```bash
npm run go -- check 07.05
```

Background: [JavaScript version](../../../node/07-security/05-untrusted-input/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
