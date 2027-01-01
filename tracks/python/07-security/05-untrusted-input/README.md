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

- `safe_join(base, user_path)` returns `base + "/" + cleaned` as a normalized POSIX path, or the normalized `base` when the cleaned path is empty. Treat `\` as `/`. Raise `PathError` when `user_path` is absolute (starts with `/`), contains a NUL byte, or after normalization (`posixpath.normpath`) starts with `..`. Paths like `a/../b` are fine and become `b`. This works on strings only: it does not touch the filesystem. (A real server must also resolve symlinks.)
- `check_url(url, allowed_hosts=None)` returns `None` when the URL is acceptable and raises `UnsafeURL` with `.reason` otherwise. Check in this order:
  1. `"malformed"`: it cannot be parsed or has no host.
  2. `"scheme"`: not `http` or `https`.
  3. `"userinfo"`: it contains `user:pass@` credentials (a classic trick: `http://allowed.com@evil.com/`).
  4. `"host_not_allowed"`: `allowed_hosts` is given and the host (lower-case) is not in it.
  5. `"private_address"`: the host is `localhost` (or ends in `.localhost`), or is an IP literal that is private, loopback, link-local, unspecified or reserved (use `ipaddress`).

Resolving DNS names to IPs and re-checking them (to stop DNS rebinding) is a stretch goal. It needs network access, so this lesson only checks literals.

## Run

```bash
npm run py -- check 07.05
```

Background: [JavaScript version](../../../node/07-security/05-untrusted-input/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
