import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePositiveInt,parseFilters,validateProduct,invoiceTotal} from '../src/domain.mjs';
test('positive integer lexical/range checks',()=>{
  assert.equal(parsePositiveInt('12'),12);
  for(const x of ['0','-1','1e2','12abc','9007199254740993','',null])assert.throws(()=>parsePositiveInt(x));
});
test('query contract',()=>{
  assert.deepEqual(parseFilters(new URLSearchParams('q=A&limit=2')),{q:'a',limit:2});
  for(const s of ['q=a&q=b','limit=0','limit=101','foo=x'])assert.throws(()=>parseFilters(new URLSearchParams(s)));
});
test('product validation and invoice',()=>{
  assert.deepEqual(validateProduct({name:' Pen ',priceCents:150}),{name:'Pen',priceCents:150});
  for(const x of [null,[],{name:'',priceCents:0},{name:'Pen',priceCents:-1},{name:'Pen',priceCents:1,id:4}])assert.throws(()=>validateProduct(x));
  assert.equal(invoiceTotal([]),0);
  assert.equal(invoiceTotal([{priceCents:150,quantity:2},{priceCents:500,quantity:1}]),800);
  assert.throws(()=>invoiceTotal([{priceCents:1,quantity:0}]));
  assert.throws(()=>invoiceTotal([{priceCents:Number.MAX_SAFE_INTEGER,quantity:2}]));
});
