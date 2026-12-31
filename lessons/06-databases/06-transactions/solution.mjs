const depths = new WeakMap();

const fail = (code, message) => Object.assign(new Error(message), { code });

export function withTransaction(db, fn) {
  const depth = depths.get(db) ?? 0;
  const savepoint = `sp_${depth}`;
  if (depth === 0) db.exec('BEGIN IMMEDIATE');
  else db.exec(`SAVEPOINT ${savepoint}`);
  depths.set(db, depth + 1);
  try {
    const result = fn();
    if (result && typeof result.then === 'function') {
      result.catch(() => {});
      throw new TypeError('withTransaction callback must be synchronous');
    }
    if (depth === 0) db.exec('COMMIT');
    else db.exec(`RELEASE ${savepoint}`);
    return result;
  } catch (err) {
    if (depth === 0) db.exec('ROLLBACK');
    else db.exec(`ROLLBACK TO ${savepoint}; RELEASE ${savepoint}`);
    throw err;
  } finally {
    depths.set(db, depth);
  }
}

export function transfer(db, fromId, toId, cents) {
  if (!Number.isInteger(cents) || cents <= 0 || fromId === toId) throw fail('INVALID_AMOUNT', 'amount must be a positive integer and accounts must differ');
  withTransaction(db, () => {
    const debit = db.prepare('UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ? AND balance_cents >= ?').run(cents, fromId, cents);
    if (debit.changes === 0) {
      const exists = db.prepare('SELECT 1 FROM accounts WHERE id = ?').get(fromId);
      throw exists ? fail('INSUFFICIENT_FUNDS', 'insufficient funds') : fail('ACCOUNT_NOT_FOUND', `account ${fromId} not found`);
    }
    const credit = db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?').run(cents, toId);
    if (credit.changes === 0) throw fail('ACCOUNT_NOT_FOUND', `account ${toId} not found`);
  });
}

export function placeOrder(db, customerId, items) {
  if (!items.length) throw fail('EMPTY_ORDER', 'order has no items');
  return withTransaction(db, () => {
    const { lastInsertRowid } = db.prepare("INSERT INTO orders (customer_id, status, created_at) VALUES (?, 'paid', '2024-07-01')").run(customerId);
    const orderId = Number(lastInsertRowid);
    let totalCents = 0;
    for (const { productId, qty } of items) {
      const product = db.prepare('SELECT price_cents FROM products WHERE id = ?').get(productId);
      if (!product) throw fail('UNKNOWN_PRODUCT', `product ${productId} not found`);
      const taken = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').run(qty, productId, qty);
      if (taken.changes === 0) throw fail('OUT_OF_STOCK', `product ${productId} has insufficient stock`);
      db.prepare('INSERT INTO order_items (order_id, product_id, qty, unit_price_cents) VALUES (?, ?, ?, ?)').run(orderId, productId, qty, product.price_cents);
      totalCents += qty * product.price_cents;
    }
    return { orderId, totalCents };
  });
}
