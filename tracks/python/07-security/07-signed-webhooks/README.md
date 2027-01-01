# Signed webhooks

A webhook is an HTTP request your service receives from another system. Anyone can POST to your URL, so the sender signs the body. A timestamp inside the signature stops an attacker replaying a captured request later.

## Format

Header value: `t=<unix seconds>,v1=<hex signature>`. The signature is `HMAC-SHA256(secret, f"{t}.{body}")` as lowercase hex. During secret rotation the sender may include several `v1=` entries, and any one that matches is enough.

## Your task

- `sign_webhook(secret, timestamp, body)` returns the header value with a single `v1`. `body` is a `str`.
- `verify_webhook(secret, header, body, now, tolerance=300)` returns `None` on success, or raises `WebhookError` with `.reason` set to:
  - `"malformed"`: no `t=` or no `v1=` entry, or `t` is not an integer.
  - `"bad_signature"`: no `v1` value matches. Compare in constant time (`hmac.compare_digest`).
  - `"stale"`: the signature is valid but `abs(now - t) > tolerance`.
- Check in that order: malformed, then signature, then staleness. Ignore unknown keys in the header.

## Run

```bash
npm run py -- check 07.07
```

Background: [JavaScript version](../../../node/07-security/07-signed-webhooks/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
