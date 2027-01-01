import os
import shutil
import struct
import sys
import tempfile
import unittest
import zlib
from concurrent.futures import ThreadPoolExecutor

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import kv_store as m  # noqa: E402


def record(key, value):
    """Independent record encoder for crafting files."""
    k = key.encode()
    if value is None:
        body = struct.pack(">Ii", len(k), -1) + k
    else:
        v = value.encode() if isinstance(value, str) else value
        body = struct.pack(">Ii", len(k), len(v)) + k + v
    return struct.pack(">I", zlib.crc32(body)) + body


class StoreTestCase(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="kv-")
        self.addCleanup(shutil.rmtree, self.root, True)
        self.stores = []
        self.addCleanup(self._close_all)

    def _close_all(self):
        for store in self.stores:
            try:
                store.close()
            except Exception:  # the starter raises NotImplementedError; cleanup must not hide the real failure
                pass

    @property
    def dir(self):
        return self.root

    def open(self, directory=None, **kw):
        store = m.open_store(directory or self.root, **kw)
        self.stores.append(store)
        return store

    def path(self, name="data.log"):
        return os.path.join(self.root, name)

    def write(self, data, name="data.log"):
        with open(self.path(name), "wb") as f:
            f.write(data)

    def read(self, name="data.log"):
        with open(self.path(name), "rb") as f:
            return f.read()

    def text(self, store, key):
        value = store.get(key)
        return None if value is None else value.decode()


class BasicTests(StoreTestCase):
    def test_set_get_overwrite_delete(self):
        store = self.open()
        self.assertIsNone(store.get("a"))
        store.set("a", "1")
        store.set("b", bytes([0, 255, 10, 13]))
        self.assertEqual(self.text(store, "a"), "1")
        self.assertEqual(list(store.get("b")), [0, 255, 10, 13])
        store.set("a", "two")
        self.assertEqual(self.text(store, "a"), "two")
        self.assertTrue(store.delete("a"))
        self.assertFalse(store.delete("a"))
        self.assertIsNone(store.get("a"))
        self.assertEqual(store.keys(), ["b"])
        self.assertEqual(store.size, 1)
        self.assertTrue(store.has("b"))
        self.assertFalse(store.has("a"))

    def test_empty_values_unicode_keys_and_values_are_distinct_from_missing_keys(self):
        store = self.open()
        store.set("empty", "")
        store.set("ключ-🔑", "значение ✓")
        self.assertEqual(len(store.get("empty")), 0)
        self.assertIsNotNone(store.get("empty"))
        self.assertTrue(store.has("empty"))
        self.assertEqual(self.text(store, "ключ-🔑"), "значение ✓")

    def test_data_survives_close_and_reopen_including_deletes_and_overwrites(self):
        a = self.open()
        a.set("x", "1")
        a.set("y", "2")
        a.set("x", "3")
        a.delete("y")
        a.set("z", "big" * 10_000)
        a.close()
        b = self.open()
        self.assertEqual(b.keys(), ["x", "z"])
        self.assertEqual(self.text(b, "x"), "3")
        self.assertEqual(len(b.get("z")), 30_000)
        self.assertEqual(b.recovery, m.Recovery(truncated_bytes=0))

    def test_on_disk_format_big_endian_header_crc32_over_everything_after_the_crc(self):
        store = self.open()
        store.set("key", "value")
        store.delete("key")
        store.close()
        expected = record("key", "value") + record("key", None)
        self.assertEqual(self.read().hex(), expected.hex())

    def test_opens_a_log_written_by_another_implementation(self):
        self.write(record("a", "1") + record("b", "two") + record("a", "uno") + record("b", None))
        store = self.open()
        self.assertEqual(store.keys(), ["a"])
        self.assertEqual(self.text(store, "a"), "uno")

    def test_creates_missing_directories(self):
        directory = os.path.join(self.root, "nested", "deeper")
        store = self.open(directory)
        store.set("a", "1")
        self.assertTrue(os.path.exists(os.path.join(directory, "data.log")))

    def test_context_manager_closes_the_store(self):
        with m.open_store(self.root) as store:
            store.set("a", "1")
        with self.assertRaises(m.StoreClosedError):
            store.get("a")

    def test_sync_writes_mode_behaves_the_same(self):
        store = self.open(sync_writes=True)
        store.set("a", "1")
        store.close()
        reopened = self.open()
        self.assertEqual(self.text(reopened, "a"), "1")


