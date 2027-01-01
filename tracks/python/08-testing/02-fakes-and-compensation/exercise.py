class Checkout:
    def __init__(self, payments, inventory, mailer, clock, ids, on_error=None):
        raise NotImplementedError("TODO: __init__")

    def checkout(self, order):
        raise NotImplementedError("TODO: checkout")
