*Figure: for a cross-origin JSON request the browser first sends a preflight. Only if the server allows the origin, method and headers does the browser send the real request and expose the response.*

```mermaid
sequenceDiagram
    participant P as Page on app.example.com
    participant B as Browser
    participant A as API on api.example.com
    P->>B: fetch PUT /items, JSON body
    B->>A: OPTIONS /items, Origin, Access-Control-Request-Method: PUT
    A-->>B: 204, Access-Control-Allow-Origin: https://app.example.com, Allow-Methods, Allow-Headers, Max-Age
    B->>A: PUT /items, Origin: https://app.example.com
    A-->>B: 200, Access-Control-Allow-Origin, Vary: Origin
    B-->>P: response readable
    Note over B,A: an origin that is not allowed gets no<br>Allow-Origin header and the page cannot read the response
```
