# API design and contracts

An API is a promise to clients you do not control. Good API design is mostly about what you refuse to change: error shapes, pagination, idempotency, versioning, and how clients learn about all of it.

## What to learn, in order

1. Resource modeling and HTTP semantics: methods, status codes, safe and idempotent operations, `PATCH` versus `PUT`.
2. Representation: JSON conventions, field naming, dates and money, nullability, unknown fields.
3. Errors: stable machine-readable codes, problem details, never leaking internals.
4. Collections: pagination (offset versus cursor), filtering, sorting, field selection, limits.
5. Safe retries: idempotency keys, conditional requests, optimistic concurrency with `ETag` and `If-Match`.
6. Evolution: additive changes, deprecation, versioning strategies, expand-and-contract, consumer-driven contracts.
7. Contracts as artifacts: OpenAPI, JSON Schema, protobuf, generated clients and servers.
8. Other styles and when they fit: GraphQL, gRPC, webhooks, server-sent events, WebSocket.
9. Security and abuse: authentication, authorization per resource, rate limiting, request size limits.

## Specifications and style guides

- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html), [RFC 7396: JSON Merge Patch](https://www.rfc-editor.org/rfc/rfc7396.html), [RFC 9457: Problem Details](https://www.rfc-editor.org/rfc/rfc9457.html), [RFC 8288: Web Linking](https://www.rfc-editor.org/rfc/rfc8288.html).
- [OpenAPI Specification](https://spec.openapis.org/oas/latest.html) and [AsyncAPI](https://www.asyncapi.com/docs).
- [Google API Improvement Proposals](https://google.aip.dev/): a large, consistent body of API design rules (resource names, pagination, long-running operations, errors).
- [Microsoft REST API guidelines](https://github.com/microsoft/api-guidelines) and [Zalando RESTful API guidelines](https://opensource.zalando.com/restful-api-guidelines/).
- [JSON:API](https://jsonapi.org/), [GraphQL specification](https://spec.graphql.org/) and [learn GraphQL](https://graphql.org/learn/), [gRPC documentation](https://grpc.io/docs/), [Protocol Buffers](https://protobuf.dev/).
- [Semantic Versioning](https://semver.org/).

## Articles

- [APIs as infrastructure: future-proofing Stripe with versioning](https://stripe.com/blog/api-versioning): how a long-lived public API absorbs change.
- [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests) and [Designing robust and predictable APIs with idempotency](https://stripe.com/blog/idempotency).
- [Making retries safe with idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) (Amazon Builders' Library).
- [Richardson Maturity Model](https://martinfowler.com/articles/richardsonMaturityModel.html) and [Roy Fielding's REST chapter](https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm): the source of the term and its constraints.
- [Hyrum's Law](https://www.hyrumslaw.com/): with enough users, every observable behavior becomes a dependency.
- [Online migrations at scale](https://stripe.com/blog/online-migrations): changing data without changing the contract.

## Videos and talks

- [How to design a good API and why it matters](https://www.youtube.com/watch?v=aAb7hSCtvGw) (Joshua Bloch, Google Tech Talks).
- [Simple Made Easy](https://www.youtube.com/watch?v=SxdOUGdseq4) (Rich Hickey): the difference between simple and easy, relevant to every interface you design.

## Practice in this repository

- Lessons: [module 05 (API design)](../../curriculum/api-design/README.md), [04.07 negotiation and caching](../../tracks/node/04-http/07-negotiation-and-caching), [04.04 reading a request body safely](../../tracks/node/04-http/04-request-body).
- Guide: [HTTP and API contracts](../../guides/http-and-api-contracts.md).
- Projects: [reservation-api](../../projects/reservation-api/README.md), [auth-service](../../projects/auth-service/README.md), [llm-client](../../projects/llm-client/README.md).
- Cheat sheet: [HTTP status codes](../cheatsheets/http-status-codes.md).
