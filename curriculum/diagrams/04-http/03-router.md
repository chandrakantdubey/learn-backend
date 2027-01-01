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
