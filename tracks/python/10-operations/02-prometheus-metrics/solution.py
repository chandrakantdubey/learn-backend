def _num(x):
    if isinstance(x, float) and x.is_integer():
        return str(int(x))
    return str(x) if isinstance(x, int) else repr(x)


def _escape(value):
    return str(value).replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


def _labels(pairs):
    if not pairs:
        return ""
    return "{" + ",".join(f'{k}="{_escape(v)}"' for k, v in pairs) + "}"


def _key(labels):
    return tuple(sorted(labels.items()))


class _Metric:
    kind = ""

    def __init__(self, name, help):
        self.name = name
        self.help = help
        self.series = {}

    def header(self):
        return [f"# HELP {self.name} {self.help}", f"# TYPE {self.name} {self.kind}"]

    def lines(self):
        return [f"{self.name}{_labels(k)} {_num(v)}" for k, v in sorted(self.series.items(), key=lambda kv: _labels(kv[0]))]


class Counter(_Metric):
    kind = "counter"

    def inc(self, amount=1, **labels):
        if amount < 0:
            raise ValueError("counters cannot decrease")
        k = _key(labels)
        self.series[k] = self.series.get(k, 0) + amount


class Gauge(_Metric):
    kind = "gauge"

    def set(self, value, **labels):
        self.series[_key(labels)] = value

    def inc(self, amount=1, **labels):
        k = _key(labels)
        self.series[k] = self.series.get(k, 0) + amount

    def dec(self, amount=1, **labels):
        self.inc(-amount, **labels)


class Histogram(_Metric):
    kind = "histogram"

    def __init__(self, name, help, buckets):
        super().__init__(name, help)
        self.buckets = list(buckets)

    def observe(self, value, **labels):
        k = _key(labels)
        s = self.series.setdefault(k, {"counts": [0] * len(self.buckets), "sum": 0, "count": 0})
        for i, bound in enumerate(self.buckets):
            if value <= bound:
                s["counts"][i] += 1
        s["sum"] += value
        s["count"] += 1

    def lines(self):
        out = []
        for k, s in sorted(self.series.items(), key=lambda kv: _labels(kv[0])):
            for bound, count in zip(self.buckets, s["counts"]):
                out.append(f"{self.name}_bucket{_labels(k + (('le', _num(bound)),))} {count}")
            out.append(f"{self.name}_bucket{_labels(k + (('le', '+Inf'),))} {s['count']}")
            out.append(f"{self.name}_sum{_labels(k)} {_num(s['sum'])}")
            out.append(f"{self.name}_count{_labels(k)} {s['count']}")
        return out


class Registry:
    def __init__(self):
        self._metrics = {}

    def _add(self, metric):
        if metric.name in self._metrics:
            raise ValueError(f"duplicate metric {metric.name}")
        self._metrics[metric.name] = metric
        return metric

    def counter(self, name, help):
        return self._add(Counter(name, help))

    def gauge(self, name, help):
        return self._add(Gauge(name, help))

    def histogram(self, name, help, buckets):
        return self._add(Histogram(name, help, buckets))

    def render(self):
        lines = []
        for name in sorted(self._metrics):
            metric = self._metrics[name]
            lines += metric.header() + metric.lines()
        return "\n".join(lines) + "\n" if lines else ""
