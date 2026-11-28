# 03 — Web Architecture Fundamentals

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

20 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

### Lesson 025

**Intro** · 1:53 · SAMPLE

**Concept and mental model.** A web request crosses naming, transport, HTTP and application layers. Distinguish where a failure occurs before debugging.

**Practice / active recall.** Sketch browser → resolver → server → database → response.

**My notes:** <!-- Add your own observations here. -->

## How the Internet Works

### Lesson 026

**Web & IP Addresses** · 2:40 · SAMPLE

**Concept and mental model.** An IP address identifies an interface for routing packets; domain names provide human-readable identifiers. IPv4 and IPv6 differ in address size and representation.

**Practice / active recall.** Compare ip addr and a DNS lookup; explain public vs private addresses.

**My notes:** <!-- Add your own observations here. -->

### Lesson 027

**Ports** · 4:52

**Concept and mental model.** A transport port identifies a socket endpoint on a host. TCP and UDP have distinct port namespaces; HTTP commonly uses 80 and HTTPS 443.

**Practice / active recall.** Run a local server on 3000 and inspect listening sockets with ss -ltn.

**My notes:** <!-- Add your own observations here. -->

### Lesson 028

**DNS** · 2:45 · SAMPLE

**Concept and mental model.** DNS resolves names to records such as A, AAAA, CNAME and MX. Recursive resolvers cache answers according to TTL.

**Practice / active recall.** Run dig example.com A and dig example.com AAAA; distinguish resolver from authoritative server.

**My notes:** <!-- Add your own observations here. -->

### Lesson 029

**How Devices Talk** · 4:04

**Concept and mental model.** IP routes packets; TCP provides an ordered reliable byte stream while UDP provides datagrams without built-in delivery guarantees. TLS adds authenticated encryption.

**Practice / active recall.** Compare a TCP connection and a UDP DNS request conceptually; where would retransmission occur?

**My notes:** <!-- Add your own observations here. -->

### Lesson 030

**HTTP The Lingua Franca of the Web** · 3:18 · SAMPLE

**Concept and mental model.** HTTP defines request methods, target, headers, body and response status. Semantics are separate from connection transport.

**Practice / active recall.** Run curl -i https://example.com; distinguish status, headers and body.

**My notes:** <!-- Add your own observations here. -->

### Lesson 031

**Dev Tools** · 5:49

**Concept and mental model.** Browser Network tools reveal individual requests, status codes, timing, payload and cache behavior.

**Practice / active recall.** Reload a page with DevTools Network open; inspect one request's timing and response headers.

**My notes:** <!-- Add your own observations here. -->

### Lesson 032

**Hosting** · 2:55 · SAMPLE

**Concept and mental model.** Hosting runs application processes on infrastructure that can receive traffic. DNS points a name to an endpoint, not directly to source code.

**Practice / active recall.** Sketch DNS → load balancer → app instances; distinguish deployment from domain registration.

**My notes:** <!-- Add your own observations here. -->

### Lesson 033

**Quiz time!** · 5:02

**Concept and mental model.** Use retrieval practice to identify gaps in addressing, ports, DNS, transport, HTTP and hosting.

**Practice / active recall.** Explain why a correct DNS answer does not guarantee that HTTPS works.

**My notes:** <!-- Add your own observations here. -->

### Lesson 034

**Outro** · 0:31

**Concept and mental model.** The network stack is layered: troubleshoot DNS before transport, TLS before HTTP, and HTTP before business logic.

**Practice / active recall.** Trace a request without looking at previous notes.

**My notes:** <!-- Add your own observations here. -->

## CLI Network Tools

### Lesson 035

**Intro** · 2:29

**Concept and mental model.** Command-line networking makes each layer observable independently of a browser.

**Practice / active recall.** Choose a test domain and record baseline DNS and HTTP results.

**My notes:** <!-- Add your own observations here. -->

### Lesson 036

**Resolve DNS Records** · 3:27

**Concept and mental model.** dig and nslookup query DNS records; dig +short reduces output but hides TTL and flags.

**Practice / active recall.** Compare dig example.com A and dig +short example.com; inspect TTL in the full answer.

**My notes:** <!-- Add your own observations here. -->

### Lesson 037

**Test Network Connectivity & DNS Resolution** · 5:08

**Concept and mental model.** ping tests ICMP reachability where permitted; a successful DNS lookup does not prove a route or application is available.

**Practice / active recall.** Compare dig example.com and ping -c 3 example.com; explain why blocked ICMP is inconclusive.

**My notes:** <!-- Add your own observations here. -->

### Lesson 038

**Diagnose Network Paths** · 3:59

**Concept and mental model.** traceroute or tracepath estimates network hops through TTL expiry. Missing hops may reflect ICMP filtering, not packet loss to the final destination.

**Practice / active recall.** Run tracepath example.com if installed; compare first and final hops.

**My notes:** <!-- Add your own observations here. -->

### Lesson 039

**Get Domain Registration Info** · 3:41

**Concept and mental model.** Domain registration metadata is available through RDAP or whois, subject to redaction and privacy rules. It differs from DNS record data.

**Practice / active recall.** Compare registrar and nameserver information with dig NS example.com.

**My notes:** <!-- Add your own observations here. -->

### Lesson 040

**Fetch HTTP Headers** · 2:58

**Concept and mental model.** curl -I requests headers with HEAD; curl -i includes headers in a normal response. Servers may handle HEAD differently.

**Practice / active recall.** Inspect cache-control, content-type and server response status without downloading a large body.

**My notes:** <!-- Add your own observations here. -->

### Lesson 041

**Show Network Interfaces** · 5:33

**Concept and mental model.** Interfaces have addresses, link state and routes. Loopback addresses reach the same host; default routes direct traffic beyond local networks.

**Practice / active recall.** Run ip addr and ip route on Linux; identify loopback and default gateway.

**My notes:** <!-- Add your own observations here. -->

### Lesson 042

**Test Server Availability** · 3:05

**Concept and mental model.** Check service reachability at the actual transport and application layers rather than relying only on ping.

**Practice / active recall.** Use curl --connect-timeout 5 --max-time 10 https://example.com; compare timeout vs HTTP error.

**My notes:** <!-- Add your own observations here. -->

### Lesson 043

**Inspect TLS Handshake** · 6:52

**Concept and mental model.** TLS negotiation verifies identity and establishes encrypted communication. SNI selects the certificate for a hostname on shared infrastructure.

**Practice / active recall.** Run openssl s_client -connect example.com:443 -servername example.com -verify_hostname example.com </dev/null; inspect certificate dates and verification.

**My notes:** <!-- Add your own observations here. -->

### Lesson 044

**Section outro** · 1:24

**Concept and mental model.** Combine DNS, path, connection, TLS and HTTP checks into a short incident triage routine.

**Practice / active recall.** Describe the next diagnostic for DNS failure, connection refusal, certificate error and HTTP 503.

**My notes:** <!-- Add your own observations here. -->

