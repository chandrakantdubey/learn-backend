class TokenError(Exception):
    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


def sign(payload, secret, now, ttl):
    raise NotImplementedError("TODO: sign")


def verify(token, secret, now):
    raise NotImplementedError("TODO: verify")
