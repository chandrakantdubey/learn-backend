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
