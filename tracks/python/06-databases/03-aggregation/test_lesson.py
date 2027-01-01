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
    def test_revenuebycategory_ignores_cancelled_orders_and_uses_the_price_paid(self):
        self.assertEqual(run(q.REVENUE_BY_CATEGORY), [ {"category": 'bags', "revenue_cents": 11700 }, {"category": 'home', "revenue_cents": 6600 }, {"category": 'stationery', "revenue_cents": 3450 }, ])

    def test_orderspercustomer_includes_zeros_and_excludes_cancelled(self):
        self.assertEqual(run(q.ORDERS_PER_CUSTOMER), [ {"name": 'Ana', "order_count": 2 }, {"name": 'Bo', "order_count": 1 }, {"name": 'Cy', "order_count": 1 }, {"name": 'Di', "order_count": 1 }, {"name": 'Eli', "order_count": 0 }, ])

    def test_bigspenders_uses_having(self):
        self.assertEqual(run(q.BIG_SPENDERS), [ {"name": 'Di', "total_cents": 11500 }, {"name": 'Ana', "total_cents": 4900 }, ])
        self.assertRegex(q.BIG_SPENDERS, r"(?i)HAVING")

    def test_averageordervalue_averages_order_totals_not_line_totals(self):
        self.assertEqual(run(q.AVERAGE_ORDER_VALUE), [{"avg_cents": 4350 }])

    def test_topproductpercategory(self):
        self.assertEqual(run(q.TOP_PRODUCT_PER_CATEGORY), [ {"category": 'bags', "name": 'Pouch' }, {"category": 'home', "name": 'Lamp' }, {"category": 'stationery', "name": 'Pen' }, ])

if __name__ == "__main__":
    unittest.main()
