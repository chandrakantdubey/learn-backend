class WebhookError(Exception):
    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


def sign_webhook(secret, timestamp, body):
    raise NotImplementedError("TODO: sign_webhook")


def verify_webhook(secret, header, body, now, tolerance=300):
    raise NotImplementedError("TODO: verify_webhook")
