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

`NewStore() *Store` (an in-memory model of a database with an outbox table):

- `Transaction(fn func(tx *Tx) error) error` calls `fn`. `tx.Set(key string, value any)` and `tx.Emit(topic string, payload any)` are buffered. When `fn` returns `nil`, apply them atomically: the data changes and the new outbox events appear together. If `fn` returns an error, apply nothing and return that error.
- `Get(key string) (any, bool)` reads committed data.
- Outbox events are `Event{ID int, Topic string, Payload any}` with ids 1, 2, 3, ... in commit order.
- `Relay(publish func(Event) error) (int, error)` calls `publish` for each unsent event in id order. After each successful call the event is marked sent. If `publish` returns an error, stop, leave that event and later ones unsent, and return the number sent so far and the error.
- `Pending() int` is the number of unsent events.

`NewInbox() *Inbox` with `Process(id string, handler func() error) (bool, error)`:

- Runs `handler` once per `id` and returns `true, nil`. A repeated id returns `false, nil` without calling the handler. If `handler` fails, the id is **not** recorded (a redelivery can try again) and `false, err` is returned.

## Run

```bash
npm run go -- check 09.05
```

Background: [JavaScript version](../../../node/09-reliability/05-outbox-and-inbox/README.md), [async work and messaging](../../../../guides/async-work-and-messaging.md).
