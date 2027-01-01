import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../../tools/project.mjs';
const { createOrderBook, createExchange, ohlcv } = await loadProject(import.meta.url);

let t = 1000;
const clock = () => t;
const limit = (id, owner, side, price, qty, tif) => ({ id, owner, side, type: 'limit', price, qty, ...(tif ? { tif } : {}) });
const market = (id, owner, side, qty) => ({ id, owner, side, type: 'market', qty });
const summary = (r) => [r.status, r.filled, r.remaining, r.trades.map((x) => [x.price, x.qty])];

// ------------------------------------------------------------------ order book

test('limit orders that do not cross rest and show up in depth', () => {
  const book = createOrderBook({ now: clock });
  assert.deepEqual(summary(book.place(limit('b1', 'a', 'buy', 99, 10))), ['resting', 0, 10, []]);
  book.place(limit('b2', 'a', 'buy', 99, 5));
  book.place(limit('b3', 'a', 'buy', 98, 7));
  book.place(limit('s1', 'b', 'sell', 101, 4));
  book.place(limit('s2', 'b', 'sell', 102, 6));
  assert.deepEqual(book.best(), { bid: 99, ask: 101 });
  assert.deepEqual(book.depth(), {
    bids: [{ price: 99, qty: 15, orders: 2 }, { price: 98, qty: 7, orders: 1 }],
    asks: [{ price: 101, qty: 4, orders: 1 }, { price: 102, qty: 6, orders: 1 }],
  });
  assert.deepEqual(book.depth(1).bids, [{ price: 99, qty: 15, orders: 2 }]);
  assert.deepEqual(book.order('b3'), { id: 'b3', owner: 'a', side: 'buy', price: 98, remaining: 7 });
});

test('an empty book reports null best prices', () => {
  const book = createOrderBook();
  assert.deepEqual(book.best(), { bid: null, ask: null });
  assert.deepEqual(book.depth(), { bids: [], asks: [] });
});

test('a crossing order trades at the resting price (price improvement for the taker)', () => {
  const book = createOrderBook({ now: clock });
  book.place(limit('s1', 'seller', 'sell', 100, 10));
  const r = book.place(limit('b1', 'buyer', 'buy', 105, 4));
  assert.deepEqual(summary(r), ['filled', 4, 0, [[100, 4]]]);
  assert.deepEqual(r.trades[0], { seq: 1, time: 1000, price: 100, qty: 4, makerId: 's1', takerId: 'b1', buyId: 'b1', sellId: 's1', makerOwner: 'seller', takerOwner: 'buyer' });
  assert.equal(book.order('s1').remaining, 6);
});

test('sell takers produce the same trade shape with sides swapped', () => {
  const book = createOrderBook({ now: clock });
  book.place(limit('b1', 'buyer', 'buy', 100, 5));
  const r = book.place(limit('s1', 'seller', 'sell', 95, 5));
  assert.deepEqual(summary(r), ['filled', 5, 0, [[100, 5]]]);
  assert.deepEqual([r.trades[0].buyId, r.trades[0].sellId, r.trades[0].makerId, r.trades[0].takerId], ['b1', 's1', 'b1', 's1']);
  assert.deepEqual(book.best(), { bid: null, ask: null });
});

test('partial fill: the remainder of a GTC order rests', () => {
  const book = createOrderBook();
  book.place(limit('s1', 'x', 'sell', 100, 3));
  const r = book.place(limit('b1', 'y', 'buy', 100, 10));
  assert.deepEqual(summary(r), ['resting', 3, 7, [[100, 3]]]);
  assert.deepEqual(book.order('b1').remaining, 7);
  assert.deepEqual(book.best(), { bid: 100, ask: null });
});

test('price priority: better prices fill first, regardless of arrival time', () => {
  const book = createOrderBook();
  book.place(limit('s_high', 'a', 'sell', 102, 5));
  book.place(limit('s_low', 'b', 'sell', 100, 5));
  book.place(limit('s_mid', 'c', 'sell', 101, 5));
  const r = book.place(limit('b1', 'z', 'buy', 102, 12));
  assert.deepEqual(r.trades.map((x) => [x.makerId, x.price, x.qty]), [['s_low', 100, 5], ['s_mid', 101, 5], ['s_high', 102, 2]]);
});

