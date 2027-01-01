class LockedError(Exception):
    pass


def read_json(path, fallback):
    raise NotImplementedError("TODO: read_json")


def write_json_atomic(path, value):
    raise NotImplementedError("TODO: write_json_atomic")


def with_file_lock(lock_path, fn):
    raise NotImplementedError("TODO: with_file_lock")
