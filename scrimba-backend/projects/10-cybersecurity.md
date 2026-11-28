# Secure API design — projects

[Project index](README.md) · [Related module](../modules/10-cybersecurity.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Harden a multi-user notes API

**Lessons:** 336–391. Build only in your own local lab. Create POST /notes, GET /notes/:id, PATCH /notes/:id, DELETE /notes/:id. Each note belongs to authenticated caller. Use strict Zod input validation, verified session, CSRF for mutations, parameterized SQL and safe rendering.

```sql
UPDATE notes SET content=$1
WHERE id=$2 AND owner_id=$3
RETURNING id,content;
```

Threat model STRIDE against sessions, notes, availability and logs; document control and test for each. Never accept owner ID from body. Test using two disposable accounts and harmless markup. **Acceptance:** owner CRUD works; anonymous denied; nonowner lookup/update denied; unexpected fields and oversize rejected; text renders literally; logs contain no tokens/passwords; session rotation/logout verified. Stretch: audit trail, password reset flow design and test plan.

## Project B — Deterministic API admission controller

**Lessons:** 392–418. Implement per-user token bucket, global concurrency cap and bounded retry feedback using fake time. Reuse [limiter implementations](../modules/10-cybersecurity.md#lesson-416). Keep test identities finite; production needs atomic shared quotas and eviction.

```js
export class Admission {
  active=0;
  constructor(maxActive){if(!Number.isInteger(maxActive)||maxActive<1)throw Error('Invalid cap');this.max=maxActive;}
  acquire(){
    if(this.active>=this.max)return null;
    this.active++;
    let released=false;
    return ()=>{if(!released){released=true;this.active--;}};
  }
}
```

Wrap asynchronous handler work in try/finally releasing acquired slot; token bucket controls admitted rate independently. Map quota rejection to 429 with Retry-After and global saturation to 503 per policy. **Acceptance:** cap 2 admits two, third rejected; double release doesn't decrement twice; rejected/failed work releases correctly; refill tests deterministic; no external load testing. Stretch: Redis atomic limiter, TTL, failure policy, per-tenant fairness and fake-clock simulation.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
