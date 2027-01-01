export function createOrderBook({ now = Date.now } = {}) {
  return {
    place(order) { throw new Error('TODO: place'); },
    cancel(id) { throw new Error('TODO: cancel'); },
    order(id) { throw new Error('TODO: order'); },
    best() { throw new Error('TODO: best'); },
    depth(levels = 5) { throw new Error('TODO: depth'); },
  };
}

export function createExchange({ now = Date.now } = {}) {
  return {
    book: createOrderBook({ now }),
    deposit(owner, asset, amount) { throw new Error('TODO: deposit'); },
    balances(owner) { throw new Error('TODO: balances'); },
    placeOrder(order) { throw new Error('TODO: placeOrder'); },
    cancelOrder(owner, id) { throw new Error('TODO: cancelOrder'); },
    totals() { throw new Error('TODO: totals'); },
  };
}

export function ohlcv(trades, intervalMs) {
  throw new Error('TODO: ohlcv');
}
