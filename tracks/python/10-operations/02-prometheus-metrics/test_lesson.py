import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class MetricsTest(unittest.TestCase):
    def test_counter_and_labels(self):
        r = lesson.Registry()
        c = r.counter("http_requests_total", "Requests served.")
        c.inc(method="GET", status="200")
        c.inc(2, method="GET", status="200")
        c.inc(method="POST", status="500")
        self.assertEqual(r.render(), "\n".join([
            "# HELP http_requests_total Requests served.",
            "# TYPE http_requests_total counter",
            'http_requests_total{method="GET",status="200"} 3',
            'http_requests_total{method="POST",status="500"} 1',
            "",
        ]))

    def test_counter_rejects_negative(self):
        c = lesson.Registry().counter("c", "h")
        with self.assertRaises(ValueError):
            c.inc(-1)

    def test_gauge(self):
        r = lesson.Registry()
        g = r.gauge("queue_depth", "Jobs waiting.")
        g.set(5)
        g.inc()
        g.dec(2)
        self.assertIn("\nqueue_depth 4\n", r.render())

    def test_unlabelled_and_float_formatting(self):
        r = lesson.Registry()
        g = r.gauge("temp", "t")
        g.set(2.0)
        g.set(0.5, room="a")
        text = r.render()
        self.assertIn("temp 2\n", text)
        self.assertIn('temp{room="a"} 0.5\n', text)

    def test_histogram_is_cumulative(self):
        r = lesson.Registry()
        h = r.histogram("latency_seconds", "Request latency.", [0.1, 0.5, 1])
        h.observe(0.05)
        h.observe(0.6)
        self.assertEqual(r.render(), "\n".join([
            "# HELP latency_seconds Request latency.",
            "# TYPE latency_seconds histogram",
            'latency_seconds_bucket{le="0.1"} 1',
            'latency_seconds_bucket{le="0.5"} 1',
            'latency_seconds_bucket{le="1"} 2',
            'latency_seconds_bucket{le="+Inf"} 2',
            "latency_seconds_sum 0.65",
            "latency_seconds_count 2",
            "",
        ]))

    def test_histogram_with_labels_puts_le_last(self):
        r = lesson.Registry()
        h = r.histogram("d", "h", [1])
        h.observe(2, route="/a")
        self.assertIn('d_bucket{route="/a",le="1"} 0\n', r.render())
        self.assertIn('d_bucket{route="/a",le="+Inf"} 1\n', r.render())
        self.assertIn('d_sum{route="/a"} 2\n', r.render())

    def test_label_escaping_and_sorting(self):
        r = lesson.Registry()
        c = r.counter("b_total", "b")
        r.counter("a_total", "a")
        c.inc(path='say "hi"\\\n')
        text = r.render()
        self.assertIn('b_total{path="say \\"hi\\"\\\\\\n"} 1', text)
        self.assertLess(text.index("a_total"), text.index("b_total"))

    def test_empty_metric_and_duplicates(self):
        r = lesson.Registry()
        r.counter("x_total", "x")
        self.assertEqual(r.render(), "# HELP x_total x\n# TYPE x_total counter\n")
        with self.assertRaises(ValueError):
            r.gauge("x_total", "again")


if __name__ == "__main__":
    unittest.main()
