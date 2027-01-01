# URL shortener

## Requirements

- Create a short code for a long URL. Redirect a short code to the long URL.
- Optional custom aliases, expiry, click counts.
- Redirects must be fast and highly available. Creation can be slower.
- Non-goals: user accounts, analytics dashboards.

## Estimates

100 million new URLs per month is about 40 creates per second. At a 100:1 read ratio that is 4,000 redirects per second, peak about 20,000. Each record is about 500 bytes, so 100 million per month is 50 GB per month, about 3 TB over five years. This is small enough for one primary database plus a cache.

Code length: base62 with 7 characters gives `62^7`, about 3.5 trillion codes.

## API

- `POST /urls` with `{ "url": "...", "alias": "optional", "expiresAt": "optional" }` returns `201` with `{ "code": "aZ3k9Q1" }`. Accept an `Idempotency-Key` header ([lesson 05.04](../../tracks/node/05-api-design/04-idempotency)).
- `GET /{code}` returns `301` or `302` with `Location`. Use `302` (or `301` with a short `Cache-Control`) if you need to count clicks or allow edits, because browsers cache `301` indefinitely.

## Data model

`urls(code PRIMARY KEY, long_url, created_at, expires_at, owner_id)`. Access is by `code` only, so a key-value store also works.

*Figure: creation goes to the primary database. Redirects, which are about 99 percent of traffic, are served from caches in front of read replicas.*

```mermaid
flowchart LR
    C["client"] --> LB["load balancer"]
    LB --> APP["app servers<br>(stateless)"]
    APP -- "POST /urls" --> PRI[("primary DB<br>code, long_url")]
    APP -- "GET /code" --> LC["in-process LRU"]
    LC -- "miss" --> SC[("shared cache")]
    SC -- "miss" --> REP[("read replicas")]
    PRI -. "replication" .-> REP
    APP -. "click events" .-> Q[["queue"]] --> AGG["analytics aggregation"]
```

## Generating codes

| Approach | Pros | Cons |
|---|---|---|
| Hash the URL and take the first 7 characters | stateless, same URL maps to same code | collisions need a retry loop, and the same URL cannot have two codes |
| Random 7 characters, insert, retry on conflict | simple, unguessable | one extra write on collision, which is rare |
| Counter encoded in base62 | no collisions, short | sequential codes are guessable and the counter is a bottleneck |
| Pre-allocated ranges per app server | no coordination per request | gaps on crash, still guessable unless scrambled |

A good default is random codes with a unique constraint and a retry on conflict.

## Reads and caching

- 99 percent of traffic is redirects. Put an LRU cache ([lesson 09.03](../../tracks/node/09-reliability/03-lru-cache-single-flight)) in front, then a shared cache, then the database.
- A CDN can cache redirects for popular codes.
- Cache negative results briefly so scanners cannot hammer the database.
- A Bloom filter ([lesson 11.02](../../tracks/node/11-distributed/02-bloom-filter)) of all codes rejects unknown codes without a lookup.

*Figure: a redirect checks the Bloom filter and the caches first, so an unknown code never reaches the database and a popular code rarely does.*

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as App
    participant B as Bloom filter
    participant C as Cache
    participant D as Database
    U->>A: GET /aZ3k9Q1
    A->>B: might exist?
    alt definitely not
        A-->>U: 404
    else maybe
        A->>C: get(aZ3k9Q1)
        alt hit
            C-->>A: long URL
        else miss
            A->>D: SELECT long_url
            D-->>A: long URL
            A->>C: set with TTL
        end
        A-->>U: 302 Location: long URL
    end
```

## Scaling

Partition by `code` hash with consistent hashing ([lesson 11.01](../../tracks/node/11-distributed/01-consistent-hashing)) when one primary is not enough. Read replicas serve redirects.

## Failure modes and abuse

- Cache down: the database must survive a cold cache. Use single-flight and limits.
- Malicious targets: check against a blocklist, validate the scheme (`http`, `https`), and rate limit creation ([lesson 05.05](../../tracks/node/05-api-design/05-rate-limiting)).
- Open redirect abuse: show an interstitial for flagged domains.

*Figure: if the cache tier fails, every redirect falls through to the database. Single-flight and a concurrency limit keep the database alive while the cache warms up again.*

```mermaid
flowchart LR
    X["cache cluster down"] --> M["every request misses"]
    M --> SF["single-flight per code<br>one query per hot code"]
    SF --> LIM{"DB concurrency<br>below the limit?"}
    LIM -- "yes" --> DB[("database")]
    LIM -- "no" --> SHED["503 with Retry-After<br>for the overflow"]
    DB --> WARM["local LRU refills,<br>load drops"]
```

## Trade-offs

Random codes cost a retry on collision but avoid a central counter. `302` costs more traffic than `301` but keeps control. Counting clicks synchronously slows redirects, so emit events to a queue and aggregate offline.
