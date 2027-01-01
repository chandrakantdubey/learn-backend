# Web and networking

How bytes get from a browser to your process: DNS, TCP and UDP, TLS, HTTP/1.1, HTTP/2 and HTTP/3, proxies and caches. Everything else in backend work sits on this layer, and most "mysterious" production problems (timeouts, resets, slow first requests, broken uploads) are explained here.

## What to learn, in order

1. The request path: DNS lookup, TCP handshake, TLS handshake, HTTP request and response, connection reuse.
2. HTTP semantics: methods, status codes, headers, content negotiation, caching and conditional requests, cookies, CORS.
3. TCP behavior: streams not messages, congestion control, slow start, head-of-line blocking, half-open connections, timeouts and keep-alive.
4. UDP and when to use it: DNS, QUIC, real-time media and games.
5. TLS: certificates, chains of trust, key exchange, why TLS 1.3 is faster, certificate rotation and expiry.
6. HTTP/2 multiplexing and HTTP/3 over QUIC: what changed and what stayed the same.
7. Proxies, load balancers, CDNs: what each can see and rewrite, hop-by-hop headers, forwarding headers.
8. Debugging tools: `curl -v`, `dig`, `nc`, Wireshark/tcpdump, browser network panel.

## Specifications and official documentation

- [MDN: An overview of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview), [HTTP caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching), [cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies), [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS).
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html), [RFC 9111: Caching](https://www.rfc-editor.org/rfc/rfc9111.html), [RFC 9112: HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112.html), [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113.html), [RFC 9114: HTTP/3](https://www.rfc-editor.org/rfc/rfc9114.html).
- [RFC 9000: QUIC](https://www.rfc-editor.org/rfc/rfc9000.html), [RFC 8446: TLS 1.3](https://www.rfc-editor.org/rfc/rfc8446.html), [RFC 1034](https://www.rfc-editor.org/rfc/rfc1034.html) and [RFC 1035](https://www.rfc-editor.org/rfc/rfc1035.html) (DNS).
- [Wireshark user guide](https://www.wireshark.org/docs/wsug_html_chunked/) and [Everything curl](https://everything.curl.dev/).

## Free books and interactive explainers

- [High Performance Browser Networking](https://hpbn.co/) (Ilya Grigorik): TCP, TLS, HTTP/2, WebSocket and mobile networks, from the performance angle.
- [Beej's Guide to Network Programming](https://beej.us/guide/bgnet/): sockets from first principles.
- [HTTP/3 explained](https://http3-explained.haxx.se/) (Daniel Stenberg): QUIC and HTTP/3 for implementers.
- [The Illustrated TLS 1.3 Connection](https://tls13.xargs.org/): every byte of a TLS 1.3 handshake, annotated.
- [How DNS works](https://howdns.works/): a short illustrated explanation.
- [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/): processes, threads, I/O and files; the foundation under sockets.
- [Computer Networking: A Top-Down Approach](https://gaia.cs.umass.edu/kurose_ross/): the standard university text, with lecture videos and labs on the site.

## Articles

- [Cloudflare Learning Center: what is DNS](https://www.cloudflare.com/learning/dns/what-is-dns/), [what happens in a TLS handshake](https://www.cloudflare.com/learning/ssl/what-happens-in-a-tls-handshake/), [what is HTTPS](https://www.cloudflare.com/learning/ssl/what-is-https/).
- [libuv design overview](https://docs.libuv.org/en/v1.x/design.html): how Node's event loop talks to the operating system's I/O facilities.

## Videos and talks

- [Ben Eater: networking tutorial series](https://www.youtube.com/playlist?list=PLowKtXNTBypH19whXTVoG3oKSuOcw_XeW): builds up the network stack from signals and frames.
- [Computerphile: public key cryptography](https://www.youtube.com/watch?v=GSIDS_lvRv4).
- [Crash Course Computer Science: cryptography](https://www.youtube.com/watch?v=jhXCTbFnK8o).
- [TLS 1.2 and 1.3 explained by example](https://www.youtube.com/watch?v=AlE5X1NlHgg) (Hussein Nasser).
- Channels: [Hussein Nasser](https://www.youtube.com/@hnasr) (backend and protocol deep dives), [Computerphile](https://www.youtube.com/@Computerphile), [Ben Eater](https://www.youtube.com/@BenEater).

## Practice in this repository

- Lessons: [04.01 HTTP messages on the wire](../../tracks/node/04-http/01-http-messages), [04.02 a server with node:http](../../tracks/node/04-http/02-raw-server), [03.05 binary framing over TCP](../../tracks/node/03-node/05-binary-framing), [04.07 negotiation and caching](../../tracks/node/04-http/07-negotiation-and-caching), [07.06 CORS, CSRF and headers](../../tracks/node/07-security/06-cors-csrf-headers).
- Projects: [websocket-server](../../projects/websocket-server/README.md), [dns-server](../../projects/dns-server/README.md), [reverse-proxy](../../projects/reverse-proxy/README.md), [redis-server](../../projects/redis-server/README.md).
- Cheat sheets: [bytes, TCP and UDP](../cheatsheets/tcp-udp-bytes.md), [curl](../cheatsheets/curl.md), [HTTP status codes](../cheatsheets/http-status-codes.md).
