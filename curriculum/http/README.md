# HTTP

Every backend speaks HTTP, and frameworks hide most of it. This module builds the layers yourself: parsing the bytes of a request, serving responses with correct status codes and headers, routing, reading bodies safely, composing middleware, and answering conditional requests. After it, a framework is a set of defaults you can judge instead of magic.

## Ideas that hold in every language

- A request is a method, a target, headers and an optional body. Bodies are framed by `Content-Length` or chunked encoding. Data arrives in pieces, so parsers must handle partial input.
- The status code is part of the contract: `404` for an unknown path, `405` with `Allow` for a known path and the wrong method, `415` for an unsupported media type, `413` for a body that is too large.
- `HEAD` is `GET` without the body. Conditional requests (`ETag`, `If-None-Match`, `If-Modified-Since`) return `304` and save bandwidth.
- Middleware is an onion: each layer runs code before and after the next. Order matters for authentication, logging and error handling.
- Untrusted input has limits: maximum body size, maximum header size, timeouts.

*Figure: one request travels through the layers this module builds: parsing the bytes, routing, the middleware chain, the handler, and a response with the right status and headers.*

```mermaid
flowchart LR
    B["bytes from the socket"] --> P["parse request<br>line, headers, body"]
    P --> R{"route<br>path and method"}
    R -- "no path" --> E404["404"]
    R -- "wrong method" --> E405["405 + Allow"]
    R -- "match" --> MW["middleware<br>logging, auth, body limits"]
    MW --> H["handler"]
    H --> C{"If-None-Match<br>matches ETag?"}
    C -- "yes" --> N304["304, no body"]
    C -- "no" --> OK["200 + body<br>Content-Type, Content-Length"]
```

## Where languages differ

Node.js exposes `node:http` with streams. Python's standard interface is WSGI (synchronous) or ASGI (async), and `http.server` for small servers. Go's `net/http` is production-grade without a framework and uses the `http.Handler` interface. The lessons use each language's standard library.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| HTTP messages on the wire | [04.01](../../tracks/node/04-http/01-http-messages/README.md) | [04.01](../../tracks/python/04-http/01-http-messages/README.md) | [04.01](../../tracks/go/04-http/01-http-messages/README.md) |
| A raw HTTP server | [04.02](../../tracks/node/04-http/02-raw-server/README.md) | [04.02](../../tracks/python/04-http/02-raw-server/README.md) | [04.02](../../tracks/go/04-http/02-raw-server/README.md) |
| A router | [04.03](../../tracks/node/04-http/03-router/README.md) | [04.03](../../tracks/python/04-http/03-router/README.md) | [04.03](../../tracks/go/04-http/03-router/README.md) |
| Reading a request body safely | [04.04](../../tracks/node/04-http/04-request-body/README.md) | [04.04](../../tracks/python/04-http/04-request-body/README.md) | [04.04](../../tracks/go/04-http/04-request-body/README.md) |
| Middleware composition | [04.05](../../tracks/node/04-http/05-middleware-compose/README.md) | [04.05](../../tracks/python/04-http/05-middleware-compose/README.md) | [04.05](../../tracks/go/04-http/05-middleware-compose/README.md) |
| Build a mini web framework | [04.06](../../tracks/node/04-http/06-mini-framework/README.md) | [04.06](../../tracks/python/04-http/06-mini-framework/README.md) | [04.06](../../tracks/go/04-http/06-mini-framework/README.md) |
| Content negotiation, ETags and Cache-Control | [04.07](../../tracks/node/04-http/07-negotiation-and-caching/README.md) | [04.07](../../tracks/python/04-http/07-negotiation-and-caching/README.md) | [04.07](../../tracks/go/04-http/07-negotiation-and-caching/README.md) |
| Chunked encoding and message framing | [04.08](../../tracks/node/04-http/08-chunked-encoding/README.md) | [04.08](../../tracks/python/04-http/08-chunked-encoding/README.md) | [04.08](../../tracks/go/04-http/08-chunked-encoding/README.md) |
| Set-Cookie and Cookie headers | [04.09](../../tracks/node/04-http/09-cookies/README.md) | [04.09](../../tracks/python/04-http/09-cookies/README.md) | [04.09](../../tracks/go/04-http/09-cookies/README.md) |
<!-- /generated:lessons -->

## Go deeper

[HTTP and API contracts](../../guides/http-and-api-contracts.md), [raw HTTP server in Node.js](../../guides/node-http-server-guide.md), [web and networking resources](../../docs/learning-resources/web-and-networking.md), [HTTP status codes](../../docs/cheatsheets/http-status-codes.md).
