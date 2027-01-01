*Figure: the server sets a session cookie with restrictive attributes. The browser sends it back only over HTTPS, hides it from scripts, and leaves it off most cross-site requests.*

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    B->>S: POST /login (credentials)
    S-->>B: Set-Cookie: sid=..., HttpOnly, Secure, SameSite=Lax, Path=/, Max-Age=3600
    Note over B: HttpOnly: not readable by JavaScript<br>Secure: only sent over HTTPS
    B->>S: GET /account, Cookie: sid=...
    S-->>B: 200 (session found)
    Note over B: SameSite=Lax: not sent on cross-site<br>POST, fetch or iframe requests
```
