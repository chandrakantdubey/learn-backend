class Checkout:
    def __init__(self, payments, inventory, mailer, clock, ids, on_error=None):
        self.payments = payments
        self.inventory = inventory
        self.mailer = mailer
        self.clock = clock
        self.ids = ids
        self.on_error = on_error or (lambda error: None)

    def checkout(self, order):
        order_id = self.ids.next()
        reservation_id = self.inventory.reserve(order_id, order["items"])
        try:
            self.payments.charge(amount_cents=order["amount_cents"], token=order["payment_token"], idempotency_key=order_id)
        except Exception as payment_error:
            try:
                self.inventory.release(reservation_id)
            except Exception as release_error:
                self.on_error(release_error)
            raise payment_error
        try:
            self.mailer.send(to=order["email"], order_id=order_id)
        except Exception as mail_error:
            self.on_error(mail_error)
        return {"order_id": order_id, "status": "paid", "paid_at": self.clock.now()}
