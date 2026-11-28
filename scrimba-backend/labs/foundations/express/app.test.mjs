import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {makeApp} from './app.mjs';
test('Express route lifecycle',async t=>{
  const server=makeApp().listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const base='http://127.0.0.1:'+server.address().port;
  assert.equal((await fetch(base+'/health')).status,200);
  const created=await fetch(base+'/items',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"name":"Mug"}'});
  assert.equal(created.status,201);assert.equal(created.headers.get('location'),'/items/2');
  assert.equal((await fetch(base+'/items/2')).status,200);
  assert.equal((await fetch(base+'/items/999')).status,404);
  assert.equal((await fetch(base+'/items/abc')).status,400);
  assert.equal((await fetch(base+'/items',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'})).status,400);
});
