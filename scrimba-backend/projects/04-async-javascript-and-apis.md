# Asynchronous workflows — projects

[Project index](README.md) · [Related module](../modules/04-async-javascript-and-apis.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Concurrent catalog aggregator

**Lessons:** 045–065. Implement a function that loads required product data and optional recommendations concurrently from two local mock endpoints. A required failure should reject; optional failure should produce an explicit warning.

```js
export async function aggregate(loadProduct, loadRecommendations) {
  const [product,recs]=await Promise.allSettled([
    Promise.resolve().then(loadProduct),
    Promise.resolve().then(loadRecommendations)
  ]);
  if(product.status==='rejected')throw product.reason;
  return {product:product.value,recommendations:recs.status==='fulfilled'?recs.value:[],
          warning:recs.status==='rejected'?'Recommendations unavailable':null};
}
```

Inject async functions rather than hardcoding fetch in domain logic. Add request wrappers that check response.ok, validate JSON and set deadlines. **Tests:** both success; optional rejects; required rejects; requests begin before either finishes; result ordering stable. Stretch: cancel optional request when required request fails, using AbortController.

## Project B — Bounded job runner

**Lessons:** 060–067. Build an async worker pool for a list of job functions. Return per-job success/error in input order; never exceed the configured concurrency.

```js
export async function runJobs(jobs,limit=3){
  if(!Number.isSafeInteger(limit)||limit<1)throw Error('Invalid limit');
  const result=new Array(jobs.length);let next=0;
  async function worker(){
    while(next<jobs.length){
      const i=next++;
      try{result[i]={ok:true,value:await jobs[i]()};}
      catch(e){result[i]={ok:false,error:String(e.message??e)};}
    }
  }
  await Promise.all(Array.from({length:Math.min(limit,jobs.length)},worker));
  return result;
}
```

Instrument active count in test jobs, use short delays and intentional rejection. **Acceptance:** max active ≤ limit; empty list returns []; each job runs once; failed job doesn't erase other outcomes; limit 0 rejects. Stretch: per-job deadline, cooperative cancellation and retry only on explicitly retryable operations.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
