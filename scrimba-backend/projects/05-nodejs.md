# HTTP services — projects

[Project index](README.md) · [Related module](../modules/05-nodejs.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Wildlife observation REST API

**Lessons:** 068–087. Use the existing [Node wildlife practice project](../node_wild_explore/) as a reference or implement from scratch. Add GET /observations, GET /observations/:id, GET /observations?habitat=river&limit=10. Fixture: [{id:1,species:'Fox',habitat:'forest'},{id:2,species:'Otter',habitat:'river'}].

```js
export function selectObservations(items,params){
  for(const key of params.keys())
    if(!['habitat','limit'].includes(key)||params.getAll(key).length!==1)
      throw Error('Invalid query');
  const raw=params.get('limit')??'20';
  if(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>100)throw Error('Invalid limit');
  const habitat=params.get('habitat');
  return items.filter(x=>habitat===null||x.habitat===habitat).slice(0,Number(raw));
}
```

**Milestones:** module setup, pure filtering, HTTP routes, JSON/error envelope, 404/405, bounded list; write node:test for filters and fetch integration against ephemeral port. **Acceptance:** river returns Otter; limit=0 and repeated habitat return 400; unknown ID 404; unsupported method 405 with Allow; unknown routes 404. Stretch: cursor pagination and explicit origin policy.

## Project B — Live incident board with SSE

**Lessons:** 088–113. Build local API plus public UI: GET /api/incidents lists records; POST creates {title,severity}; GET /events streams new incident events. Use the full raw HTTP lab in [lesson 111](../modules/05-nodejs.md#lesson-111) as reference.

```js
export function validateIncident(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||
    Object.keys(input).some(k=>!['title','severity'].includes(k))||
    typeof input.title!=='string'||!input.title.trim()||input.title.length>120||
    !['low','medium','high'].includes(input.severity))throw Error('Invalid incident');
  return {title:input.title.trim(),severity:input.severity};
}
```

Use a bounded JSON parser (16 KiB), a server-generated ID, public/static allowlist, EventEmitter after accepted write, max stream count and disconnect cleanup. Browser renders title with textContent. **Acceptance:** invalid severity/title/oversize rejected; two local stream clients receive valid event; closing one removes listener; slow client cannot grow buffer indefinitely. Stretch: durable storage, replay IDs and transactional outbox; do not expose the unauthenticated lab publicly.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
