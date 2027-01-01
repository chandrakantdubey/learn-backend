from urllib.parse import unquote


def _segments(path):
    path = path.split("?", 1)[0]
    return [s for s in path.split("/") if s != ""]


class Router:
    def __init__(self):
        self._routes = []  # (method, segments, handler)

    def add(self, method, pattern, handler):
        self._routes.append((method.upper(), _segments(pattern), handler))

    def _match(self, segments, pattern):
        if len(segments) != len(pattern):
            return None
        params = {}
        literals = 0
        for actual, expected in zip(segments, pattern):
            if expected.startswith(":"):
                params[expected[1:]] = unquote(actual)
            elif unquote(actual) == expected:
                literals += 1
            else:
                return None
        return params, literals

    def resolve(self, method, path):
        method = method.upper()
        segments = _segments(path)
        best = None
        allowed = set()
        for route_method, pattern, handler in self._routes:
            hit = self._match(segments, pattern)
            if hit is None:
                continue
            allowed.add(route_method)
            if route_method == method and (best is None or hit[1] > best[1]):
                best = (handler, hit[1], hit[0])
        if best:
            return {"status": 200, "handler": best[0], "params": best[2]}
        if allowed:
            return {"status": 405, "allow": sorted(allowed)}
        return {"status": 404}
