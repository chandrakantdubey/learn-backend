class Router:
    def add(self, method, pattern, handler):
        raise NotImplementedError("TODO: add")

    def resolve(self, method, path):
        raise NotImplementedError("TODO: resolve")