test('time priority: equal prices fill in arrival order', () => {
  const book = createOrderBook();
  book.place(limit('first', 'a', 'sell', 100, 5));
  book.place(limit('second', 'b', 'sell', 100, 5));
  book.place(limit('third', 'c', 'sell', 100, 5));
  const r = book.place(limit('b1', 'z', 'buy', 100, 7));
  assert.deepEqual(r.trades.map((x) => [x.makerId, x.qty]), [['first', 5], ['second', 2]]);
  assert.equal(book.order('second').remaining, 3);
  assert.deepEqual(book.depth().asks, [{ price: 100, qty: 8, orders: 2 }]);
});

test('a partially filled maker keeps its place in the queue', () => {
  const book = createOrderBook();
  book.place(limit('first', 'a', 'sell', 100, 10));
  book.place(limit('second', 'b', 'sell', 100, 10));
  book.place(limit('t1', 'z', 'buy', 100, 4));
  const r = book.place(limit('t2', 'z', 'buy', 100, 8));
  assert.deepEqual(r.trades.map((x) => [x.makerId, x.qty]), [['first', 6], ['second', 2]]);
});

test('a limit that does not reach the book price does not trade', () => {
  const book = createOrderBook();
  book.place(limit('s1', 'a', 'sell', 100, 5));
  const r = book.place(limit('b1', 'b', 'buy', 99, 5));
  assert.deepEqual(summary(r), ['resting', 0, 5, []]);
  assert.deepEqual(book.best(), { bid: 99, ask: 100 });
});

test('market orders sweep levels and never rest', () => {
  const book = createOrderBook();
  book.place(limit('s1', 'a', 'sell', 100, 3));
  book.place(limit('s2', 'a', 'sell', 105, 3));
  const full = book.place(market('m1', 'b', 'buy', 5));
  assert.deepEqual(summary(full), ['filled', 5, 0, [[100, 3], [105, 2]]]);
  const rest = book.place(market('m2', 'b', 'buy', 10));
  assert.deepEqual(summary(rest), ['cancelled', 1, 9, [[105, 1]]]);
  const empty = book.place(market('m3', 'b', 'buy', 5));
  assert.deepEqual(summary(empty), ['cancelled', 0, 5, []]);
  assert.deepEqual(book.best(), { bid: null, ask: null });
});

test('IOC trades what it can and cancels the rest', () => {
  const book = createOrderBook();
  book.place(limit('s1', 'a', 'sell', 100, 3));
  const r = book.place(limit('b1', 'b', 'buy', 100, 10, 'IOC'));
  assert.deepEqual(summary(r), ['cancelled', 3, 7, [[100, 3]]]);
  assert.equal(book.order('b1'), undefined);
  assert.deepEqual(summary(book.place(limit('b2', 'b', 'buy', 90, 1, 'IOC'))), ['cancelled', 0, 1, []]);
});

test('FOK fills completely across levels or changes nothing', () => {
  const book = createOrderBook();
  book.place(limit('s1', 'a', 'sell', 100, 3));
  book.place(limit('s2', 'a', 'sell', 101, 3));
  const before = JSON.stringify(book.depth());
  const nope = book.place(limit('f1', 'b', 'buy', 101, 7, 'FOK'));
  assert.equal(nope.status, 'rejected');
  assert.equal(nope.reason, 'fok_unfillable');
  assert.deepEqual(nope.trades, []);
  assert.equal(JSON.stringify(book.depth()), before);
  const limited = book.place(limit('f2', 'b', 'buy', 100, 4, 'FOK'));
  assert.equal(limited.reason, 'fok_unfillable');
  const yes = book.place(limit('f3', 'b', 'buy', 101, 6, 'FOK'));
  assert.deepEqual(summary(yes), ['filled', 6, 0, [[100, 3], [101, 3]]]);
});

