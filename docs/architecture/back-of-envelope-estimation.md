# Back-of-envelope estimation

Goal: find the order of magnitude, and which resource limits you first. Precision is not the point. Write the assumptions down so others can correct them.

## Numbers worth remembering

| Quantity | Approximate value |
|---|---|
| Seconds per day | 86,400 (about 10^5) |
| Seconds per month | 2.6 million |
| Memory read | 100 ns |
| SSD random read | 100 microseconds |
| Round trip in one datacenter | 0.5 ms |
| Round trip across continents | 100 to 150 ms |
| Disk sequential read | 1 GB/s on SSD |
| 1 Gbit/s network | about 125 MB/s |
| Availability 99.9 percent | 8.8 hours downtime per year |
| Availability 99.99 percent | 53 minutes per year |

A typical single database server handles on the order of thousands to tens of thousands of simple queries per second. A single well-tuned web server handles thousands of requests per second for light handlers.

## Method

1. Start from users: daily active users (DAU) and actions per user per day.
2. Average requests per second = `DAU * actions / 86,400`.
3. Peak = average times 2 to 5.
4. Read to write ratio decides caching and replica strategy.
5. Storage = items per day times size times retention, times replication factor.
6. Bandwidth = requests per second times payload size.
7. Concurrency = requests per second times latency in seconds (Little's law, [lesson 12.02](../../tracks/node/12-performance/02-queueing-math)).

*Figure: estimation turns users into requests per second, concurrency and storage. Each step is one multiplication, so every assumption stays visible.*

```mermaid
flowchart LR
    DAU["daily active users"] --> RPS["average rps =<br>DAU x actions / 86400"]
    RPS --> PEAK["peak rps =<br>average x 2 to 5"]
    PEAK --> CONC["in flight =<br>peak rps x latency"]
    DAU --> STO["storage per year =<br>writes/day x size x 365 x replicas"]
    PEAK --> BW["bandwidth =<br>peak rps x payload"]
```

## Example

A service with 10 million DAU, each performing 20 reads and 2 writes per day:

- Reads: `10^7 * 20 / 86,400 = 2,300/s` average, peak about 10,000/s.
- Writes: `10^7 * 2 / 86,400 = 230/s` average, peak about 1,000/s.
- If each write stores 1 KB: `2 * 10^7 * 1 KB = 20 GB/day`, about 7 TB per year, 21 TB with three replicas.
- Reads of 10,000/s at 20 ms hold 200 requests in flight. A pool of 4 app servers with 100 concurrent requests each is enough.

Conclusion: one primary database handles the writes, reads need a cache or replicas, and storage grows to a size that needs planning within a year.

## Check yourself

- Does the answer change a design choice? If not, stop estimating.
- Which assumption is least certain? Test that one first.
