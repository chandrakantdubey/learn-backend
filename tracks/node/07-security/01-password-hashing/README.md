# Password hashing

Never store passwords, and never store a fast hash of them. If your database leaks, an attacker with a GPU tests billions of SHA-256 guesses per second. A password hash must be slow and memory-hard, salted per user, and compared in constant time.

<!-- diagram:07-security/01-password-hashing -->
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
<!-- /diagram:07-security/01-password-hashing -->

## Concepts

- **Salt**: random bytes stored next to the hash, unique per password. Identical passwords then produce different hashes and precomputed tables are useless.
- **scrypt** (built into Node as `crypto.scrypt`) and **argon2id** are the standard choices; bcrypt is acceptable. Parameters (`N` CPU/memory cost, `r`, `p`) must be stored with the hash so you can raise them later and rehash users on their next login.
- `crypto.scrypt` is asynchronous and runs in the libuv thread pool. `scryptSync` blocks the event loop for every login.
- Compare with `crypto.timingSafeEqual`, not `===`: string comparison returns early at the first differing byte, which leaks information through timing. It throws if lengths differ, so check lengths first.
- Bound the input length. Hashing a 100 MB "password" is a cheap denial of service.
- A login failure message must not reveal whether the account exists.

## Format

```text
scrypt$<N>$<r>$<p>$<salt base64>$<hash base64>
```

## Your task

- `hashPassword(password, { N = 16384, r = 8, p = 1 } = {})` returns the format above with a fresh 16-byte salt and a 32-byte derived key. Throw `RangeError` if `password` is not a string, is empty, or is longer than 1024 characters.
- `verifyPassword(password, stored)` returns a boolean, never throws on malformed `stored` (return `false`), uses the parameters embedded in `stored`, and compares in constant time. It also returns `false` for over-long or non-string passwords.
- `needsRehash(stored, { N = 16384, r = 8, p = 1 } = {})` is `true` when the stored parameters differ from the target (or `stored` is malformed).

## Run

```bash
npm run check -- 07.01
```

## Going deeper

[Identity and authorization](../../../../guides/identity-and-authorization.md).