test('self-trade prevention: matching stops at the owner\'s own order and the remainder is cancelled', () => {
  const book = createOrderBook();
  book.place(limit('mine', 'x', 'sell', 100, 5));
  book.place(limit('theirs', 'y', 'sell', 101, 5));
  const r = book.place(limit('b1', 'x', 'buy', 105, 8));
  assert.deepEqual(summary(r), ['cancelled', 0, 8, []]);
  assert.equal(r.reason, 'self_trade');
  assert.equal(book.order('mine').remaining, 5);
  assert.equal(book.order('b1'), undefined);

  const book2 = createOrderBook();
  book2.place(limit('theirs', 'y', 'sell', 100, 2));
  book2.place(limit('mine', 'x', 'sell', 101, 5));
  const r2 = book2.place(limit('b1', 'x', 'buy', 105, 8));
  assert.deepEqual(summary(r2), ['cancelled', 2, 6, [[100, 2]]]);
  assert.equal(r2.reason, 'self_trade');
  assert.equal(book2.order('mine').remaining, 5);
});

test('FOK treats a self-trade barrier as unfillable', () => {
  const book = createOrderBook();
  book.place(limit('theirs', 'y', 'sell', 100, 2));
  book.place(limit('mine', 'x', 'sell', 101, 5));
  assert.equal(book.place(limit('f', 'x', 'buy', 105, 4, 'FOK')).reason, 'fok_unfillable');
  assert.equal(book.order('theirs').remaining, 2, 'nothing may trade');
});

test('cancel removes a resting order and its empty price level', () => {
  const book = createOrderBook();
  book.place(limit('b1', 'a', 'buy', 99, 5));
  book.place(limit('b2', 'a', 'buy', 98, 5));
  assert.equal(book.cancel('b1'), true);
  assert.equal(book.cancel('b1'), false);
  assert.equal(book.cancel('nope'), false);
  assert.deepEqual(book.best(), { bid: 98, ask: null });
  assert.deepEqual(summary(book.place(limit('s1', 'b', 'sell', 90, 5))), ['filled', 5, 0, [[98, 5]]]);
});

test('a filled maker can no longer be cancelled', () => {
  const book = createOrderBook();
  book.place(limit('s1', 'a', 'sell', 100, 1));
  book.place(limit('b1', 'b', 'buy', 100, 1));
  assert.equal(book.cancel('s1'), false);
});

test('validation: rejected orders change nothing', () => {
  const book = createOrderBook();
  const bad = [
    limit('x', 'a', 'buy', 0, 1), limit('x', 'a', 'buy', 1.5, 1), limit('x', 'a', 'buy', -1, 1), limit('x', 'a', 'buy', 10, 0), limit('x', 'a', 'buy', 10, 2.5),
    limit('x', 'a', 'buy', 10, Number.MAX_SAFE_INTEGER + 2), limit('x', 'a', 'hold', 10, 1), limit('x', 'a', 'buy', 10, 1, 'DAY'),
    { id: 'x', owner: 'a', side: 'buy', type: 'stop', price: 10, qty: 1 }, { id: 'x', owner: 'a', side: 'buy', type: 'limit', qty: 1 },
    { id: 'x', owner: 'a', side: 'buy', type: 'market', price: 10, qty: 1 }, limit('', 'a', 'buy', 10, 1), limit('x', '', 'buy', 10, 1), { ...limit('x', 'a', 'buy', 10, 1), id: 5 },
  ];
  for (const order of bad) {
    const r = book.place(order);
    assert.equal(r.status, 'rejected', JSON.stringify(order));
    assert.equal(r.reason, 'invalid_order', JSON.stringify(order));
    assert.deepEqual(r.trades, []);
  }
  assert.deepEqual(book.depth(), { bids: [], asks: [] });
  assert.equal(book.place(limit('x', 'a', 'buy', 10, 1)).status, 'resting', 'the id was not consumed by rejected orders');
});

test('duplicate ids are rejected, even after the order is gone', () => {
  const book = createOrderBook();
  book.place(limit('dup', 'a', 'sell', 100, 1));
  assert.equal(book.place(limit('dup', 'b', 'sell', 100, 1)).reason, 'duplicate_id');
  book.place(limit('t', 'b', 'buy', 100, 1));
  assert.equal(book.place(limit('dup', 'a', 'sell', 100, 1)).reason, 'duplicate_id');
});

