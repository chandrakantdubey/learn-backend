# Password hashing with PBKDF2

Never store passwords, and never store a fast hash of them. A password hash must be **salted** (so identical passwords differ and rainbow tables fail) and **slow** (so guessing is expensive). PBKDF2 repeats HMAC thousands of times. In production prefer scrypt or argon2 where available; PBKDF2 is simple enough to build from the HMAC primitive, which is the point of this lesson.

## PBKDF2-HMAC-SHA256

For output block `i` (starting at 1):

```text
U1 = HMAC(password, salt || INT_32_BE(i))
U2 = HMAC(password, U1)
...
Uc = HMAC(password, U(c-1))
T_i = U1 xor U2 xor ... xor Uc
```

The derived key is `T_1 || T_2 || ...` cut to `dklen` bytes. A SHA-256 block is 32 bytes, so `dklen = 64` needs two blocks.

## Your task

- `pbkdf2(password, salt, iterations, dklen)` takes `bytes`, `bytes`, `int`, `int` and returns `bytes`. Build it from `hmac` and `hashlib.sha256`. **Do not call `hashlib.pbkdf2_hmac`** (the tests compare against it).
- `hash_password(password, salt=None, iterations=600000)` takes a `str`. With `salt=None` use 16 random bytes (`os.urandom`). Return `"pbkdf2_sha256$<iterations>$<salt base64>$<hash base64>"` with standard base64 and a 32-byte hash of the UTF-8 password.
- `verify_password(password, encoded)` returns `True` only if the password matches. Compare with `hmac.compare_digest`. Return `False`, never raise, for any malformed `encoded` value (wrong prefix, wrong field count, non-numeric or non-positive iterations, bad base64).
- `needs_rehash(encoded, min_iterations)` returns `True` when the stored iteration count is lower than `min_iterations` (or `encoded` is malformed). Use it on login to upgrade old hashes.

## Run

```bash
npm run py -- check 07.01
```

Background: [JavaScript version](../../../node/07-security/01-password-hashing/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
