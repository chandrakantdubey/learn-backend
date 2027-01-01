import json
import os
import tempfile


class LockedError(Exception):
    pass


def read_json(path, fallback):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return fallback


def write_json_atomic(path, value):
    text = json.dumps(value, indent=2) + "\n"  # fails before touching the disk if value is not serializable
    directory = os.path.dirname(os.path.abspath(path))
    fd, tmp = tempfile.mkstemp(dir=directory, prefix=".tmp-", suffix=".json")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except FileNotFoundError:
            pass
        raise


def with_file_lock(lock_path, fn):
    try:
        fd = os.open(lock_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        raise LockedError(lock_path) from None
    os.close(fd)
    try:
        return fn()
    finally:
        os.unlink(lock_path)
