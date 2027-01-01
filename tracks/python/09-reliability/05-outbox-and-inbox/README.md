# Transactional outbox and idempotent inbox

A service often must update its database **and** tell others ("order placed"). Doing both separately can lose the event (crash after the commit) or announce a change that never committed. The **outbox** pattern writes the event into the same transaction as the data. A separate relay publishes outbox rows afterwards, so delivery is **at least once**. Receivers therefore need an **inbox**: remember processed message ids and skip duplicates.

<!-- diagram:09-reliability/05-outbox-and-inbox -->
*Figure: the data change and the event are written in one transaction. A separate relay publishes outbox rows at least once, and the consumer's inbox drops duplicates by message id.*

```mermaid
flowchart LR
    subgraph Service["Order service"]
        T["one transaction:<br>UPDATE orders<br>INSERT outbox row"] --> OB[("outbox")]
        RL["relay"] --> OB
    end
    RL -- "publish, then mark sent<br>(at least once)" --> BR[["message broker"]]
    BR --> IN{"Consumer inbox:<br>message id seen?"}
    IN -- "yes" --> SKIP["skip duplicate"]
    IN -- "no" --> H["handle, then record id"]
```
<!-- /diagram:09-reliability/05-outbox-and-inbox -->

## Your task

`Store` (an in-memory model of a database with an outbox table):

- `transaction(fn)` calls `fn(tx)`. `tx.set(key, value)` and `tx.emit(topic, payload)` are buffered. When `fn` returns normally, apply all of them atomically: the data changes and the new outbox events appear together. If `fn` raises, apply nothing and re-raise.
- `get(key, default=None)` reads committed data.
- Outbox events are `{"id", "topic", "payload"}` with ids 1, 2, 3, ... in commit order.
- `relay(publish)` calls `publish(event)` for each unsent event in id order. After each successful call the event is marked sent. If `publish` raises, stop, leave that event and later ones unsent, and re-raise. Returns the number of events sent when everything succeeds.
- `pending` is the number of unsent events.

`Inbox`:

- `process(message_id, handler)` calls `handler()` once per `message_id` and returns `"processed"`. A repeated id returns `"duplicate"` without calling the handler. If `handler` raises, the id is **not** recorded, so a redelivery can try again, and the exception propagates.

## Run

```bash
npm run py -- check 09.05
```

Background: [JavaScript version](../../../node/09-reliability/05-outbox-and-inbox/README.md), [async work and messaging](../../../../guides/async-work-and-messaging.md).