test('trade sequence numbers and timestamps', () => {
  let time = 5;
  const book = createOrderBook({ now: () => time++ });
  book.place(limit('s1', 'a', 'sell', 100, 1));
  book.place(limit('s2', 'a', 'sell', 100, 1));
  const r = book.place(limit('b1', 'b', 'buy', 100, 2));
  assert.deepEqual(r.trades.map((x) => [x.seq, x.time]), [[1, 5], [2, 6]]);
  const r2 = book.place(limit('s3', 'a', 'sell', 100, 1));
  assert.deepEqual(r2.trades, []);
  assert.equal(book.place(limit('b2', 'b', 'buy', 100, 1)).trades[0].seq, 3);
});

test('performance: 20,000 orders', () => {
  const book = createOrderBook();
  let seed = 12345;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const start = performance.now();
  for (let i = 0; i < 20_000; i++) {
    const side = rand() < 0.5 ? 'buy' : 'sell';
    const price = 1000 + Math.floor(rand() * 200) - 100;
    book.place(limit(`o${i}`, `u${i % 50}`, side, price, 1 + Math.floor(rand() * 10)));
  }
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 2000, `took ${Math.round(elapsed)} ms`);
  const { bid, ask } = book.best();
  assert.ok(bid === null || ask === null || bid < ask, 'the book must never be crossed');
});

test('the book is never crossed after random activity', () => {
  const book = createOrderBook();
  let seed = 99;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (let i = 0; i < 2000; i++) {
    book.place(limit(`o${i}`, `u${Math.floor(rand() * 5)}`, rand() < 0.5 ? 'buy' : 'sell', 90 + Math.floor(rand() * 20), 1 + Math.floor(rand() * 5), ['GTC', 'GTC', 'IOC'][i % 3]));
    if (i % 7 === 0) book.cancel(`o${Math.floor(rand() * i)}`);
    const { bid, ask } = book.best();
    assert.ok(bid === null || ask === null || bid < ask, `crossed at step ${i}: ${bid} / ${ask}`);
  }
});

// ------------------------------------------------------------------ exchange

function market1() {
  const ex = createExchange({ now: clock });
  ex.deposit('alice', 'quote', 10_000);
  ex.deposit('bob', 'base', 100);
  return ex;
}

test('deposits and balances', () => {
  const ex = market1();
  assert.deepEqual(ex.balances('alice'), { base: { available: 0, locked: 0 }, quote: { available: 10_000, locked: 0 } });
  assert.deepEqual(ex.balances('nobody'), { base: { available: 0, locked: 0 }, quote: { available: 0, locked: 0 } });
  assert.deepEqual(ex.totals(), { base: 100, quote: 10_000 });
  for (const bad of [0, -5, 1.5, NaN, '10']) assert.throws(() => ex.deposit('alice', 'quote', bad), RangeError);
  assert.throws(() => ex.deposit('alice', 'gold', 5), RangeError);
});

test('placing an order locks funds; cancelling unlocks them', () => {
  const ex = market1();
  const r = ex.placeOrder({ owner: 'alice', side: 'buy', price: 50, qty: 10 });
  assert.equal(r.status, 'resting');
  assert.match(r.id, /^o\d+$/);
  assert.deepEqual(ex.balances('alice').quote, { available: 9500, locked: 500 });
  const s = ex.placeOrder({ owner: 'bob', side: 'sell', price: 60, qty: 30 });
  assert.deepEqual(ex.balances('bob').base, { available: 70, locked: 30 });
  assert.equal(ex.cancelOrder('alice', r.id), true);
  assert.equal(ex.cancelOrder('alice', r.id), false);
  assert.deepEqual(ex.balances('alice').quote, { available: 10_000, locked: 0 });
  assert.equal(ex.cancelOrder('alice', s.id), false, 'only the owner can cancel');
  assert.equal(ex.cancelOrder('bob', s.id), true);
  assert.deepEqual(ex.balances('bob').base, { available: 100, locked: 0 });
});

