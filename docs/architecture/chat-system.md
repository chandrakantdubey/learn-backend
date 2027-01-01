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

## Message flow

1. Client sends `{ clientMsgId, conversationId, body }` over its socket.
2. The chat service dedups on `clientMsgId` ([idempotency](../../tracks/node/05-api-design/04-idempotency)), assigns the next sequence number for that conversation, and stores the message.
3. It acks the sender with the sequence number.
4. For each member, look up the gateway in the session registry and forward. If offline, enqueue a push notification.
5. Clients that reconnect ask for "messages after sequence N" for each conversation.

## Ordering

Order only within a conversation. A single sequencer per conversation (the partition owner) assigns increasing numbers. Do not use client timestamps for ordering. Cross-conversation order does not matter.

## Group size

Small groups fan out on write to each member's connection. For very large channels, clients subscribe to a channel topic and read from the store, because fan-out per message is too expensive.

## Failure modes

- Gateway crash: clients reconnect with backoff and jitter, then sync from their last sequence number. Without jitter, reconnects stampede.
- Duplicate sends: client retries are safe because of `clientMsgId`.
- Slow consumers: bound per-connection send buffers, and drop the connection (they will resync) instead of growing memory.

## Trade-offs

Persist before acknowledging for durability, at a latency cost. Presence is expensive when exact: use heartbeats with a TTL and accept a few seconds of staleness, and only publish presence to a user's contacts who are online.
