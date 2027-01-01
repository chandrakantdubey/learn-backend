class PathError(Exception):
    pass


class UnsafeURL(Exception):
    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


def safe_join(base, user_path):
    raise NotImplementedError("TODO: safe_join")


def check_url(url, allowed_hosts=None):
    raise NotImplementedError("TODO: check_url")
