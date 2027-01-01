import http.client
import itertools
import json
import os
import re
import sqlite3
import sys
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import reservation_api as m  # noqa: E402

TOKENS = {"tok_ann": "ann", "tok_bo": "bo"}
_keys = itertools.count(1)
NO_BODY = object()  # None is a valid JSON body (null)


class Response:
    def __init__(self, status, headers, json_body):
        self.status = status
        self.headers = headers
        self.json = json_body

    def header(self, name):
        return self.headers.get(name)


class Api:
    """A running app plus a tiny HTTP client."""

    def __init__(self, tc, items):
        self.db = sqlite3.connect(":memory:", check_same_thread=False)
        tc.addCleanup(self.db.close)
        self.app = m.create_app(self.db, TOKENS)
        for item in items:
            self.app.add_item(**item)
        self.start(tc)

    def start(self, tc):
        self.server = self.app.make_server("127.0.0.1", 0)
        thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        thread.start()

        def stop():
            self.server.shutdown()
            self.server.server_close()
            thread.join(5)

        tc.addCleanup(stop)
        self.port = self.server.server_address[1]

    def call(self, method, path, token="tok_ann", body=NO_BODY, key=None, headers=None):
        h = dict(headers or {})
        if token:
            h["Authorization"] = f"Bearer {token}"
        data = None
        if body is not NO_BODY:
            h["Content-Type"] = "application/json"
            data = body.encode() if isinstance(body, str) else json.dumps(body).encode()
        if key:
            h["Idempotency-Key"] = key
        return self.raw(method, path, data, h)

    def raw(self, method, path, data, headers):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        try:
            conn.request(method, path, body=data, headers=headers)
            res = conn.getresponse()
            text = res.read().decode()
            try:
                parsed = json.loads(text)
            except ValueError:
                parsed = None
            return Response(res.status, res.headers, parsed)
        finally:
            conn.close()

    def reserve(self, body, **opts):
        opts.setdefault("key", f"k{next(_keys)}")
        return self.call("POST", "/v1/reservations", body=body, **opts)

    def available(self, sku="lamp"):
        items = self.call("GET", "/v1/items?limit=100").json["data"]
        return next(i for i in items if i["sku"] == sku)["available"]


LAMP = [{"sku": "lamp", "name": "Desk lamp", "quantity": 8}]


