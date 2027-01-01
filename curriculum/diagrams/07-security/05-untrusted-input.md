*Figure: an outbound URL from a user is checked in order, and only a URL that passes every check is fetched. The classic SSRF target, the cloud metadata address, fails the last check.*

```mermaid
flowchart TD
    A["URL from the client"] --> B{"Parses, has a host,<br>valid port?"}
    B -- "no" --> E1["malformed"]
    B -- "yes" --> C{"Scheme http or https?"}
    C -- "no" --> E2["scheme"]
    C -- "yes" --> D{"No user:pass@<br>credentials?"}
    D -- "no" --> E3["userinfo"]
    D -- "yes" --> F{"Host on the allowlist<br>(when one is set)?"}
    F -- "no" --> E4["host_not_allowed"]
    F -- "yes" --> G{"Not localhost, private,<br>loopback or link-local<br>(169.254.169.254)?"}
    G -- "no" --> E5["private_address"]
    G -- "yes" --> OK["safe to fetch"]
```
