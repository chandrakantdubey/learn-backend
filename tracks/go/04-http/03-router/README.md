# Routing with path parameters

A router maps a method and a path to a handler and extracts values from the path. It must tell "no such path" (404) apart from "path exists but not for this method" (405), and a 405 response lists the allowed methods.

<!-- diagram:04-http/03-router -->
*Figure: the router first finds routes whose pattern matches the path, then checks the method. No path match is a 404, a path match with the wrong method is a 405 that lists the allowed methods.*

```mermaid
flowchart TD
    A["Incoming method + path"] --> B["Normalize: drop query string<br>and trailing slash"]
    B --> C{"Any route pattern<br>matches the path?"}
    C -- "no" --> N["404 Not Found"]
    C -- "yes" --> D{"One of them has<br>this method?"}
    D -- "no" --> M["405 Method Not Allowed<br>Allow: GET, POST"]
    D -- "yes" --> E["Prefer the route with more<br>literal segments: /users/me beats /users/:id"]
    E --> F["200: handler + decoded params"]
```
<!-- /diagram:04-http/03-router -->

## Your task

Implement `Router` in `exercise.go`:

- `Add(method, pattern, handler string)`. Patterns look like `/users/:id/posts/:post_id`. A segment starting with `:` captures one non-empty segment. `handler` is just a name the tests compare.
- `Resolve(method, path string) Result` returns:
  - `Status 200`, `Handler` and `Params` on a match. Captured values are percent-decoded (`%20` becomes a space).
  - `Status 405` and `Allow` (sorted, upper-case) when the path matches a route for another method.
  - `Status 404` otherwise.
- Methods are case-insensitive. A trailing slash and the query string (`?a=1`) are ignored. A literal segment beats a parameter: `/users/me` picks the literal route over `/users/:id`.

## Run

```bash
npm run go -- check 04.03
```

Background: [HTTP and API contracts](../../../../guides/http-and-api-contracts.md). JavaScript version: [router](../../../node/04-http/03-router/README.md).
