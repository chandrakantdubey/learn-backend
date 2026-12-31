# System design and architecture

Designing a system means choosing components and boundaries under constraints: load, latency, consistency, cost, team size and how things fail. The skill is not knowing a catalog of boxes; it is estimating, asking what must be true, and defending trade-offs.

## What to learn, in order

1. Requirements first: functional versus non-functional, who the users are, read/write ratio, latency and availability targets, data size and growth.
2. Estimation: requests per second, storage per year, bandwidth, memory for caches; powers of two and the latency numbers.
3. Building blocks: load balancers, application servers, caches, relational and non-relational stores, queues and streams, object storage, CDNs, search indexes.
4. Data decisions: schema and access patterns, partitioning keys, replication, consistency per operation, secondary indexes, retention.
5. Communication: synchronous APIs versus events, idempotency, ordering, delivery guarantees, backpressure.
6. Evolution: monolith first, modular boundaries, when to split a service, strangler migrations, schema and API versioning.
7. Failure analysis: what happens when each component is slow, down or wrong; blast radius; recovery objectives.
8. Operability: observability, deployments, capacity, cost, security and privacy as design constraints.
9. Recording decisions: design documents, architecture decision records, reviewing designs with others.

## Free collections and guides

- [System Design Primer](https://github.com/donnemartin/system-design-primer): a long organized study guide with diagrams and exercises.
- [ByteByteGo system-design-101](https://github.com/ByteByteGoHq/system-design-101): short visual explanations of common technologies and patterns.
- [The Architecture of Open Source Applications](https://aosabook.org/en/): chapters by the authors of nginx, SQLite, Git, Redis, Graphite and others on how they were built.
- [High Scalability](https://highscalability.com/): architecture write-ups of real systems.
- [Microsoft Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/), [AWS Well-Architected Framework](https://aws.amazon.com/architecture/well-architected/), [AWS Builders' Library](https://aws.amazon.com/builders-library/), [Google Cloud architecture framework](https://cloud.google.com/architecture/framework).
- [Patterns of Enterprise Application Architecture catalog](https://martinfowler.com/eaaCatalog/) and [Enterprise Integration Patterns](https://www.enterpriseintegrationpatterns.com/).
- [Domain-Driven Design reference](https://www.domainlanguage.com/ddd/reference/) (Eric Evans), [Event Sourcing](https://martinfowler.com/eaaDev/EventSourcing.html) and [CQRS](https://martinfowler.com/bliki/CQRS.html) (Martin Fowler).
- [Microservices](https://martinfowler.com/articles/microservices.html), [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html) and [Conway's Law](http://www.melconway.com/Home/Conways_Law.html): when splitting helps and what it costs.

## Numbers to know

- [Latency numbers every programmer should know](https://gist.github.com/jboner/2841832) and the [interactive version](https://colin-scott.github.io/personal_website/research/interactive_latency.html).
- [Building software systems at Google and lessons learned](https://www.youtube.com/watch?v=modXC5IWTJI) (Jeff Dean).

## Engineering blogs that explain real decisions

[Netflix](https://netflixtechblog.com/), [Uber](https://www.uber.com/blog/engineering/), [Stripe](https://stripe.com/blog/engineering), [Cloudflare](https://blog.cloudflare.com/), [Discord](https://discord.com/category/engineering), [Meta](https://engineering.fb.com/), [Dropbox](https://dropbox.tech/), [Shopify](https://shopify.engineering/), [GitHub](https://github.blog/engineering/), [Slack](https://slack.engineering/).

Good starting posts: [How Discord stores trillions of messages](https://discord.com/blog/how-discord-stores-trillions-of-messages), [Scaling Memcache at Facebook](https://research.facebook.com/publications/scaling-memcache-at-facebook/), [Scaling rate limiters at Stripe](https://stripe.com/blog/rate-limiters), [How Figma's databases team lived to tell the scale](https://www.figma.com/blog/how-figmas-databases-team-lived-to-tell-the-scale/).

## Videos

- [ByteByteGo](https://www.youtube.com/@ByteByteGo) and [Gaurav Sen](https://www.youtube.com/@gkcs): system design walkthroughs.
- [InfoQ](https://www.youtube.com/@InfoQ) and [Strange Loop](https://www.youtube.com/@StrangeLoopConf): architecture and systems conference talks.
- [Simple Made Easy](https://www.youtube.com/watch?v=SxdOUGdseq4) and [Hammock Driven Development](https://www.youtube.com/watch?v=f84n5oFoZBc) (Rich Hickey): thinking about problems before solutions.

## Practice in this repository

- Architecture write-ups: [architecture overview](../architecture/README.md) with [URL shortener](../architecture/url-shortener.md), [rate limiter service](../architecture/rate-limiter-service.md), [notification system](../architecture/notification-system.md), [chat system](../architecture/chat-system.md), [news feed](../architecture/news-feed.md), [payments and ledger](../architecture/payments-ledger.md), [file storage and sync](../architecture/file-storage-sync.md), [search autocomplete](../architecture/search-autocomplete.md), [job scheduler](../architecture/job-scheduler.md), [API gateway](../architecture/api-gateway.md).
- Guides: [scalability and caching](../../guides/scalability-and-caching.md), [distributed systems](../../guides/distributed-systems.md), [storage engines](../../guides/storage-engines.md), [multi-tenancy and security architecture](../../guides/multi-tenancy-and-security-architecture.md).
- Templates: [design document](../templates/design-doc.md), [architecture decision record](../templates/adr.md).
