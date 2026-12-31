export function createCheckout({ payments, inventory, mailer, clock, ids, onError = () => {} }) {
  return {
    async checkout(order) {
      throw new Error('TODO: implement checkout');
    },
  };
}
