import copy


class _Tx:
    def __init__(self):
        self.sets = {}
        self.events = []

    def set(self, key, value):
        self.sets[key] = value

    def emit(self, topic, payload):
        self.events.append((topic, payload))


class Store:
    def __init__(self):
        self._data = {}
        self._outbox = []  # {"id", "topic", "payload", "sent"}
        self._next_id = 1

    def transaction(self, fn):
        tx = _Tx()
        fn(tx)
        self._data.update(copy.deepcopy(tx.sets))
        for topic, payload in tx.events:
            self._outbox.append({"id": self._next_id, "topic": topic, "payload": copy.deepcopy(payload), "sent": False})
            self._next_id += 1

    def get(self, key, default=None):
        return self._data.get(key, default)

    def relay(self, publish):
        sent = 0
        for row in self._outbox:
            if row["sent"]:
                continue
            publish({"id": row["id"], "topic": row["topic"], "payload": copy.deepcopy(row["payload"])})
            row["sent"] = True
            sent += 1
        return sent

    @property
    def pending(self):
        return sum(1 for row in self._outbox if not row["sent"])


class Inbox:
    def __init__(self):
        self._seen = set()

    def process(self, message_id, handler):
        if message_id in self._seen:
            return "duplicate"
        handler()
        self._seen.add(message_id)
        return "processed"
