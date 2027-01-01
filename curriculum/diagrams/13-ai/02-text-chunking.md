*Figure: chunks of `size` words start every `size - overlap` words, so a sentence cut at one boundary appears whole in the next chunk. The last chunk ends exactly at the last word.*

```mermaid
flowchart LR
    W["words w0 .. w9<br>size 4, overlap 2"] --> C1["chunk 1: w0 w1 w2 w3"]
    C1 --> C2["chunk 2: w2 w3 w4 w5"]
    C2 --> C3["chunk 3: w4 w5 w6 w7"]
    C3 --> C4["chunk 4: w6 w7 w8 w9<br>reaches the end: stop"]
```
