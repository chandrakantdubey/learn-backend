# 03 — Web Architecture Fundamentals

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

20 lessons. Study the course chapter, then use the numbered lesson explanations and exercises as a detailed topic reference. Only **My notes** is reserved for your additions.

## Course chapter: how a request travels through the web

### 1. End-to-end mental model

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

### 2. DNS and network addressing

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

### 3. HTTP as an interface contract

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

### 4. Diagnostic command guide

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

### 5. Worked troubleshooting scenario

A client reports that an API is unavailable. Start by reproducing with an explicit hostname and path. Resolve DNS; if it fails, investigate records and resolver. If connection is refused, inspect listener, port and network rules. If connection times out, examine route and firewall. If TLS fails, inspect certificate hostname, validity and trust. If HTTPS succeeds but returns 503, investigate application capacity, health checks and dependencies. A 401 is evidence that an HTTP server responded, not evidence of network failure.

| Symptom | Likely layer | Next check |
| --- | --- | --- |
| Could not resolve host | DNS | dig / resolver |
| Connection refused | Transport/listener | ss, service status |
| Connection timeout | Route/firewall/load | route, allowed ports |
| Certificate verify failure | TLS | certificate and trust chain |
| 404 | HTTP routing/resource | method/path |
| 503 | Service readiness/capacity | logs, metrics, dependency health |

### 6. Hosting and caching

A typical deployment places a reverse proxy/load balancer in front of one or more app instances. DNS maps names to the ingress, TLS terminates at an explicitly trusted layer, and private databases are reachable only from authorized networks. Latency includes network round trips, queueing, server work and dependency calls. Cache immutable static assets aggressively with content-hashed URLs; avoid shared caching of private responses. A cache hit should never bypass required authorization.

**Mastery check:** Explain why successful DNS and TCP connections can still produce HTTP 500; why retrying POST may create duplicates; and why a TLS certificate does not establish whether an authenticated user is authorized. These are application-level concerns distinct from transport.

