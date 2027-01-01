const isPositiveInt = (n) => Number.isSafeInteger(n) && n > 0;

class Side {
  constructor(isBid) {
    this.isBid = isBid;
    this.levels = new Map(); // price -> order[]
    this.prices = []; // best first
  }

  better(a, b) {
    return this.isBid ? a > b : a < b;
  }

  best() {
    return this.prices.length ? this.prices[0] : null;
  }

  add(order) {
    let queue = this.levels.get(order.price);
    if (!queue) {
      queue = [];
      this.levels.set(order.price, queue);
      let lo = 0;
      let hi = this.prices.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.better(this.prices[mid], order.price)) lo = mid + 1;
        else hi = mid;
      }
      this.prices.splice(lo, 0, order.price);
    }
    queue.push(order);
  }

  remove(order) {
    const queue = this.levels.get(order.price);
    const i = queue.indexOf(order);
    queue.splice(i, 1);
    if (queue.length === 0) this.dropLevel(order.price);
  }

  dropLevel(price) {
    this.levels.delete(price);
    this.prices.splice(this.prices.indexOf(price), 1);
  }
}

export function createOrderBook({ now = Date.now } = {}) {
  const bids = new Side(true);
  const asks = new Side(false);
  const resting = new Map(); // id -> order
  const used = new Set();
  let tradeSeq = 0;
  let orderSeq = 0;

  const reject = (id, qty, reason) => ({ id, status: 'rejected', filled: 0, remaining: Number.isFinite(qty) ? qty : 0, trades: [], reason });

  function crosses(taker, price) {
    if (taker.type === 'market') return true;
    return taker.side === 'buy' ? price <= taker.price : price >= taker.price;
  }

  function fillableQuantity(taker, opposite) {
    let total = 0;
    for (const price of opposite.prices) {
      if (!crosses(taker, price)) break;
      for (const maker of opposite.levels.get(price)) {
        if (maker.owner === taker.owner) return total;
        total += maker.remaining;
        if (total >= taker.qty) return total;
      }
    }
    return total;
  }

  return {
    place(input) {
      const { id, owner, side, type, price, qty } = input;
      const tif = input.tif ?? 'GTC';
      if (typeof id !== 'string' || id === '' || typeof owner !== 'string' || owner === '' || !['buy', 'sell'].includes(side) || !['limit', 'market'].includes(type) || !['GTC', 'IOC', 'FOK'].includes(tif) || !isPositiveInt(qty)) {
        return reject(id, qty, 'invalid_order');
      }
      if (type === 'limit' && !isPositiveInt(price)) return reject(id, qty, 'invalid_order');
      if (type === 'market' && price !== undefined) return reject(id, qty, 'invalid_order');
      if (used.has(id)) return reject(id, qty, 'duplicate_id');
      used.add(id);

      const taker = { id, owner, side, type, price, qty, remaining: qty, seq: ++orderSeq };
      const opposite = side === 'buy' ? asks : bids;
      if (tif === 'FOK' && fillableQuantity(taker, opposite) < qty) return reject(id, qty, 'fok_unfillable');

      const trades = [];
      let selfTrade = false;
      while (taker.remaining > 0) {
        const bestPrice = opposite.best();
        if (bestPrice === null || !crosses(taker, bestPrice)) break;
        const queue = opposite.levels.get(bestPrice);
        const maker = queue[0];
        if (maker.owner === taker.owner) { selfTrade = true; break; }
        const quantity = Math.min(taker.remaining, maker.remaining);
        taker.remaining -= quantity;
        maker.remaining -= quantity;
        const buy = side === 'buy' ? taker : maker;
        const sell = side === 'buy' ? maker : taker;
        trades.push({
          seq: ++tradeSeq, time: now(), price: bestPrice, qty: quantity,
          makerId: maker.id, takerId: taker.id, buyId: buy.id, sellId: sell.id,
          makerOwner: maker.owner, takerOwner: taker.owner,
        });
        if (maker.remaining === 0) {
          queue.shift();
          resting.delete(maker.id);
          if (queue.length === 0) opposite.dropLevel(bestPrice);
        }
      }

      const filled = qty - taker.remaining;
      const result = { id, status: 'filled', filled, remaining: taker.remaining, trades };
      if (taker.remaining === 0) return result;
      if (selfTrade) return { ...result, status: 'cancelled', reason: 'self_trade' };
      if (type === 'market' || tif !== 'GTC') return { ...result, status: 'cancelled' };
      (side === 'buy' ? bids : asks).add(taker);
      resting.set(id, taker);
      return { ...result, status: 'resting' };
    },

    cancel(id) {
      const order = resting.get(id);
      if (!order) return false;
      (order.side === 'buy' ? bids : asks).remove(order);
      resting.delete(id);
      return true;
    },

    order(id) {
      const o = resting.get(id);
      return o && { id: o.id, owner: o.owner, side: o.side, price: o.price, remaining: o.remaining };
    },

    best: () => ({ bid: bids.best(), ask: asks.best() }),

    depth(levels = 5) {
      const side = (s) => s.prices.slice(0, levels).map((price) => {
        const queue = s.levels.get(price);
        return { price, qty: queue.reduce((n, o) => n + o.remaining, 0), orders: queue.length };
      });
      return { bids: side(bids), asks: side(asks) };
    },
  };
}

