"""Crash-safe key-value store on one append-only log. See ../README.md."""

from dataclasses import dataclass
from typing import Optional, Union

MAX_KEY_BYTES = 1024
MAX_VALUE_BYTES = 16 * 1024 * 1024
HEADER = 12  # crc32 (4) + key_len (4) + value_len (4)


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


class Store:
    """A key-value store. All methods must be safe to call from several threads.

    `recovery` is a Recovery describing what open_store cut from the file.
    """

    recovery: Recovery

    def set(self, key: str, value: Union[str, bytes]) -> None:
        raise NotImplementedError("TODO: Store.set")

    def get(self, key: str) -> Optional[bytes]:
        raise NotImplementedError("TODO: Store.get")

    def delete(self, key: str) -> bool:
        raise NotImplementedError("TODO: Store.delete")

    def has(self, key: str) -> bool:
        raise NotImplementedError("TODO: Store.has")

    def keys(self) -> list:
        raise NotImplementedError("TODO: Store.keys")

    @property
    def size(self) -> int:
        raise NotImplementedError("TODO: Store.size")

    def stats(self) -> Stats:
        raise NotImplementedError("TODO: Store.stats")

    def compact(self) -> None:
        raise NotImplementedError("TODO: Store.compact")

    def close(self) -> None:
        raise NotImplementedError("TODO: Store.close")

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


def open_store(directory: str, *, sync_writes: bool = False) -> Store:
    raise NotImplementedError("TODO: open_store")
