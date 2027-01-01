export function createCheckout({ payments, inventory, mailer, clock, ids, onError = () => {} }) {
  return {
    async checkout(order) {
      const orderId = ids.next();
      const reservationId = await inventory.reserve(orderId, order.items);
      try {
        await payments.charge({ amountCents: order.amountCents, token: order.paymentToken, idempotencyKey: orderId });
      } catch (paymentError) {
        try {
          await inventory.release(reservationId);
        } catch (releaseError) {
          onError(releaseError);
        }
        throw paymentError;
      }
      try {
        await mailer.send({ to: order.email, orderId });
      } catch (mailError) {
        onError(mailError);
      }
      return { orderId, status: 'paid', paidAt: clock.now() };
    },
  };
}