test('insufficient funds are rejected without side effects', () => {
  const ex = market1();
  const buy = ex.placeOrder({ owner: 'alice', side: 'buy', price: 101, qty: 100 });
  assert.equal(buy.status, 'rejected');
  assert.equal(buy.reason, 'insufficient_funds');
  const sell = ex.placeOrder({ owner: 'bob', side: 'sell', price: 10, qty: 101 });
  assert.equal(sell.reason, 'insufficient_funds');
  const stranger = ex.placeOrder({ owner: 'carol', side: 'sell', price: 10, qty: 1 });
  assert.equal(stranger.reason, 'insufficient_funds');
  assert.deepEqual(ex.book.depth(), { bids: [], asks: [] });
  assert.deepEqual(ex.totals(), { base: 100, quote: 10_000 });
  assert.equal(ex.placeOrder({ owner: 'alice', side: 'buy', price: 0, qty: 1 }).status, 'rejected');
  assert.deepEqual(ex.balances('alice').quote, { available: 10_000, locked: 0 });
});

test('a trade settles both sides and refunds the buyer\'s price improvement', () => {
  const ex = market1();
  ex.placeOrder({ owner: 'bob', side: 'sell', price: 40, qty: 10 });
  const r = ex.placeOrder({ owner: 'alice', side: 'buy', price: 50, qty: 10 });
  assert.equal(r.status, 'filled');
  assert.deepEqual(ex.balances('alice'), { base: { available: 10, locked: 0 }, quote: { available: 9600, locked: 0 } });
  assert.deepEqual(ex.balances('bob'), { base: { available: 90, locked: 0 }, quote: { available: 400, locked: 0 } });
  assert.deepEqual(ex.totals(), { base: 100, quote: 10_000 });
});

test('partial fills keep the remainder locked', () => {
  const ex = market1();
  ex.placeOrder({ owner: 'bob', side: 'sell', price: 40, qty: 4 });
  const r = ex.placeOrder({ owner: 'alice', side: 'buy', price: 50, qty: 10 });
  assert.equal(r.status, 'resting');
  assert.deepEqual(ex.balances('alice'), { base: { available: 4, locked: 0 }, quote: { available: 9500 + 40, locked: 300 } });
  assert.deepEqual(ex.balances('bob'), { base: { available: 96, locked: 0 }, quote: { available: 160, locked: 0 } });
  assert.equal(ex.cancelOrder('alice', r.id), true);
  assert.deepEqual(ex.balances('alice').quote, { available: 9840, locked: 0 });
});

test('a resting maker that gets filled is settled with locked funds', () => {
  const ex = market1();
  ex.placeOrder({ owner: 'alice', side: 'buy', price: 55, qty: 10 });
  const r = ex.placeOrder({ owner: 'bob', side: 'sell', price: 50, qty: 10 });
  assert.equal(r.status, 'filled');
  assert.deepEqual(ex.balances('alice'), { base: { available: 10, locked: 0 }, quote: { available: 9450, locked: 0 } });
  assert.deepEqual(ex.balances('bob'), { base: { available: 90, locked: 0 }, quote: { available: 550, locked: 0 } });
});

test('IOC and FOK unlock whatever does not trade', () => {
  const ex = market1();
  ex.placeOrder({ owner: 'bob', side: 'sell', price: 40, qty: 3 });
  const ioc = ex.placeOrder({ owner: 'alice', side: 'buy', price: 50, qty: 10, tif: 'IOC' });
  assert.equal(ioc.status, 'cancelled');
  assert.deepEqual(ex.balances('alice'), { base: { available: 3, locked: 0 }, quote: { available: 9880, locked: 0 } });
  const fok = ex.placeOrder({ owner: 'alice', side: 'buy', price: 50, qty: 10, tif: 'FOK' });
  assert.equal(fok.status, 'rejected');
  assert.deepEqual(ex.balances('alice').quote, { available: 9880, locked: 0 });
});

