# Networking

Every backend program talks to other programs over a network, and most failures that look like application bugs start below the application: a connection that resets, a request that waits 40 ms for no visible reason, a name that resolves to the wrong address, a certificate that expired at midnight. This part teaches the layers a backend engineer meets daily, from addresses and packets to TCP, DNS, TLS and load balancers, with real command output and runnable code in Node.js, Python and Go. After it, you can read a `tcpdump` capture, explain why a connection sits in `TIME_WAIT`, and debug a refused, reset, slow or untrusted connection step by step.

## How to read this part

Read the chapters in order the first time: each one uses the vocabulary of the previous ones, and the debugging chapter at the end assumes all of them. Later, use a chapter as a reference: every one has a failure-mode table and a production checklist. Run the examples in `examples/` while you read. They use only the standard library, bind to `127.0.0.1` with a free port, and finish in seconds. Commands such as `ss`, `ip` and `tcpdump` are Linux tools. Most have equivalents on macOS (`netstat`, `lsof`, `tcpdump`), but the output formats differ.

## Chapters

<!-- generated:chapters -->
- **2.** [TCP in depth](02-tcp.md)
<!-- /generated:chapters -->

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| Length-prefixed framing over TCP | [14.01](../../tracks/node/14-networking/01-length-prefixed-framing/README.md) | [14.01](../../tracks/python/14-networking/01-length-prefixed-framing/README.md) | [14.01](../../tracks/go/14-networking/01-length-prefixed-framing/README.md) |
| DNS query encoder and response decoder | [14.02](../../tracks/node/14-networking/02-dns-query/README.md) | [14.02](../../tracks/python/14-networking/02-dns-query/README.md) | [14.02](../../tracks/go/14-networking/02-dns-query/README.md) |
| Connection pool | [14.03](../../tracks/node/14-networking/03-connection-pool/README.md) | [14.03](../../tracks/python/14-networking/03-connection-pool/README.md) | [14.03](../../tracks/go/14-networking/03-connection-pool/README.md) |
| Socket deadlines | [14.04](../../tracks/node/14-networking/04-socket-deadlines/README.md) | [14.04](../../tracks/python/14-networking/04-socket-deadlines/README.md) | [14.04](../../tracks/go/14-networking/04-socket-deadlines/README.md) |
| TCP proxy | [14.05](../../tracks/node/14-networking/05-tcp-proxy/README.md) | [14.05](../../tracks/python/14-networking/05-tcp-proxy/README.md) | [14.05](../../tracks/go/14-networking/05-tcp-proxy/README.md) |
<!-- /generated:lessons -->
