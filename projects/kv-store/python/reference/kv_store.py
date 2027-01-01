"""Crash-safe key-value store on one append-only log (reference solution).

Record: crc32 u32 | key_len u32 | value_len i32 | key | value, all big-endian.
The crc covers everything after itself. value_len == -1 is a tombstone.
"""

import os
import struct
import threading
import zlib
from dataclasses import dataclass
from typing import Optional, Union

MAX_KEY_BYTES = 1024
MAX_VALUE_BYTES = 16 * 1024 * 1024
HEADER = 12
_HEAD = struct.Struct(">Ii")  # key_len (unsigned) and value_len (signed), the part after the crc
_CRC = struct.Struct(">I")


class StoreClosedError(RuntimeError):
    """Raised when a closed store is used."""

    def __init__(self):
        super().__init__("store is closed")


@dataclass(frozen=True)
class Recovery:
    truncated_bytes: int


@dataclass(frozen=True)
class Stats:
    live_keys: int
    file_bytes: int
    garbage_bytes: int


def _encode_record(key: bytes, value: Optional[bytes]) -> bytes:
    value_len = -1 if value is None else len(value)
    body = struct.pack(">Ii", len(key), value_len) + key + (value or b"")
    return _CRC.pack(zlib.crc32(body)) + body


def _scan(f, file_size):
    """Rebuild the index. Returns (index, valid_end, garbage)."""
    index = {}
    offset = 0
    garbage = 0
    while offset + HEADER <= file_size:
        f.seek(offset)
        header = f.read(HEADER)
        if len(header) < HEADER:
            break
        (crc,) = _CRC.unpack_from(header, 0)
        key_len, val_len = _HEAD.unpack_from(header, 4)
        if key_len == 0 or key_len > MAX_KEY_BYTES or val_len < -1 or val_len > MAX_VALUE_BYTES:
            break
        body_len = key_len + max(val_len, 0)
        total = HEADER + body_len
        if offset + total > file_size:
            break
        body = f.read(body_len)
        if len(body) < body_len or zlib.crc32(header[4:] + body) != crc:
            break
        key = body[:key_len].decode("utf-8", errors="replace")
        previous = index.get(key)
        if previous is not None:
            garbage += previous[2]
        if val_len == -1:
            index.pop(key, None)
            garbage += total
        else:
            index[key] = (offset + HEADER + key_len, val_len, total)
        offset += total
    return index, offset, garbage


class Store:
    """A key-value store. All methods are safe to call from several threads."""

    def __init__(self, path, f, index, file_size, garbage, sync_writes, recovery):
        self._path = path
        self._f = f
        self._index = index
        self._size = file_size
        self._garbage = garbage
        self._sync = sync_writes
        self.recovery = recovery
        self._lock = threading.RLock()
        self._closed = False

    def _alive(self):
        if self._closed:
            raise StoreClosedError()

    @staticmethod
    def _key_bytes(key) -> bytes:
        if not isinstance(key, str):
            raise TypeError("key must be a str")
        raw = key.encode("utf-8")
        if not 1 <= len(raw) <= MAX_KEY_BYTES:
            raise ValueError(f"key must be 1-{MAX_KEY_BYTES} bytes")
        return raw

    def _append(self, record: bytes) -> int:
        at = self._size
        self._f.seek(at)
        self._f.write(record)
        self._f.flush()
        if self._sync:
            os.fsync(self._f.fileno())
        self._size += len(record)
        return at

    def set(self, key: str, value: Union[str, bytes]) -> None:
        self._alive()
        raw_key = self._key_bytes(key)
        if isinstance(value, str):
            raw_value = value.encode("utf-8")
        elif isinstance(value, (bytes, bytearray, memoryview)):
            raw_value = bytes(value)
        else:
            raise TypeError("value must be a str or bytes")
        if len(raw_value) > MAX_VALUE_BYTES:
            raise ValueError("value too large")
        record = _encode_record(raw_key, raw_value)
        with self._lock:
            self._alive()
            at = self._append(record)
            previous = self._index.get(key)
            if previous is not None:
                self._garbage += previous[2]
            self._index[key] = (at + HEADER + len(raw_key), len(raw_value), len(record))

    def get(self, key: str) -> Optional[bytes]:
        self._alive()
        with self._lock:
            self._alive()
            entry = self._index.get(key)
            if entry is None:
                return None
            offset, length, _ = entry
            if length == 0:
                return b""
            self._f.seek(offset)
            return self._f.read(length)

    def delete(self, key: str) -> bool:
        self._alive()
        raw_key = self._key_bytes(key)
        with self._lock:
            self._alive()
            previous = self._index.get(key)
            if previous is None:
                return False
            record = _encode_record(raw_key, None)
            self._append(record)
            self._garbage += previous[2] + len(record)
            del self._index[key]
            return True

    def has(self, key: str) -> bool:
        with self._lock:
            return key in self._index

    def keys(self) -> list:
        with self._lock:
            return sorted(self._index)

    @property
    def size(self) -> int:
        with self._lock:
            return len(self._index)

    def stats(self) -> Stats:
        with self._lock:
            return Stats(len(self._index), self._size, self._garbage)

    def compact(self) -> None:
        self._alive()
        with self._lock:
            self._alive()
            tmp_path = self._path + ".compact"
            new_index = {}
            pos = 0
            with open(tmp_path, "wb") as out:
                for key, (offset, length, _) in self._index.items():
                    self._f.seek(offset)
                    value = self._f.read(length) if length else b""
                    raw_key = key.encode("utf-8")
                    record = _encode_record(raw_key, value)
                    out.write(record)
                    new_index[key] = (pos + HEADER + len(raw_key), length, len(record))
                    pos += len(record)
                out.flush()
                os.fsync(out.fileno())
            self._f.close()
            os.replace(tmp_path, self._path)
            self._f = open(self._path, "r+b")
            self._index = new_index
            self._size = pos
            self._garbage = 0

    def close(self) -> None:
        with self._lock:
            if self._closed:
                return
            self._closed = True
            self._f.close()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


def open_store(directory: str, *, sync_writes: bool = False) -> Store:
    os.makedirs(directory, exist_ok=True)
    path = os.path.join(directory, "data.log")
    try:
        os.remove(path + ".compact")
    except FileNotFoundError:
        pass
    open(path, "ab").close()  # create when missing
    f = open(path, "r+b")
    try:
        size = os.fstat(f.fileno()).st_size
        index, valid_end, garbage = _scan(f, size)
        if size != valid_end:
            f.truncate(valid_end)
            f.flush()
    except BaseException:
        f.close()
        raise
    return Store(path, f, index, valid_end, garbage, sync_writes, Recovery(size - valid_end))
