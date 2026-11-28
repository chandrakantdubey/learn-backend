# Network diagnosis — projects

[Project index](README.md) · [Related module](../modules/03-web-architecture.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — HTTP diagnostic CLI

**Lessons:** 025–044. Build a shell tool that checks a user-supplied HTTP(S) URL and reports status and cumulative timings. Use only public test URLs or your own local server; do not scan arbitrary hosts.

```bash
#!/usr/bin/env bash
set -eu
url=${1:?Provide a test HTTP(S) URL}
case "$url" in http://*|https://*) ;; *) echo 'Invalid scheme' >&2; exit 2;; esac
curl --proto '=http,https' -sS -o /dev/null --connect-timeout 3 --max-time 10 \
  -w 'status=%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} first_byte=%{time_starttransfer} total=%{time_total}\n' \
  -- "$url"
```

Record DNS lookup separately using dig, then compare request timing with reused connections in browser DevTools. **Acceptance:** existing local endpoint returns 200, missing local path 404, stopped server returns nonzero curl status, invalid scheme rejected. Distinguish HTTP failure from transport failure. Stretch: output JSON and compare medians from a handful of sequential calls.

## Project B — Local reverse proxy and failure diagnosis

**Lessons:** 027–032, 040–044. Build a two-process lab: a tiny API listens on 127.0.0.1:3001 and a gateway on 127.0.0.1:3000. The gateway forwards only GET /health to the fixed upstream, never user-selected destinations.

```js
// gateway.mjs
import {createServer} from 'node:http';
createServer(async (req,res)=>{
  if(req.method!=='GET'||req.url!=='/health'){res.writeHead(404);return res.end();}
  try {
    const upstream=await fetch('http://127.0.0.1:3001/health',{signal:AbortSignal.timeout(1500)});
    const body=await upstream.text(); // trusted tiny lab response only
    res.writeHead(upstream.status,{'Content-Type':'text/plain'});res.end(body);
  } catch {res.writeHead(502);res.end('Upstream unavailable');}
}).listen(3000,'127.0.0.1');
```

Create upstream using node:http and return plain text "ok". Start both processes, curl gateway, stop upstream and repeat. **Acceptance:** 200 when healthy, 502 when refused, 404 for other paths, bounded wait. Production proxy would need bounded streaming, header policy, abort propagation and explicit 504 timeout distinction. Stretch: document sequence diagram, compare direct and gateway latency.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
