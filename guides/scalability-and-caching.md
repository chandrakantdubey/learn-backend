# Scalability and caching

Practice: [lesson 09.03](../tracks/node/09-reliability/03-lru-cache-single-flight), [lesson 12.02](../tracks/node/12-performance/02-queueing-math). Further reading: [Performance and scalability resources](../docs/learning-resources/performance-and-scalability.md).

## Scale in this order

1. Measure. Find the actual bottleneck (CPU, memory, database, network, a lock) before changing anything.
2. Fix the query or algorithm. A missing index ([lesson 06.07](../tracks/node/06-databases/07-indexes-and-explain)) is cheaper than a new server.
3. Cache.
4. Scale stateless services horizontally behind a load balancer. Keep sessions out of process memory.
5. Move slow work off the request path to a queue ([lesson 09.01](../tracks/node/09-reliability/01-job-queue)).
6. Scale the database: read replicas, then partitioning.

*Figure: fix problems in this order, from cheapest to most expensive, and measure before each step.*

```mermaid
flowchart LR
    M["measure"] --> Q["fix the query<br>or algorithm"]
    Q --> C["cache"]
    C --> H["scale stateless<br>services out"]
    H --> A["move slow work<br>to a queue"]
    A --> D["replicas, then<br>partitioning"]
```

## Capacity from first principles

- Convert users to requests per second: daily active users times actions per user per day, divided by 86,400, times a peak factor (2 to 5).
- Little's law: concurrency = arrival rate times time in system. A service handling 500 req/s with 80 ms latency holds 40 requests in flight.
- Utilization over about 70 percent makes latency climb quickly ([lesson 12.02](../tracks/node/12-performance/02-queueing-math)). Plan for headroom.

## Caching

| Layer | Examples | Watch for |
|---|---|---|
| Browser / CDN | `Cache-Control`, `ETag` ([lesson 04.07](../tracks/node/04-http/07-negotiation-and-caching)) | purge strategy, `Vary`, private data cached publicly |
| Application | in-process LRU, Redis | invalidation, stampedes, memory limits |
| Database | buffer pool, query cache | cold start after restart |

Patterns:

- **Cache-aside**: read cache, on miss load and fill. Simple, tolerates cache loss. Invalidate or expire on write.
- **Write-through**: write to cache and store together. Reads are fresh, writes are slower.
- **Write-behind**: write to cache, flush later. Fast, but data can be lost.

Failure modes and fixes:

- **Stampede** when a hot key expires: single-flight loading, jittered TTLs, serve stale while revalidating.
- **Penetration** by missing keys: cache negative results briefly, or use a Bloom filter ([lesson 11.02](../tracks/node/11-distributed/02-bloom-filter)).
- **Hot key** overload: replicate the key across nodes or add a local cache tier.
- **Stale data**: prefer short TTLs over complex invalidation unless exactness is required.
- **Cold cache** after deploy: warm up before taking traffic, and make sure the database survives a total cache miss.

*Figure: cache-aside: read the cache, on a miss load from the database and fill the cache. Writes update the database and invalidate the key.*

```mermaid
sequenceDiagram
    participant A as App
    participant C as Cache
    participant D as Database
    A->>C: get user:7
    alt hit
        C-->>A: value
    else miss
        A->>D: SELECT user 7
        D-->>A: row
        A->>C: set user:7, TTL 300 s with jitter
    end
    Note over A: on update: write the DB, then delete user:7
```

## Load balancing and rate control

- Round robin is fine for uniform requests. Least-connections handles uneven request cost. Consistent hashing ([lesson 11.01](../tracks/node/11-distributed/01-consistent-hashing)) keeps cache affinity.
- Shed load before collapse: bounded queues, concurrency limits, and fast 429/503 responses ([lesson 05.05](../tracks/node/05-api-design/05-rate-limiting)).
- Apply backpressure end to end. An unbounded queue turns an overload into a memory problem and very high latency.

*Figure: a load balancer spreads requests over stateless instances, and shedding at the edge returns 429 or 503 before queues grow without bound.*

```mermaid
flowchart LR
    C["clients"] --> LB["load balancer<br>least connections"]
    LB --> S1["instance 1"]
    LB --> S2["instance 2"]
    LB --> S3["instance 3"]
    LB -- "over capacity" --> SHED["429 / 503<br>Retry-After"]
    S1 --> DB[("primary")]
    S2 --> RR[("read replica")]
    S3 --> RR
```

## Data scaling

- Read replicas help read-heavy loads but add replication lag. Route reads that must be fresh to the primary.
- Partition when a single primary cannot handle write volume or storage. Choose the key by access pattern. See [distributed systems](distributed-systems.md).
- Denormalize deliberately, for read paths with a measured need, and keep a way to rebuild derived data.
