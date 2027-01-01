# Chat system

## Requirements

- One-to-one and group messaging with delivery in near real time.
- Messages are stored and ordered per conversation. Offline users receive them later.
- Presence, typing indicators, read receipts (optional).
- Non-goals: end-to-end encryption, media transcoding.

## Estimates

50 million DAU sending 40 messages a day is 2 billion messages a day, about 23,000 per second on average and 70,000 at peak. At 200 bytes each that is 400 GB per day. Connections: 10 million concurrent users, each a WebSocket held open. A gateway node holds about 100,000 connections, so about 100 nodes.

## Components

- **Connection gateways**: terminate WebSockets ([project websocket-server](../../projects/websocket-server/README.md)), authenticate, heartbeat, hold per-connection state.
- **Session registry** (Redis): maps `user_id` to the gateway holding its connection.
- **Chat service**: validates, assigns a message id and sequence number, persists, then routes.
- **Message store**: partitioned by `conversation_id`, clustered by sequence number. A wide-column or LSM store fits this write-heavy, append-mostly workload.
- **Push service** for offline users.

*Figure: clients hold WebSockets to gateway nodes. A registry maps users to gateways, the chat service orders and stores messages per conversation, and offline users get a push.*

```mermaid
flowchart LR
    C1["client A"] <-- "WebSocket" --> G1["gateway 1"]
    C2["client B"] <-- "WebSocket" --> G2["gateway 2"]
    G1 --> CS["chat service<br>dedup, sequence numbers"]
    G2 --> CS
    CS --> ST[("message store<br>partitioned by conversation")]
    CS --> REG[("session registry<br>user -> gateway")]
    CS --> PUSH["push service<br>offline users"]
```

## Message flow

1. Client sends `{ clientMsgId, conversationId, body }` over its socket.
2. The chat service dedups on `clientMsgId` ([idempotency](../../tracks/node/05-api-design/04-idempotency)), assigns the next sequence number for that conversation, and stores the message.
3. It acks the sender with the sequence number.
4. For each member, look up the gateway in the session registry and forward. If offline, enqueue a push notification.
5. Clients that reconnect ask for "messages after sequence N" for each conversation.

*Figure: the sender gets an ack with the sequence number only after the message is stored. Recipients get it over their socket, and offline recipients sync by asking for messages after their last sequence number.*

```mermaid
sequenceDiagram
    participant A as Alice
    participant CS as Chat service
    participant DB as Store
    participant B as Bob (online)
    participant P as Push (Carol offline)
    A->>CS: send clientMsgId 91, conversation 7
    CS->>CS: dedup clientMsgId, seq = 1042
    CS->>DB: append (7, 1042)
    CS-->>A: ack seq 1042
    CS->>B: deliver seq 1042 via gateway
    CS->>P: notify Carol
    Note over P: later Carol asks for seq > 1037
```

## Ordering

Order only within a conversation. A single sequencer per conversation (the partition owner) assigns increasing numbers. Do not use client timestamps for ordering. Cross-conversation order does not matter.

## Group size

Small groups fan out on write to each member's connection. For very large channels, clients subscribe to a channel topic and read from the store, because fan-out per message is too expensive.

## Failure modes

- Gateway crash: clients reconnect with backoff and jitter, then sync from their last sequence number. Without jitter, reconnects stampede.
- Duplicate sends: client retries are safe because of `clientMsgId`.
- Slow consumers: bound per-connection send buffers, and drop the connection (they will resync) instead of growing memory.

*Figure: when a gateway crashes, its clients reconnect to other gateways with jittered backoff and sync from their last sequence number, so nothing is lost and reconnects do not stampede.*

```mermaid
sequenceDiagram
    participant C as Client
    participant G1 as Gateway 1
    participant G2 as Gateway 2
    participant CS as Chat service
    G1--xC: connection lost
    C->>C: wait random(0, backoff)
    C->>G2: reconnect + auth
    C->>CS: messages after seq 1042 for each conversation
    CS-->>C: missed messages in order
```

## Trade-offs

Persist before acknowledging for durability, at a latency cost. Presence is expensive when exact: use heartbeats with a TTL and accept a few seconds of staleness, and only publish presence to a user's contacts who are online.
