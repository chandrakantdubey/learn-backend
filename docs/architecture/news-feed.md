# News feed

## Requirements

- Users follow other users and see a feed of their posts, newest or ranked.
- Feed loads fast (under 200 ms) and supports pagination.
- Some accounts have millions of followers.

## Estimates

100 million DAU open the feed 10 times a day: 1 billion feed reads a day, about 12,000 per second, peak 50,000. Posts: 10 million a day, 115 per second. Reads outnumber writes by about 100 to 1, so precompute work at write time where it is cheap.

## Fan-out strategies

| Strategy | On post | On read | Good for | Problem |
|---|---|---|---|---|
| Fan-out on write (push) | write the post id into each follower's feed list | read one list | most users | an account with 10 million followers makes 10 million writes |
| Fan-out on read (pull) | store the post once | merge posts from everyone followed | very large accounts | slow, expensive reads |
| Hybrid | push for normal accounts, pull for large ones | merge precomputed feed with large accounts' recent posts | production systems | more code paths |

Use the hybrid. Mark accounts above a follower threshold as "pull".

*Figure: the hybrid strategy pushes post ids into followers' feeds for normal accounts and merges posts from very large accounts at read time.*

```mermaid
flowchart LR
    P["new post"] --> Q[["fan-out queue"]]
    Q --> FO{"author has over<br>the follower threshold?"}
    FO -- "no" --> PUSH["write post id into each<br>follower's feed list"]
    FO -- "yes" --> SKIP["store once, pull at read time"]
    PUSH --> FEED[("feed lists<br>capped per user")]
    R["GET /feed"] --> FEED
    R --> CEL[("recent posts of followed<br>large accounts")]
    FEED --> MERGE["merge, hydrate, rank"]
    CEL --> MERGE
```

## Data model

- `posts(id, author_id, body, created_at)` partitioned by `author_id` or by post id.
- `follows(follower_id, followee_id)` indexed both ways.
- `feed(user_id, post_id, score)` as a capped sorted list per user (for example, latest 800 entries) in an in-memory store.

## Read path

1. Fetch the user's precomputed list of post ids with cursor-based pagination ([HTTP and API contracts](../../guides/http-and-api-contracts.md)).
2. Merge in recent posts from followed "pull" accounts.
3. Hydrate post bodies and author info from caches in one batch.
4. Optionally rank by a score from a model, using cached features.

*Figure: a feed read is a few fast reads: the precomputed list, recent posts from large accounts, and a batched lookup of post bodies from cache.*

```mermaid
sequenceDiagram
    participant U as User
    participant F as Feed service
    participant L as Feed list store
    participant C as Post cache
    U->>F: GET /feed?cursor=...
    F->>L: ids after cursor (limit 50)
    F->>L: recent posts of followed large accounts
    F->>C: multi-get post bodies
    C-->>F: posts (misses loaded from the DB)
    F-->>U: ranked page + next cursor
```

## Write path

Post is stored, then an event goes through a queue to fan-out workers that update followers' lists in batches. This makes posting fast and the feed eventually consistent.

*Figure: when fan-out workers fall behind, new posts show up late. The service watches queue age and falls back to pulling recent posts for affected users.*

```mermaid
flowchart LR
    LAG["fan-out queue age > 5 min"] --> ALERT["alert"]
    LAG --> FB["read path: also pull recent posts<br>from all followed accounts"]
    FB --> OK["feed is current,<br>reads are slower until caught up"]
```

## Failure modes and trade-offs

- Feed workers fall behind: posts appear late. Alert on queue age, and degrade to pull.
- Deleted posts: store tombstones and filter at read, since removing ids from millions of lists is costly.
- Inactive users: skip fan-out to users who have not logged in recently and build the feed on demand when they return.
- Ranking increases CPU and complexity, so start chronological.
