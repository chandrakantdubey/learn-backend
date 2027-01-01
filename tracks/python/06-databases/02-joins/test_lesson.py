import os
import sys
import unittest

HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(HERE, ".."))
from loader import load
from seed import seeded_db

q = load(__file__)


def run(sql, *params):
    assert sql.strip(), "write a query first"
    return [dict(r) for r in seeded_db().execute(sql, params).fetchall()]


class QueryTest(unittest.TestCase):
    def test_ordercustomer(self):
        self.assertEqual(run(q.ORDER_CUSTOMER), [ {"order_id": 1, "customer": 'Ana' }, {"order_id": 2, "customer": 'Ana' }, {"order_id": 3, "customer": 'Bo' }, {"order_id": 4, "customer": 'Cy' }, {"order_id": 5, "customer": 'Cy' }, {"order_id": 6, "customer": 'Di' }, ])

    def test_customerswithoutorders(self):
        self.assertEqual([r["name"] for r in run(q.CUSTOMERS_WITHOUT_ORDERS)], ['Eli'])

    def test_orderlines_is_parameterized_by_order_id(self):
        self.assertEqual(run(q.ORDER_LINES, 1), [{"product": 'Notebook', "qty": 2 }, {"product": 'Pen', "qty": 10 }])
        self.assertEqual(run(q.ORDER_LINES, 6), [{"product": 'Backpack', "qty": 2 }, {"product": 'Lamp', "qty": 1 }])
        self.assertEqual(run(q.ORDER_LINES, 999), [])

    def test_productsneversold(self):
        self.assertEqual([r["name"] for r in run(q.PRODUCTS_NEVER_SOLD)], ['Poster'])

    def test_cityordercounts_includes_cities_whose_customers_never_ordered(self):
        self.assertEqual(run(q.CITY_ORDER_COUNTS), [ {"city": 'Berlin', "orders": 4 }, {"city": 'Madrid', "orders": 1 }, {"city": 'Paris', "orders": 1 }, ])

if __name__ == "__main__":
    unittest.main()
