"""Implement the contract in ../../README.md. The acceptance tests call create_app."""


class App:
    """What create_app returns."""

    def add_item(self, sku, name, quantity):
        """Insert an item with total = available = quantity."""
        raise NotImplementedError("TODO: add_item")

    def make_server(self, host="127.0.0.1", port=0):
        """Return a bound http.server.ThreadingHTTPServer (not yet serving) for this app."""
        raise NotImplementedError("TODO: make_server")


def create_app(db, tokens):
    """db: a sqlite3.Connection (check_same_thread=False). tokens: {"tok_ann": "ann", ...}."""
    raise NotImplementedError("TODO: create_app")
