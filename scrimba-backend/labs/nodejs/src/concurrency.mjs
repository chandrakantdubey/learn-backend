import {setTimeout as delay} from 'node:timers/promises';

export async function mapLimit(items,limit,task,{signal}={}) {
  if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Invalid concurrency');
  const out=new Array(items.length);
  let cursor=0;
  async function worker(){
    while(cursor<items.length){
      if(signal?.aborted)return;
      const i=cursor++;
      try{out[i]={ok:true,value:await task(items[i],i,signal)};}
      catch(e){out[i]={ok:false,error:e instanceof Error?e.message:String(e)};}
    }
  }
  await Promise.all(Array.from({length:Math.min(limit,items.length)},worker));
  for(let i=0;i<out.length;i++)if(out[i]===undefined)out[i]={ok:false,error:'Cancelled before start'};
  return out;
}
export async function retry(task,{attempts=3,baseDelay=25,signal,retryable=()=>false,sleep=delay}={}) {
  if(!Number.isSafeInteger(attempts)||attempts<1||attempts>10||
      !Number.isFinite(baseDelay)||baseDelay<0||baseDelay>10000)throw Error('Invalid retry config');
  for(let i=0;i<attempts;i++){
    signal?.throwIfAborted();
    try{return await task(i,signal);}
    catch(e){
      signal?.throwIfAborted();
      if(i===attempts-1||!retryable(e))throw e;
      await sleep(Math.min(1000,baseDelay*2**i),undefined,{signal});
    }
  }
}
export async function poll(task,{intervalMs=100,signal,iterations=3,sleep=delay}={}) {
  if(!Number.isSafeInteger(iterations)||iterations<0||iterations>10000||
     !Number.isFinite(intervalMs)||intervalMs<0)throw Error('Invalid polling config');
  for(let i=0;i<iterations;i++){
    signal?.throwIfAborted();
    await task(i,signal);
    if(i+1<iterations)await sleep(intervalMs,undefined,{signal});
  }
}
