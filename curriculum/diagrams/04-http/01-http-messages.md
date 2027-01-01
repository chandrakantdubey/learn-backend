*Figure: an HTTP/1.1 request is a request line, header lines, a blank line, then exactly `Content-Length` bytes of body. Bytes can arrive split at any point.*

```mermaid
flowchart TD
    A["Request line<br>POST /users?role=admin HTTP/1.1"] --> B["Headers, one per line<br>Host, Content-Type, Content-Length: 5"]
    B --> C["Blank line<br>CRLF CRLF ends the head"]
    C --> D{"Content-Length bytes<br>received yet?"}
    D -- "no" --> E["Wait for more data<br>(return nothing yet)"]
    E --> D
    D -- "yes" --> F["Body: hello<br>consumed = head + 5"]
    F --> G["Next pipelined request<br>starts at consumed"]
```