test('self-trade stop unlocks the cancelled taker remainder', () => {
  const ex = createExchange({ now: clock });
  ex.deposit('alice', 'quote', 1000);
  ex.deposit('alice', 'base', 10);
  ex.placeOrder({ owner: 'alice', side: 'sell', price: 10, qty: 5 });
  const r = ex.placeOrder({ owner: 'alice', side: 'buy', price: 10, qty: 5 });
  assert.equal(r.reason, 'self_trade');
  assert.deepEqual(ex.balances('alice'), { base: { available: 5, locked: 5 }, quote: { available: 1000, locked: 0 } });
});

test('conservation: random trading never creates or destroys money or shares, and never goes negative', () => {
  const ex = createExchange({ now: clock });
  const owners = ['a', 'b', 'c', 'd', 'e'];
  for (const o of owners) { ex.deposit(o, 'quote', 5000); ex.deposit(o, 'base', 200); }
  let seed = 2024;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const ids = [];
  for (let i = 0; i < 1500; i++) {
    const owner = owners[Math.floor(rand() * owners.length)];
    const r = ex.placeOrder({ owner, side: rand() < 0.5 ? 'buy' : 'sell', price: 8 + Math.floor(rand() * 5), qty: 1 + Math.floor(rand() * 20), tif: ['GTC', 'GTC', 'IOC', 'FOK'][Math.floor(rand() * 4)] });
    if (r.status === 'resting') ids.push([owner, r.id]);
    if (rand() < 0.2 && ids.length) { const [o, id] = ids[Math.floor(rand() * ids.length)]; ex.cancelOrder(o, id); }
    assert.deepEqual(ex.totals(), { base: 1000, quote: 25_000 }, `step ${i}`);
    for (const o of owners) {
      const b = ex.balances(o);
      for (const v of [b.base.available, b.base.locked, b.quote.available, b.quote.locked]) assert.ok(Number.isInteger(v) && v >= 0, `negative balance for ${o} at step ${i}: ${JSON.stringify(b)}`);
    }
  }
  // cancel everything: all funds become available again
  for (const [o, id] of ids) ex.cancelOrder(o, id);
  for (const o of owners) { const b = ex.balances(o); assert.equal(b.base.locked + b.quote.locked, 0); }
});

// ------------------------------------------------------------------ candles

test('ohlcv groups trades into candles', () => {
  const trades = [
    { seq: 1, time: 1000, price: 100, qty: 5 },
    { seq: 2, time: 1500, price: 105, qty: 2 },
    { seq: 3, time: 1900, price: 98, qty: 1 },
    { seq: 4, time: 2000, price: 99, qty: 4 },
    { seq: 5, time: 5100, price: 120, qty: 3 },
  ];
  assert.deepEqual(ohlcv(trades, 1000), [
    { start: 1000, open: 100, high: 105, low: 98, close: 98, volume: 8, trades: 3 },
    { start: 2000, open: 99, high: 99, low: 99, close: 99, volume: 4, trades: 1 },
    { start: 5000, open: 120, high: 120, low: 120, close: 120, volume: 3, trades: 1 },
  ]);
});

test('ohlcv orders by time then seq, even for shuffled input; empty input; validation', () => {
  const trades = [
    { seq: 3, time: 10, price: 3, qty: 1 },
    { seq: 1, time: 10, price: 1, qty: 1 },
    { seq: 2, time: 10, price: 2, qty: 1 },
    { seq: 0, time: 5, price: 7, qty: 1 },
  ];
  assert.deepEqual(ohlcv(trades, 100), [{ start: 0, open: 7, high: 7, low: 1, close: 3, volume: 4, trades: 4 }]);
  assert.deepEqual(ohlcv([], 60_000), []);
  for (const bad of [0, -1, 1.5, '1000', undefined]) assert.throws(() => ohlcv([], bad), RangeError);
});

test('ohlcv of real book trades', () => {
  let time = 0;
  const book = createOrderBook({ now: () => (time += 400) });
  book.place(limit('s1', 'a', 'sell', 100, 10));
  const trades = [];
  for (const p of [100, 100, 100]) trades.push(...book.place(limit(`b${trades.length}`, 'b', 'buy', p, 2)).trades);
  const candles = ohlcv(trades, 1000);
  assert.equal(candles.reduce((n, c) => n + c.volume, 0), 6);
  assert.deepEqual(candles.map((c) => c.start), [0, 1000]);
});
