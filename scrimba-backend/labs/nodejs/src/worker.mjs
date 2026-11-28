import {parentPort,workerData} from 'node:worker_threads';
if(!parentPort)throw Error('Run via Worker');
let total=0;
for(let i=0;i<=workerData;i++)total+=i;
parentPort.postMessage(total);
