*Figure: checks run in a fixed order. Another tenant's resource is reported as not found so its existence does not leak, and the role table is only consulted inside the right organization.*

```mermaid
flowchart TD
    A["user, action, resource"] --> B{"Authenticated?"}
    B -- "no" --> U["401 unauthenticated"]
    B -- "yes" --> C{"Same organization<br>as the resource?"}
    C -- "no" --> NF["404 not_found"]
    C -- "yes" --> D{"Role allows the action?<br>admin: all<br>member: read, create, own update and delete<br>viewer: read"}
    D -- "no" --> F["403 forbidden"]
    D -- "yes" --> OK["allow"]
```
