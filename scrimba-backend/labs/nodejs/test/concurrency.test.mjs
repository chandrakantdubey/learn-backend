import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {mapLimit,retry,poll} from '../src/concurrency.mjs';
import {sumInWorker} from '../src/worker-client.mjs';
import {timed,context,childNodeVersion} from '../src/system.mjs';
test('bounded concurrency, ordering and failure isolation',async()=>{
  let active=0,peak=0;
  const result=await mapLimit([3,2,1,0],2,async x=>{
    peak=Math.max(peak,++active);
    try{await delay(x*3);if(x===1)throw Error('bad job');return x*2;}finally{active--;}
  });
  assert.equal(peak,2);
  assert.deepEqual(result,[{ok:true,value:6},{ok:true,value:4},{ok:false,error:'bad job'},{ok:true,value:0}]);
  assert.deepEqual(await mapLimit([],2,async()=>1),[]);
  await assert.rejects(mapLimit([],0,async()=>1));
  const c=new AbortController();c.abort();
  assert.deepEqual(await mapLimit([1],1,async()=>1,{signal:c.signal}),[{ok:false,error:'Cancelled before start'}]);
});
test('retry with injected delay and nonretryable failure',async()=>{
  const waits=[];let count=0;
  const result=await retry(async()=>{if(++count<3)throw Error('temporary');return 7;},
    {retryable:()=>true,sleep:async ms=>{waits.push(ms);}});
  assert.equal(result,7);assert.deepEqual(waits,[25,50]);
  let calls=0;await assert.rejects(retry(async()=>{calls++;throw Error('invalid');}),/invalid/);assert.equal(calls,1);
});
test('poll is sequential and bounded',async()=>{
  let active=0;const seen=[];
  await poll(async i=>{assert.equal(active++,0);await Promise.resolve();seen.push(i);active--;},
    {iterations:3,sleep:async()=>{}});
  assert.deepEqual(seen,[0,1,2]);
});
test('worker CPU calculation and bounds',async()=>{
  assert.equal(await sumInWorker(1000),500500);
  await assert.rejects(sumInWorker(-1),/Invalid job/);
});
test('async context isolation and subprocess',async()=>{
  const results=await Promise.all(['a','b'].map(id=>timed(id,async()=>{await delay(2);return context.getStore().requestId;})));
  assert.deepEqual(results.map(x=>[x.requestId,x.value]),[['a','a'],['b','b']]);
  assert.equal(await childNodeVersion(),process.version);
});
