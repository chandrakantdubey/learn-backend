# curl

```bash
curl https://example.com                     # GET, print the body
curl -i URL                                  # include response headers
curl -I URL                                  # HEAD request
curl -v URL                                  # verbose: request and response headers, TLS
curl -sS URL                                 # quiet, but show errors
curl -L URL                                  # follow redirects
curl -o out.bin URL                          # save to a file   (-O: use the remote name)
curl -f URL                                  # exit non-zero on HTTP errors (>= 400)
curl --max-time 5 --connect-timeout 2 URL    # deadlines
curl --retry 3 --retry-delay 1 URL           # retry transient failures
```

## Sending data

```bash
curl -X POST URL -H 'Content-Type: application/json' -d '{"name":"ann"}'
curl URL -d 'a=1&b=2'                        # form body, implies POST
curl URL --data-urlencode 'q=hello world'
curl URL -F file=@photo.jpg -F caption=hi    # multipart upload
curl -X PUT URL --data-binary @payload.bin -H 'Content-Type: application/octet-stream'
curl -X PATCH URL -H 'Content-Type: application/merge-patch+json' -d '{"note":null}'
curl -X DELETE URL
```

## Headers, auth, cookies

```bash
curl URL -H 'Authorization: Bearer TOKEN' -H 'Accept: application/json'
curl -u user:pass URL                        # HTTP Basic
curl URL -H 'If-None-Match: "abc"'           # conditional request: expect 304
curl URL -H 'Idempotency-Key: 7d3c...' -d '{"amount":500}'
curl -c jar.txt -b jar.txt URL               # save and send cookies
```

## Debugging

```bash
curl -w '\n%{http_code} %{time_total}s dns=%{time_namelookup} connect=%{time_connect} ttfb=%{time_starttransfer}\n' -o /dev/null -s URL
curl --resolve example.com:443:127.0.0.1 https://example.com   # pin DNS
curl --http1.1 URL     # force HTTP/1.1      (--http2, --http3)
curl -k URL            # skip TLS verification (never in production)
curl --trace-ascii - URL
curl -N URL            # no buffering: watch a Server-Sent Events stream
```

## Raw sockets

```bash
printf 'GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n' | nc localhost 3000
printf '*1\r\n$4\r\nPING\r\n' | nc localhost 6379        # RESP: PING
```
