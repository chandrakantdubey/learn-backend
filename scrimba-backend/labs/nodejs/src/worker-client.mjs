import {Worker} from 'node:worker_threads';

export function sumInWorker(n,{timeoutMs=3000}={}){
  if(!Number.isSafeInteger(n)||n<0||n>10_000_000)return Promise.reject(Error('Invalid job'));
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0)return Promise.reject(Error('Invalid timeout'));
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./worker.mjs',import.meta.url),{workerData:n});
    let settled=false;
    const timer=setTimeout(()=>finish(Error('Worker timeout')),timeoutMs);
    function finish(err,value){
      if(settled)return;
      settled=true;clearTimeout(timer);
      // Keep the error listener installed until termination; avoid unhandled errors.
      worker.terminate().then(()=>err?reject(err):resolve(value),reject);
    }
    worker.once('message',value=>finish(null,value));
    worker.on('error',err=>finish(err));
    worker.once('exit',code=>{if(!settled)finish(Error('Worker exited without result: '+code));});
  });
}
