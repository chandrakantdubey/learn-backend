# 03 — Web Architecture Fundamentals

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md) · [Module projects](../projects/03-web-architecture.md) · [Runnable example](../labs/foundations/03-http-diagnostics.sh)

20 lessons. Each lesson includes its explanation, worked example, result, deeper understanding, a practice problem with solution, and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 025

**Intro**

**Explanation.** A web request crosses naming, transport, HTTP and application layers. Distinguish where a failure occurs before debugging.

**Practice / apply.** Sketch browser → resolver → server → database → response.

#### Worked example

```text
Browser → DNS resolver → IP/port → TLS → HTTP → application → database → response.
```

**Expected result / takeaway:** A failure at any stage needs a different diagnostic; an HTTP 500 proves the HTTP endpoint responded.

#### 1. End-to-end mental model

```mermaid
sequenceDiagram
 participant B as Browser
 participant D as DNS resolver
 participant E as Edge / load balancer
 participant A as Application
 participant DB as Database
 B->>D: Resolve hostname
 D-->>B: IP address
 B->>E: Establish transport and TLS
 B->>E: HTTP request
 E->>A: Forward request
 A->>DB: Query
 DB-->>A: Result
 A-->>E: HTTP response
 E-->>B: Response
```

IP provides network addressing and routing. TCP provides ordered, reliable byte streams; UDP sends datagrams without those guarantees. HTTP/1.1 and HTTP/2 usually operate over TCP; HTTP/3 operates over QUIC over UDP. TLS authenticates endpoints and protects data in transit. DNS translates domain names into records, so a browser can find a server. Port numbers identify transport endpoints at a given address. HTTP describes application-level semantics, not packet delivery.

#### Deeper understanding

Layers provide distinct contracts; DNS resolution does not imply application availability.

#### Practice problem and solution

**Problem:** Name a diagnostic for DNS and one for HTTP.

<details>
<summary>Show solution</summary>

dig example.com; curl -I https://example.com.

</details>

**My notes:**

## How the Internet Works

### Lesson 026

**Web & IP Addresses**

**Explanation.** An IP address identifies an interface for routing packets; domain names provide human-readable identifiers. IPv4 and IPv6 differ in address size and representation.

**Practice / apply.** Compare ip addr and a DNS lookup; explain public vs private addresses.

#### Worked example

```bash
ip addr; dig +short example.com A; dig +short example.com AAAA
```

**Expected result / takeaway:** Interfaces show local addresses; DNS answers may return public IPv4 and IPv6 addresses.

#### Deeper understanding

An IP address locates a network interface; DNS names can map to multiple addresses.

#### Practice problem and solution

**Problem:** Why might two users receive different addresses for one hostname?

<details>
<summary>Show solution</summary>

Geo-routing, load balancing, cached answers or IPv4/IPv6 differences.

</details>

**My notes:**

### Lesson 027

**Ports**

**Explanation.** A transport port identifies a socket endpoint on a host. TCP and UDP have distinct port namespaces; HTTP commonly uses 80 and HTTPS 443.

**Practice / apply.** Run a local server on 3000 and inspect listening sockets with ss -ltn.

#### Worked example

```bash
node -e "require('node:http').createServer((q,s)=>s.end('ok')).listen(3000,'127.0.0.1')"
# second terminal: ss -ltn; curl http://127.0.0.1:3000
```

**Expected result / takeaway:** A listening TCP socket on port 3000 returns ok; a different unused port is refused.

#### Deeper understanding

A socket is identified by protocol and endpoint addresses/ports; clients usually use ephemeral source ports.

#### Practice problem and solution

**Problem:** Can TCP and UDP both use port 53?

<details>
<summary>Show solution</summary>

Yes; they have separate transport namespaces.

</details>

**My notes:**

### Lesson 028

**DNS**

**Explanation.** DNS resolves names to records such as A, AAAA, CNAME and MX. Recursive resolvers cache answers according to TTL.

**Practice / apply.** Run dig example.com A and dig example.com AAAA; distinguish resolver from authoritative server.

#### Worked example

```bash
dig example.com A; dig example.com NS; dig example.com MX
```

**Expected result / takeaway:** A is address data; NS names authority; MX identifies mail exchangers when configured.

#### 2. DNS and network addressing

