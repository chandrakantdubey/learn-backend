# Password hashing with PBKDF2

Never store passwords, and never store a fast hash of them. A password hash must be **salted** (so identical passwords differ and rainbow tables fail) and **slow** (so guessing is expensive). PBKDF2 repeats HMAC thousands of times. In production prefer scrypt or argon2 (`golang.org/x/crypto`); PBKDF2 is simple enough to build from the HMAC primitive, which is the point of this lesson.

## PBKDF2-HMAC-SHA256

For output block `i` (starting at 1):

```text
U1 = HMAC(password, salt || INT_32_BE(i))
U2 = HMAC(password, U1)
...
Uc = HMAC(password, U(c-1))
T_i = U1 xor U2 xor ... xor Uc
```

The derived key is `T_1 || T_2 || ...` cut to `dkLen` bytes. A SHA-256 block is 32 bytes, so `dkLen = 64` needs two blocks.

## Your task

- `PBKDF2(password, salt []byte, iterations, dkLen int) []byte`. Build it from `crypto/hmac` and `crypto/sha256`.
- `HashPassword(password string, salt []byte, iterations int) string`. A `nil` salt means 16 random bytes from `crypto/rand`. Return `"pbkdf2_sha256$<iterations>$<salt base64>$<hash base64>"` with standard base64 (`base64.StdEncoding`) and a 32-byte hash of the password bytes.
- `VerifyPassword(password, encoded string) bool` is true only when the password matches. Compare with `hmac.Equal` (or `subtle.ConstantTimeCompare`). Return `false`, never panic, for any malformed `encoded` (wrong prefix, wrong field count, non-numeric or non-positive iterations, bad base64).
- `NeedsRehash(encoded string, minIterations int) bool` is true when the stored iteration count is lower than `minIterations` or `encoded` is malformed. Use it on login to upgrade old hashes.

## Run

```bash
npm run go -- check 07.01
```

Background: [JavaScript version](../../../node/07-security/01-password-hashing/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
