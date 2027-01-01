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
    def test_instockproducts(self):
        self.assertEqual(run(q.IN_STOCK_PRODUCTS), [ {"name": 'Backpack', "price_cents": 4500 }, {"name": 'Lamp', "price_cents": 2500 }, {"name": 'Poster', "price_cents": 1200 }, {"name": 'Pouch', "price_cents": 900 }, {"name": 'Notebook', "price_cents": 450 }, {"name": 'Pen', "price_cents": 150 }, ])

    def test_berlinorpariscustomers(self):
        self.assertEqual([r["name"] for r in run(q.BERLIN_OR_PARIS_CUSTOMERS)], ['Ana', 'Bo', 'Cy', 'Eli'])

    def test_cheapestthree(self):
        self.assertEqual([r["name"] for r in run(q.CHEAPEST_THREE)], ['Pen', 'Notebook', 'Mug'])

    def test_namecontains_is_parameterized_and_treats_input_as_data(self):
        self.assertEqual([r["name"] for r in run(q.NAME_CONTAINS, 'o')], ['Notebook', 'Poster', 'Pouch'])
        self.assertEqual(run(q.NAME_CONTAINS, "x' OR '1'='1"), [])
        self.assertEqual(len(run(q.NAME_CONTAINS, '')), 7)
        self.assertRegex(q.NAME_CONTAINS, r"\?")
        self.assertNotRegex(q.NAME_CONTAINS, r"\$\{")

    def test_distinctcities(self):
        self.assertEqual([r["city"] for r in run(q.DISTINCT_CITIES)], ['Berlin', 'Madrid', 'Paris'])

if __name__ == "__main__":
    unittest.main()
