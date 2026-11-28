import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {performance} from 'node:perf_hooks';
import {AsyncLocalStorage} from 'node:async_hooks';
export const context=new AsyncLocalStorage();
export function diagnostics(){
  return {node:process.version,platform:os.platform(),arch:os.arch(),
    parallelism:os.availableParallelism(),uptimeSeconds:Math.floor(process.uptime())};
}
export async function childNodeVersion(){
  const {stdout}=await promisify(execFile)(process.execPath,['--version'],{timeout:2000,maxBuffer:4096});
  return stdout.trim();
}
export async function timed(requestId,task){
  return context.run({requestId},async()=>{
    const start=performance.now();
    const value=await task();
    return {requestId:context.getStore().requestId,value,elapsedMs:performance.now()-start};
  });
}
