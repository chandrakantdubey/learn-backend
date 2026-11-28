# Course foundations — projects

[Project index](README.md) · [Related module](../modules/01-welcome.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Product lookup from scratch

**Lessons:** 001. **Goal:** Separate domain behavior from transport before introducing HTTP.

Build a small Node program that reads an ID from the command line and prints a JSON product or a structured error. Start with this fixture:

```js
const products = [{id: 1, name: 'Pen', priceCents: 150},
                  {id: 2, name: 'Notebook', priceCents: 500}];
export function lookup(raw) {
  if (!/^\d+$/.test(raw ?? '') || !Number.isSafeInteger(Number(raw)) || Number(raw)<1)
    return {status:400,error:'Invalid ID'};
  const product=products.find(p=>p.id===Number(raw));
  return product ? {status:200,product:{...product}} : {status:404,error:'Not found'};
}
```

Save as lookup.mjs. Add a CLI adapter using process.argv[2] and JSON.stringify; set process.exitCode to 1 on non-success. Add a separate test file using node:assert/strict.

| Input | Expected |
| --- | --- |
| "1" | 200, Pen |
| "99" | 404 |
| "1abc" | 400 |
| missing | 400 |

**Acceptance:** No mutation of fixture, no uncaught errors for invalid ID, deterministic tests. Stretch: swap array lookup for Map without changing caller contract.

## Project B — Backend learning workspace and request map

**Goal:** Establish a reproducible learning environment and a system mental model. Build a README-driven workspace with folders for shell, HTTP, SQL and tests. Record Node and Git versions; add a script that prints prerequisites without exposing environment secrets.

```bash
#!/usr/bin/env bash
set -eu
for cmd in node npm git; do
  command -v "$cmd" >/dev/null || { printf 'Missing: %s\n' "$cmd" >&2; exit 1; }
  "$cmd" --version
done
```

Draw the flow for placing an order: browser → API → authorization → transaction → response. Label failure outcomes at each boundary. Create a small architecture decision record explaining why in-memory storage is acceptable for early exercises but not durable orders.

**Acceptance:** Another learner can start from the README; prerequisites script returns nonzero when a tool is unavailable; diagram distinguishes 400, 401, 409 and 503. Stretch: add a version check and automated setup validation.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