export function createExchange({ now = Date.now } = {}) {
  const book = createOrderBook({ now });
  const accounts = new Map(); // owner -> { base, quote, lockedBase, lockedQuote }
  const orders = new Map(); // id -> { owner, side, price }
  let nextId = 1;
  const deposited = { base: 0, quote: 0 };

  const account = (owner) => {
    if (!accounts.has(owner)) accounts.set(owner, { base: 0, quote: 0, lockedBase: 0, lockedQuote: 0 });
    return accounts.get(owner);
  };

  function unlock(info, remaining) {
    const acct = account(info.owner);
    if (info.side === 'buy') {
      acct.lockedQuote -= info.price * remaining;
      acct.quote += info.price * remaining;
    } else {
      acct.lockedBase -= remaining;
      acct.base += remaining;
    }
  }

  function settle(trade) {
    const buy = orders.get(trade.buyId);
    const sell = orders.get(trade.sellId);
    const buyer = account(buy.owner);
    const seller = account(sell.owner);
    const cost = trade.price * trade.qty;
    buyer.lockedQuote -= buy.price * trade.qty;
    buyer.quote += (buy.price - trade.price) * trade.qty; // price improvement refund
    buyer.base += trade.qty;
    seller.lockedBase -= trade.qty;
    seller.quote += cost;
  }

  return {
    book,
    deposit(owner, asset, amount) {
      if (!['base', 'quote'].includes(asset)) throw new RangeError('asset must be base or quote');
      if (!isPositiveInt(amount)) throw new RangeError('amount must be a positive integer');
      account(owner)[asset] += amount;
      deposited[asset] += amount;
    },
    balances(owner) {
      const a = account(owner);
      return { base: { available: a.base, locked: a.lockedBase }, quote: { available: a.quote, locked: a.lockedQuote } };
    },
    placeOrder({ owner, side, price, qty, tif = 'GTC' }) {
      const id = `o${nextId++}`;
      const valid = isPositiveInt(price) && isPositiveInt(qty) && ['buy', 'sell'].includes(side);
      if (!valid) return { id, status: 'rejected', reason: 'invalid_order', filled: 0, remaining: qty, trades: [] };
      const acct = account(owner);
      const need = side === 'buy' ? price * qty : qty;
      const have = side === 'buy' ? acct.quote : acct.base;
      if (have < need) return { id, status: 'rejected', reason: 'insufficient_funds', filled: 0, remaining: qty, trades: [] };
      if (side === 'buy') { acct.quote -= need; acct.lockedQuote += need; } else { acct.base -= need; acct.lockedBase += need; }
      orders.set(id, { owner, side, price });

      const result = book.place({ id, owner, side, type: 'limit', price, qty, tif });
      if (result.status === 'rejected') {
        unlock({ owner, side, price }, qty);
        orders.delete(id);
        return result;
      }
      for (const trade of result.trades) settle(trade);
      if (result.status !== 'resting') unlock({ owner, side, price }, result.remaining);
      for (const trade of result.trades) {
        const maker = orders.get(trade.makerId);
        if (maker && !book.order(trade.makerId)) orders.delete(trade.makerId);
      }
      if (result.status !== 'resting') orders.delete(id);
      return result;
    },
    cancelOrder(owner, id) {
      const info = orders.get(id);
      const live = book.order(id);
      if (!info || !live || info.owner !== owner) return false;
      book.cancel(id);
      unlock(info, live.remaining);
      orders.delete(id);
      return true;
    },
    totals() {
      const sum = { base: 0, quote: 0 };
      for (const a of accounts.values()) {
        sum.base += a.base + a.lockedBase;
        sum.quote += a.quote + a.lockedQuote;
      }
      return sum;
    },
  };
}

export function ohlcv(trades, intervalMs) {
  if (!isPositiveInt(intervalMs)) throw new RangeError('intervalMs must be a positive integer');
  const sorted = [...trades].sort((a, b) => a.time - b.time || a.seq - b.seq);
  const candles = new Map();
  for (const t of sorted) {
    const start = Math.floor(t.time / intervalMs) * intervalMs;
    const c = candles.get(start);
    if (!c) {
      candles.set(start, { start, open: t.price, high: t.price, low: t.price, close: t.price, volume: t.qty, trades: 1 });
    } else {
      c.high = Math.max(c.high, t.price);
      c.low = Math.min(c.low, t.price);
      c.close = t.price;
      c.volume += t.qty;
      c.trades++;
    }
  }
  return [...candles.values()].sort((a, b) => a.start - b.start);
}
