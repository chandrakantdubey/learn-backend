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

## Building the data

1. Log completed searches with timestamps.
2. A batch job aggregates counts per query for the last N days, with decay so recent queries weigh more.
3. A builder produces a new trie (or a sorted file of prefix to top-K) and publishes it as a versioned snapshot.
4. Servers load the new snapshot and swap atomically.

Real-time trending is a second small structure updated from a stream, merged at read time.

## Serving

- Cache responses by prefix at the CDN and in the application. Most requests hit popular prefixes.
- The client debounces keystrokes (wait 100 to 150 ms), cancels outdated requests, and caches earlier results locally.
- Filter unsafe or removed suggestions with a blocklist at build time and serving time.

## Failure modes and trade-offs

- A stale snapshot is acceptable. A broken snapshot is not, so validate before swap and keep the previous version for rollback.
- Personalization needs per-user data and breaks shared caching. Blend a small personal list with the global one.
- Typo tolerance adds edit-distance search. Do it only after prefix hits are empty.

Project to practice the building blocks: [search-engine](../../projects/search-engine/README.md).
