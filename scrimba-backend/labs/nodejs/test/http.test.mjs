import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {makeServer} from '../src/http.mjs';
async function lab(t){
  const {server,closeStreams}=makeServer();server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(async()=>{closeStreams();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
  return 'http://127.0.0.1:'+server.address().port;
}
test('HTTP routes and query validation',async t=>{
  const base=await lab(t);
  assert.equal((await fetch(base+'/health')).status,200);
  assert.deepEqual((await (await fetch(base+'/products?q=pen')).json()).items,[{id:1,name:'Pen',priceCents:150}]);
  for(const [path,status] of [['/products/999',404],['/products/abc',400],['/products?limit=0',400],['/products?q=a&q=b',400],['/missing',404]])
    assert.equal((await fetch(base+path)).status,status);
  const r=await fetch(base+'/products/1',{method:'DELETE'});assert.equal(r.status,405);assert.equal(r.headers.get('allow'),'GET');
});
test('creation, validation and body limits',async t=>{
  const base=await lab(t);
  const post=(body,type='application/json')=>fetch(base+'/products',{method:'POST',headers:{'Content-Type':type},body});
  const r=await post(JSON.stringify({name:'Mug',priceCents:1200}));
  assert.equal(r.status,201);assert.equal(r.headers.get('location'),'/products/3');
  assert.equal((await fetch(base+'/products/3')).status,200);
  assert.equal((await post('{')).status,400);
  assert.equal((await post('{}','text/plain')).status,415);
  assert.equal((await post(JSON.stringify({name:'x'.repeat(17000),priceCents:1}))).status,413);
  assert.equal((await post(JSON.stringify({name:'Pen',priceCents:1,id:10}))).status,400);
});
test('SSE delivers event after accepted creation',{timeout:5000},async t=>{
  const base=await lab(t),controller=new AbortController();
  const deadline=setTimeout(()=>controller.abort(),4000);
  t.after(()=>clearTimeout(deadline));
  t.after(()=>controller.abort());
  const stream=await fetch(base+'/events',{signal:controller.signal});
  assert.match(stream.headers.get('content-type'),/text\/event-stream/);
  const reader=stream.body.getReader();const decoder=new TextDecoder();
  try{
    let first='';while(!first.includes('\n\n')){const part=await reader.read();if(part.done)break;first+=decoder.decode(part.value,{stream:true});}
    assert.match(first,/connected/);
    const post=await fetch(base+'/products',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"name":"Mug","priceCents":1200}'});
    assert.equal(post.status,201);
    let text='';
    while(!text.includes('\n\n')){
      const part=await reader.read();if(part.done)break;text+=decoder.decode(part.value,{stream:true});
    }
    assert.match(text,/event: product/);assert.match(text,/"name":"Mug"/);
  }finally{await reader.cancel();}
});
