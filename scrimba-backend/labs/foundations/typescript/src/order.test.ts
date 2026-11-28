import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOrder,pay,describe,parseQuantity} from './order.js';
test('typed state transition',()=>{
  const order=createOrder(1,{id:1,priceCents:150,stock:5},2);
  assert.equal(order.amountCents,300);assert.equal(order.status,'pending');
  const paid=pay(order,'local-payment');assert.equal(describe(paid),'Paid');
  assert.throws(()=>pay(paid,'duplicate'),/Invalid transition/);
});
test('runtime boundary checks',()=>{
  for(const value of [null,'2',0,1.5,101])assert.throws(()=>parseQuantity(value));
  assert.throws(()=>createOrder(1,{id:1,priceCents:150,stock:1},2),/Insufficient/);
});
