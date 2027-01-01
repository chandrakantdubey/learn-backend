# Signed webhooks

A webhook is an HTTP request your service receives from another system. Anyone can POST to your URL, so the sender signs the body. A timestamp inside the signature stops an attacker replaying a captured request later.

<!-- diagram:07-security/07-signed-webhooks -->
*Figure: the sender signs the timestamp and body together. The receiver recomputes the signature, then rejects anything outside the time window, so a captured request cannot be replayed later.*

```mermaid
sequenceDiagram
    participant P as Provider
    participant R as Your webhook endpoint
    P->>P: sig = HMAC(secret, "t.body")
    P->>R: POST body, header t=1700000000,v1=sig
    R->>R: recompute HMAC(secret, "t.body")
    alt no v1 matches
        R-->>P: 400 bad_signature
    else |now - t| > 300 s
        R-->>P: 400 stale (replay rejected)
    else valid and fresh
        R-->>P: 200, then process once (dedupe by event id)
    end
```
<!-- /diagram:07-security/07-signed-webhooks -->

## Format

Header value: `t=<unix seconds>,v1=<hex signature>`. The signature is `HMAC-SHA256(secret, "<t>.<body>")` as lowercase hex. During secret rotation the sender may include several `v1=` entries, and any one that matches is enough.

## Your task

- `SignWebhook(secret string, timestamp int64, body string) string` returns the header value with a single `v1`.
- `VerifyWebhook(secret, header, body string, now int64, tolerance int64) error` returns `nil` on success, or a `*WebhookError` with `Reason`:
  - `"malformed"`: no `t=` or no `v1=` entry, or `t` is not an integer.
  - `"bad_signature"`: no `v1` value matches. Compare in constant time (`hmac.Equal`).
  - `"stale"`: the signature is valid but `|now - t| > tolerance`.
- Check in that order: malformed, signature, staleness. Ignore unknown keys. A tolerance of 300 seconds is typical.

## Run

```bash
npm run go -- check 07.07
```

Background: [JavaScript version](../../../node/07-security/07-signed-webhooks/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
