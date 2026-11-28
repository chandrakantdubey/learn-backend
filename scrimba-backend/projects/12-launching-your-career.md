# Algorithms and portfolio — projects

[Project index](README.md) · [Related module](../modules/12-launching-your-career.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Interview algorithms test library

**Lessons:** 501–560. Assemble the [algorithm implementations and assertions](../modules/12-launching-your-career.md#lesson-560) into a package. Implement sorting/search, prefix sums, windows, graph connectivity, monotonic stacks and heap. Add a brute-force reference for optimized problems.

```js
export function bruteNextGreater(a){
  return a.map((x,i)=>a.slice(i+1).find(y=>y>x)??null);
}
export function optimizedNextGreater(a){
  const out=Array(a.length).fill(null),stack=[];
  for(let i=0;i<a.length;i++){
    while(stack.length&&a[stack.at(-1)]<a[i])out[stack.pop()]=a[i];
    stack.push(i);
  }
  return out;
}
```

Enumerate arrays of length 0–5 over values -1,0,1 and compare both implementations. Document invariants and time/space complexity. **Acceptance:** all small inputs agree; duplicates, empty and monotonic arrays tested; no mutation unless contract permits; algorithms run under node --test. Stretch: add seeded random property tests and benchmarks for larger bounded fixtures.

## Project B — Job scheduler and portfolio capstone

**Lessons:** 556–617. Build a local priority scheduler that admits jobs by priority (higher number first), FIFO for ties, and limits concurrent executions. Reuse MinHeap with comparator by priority and sequence. Implement queue, cancellation of queued work, status tracking and safe error handling.

```js
// Use this comparator with the existing MinHeap.
const compare=(a,b)=>b.priority-a.priority||a.sequence-b.sequence;
// Jobs A(priority=2,seq=1), B(3,2), C(2,3)
// Expected dequeue: B, A, C.
```

Inject async worker functions; test with fake jobs rather than external services. **Acceptance:** priority/tie order deterministic for queued jobs; at most configured concurrency; failed job recorded without blocking others; cancellation doesn't execute queued job; empty queue safe. Stretch: integrate scheduler with authenticated inventory API using durable queue and idempotency, document at-least-once delivery and recovery. Portfolio deliverable: architecture diagram, README setup, API contracts, tests, complexity analysis, failure handling and known limitations.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