class RecoveryTests(StoreTestCase):
    def test_a_torn_final_record_is_truncated_and_earlier_data_survives(self):
        good = record("a", "1") + record("b", "2")
        torn = record("c", "three")
        for cut in (1, 5, 12, len(torn) - 1):
            with self.subTest(cut=cut):
                self.write(good + torn[:cut])
                store = self.open()
                self.assertEqual(store.keys(), ["a", "b"])
                self.assertEqual(store.recovery, m.Recovery(truncated_bytes=cut))
                self.assertEqual(os.path.getsize(self.path()), len(good))
                store.set("d", "4")
                store.close()
                again = self.open()
                self.assertEqual(again.keys(), ["a", "b", "d"], "after a new write")
                self.assertEqual(again.recovery, m.Recovery(truncated_bytes=0))
                again.close()

    def test_a_corrupted_record_stops_the_scan_earlier_records_are_kept(self):
        r1, r2, r3 = record("a", "1"), record("b", "2"), record("c", "3")
        bad = bytearray(r2)
        bad[-1] ^= 0xFF  # flip the bits of the last value byte
        self.write(r1 + bytes(bad) + r3)
        store = self.open()
        self.assertEqual(store.keys(), ["a"])
        self.assertEqual(store.recovery.truncated_bytes, len(r2) + len(r3))

    def test_garbage_lengths_do_not_cause_huge_allocations_or_crashes(self):
        self.write(record("a", "1") + b"\xff" * 40)
        store = self.open()
        self.assertEqual(store.keys(), ["a"])
        self.assertEqual(store.recovery.truncated_bytes, 40)

    def test_a_leftover_data_log_compact_from_a_crashed_compaction_is_removed(self):
        self.write(record("a", "1"))
        self.write(record("zzz", "half-written"), "data.log.compact")
        store = self.open()
        self.assertEqual(store.keys(), ["a"])
        self.assertFalse(os.path.exists(self.path("data.log.compact")))


class ConcurrencyAndCompactionTests(StoreTestCase):
    def test_parallel_writes_are_serialized_and_all_persisted(self):
        store = self.open()
        expected = {f"k{j}": f"v{j + 150}" for j in range(50)}

        def writer(j):
            for round_ in range(4):  # the last write of each key wins, whatever the thread scheduling
                store.set(f"k{j}", f"v{j + 50 * round_}")

        with ThreadPoolExecutor(max_workers=16) as pool:
            for future in [pool.submit(writer, j) for j in range(50)]:
                future.result(timeout=30)
        for key, value in expected.items():
            self.assertEqual(self.text(store, key), value)
        store.close()
        reopened = self.open()
        self.assertEqual(reopened.size, 50)
        self.assertEqual(reopened.recovery.truncated_bytes, 0)
        for key, value in expected.items():
            self.assertEqual(self.text(reopened, key), value)

    def test_stats_track_live_keys_and_garbage_compaction_reclaims_it(self):
        store = self.open()
        for i in range(20):
            store.set("hot", f"value-{i}".ljust(100, "x"))
        store.set("cold", "stays")
        store.set("gone", "x")
        store.delete("gone")
        before = store.stats()
        self.assertEqual(before.live_keys, 2)
        self.assertTrue(0 < before.garbage_bytes < before.file_bytes)
        live = len(record("hot", "value-19".ljust(100, "x"))) + len(record("cold", "stays"))
        self.assertEqual(before.file_bytes - before.garbage_bytes, live)

        store.compact()
        after = store.stats()
        self.assertEqual(after.garbage_bytes, 0)
        self.assertEqual(after.file_bytes, live)
        self.assertEqual(os.path.getsize(self.path()), live)
        self.assertEqual(self.text(store, "hot"), "value-19".ljust(100, "x"))
        self.assertEqual(self.text(store, "cold"), "stays")
        self.assertIsNone(store.get("gone"))
        self.assertEqual(sorted(os.listdir(self.root)), ["data.log"])

    def test_the_store_keeps_working_after_compaction_and_survives_a_reopen(self):
        store = self.open()
        store.set("a", "1")
        store.set("a", "2")
        store.compact()
        store.set("b", "3")
        store.delete("a")
        store.close()
        reopened = self.open()
        self.assertEqual(reopened.keys(), ["b"])
        self.assertEqual(self.text(reopened, "b"), "3")

    def test_compaction_concurrent_with_writes_loses_nothing(self):
        store = self.open()
        with ThreadPoolExecutor(max_workers=8) as pool:
            futures = []
            for i in range(30):
                futures.append(pool.submit(store.set, f"k{i}", f"v{i}"))
                if i % 10 == 5:
                    futures.append(pool.submit(store.compact))
            for future in futures:
                future.result(timeout=30)
        for i in range(30):
            self.assertEqual(self.text(store, f"k{i}"), f"v{i}")


class ValidationTests(StoreTestCase):
    def test_input_validation_and_closed_stores(self):
        store = self.open()
        with self.assertRaises(ValueError):
            store.set("", "x")
        with self.assertRaises(ValueError):
            store.set("k" * 1025, "x")
        with self.assertRaises(ValueError):
            store.set("é" * 513, "x")  # 1026 bytes
        with self.assertRaises(TypeError):
            store.set(5, "x")
        with self.assertRaises(TypeError):
            store.set("k", 5)
        with self.assertRaises(ValueError):
            store.set("k", bytes(16 * 1024 * 1024 + 1))
        with self.assertRaises(ValueError):
            store.delete("")
        store.set("k" * 1024, "ok")
        store.close()
        store.close()
        with self.assertRaisesRegex(m.StoreClosedError, "store is closed"):
            store.set("a", "b")
        with self.assertRaisesRegex(m.StoreClosedError, "store is closed"):
            store.get("a")
        with self.assertRaises(m.StoreClosedError):
            store.delete("a")
        with self.assertRaises(m.StoreClosedError):
            store.compact()

    def test_a_rejected_write_leaves_no_bytes_in_the_file(self):
        store = self.open()
        with self.assertRaises(ValueError):
            store.set("", "x")
        with self.assertRaises(TypeError):
            store.set("k", 5)
        self.assertEqual(store.stats().file_bytes, 0)
        self.assertEqual(self.read(), b"")


if __name__ == "__main__":
    unittest.main()
