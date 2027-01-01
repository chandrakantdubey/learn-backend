# Signed webhooks

A webhook is an HTTP request your service receives from another (Stripe, GitHub). Anyone who knows the URL can POST to it, so the sender signs each request with a shared secret and you verify before acting.

## What to verify

1. **Signature**: HMAC-SHA256 over the exact bytes received. Re-serializing parsed JSON changes whitespace and key order and breaks the signature, so verify against the *raw body* before parsing.
2. **Timestamp**: the signed content includes a timestamp, and you reject requests older than a tolerance (5 minutes). Otherwise an attacker who captures one valid request can replay it forever.
3. **Constant-time comparison** (`timingSafeEqual`).
4. **Deduplication**: senders retry, so the same event id can arrive twice. Record processed ids and ignore repeats (see lesson 09.05).
5. **Secret rotation**: during rotation the sender may include two signatures (one per secret); accept if any matches.

## Header format

```text
Webhook-Signature: t=1700000000,v1=<hex hmac>,v1=<hex hmac of previous secret>
```

The signed string is `"<t>.<raw body>"`.

## Your task

- `signWebhook(body, secret, { timestamp })` returns `t=<timestamp>,v1=<hex>`. `timestamp` is whole seconds (default: current time in seconds). `body` is a string or Buffer.
- `verifyWebhook(body, header, secrets, { toleranceSec = 300, now = Date.now })` returns `true` or throws `WebhookError` (provided) with `code`:
  - `malformed`: header missing, no `t=`, non-integer `t`, or no `v1=` values;
  - `stale`: `|now/1000 - t| > toleranceSec` (also rejects timestamps from the future beyond tolerance);
  - `bad_signature`: no `v1` value matches the signature of any secret in `secrets` (`secrets` is a string or an array).
  Check the timestamp only after the header parses; a stale request with a valid signature is `stale`, and a fresh request with an invalid signature is `bad_signature`. Use constant-time comparison and tolerate malformed hex in `v1` (it simply does not match).
- `createReplayGuard({ ttlMs = 86400000, now = Date.now })` returns `{ firstTime(id) }`: `true` the first time an id is seen within the TTL, `false` on repeats. Expired ids can be seen again. The map must not grow forever: purge expired entries.

## Run

```bash
npm run check -- 07.07
```

## Going deeper

[Identity and authorization](../../../../guides/identity-and-authorization.md).
