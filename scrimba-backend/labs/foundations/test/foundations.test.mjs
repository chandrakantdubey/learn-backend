import {test} from 'node:test';
import assert from 'node:assert/strict';
import {aggregate,fetchJson} from '../04-async-pipeline.mjs';
import {canEdit,TokenBucket} from '../10-security.mjs';
import {lowerBound,prefixSums,rangeSum,nextGreater,connected} from '../12-algorithms.mjs';
test('required and optional dependencies',async()=>{
  assert.deepEqual(await aggregate(()=>({id:1}),()=>Promise.reject(Error('offline'))),
    {product:{id:1},recommendations:[],warning:'Recommendations unavailable'});
  await assert.rejects(aggregate(()=>Promise.reject(Error('required')),()=>[]),/required/);
});
test('JSON client distinguishes HTTP and parsing',async()=>{
  const ok=()=>new Response('{"id":1}',{headers:{'Content-Type':'application/json'}});
  assert.deepEqual(await fetchJson('http://localhost',{fetchImpl:ok}),{id:1});
  await assert.rejects(fetchJson('http://localhost',{fetchImpl:()=>new Response('',{status:503})}),/HTTP 503/);
  await assert.rejects(fetchJson('http://localhost',{fetchImpl:()=>new Response('plain')}),/content type/);
});
test('object ownership and tenant scope',()=>{
  const note={ownerId:'a',tenantId:'t1'};
  assert.equal(canEdit({id:'a',tenantId:'t1'},note),true);
  assert.equal(canEdit({id:'b',tenantId:'t1'},note),false);
  assert.equal(canEdit({id:'a',tenantId:'t2'},note),false);
  assert.equal(canEdit(null,note),false);
});
test('token bucket deterministic refill',()=>{
  const bucket=new TokenBucket(2,1);
  assert.equal(bucket.take(0).allowed,true);assert.equal(bucket.take(0).allowed,true);
  assert.deepEqual(bucket.take(0),{allowed:false,retryMs:1000});
  assert.equal(bucket.take(999).allowed,false);assert.equal(bucket.take(1000).allowed,true);
});
test('lower bound and prefix range',()=>{
  assert.equal(lowerBound([],4),0);assert.equal(lowerBound([1,2,2,5],2),1);
  assert.equal(lowerBound([1,2,2,5],6),4);
  assert.equal(rangeSum(prefixSums([2,-1,4]),1,3),3);
  assert.throws(()=>rangeSum([0],0,1));
});
test('next greater agrees with brute force on every small array',()=>{
  function* arrays(n){if(!n){yield [];return;}for(const rest of arrays(n-1))for(const x of [-1,0,1])yield [...rest,x];}
  for(let n=0;n<=5;n++)for(const a of arrays(n)){
    const expected=a.map((x,i)=>a.slice(i+1).find(y=>y>x)??null);
    assert.deepEqual(nextGreater(a),expected);
  }
});
test('BFS handles cycles and disconnected graph',()=>{
  const g=new Map([['a',['b']],['b',['a']],['c',[]]]);
  assert.equal(connected(g,'a','b'),true);assert.equal(connected(g,'a','c'),false);
  assert.equal(connected(g,'unknown','a'),false);
});
