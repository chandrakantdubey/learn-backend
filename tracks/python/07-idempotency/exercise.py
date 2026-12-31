class KeyConflict(Exception):
    pass


class IdempotentExecutor:
    def execute(self, key, fingerprint, fn):
        raise NotImplementedError("TODO: execute")
