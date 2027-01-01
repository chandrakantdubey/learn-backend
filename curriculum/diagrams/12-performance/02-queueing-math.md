*Figure: average time in an M/M/1 system is `1 / (mu - lambda)`, so it is twice the service time at 50 percent utilization and grows without bound as utilization approaches 100 percent.*

```mermaid
flowchart LR
    U50["50% busy<br>time in system = 2 x service"] --> U80["80% busy<br>5 x service"]
    U80 --> U90["90% busy<br>10 x service"]
    U90 --> U99["99% busy<br>100 x service"]
    U99 --> U100["100% busy<br>queue grows forever"]
```
