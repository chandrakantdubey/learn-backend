*Figure: a job is hidden while a worker holds it. An ack removes it, a nack or an expired visibility timeout makes it ready again after a backoff, and after the last attempt it moves to the dead-letter list.*

```mermaid
stateDiagram-v2
    [*] --> Ready: enqueue
    Ready --> Reserved: reserve (attempts + 1)
    Reserved --> Done: ack
    Reserved --> Backoff: nack, attempts left
    Reserved --> Ready: visibility timeout, attempts left
    Backoff --> Ready: base x 2^(attempts - 1) elapsed
    Reserved --> Dead: nack or timeout on the last attempt
    Done --> [*]
    Dead --> [*]
```