| Record | Meaning |
| --- | --- |
| A / AAAA | IPv4 / IPv6 address |
| CNAME | Alias to another canonical name |
| MX | Mail exchanger |
| NS | Authoritative nameserver |
| TXT | Text data, often verification or policy |

Resolvers cache answers for a time bounded by TTL, so changing DNS does not guarantee every client immediately sees the new record. NXDOMAIN indicates the queried name does not exist; a successful response with no requested record is a different case. Private addresses and loopback are not globally routable; NAT may translate addresses across network boundaries.

```bash
dig example.com A
dig example.com AAAA
dig example.com NS
dig +short example.com
# Linux:
ip addr
ip route
ss -ltn
```

For local practice, start a server in the lab using `node -e "require('node:http').createServer((q,s)=>s.end('hello')).listen(3000,'127.0.0.1')"` and inspect the listener in a second terminal. Binding to loopback limits access to the machine; binding to all interfaces requires an explicit exposure decision.

#### Deeper understanding

TTL bounds normal cache reuse but resolver behavior and negative caching matter.

#### Practice problem and solution

**Problem:** Why does a DNS change not reach every user immediately?

<details>
<summary>Show solution</summary>

Cached old answers remain valid until their TTL expires.

</details>

**My notes:**

### Lesson 029

**How Devices Talk**

**Explanation.** IP routes packets; TCP provides an ordered reliable byte stream while UDP provides datagrams without built-in delivery guarantees. TLS adds authenticated encryption.

**Practice / apply.** Compare a TCP connection and a UDP DNS request conceptually; where would retransmission occur?

#### Worked example

```text
TCP: ordered byte stream with retransmission. UDP: independent datagrams. TLS: authenticated encryption above transport.
```

**Expected result / takeaway:** TCP does not preserve application message boundaries; HTTP parses them.

#### Deeper understanding

TCP is a byte stream, so one write can arrive in multiple reads.

#### Practice problem and solution

**Problem:** How should a protocol identify message boundaries?

<details>
<summary>Show solution</summary>

Use an explicit length, delimiter or protocol framing; never assume one read equals one message.

</details>

**My notes:**

### Lesson 030

**HTTP The Lingua Franca of the Web**

**Explanation.** HTTP defines request methods, target, headers, body and response status. Semantics are separate from connection transport.

**Practice / apply.** Run curl -i https://example.com; distinguish status, headers and body.

#### Worked example

```http
GET /products?limit=10 HTTP/1.1
Host: example.test
Accept: application/json
```

**Expected result / takeaway:** A server may return 200 with JSON or 4xx for invalid input; method and path define the operation.

#### 3. HTTP as an interface contract

```http
GET /products?limit=10 HTTP/1.1
Host: example.com
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: private, no-store

{"items":[]}
```

| Method | Common semantics | Safe / idempotent |
| --- | --- | --- |
| GET | Read resource | Yes / yes |
| HEAD | GET metadata without body | Yes / yes |
| POST | Process or create | No / not guaranteed |
| PUT | Replace resource | No / yes |
| PATCH | Partially modify | No / not guaranteed |
| DELETE | Remove resource | No / yes |

Idempotency means repeated identical requests have the same intended effect, not necessarily identical responses. Status codes should communicate outcomes: 200 OK, 201 Created, 204 No Content, 400 bad input, 401 missing/invalid authentication, 403 forbidden, 404 not found, 409 conflict, 429 rate limit and 503 temporarily unavailable.

#### Deeper understanding

HTTP status, headers and body form a contract independent of the transport version.

#### Practice problem and solution

**Problem:** Which method fits replacing an existing resource representation?

<details>
<summary>Show solution</summary>

PUT; repeated identical requests have the same intended effect.

</details>

**My notes:**

### Lesson 031

**Dev Tools**

**Explanation.** Browser Network tools reveal individual requests, status codes, timing, payload and cache behavior.

**Practice / apply.** Reload a page with DevTools Network open; inspect one request's timing and response headers.

#### Worked example

```text
DevTools → Network → select request → Headers, Response, Timing; reload once with cache disabled.
```

**Expected result / takeaway:** You can distinguish transfer delay from application response delay and inspect actual status.

#### Deeper understanding

A waterfall includes queued, connection and server response time; connection reuse can omit phases.

#### Practice problem and solution

