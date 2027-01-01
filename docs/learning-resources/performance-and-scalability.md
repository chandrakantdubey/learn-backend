# Performance and scalability

Performance work is measurement before opinion. Learn to find the bottleneck, to read latency as a distribution, and to know what a number means (a load test that waits for slow responses will hide slow responses).

## What to learn, in order

1. Measuring latency: percentiles not averages, histograms, coordinated omission, open versus closed workload models.
2. Queueing basics: utilization, Little's law, why latency explodes near saturation, why queues must be bounded.
3. Profiling: CPU sampling, flame graphs, heap snapshots, allocation profiles, tracing.
4. Systematic methods: the USE method, bottleneck hunting, back-of-envelope checks against hardware limits.
5. Application-level wins: avoiding N+1 queries, batching, connection pooling, streaming, compression, avoiding blocking the event loop.
6. Caching: where, what, invalidation, stampede protection, hit ratio, negative caching, HTTP caching and CDNs.
7. Scaling out: stateless services, partitioning, replicas, hot keys, read/write splitting, sharding and its costs.
8. Capacity and cost: load tests against realistic traffic shapes, headroom, autoscaling lag, cost per request.

## Core references

- [Systems Performance](https://www.brendangregg.com/systems-performance-2nd-edition-book.html) and [Brendan Gregg's site](https://www.brendangregg.com/): methodologies, flame graphs, Linux observability.
- [The USE Method](https://www.brendangregg.com/usemethod.html) and [Flame Graphs](https://www.brendangregg.com/flamegraphs.html).
- [The Tail at Scale](https://research.google/pubs/the-tail-at-scale/) (Dean and Barroso).
- [Open and closed loop load tests](http://brooker.co.za/blog/2023/05/10/open-closed.html) (Marc Brooker).
- [Universal Scalability Law](http://www.perfdynamics.com/Manifesto/USLscalability.html) (Neil Gunther): why adding machines stops helping.
- [Queues don't fix overload](https://ferd.ca/queues-don-t-fix-overload.html) (Fred Hebert).
- [Little's law](https://en.wikipedia.org/wiki/Little%27s_law).
- [What every programmer should know about memory](https://people.freebsd.org/~lstewart/articles/cpumemory.pdf) (Ulrich Drepper): caches and why data layout matters.
- [Latency numbers every programmer should know](https://gist.github.com/jboner/2841832).
- [web.dev: learn performance](https://web.dev/learn/performance): the client side of the same story.

## Node.js specific

- [Node.js profiling guide](https://nodejs.org/en/learn/getting-started/profiling), [diagnostics](https://nodejs.org/en/learn/diagnostics/memory), [Don't block the event loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop).
- [Clinic.js](https://clinicjs.org/), [autocannon](https://github.com/mcollina/autocannon), [k6](https://grafana.com/docs/k6/latest/), [wrk](https://github.com/wg/wrk).

## Case studies

- [Scaling Memcache at Facebook](https://research.facebook.com/publications/scaling-memcache-at-facebook/), [Sharding Postgres at Notion](https://www.notion.com/blog/sharding-postgres-at-notion), [Discord: trillions of messages](https://discord.com/blog/how-discord-stores-trillions-of-messages).

## Videos

- [How NOT to measure latency](https://www.youtube.com/watch?v=lJ8ydIuPFeU) (Gil Tene): the clearest explanation of coordinated omission.
- [Linux Performance Tools](https://www.youtube.com/watch?v=FJW8nGV4jxY) (Brendan Gregg).
- [Building software systems at Google and lessons learned](https://www.youtube.com/watch?v=modXC5IWTJI) (Jeff Dean).

## Practice in this repository

- Lessons: [module 12 (performance)](../../curriculum/performance/README.md): latency histograms, queueing math, coordinated omission; [09.03 LRU cache with single-flight](../../tracks/node/09-reliability/03-lru-cache-single-flight); [06.07 indexes and EXPLAIN](../../tracks/node/06-databases/07-indexes-and-explain).
- Guides: [performance engineering](../../guides/performance-engineering.md), [scalability and caching](../../guides/scalability-and-caching.md).
- Projects: [search-engine](../../projects/search-engine/README.md) (performance tests in the suite), [order-book](../../projects/order-book/README.md).
