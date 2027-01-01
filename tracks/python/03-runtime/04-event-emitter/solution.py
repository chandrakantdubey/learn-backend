class _Entry:
    def __init__(self, fn, once):
        self.fn = fn
        self.once = once


class EventEmitter:
    def __init__(self):
        self._listeners = {}

    def _add(self, event, fn, once):
        entry = _Entry(fn, once)
        self._listeners.setdefault(event, []).append(entry)

        def unsubscribe():
            entries = self._listeners.get(event, [])
            if entry in entries:
                entries.remove(entry)

        return unsubscribe

    def on(self, event, fn):
        return self._add(event, fn, False)

    def once(self, event, fn):
        return self._add(event, fn, True)

    def off(self, event, fn):
        entries = self._listeners.get(event, [])
        for entry in entries:
            if entry.fn is fn:
                entries.remove(entry)
                return True
        return False

    def emit(self, event, *args):
        snapshot = list(self._listeners.get(event, []))
        for entry in snapshot:
            if entry.once:
                entries = self._listeners.get(event, [])
                if entry not in entries:
                    continue
                entries.remove(entry)
            entry.fn(*args)
        return bool(snapshot)

    def listener_count(self, event):
        return len(self._listeners.get(event, []))