**Problem:** How would you compare cached and uncached asset requests?

<details>
<summary>Show solution</summary>

Inspect status, transferred bytes and timing with cache enabled, then temporarily disabled.

</details>

**My notes:**

### Lesson 032

**Hosting**

**Explanation.** Hosting runs application processes on infrastructure that can receive traffic. DNS points a name to an endpoint, not directly to source code.

**Practice / apply.** Sketch DNS → load balancer → app instances; distinguish deployment from domain registration.

#### Worked example

```text
api.example.test → DNS → load balancer → app instances → private database.
```

**Expected result / takeaway:** Adding replicas increases application capacity but also database connections; DNS is not a deployment mechanism.

#### 6. Hosting and caching

A typical deployment places a reverse proxy/load balancer in front of one or more app instances. DNS maps names to the ingress, TLS terminates at an explicitly trusted layer, and private databases are reachable only from authorized networks. Latency includes network round trips, queueing, server work and dependency calls. Cache immutable static assets aggressively with content-hashed URLs; avoid shared caching of private responses. A cache hit should never bypass required authorization.

**Mastery check:** Explain why successful DNS and TCP connections can still produce HTTP 500; why retrying POST may create duplicates; and why a TLS certificate does not establish whether an authenticated user is authorized. These are application-level concerns distinct from transport.

