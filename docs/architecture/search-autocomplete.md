# Search autocomplete

## Requirements

- As a user types a prefix, return the top 5 to 10 suggested queries within 100 ms.
- Suggestions reflect popular queries and update within hours.
- Handle typos and personalization as optional extensions.

## Estimates

If 10 million users type 5 queries a day with 8 keystrokes each, that is 400 million suggestion requests a day, about 4,600 per second, peak 20,000. The set of distinct popular prefixes is small compared with traffic, so caching works very well.

## Data structure

A **trie** where each node stores the top K completions for its prefix:

- Lookup is `O(length of prefix)`, with no subtree scan.
- Memory cost is K entries per node. Limit depth to about 20 characters and prune rare queries.

For one machine, keep the trie in memory. For scale, shard by prefix range (for example, the first two characters), with replicas for read traffic. Skewed prefixes (`s`, `th`) need splitting by a longer prefix.

*Figure: each trie node stores the top suggestions for its prefix, so a lookup walks only the prefix characters and never scans a subtree.*

```mermaid
flowchart TD
    ROOT["(root)"] --> T["t<br>top: the, twitter, tesla"]
    T --> TE["te<br>top: tesla, tennis, test"]
    TE --> TES["tes<br>top: tesla, test, testing"]
    TE --> TEN["ten<br>top: tennis, tent"]
    T --> TW["tw<br>top: twitter, twitch"]
```

## Building the data

1. Log completed searches with timestamps.
2. A batch job aggregates counts per query for the last N days, with decay so recent queries weigh more.
3. A builder produces a new trie (or a sorted file of prefix to top-K) and publishes it as a versioned snapshot.
4. Servers load the new snapshot and swap atomically.

Real-time trending is a second small structure updated from a stream, merged at read time.

*Figure: a batch job aggregates search logs into counts, builds a new trie snapshot, validates it, and servers swap to it atomically while keeping the previous one for rollback.*

```mermaid
flowchart LR
    LOGS[("search logs")] --> AGG["daily aggregation<br>counts with decay"]
    AGG --> BUILD["build trie snapshot v42"]
    BUILD --> VAL{"valid? size, blocklist,<br>sample queries"}
    VAL -- "no" --> KEEP["keep v41"]
    VAL -- "yes" --> SRV["servers load v42<br>and swap atomically"]
    TREND["streaming trending counts"] --> SRV
```

## Serving

- Cache responses by prefix at the CDN and in the application. Most requests hit popular prefixes.
- The client debounces keystrokes (wait 100 to 150 ms), cancels outdated requests, and caches earlier results locally.
- Filter unsafe or removed suggestions with a blocklist at build time and serving time.

*Figure: most keystrokes are answered by the browser or the CDN. Only uncached prefixes reach the suggestion servers.*

```mermaid
sequenceDiagram
    participant U as Browser
    participant CDN
    participant S as Suggest server
    U->>U: debounce 120 ms, cancel older request
    U->>CDN: GET /suggest?q=tes
    alt cached prefix
        CDN-->>U: top 8
    else miss
        CDN->>S: q=tes
        S-->>CDN: top 8, Cache-Control: max-age=300
        CDN-->>U: top 8
    end
```

## Failure modes and trade-offs

- A stale snapshot is acceptable. A broken snapshot is not, so validate before swap and keep the previous version for rollback.
- Personalization needs per-user data and breaks shared caching. Blend a small personal list with the global one.
- Typo tolerance adds edit-distance search. Do it only after prefix hits are empty.

Project to practice the building blocks: [search-engine](../../projects/search-engine/README.md).
