import time


class JobQueue:
    def __init__(self, max_attempts, base_delay, visibility, now=time.monotonic):
        self._max = max_attempts
        self._base = base_delay
        self._visibility = visibility
        self._now = now
        self._next_id = 1
        self._jobs = {}  # id -> dict(payload, attempts, state, available_at, deadline)
        self._dead = []

    def enqueue(self, payload):
        job_id = self._next_id
        self._next_id += 1
        self._jobs[job_id] = {"payload": payload, "attempts": 0, "state": "ready", "available_at": 0, "deadline": None}
        return job_id

    def _kill(self, job_id, error):
        job = self._jobs.pop(job_id)
        self._dead.append({"id": job_id, "payload": job["payload"], "attempts": job["attempts"], "error": error})

    def _release_expired(self):
        t = self._now()
        for job_id in sorted(self._jobs):
            job = self._jobs[job_id]
            if job["state"] == "reserved" and t >= job["deadline"]:
                if job["attempts"] >= self._max:
                    self._kill(job_id, "timeout")
                else:
                    job.update(state="ready", available_at=t, deadline=None)

    def reserve(self):
        self._release_expired()
        t = self._now()
        for job_id in sorted(self._jobs):
            job = self._jobs[job_id]
            if job["state"] == "ready" and job["available_at"] <= t:
                job["state"] = "reserved"
                job["attempts"] += 1
                job["deadline"] = t + self._visibility
                return {"id": job_id, "payload": job["payload"], "attempts": job["attempts"]}
        return None

    def _reserved(self, job_id):
        job = self._jobs.get(job_id)
        if job is None or job["state"] != "reserved":
            raise KeyError(job_id)
        return job

    def ack(self, job_id):
        self._reserved(job_id)
        del self._jobs[job_id]

    def nack(self, job_id, error=""):
        job = self._reserved(job_id)
        if job["attempts"] >= self._max:
            self._kill(job_id, error)
        else:
            job.update(state="ready", available_at=self._now() + self._base * 2 ** (job["attempts"] - 1), deadline=None)

    def dead(self):
        return list(self._dead)

    @property
    def pending(self):
        return len(self._jobs)
