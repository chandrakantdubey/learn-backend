import time


class JobQueue:
    def __init__(self, max_attempts, base_delay, visibility, now=time.monotonic):
        raise NotImplementedError("TODO: __init__")

    def enqueue(self, payload):
        raise NotImplementedError("TODO: enqueue")

    def reserve(self):
        raise NotImplementedError("TODO: reserve")

    def ack(self, job_id):
        raise NotImplementedError("TODO: ack")

    def nack(self, job_id, error=""):
        raise NotImplementedError("TODO: nack")

    def dead(self):
        raise NotImplementedError("TODO: dead")

    @property
    def pending(self):
        raise NotImplementedError("TODO: pending")
