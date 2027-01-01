# Signed webhooks

A webhook is an HTTP request your service receives from another system. Anyone can POST to your URL, so the sender signs the body. A timestamp inside the signature stops an attacker replaying a captured request later.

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
