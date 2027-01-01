class Registry:
    def counter(self, name, help):
        raise NotImplementedError("TODO: counter")

    def gauge(self, name, help):
        raise NotImplementedError("TODO: gauge")

    def histogram(self, name, help, buckets):
        raise NotImplementedError("TODO: histogram")

    def render(self):
        raise NotImplementedError("TODO: render")
