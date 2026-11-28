import {add} from './math.mjs';
import legacy from './legacy.cjs';
import path from 'node:path';
import {Buffer} from 'node:buffer';
import {EventEmitter,once} from 'node:events';
import {createServer,createConnection} from 'node:net';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import {Readable} from 'node:stream';
import {gzip,gunzip} from 'node:zlib';
import {promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {diagnostics,timed,context,childNodeVersion} from '../src/system.mjs';
import {sumInWorker} from '../src/worker-client.mjs';

console.log('Modules:',add(2,3),legacy.multiply(2,3));
const u=new URL('https://example.test/items');u.searchParams.set('q','a & b');
console.log('Path / URL:',path.basename('/tmp/demo.txt'),u.toString());
const bytes=Buffer.from('A🌷');console.log('UTF-8 bytes:',bytes.length);
const bus=new EventEmitter();bus.once('ready',()=>console.log('Event: ready'));bus.emit('ready');bus.emit('ready');
console.log('SHA-256:',createHash('sha256').update(bytes).digest('hex'));
const zipped=await promisify(gzip)(bytes);console.log('Gzip round-trip:',(await promisify(gunzip)(zipped)).equals(bytes));
const lines=createInterface({input:Readable.from(['a\nb\n']),crlfDelay:Infinity});
let lineCount=0;for await(const line of lines)lineCount++;
console.log('Readline count:',lineCount);
const controller=new AbortController();const waiting=delay(1000,null,{signal:controller.signal});controller.abort();
try{await waiting;}catch(err){console.log('Cancellation:',err.name);}
console.log('Runtime:',diagnostics(),'Child:',await childNodeVersion());
console.log('Worker:',await sumInWorker(1000));
console.log('Context:',await timed('demo',async()=>{await Promise.resolve();return context.getStore().requestId;}));
const server=createServer(socket=>socket.end('hello\n'));server.listen(0,'127.0.0.1');await once(server,'listening');
try{
  const client=createConnection({host:'127.0.0.1',port:server.address().port});
  let data='';for await(const chunk of client)data+=chunk.toString();
  console.log('TCP:',data.trim());
}finally{await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
