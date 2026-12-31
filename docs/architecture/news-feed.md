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

## Data model

- `posts(id, author_id, body, created_at)` partitioned by `author_id` or by post id.
- `follows(follower_id, followee_id)` indexed both ways.
- `feed(user_id, post_id, score)` as a capped sorted list per user (for example, latest 800 entries) in an in-memory store.

## Read path

1. Fetch the user's precomputed list of post ids with cursor-based pagination ([HTTP and API contracts](../../guides/http-and-api-contracts.md)).
2. Merge in recent posts from followed "pull" accounts.
3. Hydrate post bodies and author info from caches in one batch.
4. Optionally rank by a score from a model, using cached features.

## Write path

Post is stored, then an event goes through a queue to fan-out workers that update followers' lists in batches. This makes posting fast and the feed eventually consistent.

## Failure modes and trade-offs

- Feed workers fall behind: posts appear late. Alert on queue age, and degrade to pull.
- Deleted posts: store tombstones and filter at read, since removing ids from millions of lists is costly.
- Inactive users: skip fan-out to users who have not logged in recently and build the feed on demand when they return.
- Ranking increases CPU and complexity, so start chronological.
