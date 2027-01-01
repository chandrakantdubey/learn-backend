*Figure: registration stores a random salt, the iteration count and a slow hash, never the password. Login repeats the same derivation and compares in constant time.*

```mermaid
flowchart LR
    subgraph Register
        direction TB
        P1["password"] --> K1["PBKDF2(password, random salt,<br>600000 iterations)"]
        K1 --> S1[("store: algorithm, iterations,<br>salt, hash")]
    end
    subgraph Login
        direction TB
        P2["password attempt"] --> K2["PBKDF2 with the stored<br>salt and iterations"]
        S1 --> K2
        K2 --> C{"constant-time<br>compare with stored hash"}
        C -- "equal" --> OK["signed in<br>(rehash if iterations are old)"]
        C -- "different" --> NO["rejected"]
    end
```