class ReservationApiTest(unittest.TestCase):
    def boot(self, items=LAMP):
        return Api(self, items)

    def parallel(self, count, fn):
        with ThreadPoolExecutor(max_workers=count) as pool:
            return list(pool.map(lambda _: fn(), range(count)))

    def test_health_check_needs_no_authentication(self):
        api = self.boot()
        r = api.call("GET", "/healthz", token=None)
        self.assertEqual(r.status, 200)
        self.assertEqual(r.json, {"status": "ok"})

    def test_authentication_missing_malformed_and_unknown_tokens_are_401(self):
        api = self.boot()
        self.assertEqual(api.call("GET", "/v1/items", token=None).status, 401)
        self.assertEqual(api.call("GET", "/v1/items", token="nope").status, 401)
        self.assertEqual(api.call("GET", "/v1/items", token=None, headers={"Authorization": "Basic abc"}).status, 401)
        self.assertEqual(api.call("GET", "/v1/items", token="__proto__").status, 401)
        self.assertEqual(api.call("GET", "/v1/items", token=None).json["error"]["code"], "unauthenticated")

    def test_routing_unknown_path_is_404_wrong_method_is_405_with_allow(self):
        api = self.boot()
        self.assertEqual(api.call("GET", "/v1/nothing").status, 404)
        r = api.call("DELETE", "/v1/reservations")
        self.assertEqual(r.status, 405)
        self.assertRegex(r.header("Allow"), "GET")
        self.assertRegex(r.header("Allow"), "POST")

    def test_reserving_reduces_availability_and_returns_the_reservation(self):
        api = self.boot()
        r = api.reserve({"sku": "lamp", "quantity": 3})
        self.assertEqual(r.status, 201)
        self.assertIsInstance(r.json["id"], int)
        self.assertEqual({**r.json, "id": "number"},
                         {"id": "number", "sku": "lamp", "quantity": 3, "status": "active"})
        self.assertEqual(r.header("Location"), f"/v1/reservations/{r.json['id']}")
        self.assertEqual(api.available(), 5)
        got = api.call("GET", f"/v1/reservations/{r.json['id']}")
        self.assertEqual(got.json, r.json)

    def test_validation_rejects_bad_input_without_touching_stock(self):
        api = self.boot()
        bad = [{"sku": "lamp", "quantity": 0}, {"sku": "lamp", "quantity": -1}, {"sku": "lamp", "quantity": 1.5},
               {"sku": "lamp", "quantity": "2"}, {"sku": "lamp", "quantity": 11}, {"sku": "lamp"},
               {"sku": "", "quantity": 1}, {"sku": 5, "quantity": 1}, {"quantity": 1},
               {"sku": "lamp", "quantity": True}, None, [], "text"]
        for body in bad:
            r = api.reserve(body)
            self.assertEqual(r.status, 400, json.dumps(body))
            self.assertEqual(r.json["error"]["code"], "validation_failed")
        self.assertEqual(api.call("POST", "/v1/reservations", body="{not json", key="x").status, 400)
        self.assertEqual(api.available(), 8)

    def test_unknown_sku_is_404_insufficient_stock_is_409_and_creates_nothing(self):
        api = self.boot()
        self.assertEqual(api.reserve({"sku": "ghost", "quantity": 1}).json["error"]["code"], "item_not_found")
        api.reserve({"sku": "lamp", "quantity": 8 - 2})
        over = api.reserve({"sku": "lamp", "quantity": 3})
        self.assertEqual(over.status, 409)
        self.assertEqual(over.json["error"]["code"], "insufficient_stock")
        self.assertEqual(api.available(), 2)
        self.assertEqual(len(api.call("GET", "/v1/reservations").json["data"]), 1)

    def test_content_type_and_body_size_limits(self):
        api = self.boot()
        body = json.dumps({"sku": "lamp", "quantity": 1, "pad": "x" * 20_000})
        self.assertEqual(api.call("POST", "/v1/reservations", body=body, key="big").status, 413)
        self.assertEqual(api.available(), 8)

    def test_a_non_json_content_type_is_415(self):
        api = self.boot([])
        r = api.raw("POST", "/v1/reservations", b'{"sku":"lamp","quantity":1}',
                    {"Authorization": "Bearer tok_ann", "Content-Type": "text/plain", "Idempotency-Key": "k"})
        self.assertEqual(r.status, 415)

    def test_an_idempotency_key_is_required(self):
        api = self.boot()
        r = api.call("POST", "/v1/reservations", body={"sku": "lamp", "quantity": 1})
        self.assertEqual(r.status, 400)
        self.assertEqual(r.json["error"]["code"], "idempotency_key_required")

    def test_idempotency_same_key_and_request_replays_one_reservation(self):
        api = self.boot()
        body = {"sku": "lamp", "quantity": 2}
        first = api.call("POST", "/v1/reservations", body=body, key="same")
        second = api.call("POST", "/v1/reservations", body=body, key="same")
        self.assertEqual(first.status, 201)
        self.assertEqual(second.status, 201)
        self.assertEqual(second.json, first.json)
        self.assertEqual(second.header("Idempotent-Replay"), "true")
        self.assertIsNone(first.header("Idempotent-Replay"))
        self.assertEqual(api.available(), 6)
        self.assertEqual(len(api.call("GET", "/v1/reservations").json["data"]), 1)

    def test_idempotency_concurrent_duplicates_create_exactly_one_reservation(self):
        api = self.boot()
        results = self.parallel(10, lambda: api.call(
            "POST", "/v1/reservations", body={"sku": "lamp", "quantity": 1}, key="dup"))
        self.assertTrue(all(r.status == 201 for r in results))
        self.assertEqual(len({r.json["id"] for r in results}), 1)
        self.assertEqual(api.available(), 7)

    def test_idempotency_same_key_different_request_is_422_keys_are_per_user(self):
        api = self.boot()
        api.call("POST", "/v1/reservations", body={"sku": "lamp", "quantity": 1}, key="k")
        diff = api.call("POST", "/v1/reservations", body={"sku": "lamp", "quantity": 2}, key="k")
        self.assertEqual(diff.status, 422)
        self.assertEqual(diff.json["error"]["code"], "idempotency_key_reuse")
        other = api.call("POST", "/v1/reservations", body={"sku": "lamp", "quantity": 2}, key="k", token="tok_bo")
        self.assertEqual(other.status, 201, "another user may reuse the key string")
        self.assertEqual(api.available(), 5)

    def test_idempotency_a_failed_attempt_is_not_remembered_so_the_key_can_be_retried(self):
        api = self.boot([{"sku": "lamp", "name": "Lamp", "quantity": 1}])
        api.call("POST", "/v1/reservations", body={"sku": "lamp", "quantity": 1}, key="a")
        failed = api.call("POST", "/v1/reservations", body={"sku": "lamp", "quantity": 1},
                          key="retry-me", token="tok_bo")
        self.assertEqual(failed.status, 409)
        api.call("POST", "/v1/reservations/1/cancel")
        retried = api.call("POST", "/v1/reservations", body={"sku": "lamp", "quantity": 1},
                           key="retry-me", token="tok_bo")
        self.assertEqual(retried.status, 201)
        self.assertEqual(api.available(), 0)

    def test_concurrency_25_racing_requests_for_5_units_sell_exactly_5(self):
        api = self.boot([{"sku": "rare", "name": "Rare", "quantity": 5}])
        results = self.parallel(25, lambda: api.reserve({"sku": "rare", "quantity": 1}))
        statuses = sorted(r.status for r in results)
        self.assertEqual(statuses.count(201), 5)
        self.assertEqual(statuses.count(409), 20)
        self.assertEqual(api.available("rare"), 0)
        self.assertEqual(len(api.call("GET", "/v1/reservations?limit=100").json["data"]), 5)

    def test_owner_isolation_other_users_get_404_and_nothing_changes(self):
        api = self.boot()
        mine = api.reserve({"sku": "lamp", "quantity": 2}).json
        self.assertEqual(api.call("GET", f"/v1/reservations/{mine['id']}", token="tok_bo").status, 404)
        self.assertEqual(api.call("POST", f"/v1/reservations/{mine['id']}/cancel", token="tok_bo").status, 404)
        self.assertEqual(api.call("GET", "/v1/reservations", token="tok_bo").json["data"], [])
        self.assertEqual(api.call("GET", f"/v1/reservations/{mine['id']}").json["status"], "active")
        self.assertEqual(api.available(), 6)

    def test_cancel_restores_stock_exactly_once_even_when_repeated_or_concurrent(self):
        api = self.boot()
        r = api.reserve({"sku": "lamp", "quantity": 4}).json
        self.assertEqual(api.available(), 4)
        results = self.parallel(6, lambda: api.call("POST", f"/v1/reservations/{r['id']}/cancel"))
        self.assertTrue(all(x.status == 200 and x.json["status"] == "cancelled" for x in results))
        self.assertEqual(api.available(), 8)
        again = api.call("POST", f"/v1/reservations/{r['id']}/cancel")
        self.assertEqual(again.json["status"], "cancelled")
        self.assertEqual(api.available(), 8)
        self.assertEqual(api.call("POST", "/v1/reservations/9999/cancel").status, 404)

    def test_invariant_available_plus_active_reservations_equals_total_after_a_mixed_workload(self):
        api = self.boot([{"sku": "a", "name": "A", "quantity": 20}])
        made = [api.reserve({"sku": "a", "quantity": 1 + (i % 3)}).json for i in range(8)]
        for i, r in enumerate(made):
            if i % 2 == 0:
                api.call("POST", f"/v1/reservations/{r['id']}/cancel")
        self.parallel(10, lambda: api.reserve({"sku": "a", "quantity": 5}))
        rows = api.call("GET", "/v1/reservations?limit=100").json["data"]
        active = sum(r["quantity"] for r in rows if r["status"] == "active")
        available = next(i for i in api.call("GET", "/v1/items").json["data"] if i["sku"] == "a")["available"]
        self.assertEqual(available + active, 20)
        self.assertGreaterEqual(available, 0)
        # The database itself enforces 0 <= available <= total.
        with self.assertRaises(sqlite3.IntegrityError):
            api.db.execute("UPDATE items SET available = -1 WHERE sku = 'a'")

    def test_items_are_paginated_by_sku_with_an_opaque_cursor(self):
        items = [{"sku": f"s{i}", "name": f"Item {i}", "quantity": 1} for i in range(5)]
        api = self.boot(items)
        seen, after = [], ""
        for _ in range(10):
            page = api.call("GET", f"/v1/items?limit=2{'&after=' + after if after else ''}")
            self.assertEqual(page.status, 200)
            self.assertLessEqual(len(page.json["data"]), 2)
            seen.extend(i["sku"] for i in page.json["data"])
            if not page.json["nextCursor"]:
                break
            after = page.json["nextCursor"]
        self.assertEqual(seen, ["s0", "s1", "s2", "s3", "s4"])
        for q in ["limit=0", "limit=101", "limit=abc", "after=%%%", "after=bm90LWpzb24"]:
            self.assertEqual(api.call("GET", f"/v1/items?{q}").status, 400, q)

    def test_reservation_list_is_scoped_to_the_caller_and_paginated_by_id(self):
        api = self.boot([{"sku": "lamp", "name": "Lamp", "quantity": 50}])
        for _ in range(5):
            api.reserve({"sku": "lamp", "quantity": 1})
        api.reserve({"sku": "lamp", "quantity": 1}, token="tok_bo")
        p1 = api.call("GET", "/v1/reservations?limit=3")
        self.assertEqual(len(p1.json["data"]), 3)
        self.assertTrue(p1.json["nextCursor"])
        p2 = api.call("GET", f"/v1/reservations?limit=3&after={p1.json['nextCursor']}")
        self.assertEqual(len(p2.json["data"]), 2)
        self.assertIsNone(p2.json["nextCursor"])
        ids = [r["id"] for r in p1.json["data"] + p2.json["data"]]
        self.assertEqual(ids, sorted(ids))
        self.assertEqual(len(api.call("GET", "/v1/reservations", token="tok_bo").json["data"]), 1)

    def test_errors_never_leak_internals(self):
        api = self.boot()
        r = api.call("GET", "/v1/reservations/abc")
        self.assertEqual(r.status, 404)
        self.assertIsNone(re.search(r"SQLITE|at .*\.py|stack|Traceback", json.dumps(r.json), re.IGNORECASE))


if __name__ == "__main__":
    unittest.main()