References: [HTTP semantics RFC 9110](https://www.rfc-editor.org/rfc/rfc9110), [MDN HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP), [curl documentation](https://curl.se/docs/manpage.html).


## Numbered lesson guide

### Lesson 025

**Intro**

**Explanation.** A web request crosses naming, transport, HTTP and application layers. Distinguish where a failure occurs before debugging.

**Example / practice.** Sketch browser → resolver → server → database → response.

**My notes:**

## How the Internet Works

### Lesson 026

**Web & IP Addresses**

**Explanation.** An IP address identifies an interface for routing packets; domain names provide human-readable identifiers. IPv4 and IPv6 differ in address size and representation.

**Example / practice.** Compare ip addr and a DNS lookup; explain public vs private addresses.

**My notes:**

### Lesson 027

**Ports**

**Explanation.** A transport port identifies a socket endpoint on a host. TCP and UDP have distinct port namespaces; HTTP commonly uses 80 and HTTPS 443.

**Example / practice.** Run a local server on 3000 and inspect listening sockets with ss -ltn.

**My notes:**

### Lesson 028

**DNS**

**Explanation.** DNS resolves names to records such as A, AAAA, CNAME and MX. Recursive resolvers cache answers according to TTL.

**Example / practice.** Run dig example.com A and dig example.com AAAA; distinguish resolver from authoritative server.

**My notes:**

### Lesson 029

**How Devices Talk**

**Explanation.** IP routes packets; TCP provides an ordered reliable byte stream while UDP provides datagrams without built-in delivery guarantees. TLS adds authenticated encryption.

**Example / practice.** Compare a TCP connection and a UDP DNS request conceptually; where would retransmission occur?

**My notes:**

### Lesson 030

**HTTP The Lingua Franca of the Web**

**Explanation.** HTTP defines request methods, target, headers, body and response status. Semantics are separate from connection transport.

**Example / practice.** Run curl -i https://example.com; distinguish status, headers and body.

**My notes:**

### Lesson 031

**Dev Tools**

**Explanation.** Browser Network tools reveal individual requests, status codes, timing, payload and cache behavior.

**Example / practice.** Reload a page with DevTools Network open; inspect one request's timing and response headers.

**My notes:**

### Lesson 032

**Hosting**

**Explanation.** Hosting runs application processes on infrastructure that can receive traffic. DNS points a name to an endpoint, not directly to source code.

**Example / practice.** Sketch DNS → load balancer → app instances; distinguish deployment from domain registration.

**My notes:**

### Lesson 033

**Quiz time!**

**Explanation.** Use retrieval practice to identify gaps in addressing, ports, DNS, transport, HTTP and hosting.

**Example / practice.** Explain why a correct DNS answer does not guarantee that HTTPS works.

**My notes:**

### Lesson 034

**Outro**

**Explanation.** The network stack is layered: troubleshoot DNS before transport, TLS before HTTP, and HTTP before business logic.

**Example / practice.** Trace a request without looking at previous notes.

**My notes:**

## CLI Network Tools

### Lesson 035

**Intro**

**Explanation.** Command-line networking makes each layer observable independently of a browser.

**Example / practice.** Choose a test domain and record baseline DNS and HTTP results.

**My notes:**

### Lesson 036

**Resolve DNS Records**

**Explanation.** dig and nslookup query DNS records; dig +short reduces output but hides TTL and flags.

**Example / practice.** Compare dig example.com A and dig +short example.com; inspect TTL in the full answer.

**My notes:**

### Lesson 037

**Test Network Connectivity & DNS Resolution**

**Explanation.** ping tests ICMP reachability where permitted; a successful DNS lookup does not prove a route or application is available.

**Example / practice.** Compare dig example.com and ping -c 3 example.com; explain why blocked ICMP is inconclusive.

**My notes:**

### Lesson 038

**Diagnose Network Paths**

**Explanation.** traceroute or tracepath estimates network hops through TTL expiry. Missing hops may reflect ICMP filtering, not packet loss to the final destination.

**Example / practice.** Run tracepath example.com if installed; compare first and final hops.

**My notes:**

### Lesson 039

**Get Domain Registration Info**

**Explanation.** Domain registration metadata is available through RDAP or whois, subject to redaction and privacy rules. It differs from DNS record data.

**Example / practice.** Compare registrar and nameserver information with dig NS example.com.

**My notes:**

### Lesson 040

**Fetch HTTP Headers**

**Explanation.** curl -I requests headers with HEAD; curl -i includes headers in a normal response. Servers may handle HEAD differently.

**Example / practice.** Inspect cache-control, content-type and server response status without downloading a large body.

**My notes:**

### Lesson 041

**Show Network Interfaces**

**Explanation.** Interfaces have addresses, link state and routes. Loopback addresses reach the same host; default routes direct traffic beyond local networks.

**Example / practice.** Run ip addr and ip route on Linux; identify loopback and default gateway.

**My notes:**

### Lesson 042

**Test Server Availability**

**Explanation.** Check service reachability at the actual transport and application layers rather than relying only on ping.

**Example / practice.** Use curl --connect-timeout 5 --max-time 10 https://example.com; compare timeout vs HTTP error.

**My notes:**

### Lesson 043

**Inspect TLS Handshake**

**Explanation.** TLS negotiation verifies identity and establishes encrypted communication. SNI selects the certificate for a hostname on shared infrastructure.

**Example / practice.** Run openssl s_client -connect example.com:443 -servername example.com -verify_hostname example.com </dev/null; inspect certificate dates and verification.

**My notes:**

### Lesson 044

**Section outro**

**Explanation.** Combine DNS, path, connection, TLS and HTTP checks into a short incident triage routine.

**Example / practice.** Describe the next diagnostic for DNS failure, connection refusal, certificate error and HTTP 503.

**My notes:**