References: [HTTP semantics RFC 9110](https://www.rfc-editor.org/rfc/rfc9110), [MDN HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP), [curl documentation](https://curl.se/docs/manpage.html).

#### Deeper understanding

A load balancer distributes traffic but does not automatically scale storage.

#### Practice problem and solution

**Problem:** What happens to DB connections when replicas double?

<details>
<summary>Show solution</summary>

Potential connections double if pool size stays constant; budget them globally.

</details>

**My notes:**

### Lesson 033

**Quiz time!**

**Explanation.** Use retrieval practice to identify gaps in addressing, ports, DNS, transport, HTTP and hosting.

**Practice / apply.** Explain why a correct DNS answer does not guarantee that HTTPS works.

#### Worked example

```text
Question: DNS resolves but TLS verification fails. Is DNS broken? Answer: not necessarily; inspect certificate hostname and trust chain.
```

**Expected result / takeaway:** Correct DNS and a reachable port are insufficient for successful HTTPS.

#### Deeper understanding

A 401 is an application-level response, not proof of network failure.

#### Practice problem and solution

**Problem:** DNS works and HTTP returns 401; what next?

<details>
<summary>Show solution</summary>

Inspect authentication credentials and challenge headers.

</details>

**My notes:**

### Lesson 034

**Outro**

**Explanation.** The network stack is layered: troubleshoot DNS before transport, TLS before HTTP, and HTTP before business logic.

**Practice / apply.** Trace a request without looking at previous notes.

#### Worked example

```text
DNS works; TCP refused → listener issue. TCP works; HTTP 503 → application or dependency issue.
```

**Expected result / takeaway:** Troubleshoot from lower layers upward, using evidence rather than restarting everything.

#### Deeper understanding

Troubleshoot the earliest failed layer to avoid changing healthy components.

#### Practice problem and solution

**Problem:** Connection refused on localhost:3000; what inspect?

<details>
<summary>Show solution</summary>

ss -ltn and app process logs; ensure correct bind address/port.

</details>

**My notes:**

## CLI Network Tools

### Lesson 035

**Intro**

**Explanation.** Command-line networking makes each layer observable independently of a browser.

**Practice / apply.** Choose a test domain and record baseline DNS and HTTP results.

#### Worked example

```bash
curl -sS -o /dev/null -w '%{http_code}\n' --max-time 10 https://example.com
```

**Expected result / takeaway:** A numeric HTTP code shows an HTTP response; a nonzero curl exit indicates a transfer-level failure.

#### 4. Diagnostic command guide

```bash
# DNS and network route (ICMP may be blocked)
dig example.com A
ping -c 3 example.com
tracepath example.com  # or traceroute, if installed
# HTTP metadata and detailed timing
curl -I https://example.com
curl -sS -o /dev/null --connect-timeout 5 --max-time 15 \
  -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} first_byte=%{time_starttransfer} total=%{time_total}\n' \
  https://example.com
# Certificate identity and verification
openssl s_client -connect example.com:443 -servername example.com \
  -verify_hostname example.com </dev/null
```

The curl timings are cumulative from request start, not independent phase durations. Use differences for phase estimates. In browser DevTools, inspect request method, response status, payload, timing, initiator and cache headers. Disable cache temporarily only when diagnosing a cache-specific issue.

#### Deeper understanding

Use deadlines so a diagnostic does not hang indefinitely.

#### Practice problem and solution

**Problem:** Request only status code with a 5s total timeout.

<details>
<summary>Show solution</summary>

curl -sS -o /dev/null -w '%{http_code}\n' --max-time 5 https://example.com.

</details>

**My notes:**

### Lesson 036

**Resolve DNS Records**

**Explanation.** dig and nslookup query DNS records; dig +short reduces output but hides TTL and flags.

**Practice / apply.** Compare dig example.com A and dig +short example.com; inspect TTL in the full answer.

#### Worked example

```bash
dig example.com A +noall +answer
```

**Expected result / takeaway:** Displays answer records with TTL; +short hides TTL.

#### Deeper understanding

DNS answer sections expose record data and TTL; resolver choice matters.

#### Practice problem and solution

**Problem:** Compare A vs AAAA.

<details>
<summary>Show solution</summary>

dig example.com A; dig example.com AAAA; the latter contains IPv6 records if configured.

</details>

**My notes:**

### Lesson 037

**Test Network Connectivity & DNS Resolution**

**Explanation.** ping tests ICMP reachability where permitted; a successful DNS lookup does not prove a route or application is available.

**Practice / apply.** Compare dig example.com and ping -c 3 example.com; explain why blocked ICMP is inconclusive.

#### Worked example

```bash
dig example.com; ping -c 3 example.com
```

**Expected result / takeaway:** DNS can succeed while ping fails because ICMP is filtered; test the actual HTTP endpoint too.

#### Deeper understanding

ICMP reachability is neither necessary nor sufficient for HTTP success.

#### Practice problem and solution

**Problem:** Ping fails but curl returns 200; is API down?

<details>
<summary>Show solution</summary>

No; ICMP may be blocked while HTTPS works.

</details>

**My notes:**

### Lesson 038

**Diagnose Network Paths**

**Explanation.** traceroute or tracepath estimates network hops through TTL expiry. Missing hops may reflect ICMP filtering, not packet loss to the final destination.

**Practice / apply.** Run tracepath example.com if installed; compare first and final hops.

#### Worked example

```bash
tracepath example.com # Linux, if installed
```

**Expected result / takeaway:** Shows inferred hops and path MTU; gaps do not prove downstream connectivity failure.

#### Deeper understanding

Traceroute samples hop responses; a silent router may forward packets normally.

#### Practice problem and solution

**Problem:** A middle hop shows no reply but destination responds; interpretation?

<details>
<summary>Show solution</summary>

Do not conclude packet loss from missing hop responses alone.

</details>

**My notes:**

### Lesson 039

**Get Domain Registration Info**

**Explanation.** Domain registration metadata is available through RDAP or whois, subject to redaction and privacy rules. It differs from DNS record data.

**Practice / apply.** Compare registrar and nameserver information with dig NS example.com.

#### Worked example

```bash
whois example.com # if installed; compare with dig example.com NS
```

**Expected result / takeaway:** Registration data and nameserver records answer different questions; contact data may be redacted.

#### Deeper understanding

Registration records describe domain delegation/ownership metadata; privacy redaction is normal.

#### Practice problem and solution

**Problem:** Check authoritative nameservers rather than registrar contact details.

<details>
<summary>Show solution</summary>

dig example.com NS.

</details>

**My notes:**

### Lesson 040

**Fetch HTTP Headers**

**Explanation.** curl -I requests headers with HEAD; curl -i includes headers in a normal response. Servers may handle HEAD differently.

**Practice / apply.** Inspect cache-control, content-type and server response status without downloading a large body.

#### Worked example

```bash
curl -I https://example.com; curl -i https://example.com
```

**Expected result / takeaway:** HEAD requests metadata; -i includes headers with the normal GET body.

#### Deeper understanding

HEAD may omit body while reporting the GET representation metadata; servers can implement it imperfectly.

#### Practice problem and solution

**Problem:** Inspect content type without downloading body.

<details>
<summary>Show solution</summary>

curl -I https://example.com; compare with GET headers if behavior differs.

</details>

**My notes:**

### Lesson 041

**Show Network Interfaces**

**Explanation.** Interfaces have addresses, link state and routes. Loopback addresses reach the same host; default routes direct traffic beyond local networks.

**Practice / apply.** Run ip addr and ip route on Linux; identify loopback and default gateway.

#### Worked example

```bash
ip -brief addr; ip route show default
```

**Expected result / takeaway:** The first lists interface addresses; the default route indicates where nonlocal traffic is sent.

#### Deeper understanding

Loopback routes traffic within the same host or network namespace.

#### Practice problem and solution

**Problem:** Why can't another container use localhost to reach your API container?

<details>
<summary>Show solution</summary>

Its loopback belongs to itself; use the service DNS name and published network.

</details>

**My notes:**

### Lesson 042

**Test Server Availability**

**Explanation.** Check service reachability at the actual transport and application layers rather than relying only on ping.

**Practice / apply.** Use curl --connect-timeout 5 --max-time 10 https://example.com; compare timeout vs HTTP error.

#### Worked example

```bash
curl -fsS --connect-timeout 3 --max-time 8 http://127.0.0.1:3000/
```

**Expected result / takeaway:** With the local server running, prints ok; with no listener, curl fails quickly.

#### 5. Worked troubleshooting scenario

A client reports that an API is unavailable. Start by reproducing with an explicit hostname and path. Resolve DNS; if it fails, investigate records and resolver. If connection is refused, inspect listener, port and network rules. If connection times out, examine route and firewall. If TLS fails, inspect certificate hostname, validity and trust. If HTTPS succeeds but returns 503, investigate application capacity, health checks and dependencies. A 401 is evidence that an HTTP server responded, not evidence of network failure.

| Symptom | Likely layer | Next check |
| --- | --- | --- |
| Could not resolve host | DNS | dig / resolver |
| Connection refused | Transport/listener | ss, service status |
| Connection timeout | Route/firewall/load | route, allowed ports |
| Certificate verify failure | TLS | certificate and trust chain |
| 404 | HTTP routing/resource | method/path |
| 503 | Service readiness/capacity | logs, metrics, dependency health |

#### Deeper understanding

Connection timeout and HTTP timeout are separate; bound both.

#### Practice problem and solution

**Problem:** Check local server with 2s connect and 5s total timeout.

<details>
<summary>Show solution</summary>

curl --connect-timeout 2 --max-time 5 http://127.0.0.1:3000.

</details>

**My notes:**

### Lesson 043

**Inspect TLS Handshake**

**Explanation.** TLS negotiation verifies identity and establishes encrypted communication. SNI selects the certificate for a hostname on shared infrastructure.

**Practice / apply.** Run openssl s_client -connect example.com:443 -servername example.com -verify_hostname example.com </dev/null; inspect certificate dates and verification.

#### Worked example

```bash
openssl s_client -connect example.com:443 -servername example.com -verify_hostname example.com </dev/null
```

**Expected result / takeaway:** Inspect verification result and certificate chain; SNI selects the appropriate virtual host.

#### Deeper understanding

TLS hostname verification is separate from basic encryption; SNI selects virtual host.

#### Practice problem and solution

**Problem:** Why supply -servername when using openssl s_client?

<details>
<summary>Show solution</summary>

It requests the intended virtual host certificate; also verify the hostname and trust chain.

</details>

**My notes:**

### Lesson 044

**Section outro**

**Explanation.** Combine DNS, path, connection, TLS and HTTP checks into a short incident triage routine.

**Practice / apply.** Describe the next diagnostic for DNS failure, connection refusal, certificate error and HTTP 503.

#### Worked example

```text
Incident: name resolves, curl connects, server returns 503. Next step: inspect readiness, dependency health and capacity metrics.
```

**Expected result / takeaway:** Network layers are functioning sufficiently to carry an HTTP response; focus on the service.

#### Deeper understanding

Capture timestamps and request IDs when escalating an incident.

#### Practice problem and solution

**Problem:** TLS succeeds, HTTP 503, DB pool full; choose first mitigation.

<details>
<summary>Show solution</summary>

Reduce overload or shed traffic, inspect pool saturation and slow queries; do not blindly increase pools.

</details>

**My notes:**

