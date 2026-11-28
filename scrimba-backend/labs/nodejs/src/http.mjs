import {createServer} from 'node:http';
import {EventEmitter} from 'node:events';
import {parsePositiveInt,parseFilters,validateProduct,InputError} from './domain.mjs';
class HttpError extends Error {constructor(status,message){super(message);this.status=status;}}
function json(res,status,value,headers={}){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff',...headers});
  res.end(JSON.stringify(value));
}
async function readJson(req){
  const type=(req.headers['content-type']??'').split(';')[0].trim().toLowerCase();
  if(type!=='application/json')throw new HttpError(415,'Expected JSON');
  let size=0;const chunks=[];
  for await(const chunk of req.iterator({destroyOnReturn:false})){
    size+=chunk.length;
    if(size>16*1024)throw new HttpError(413,'Body too large');
    chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
  catch{throw new HttpError(400,'Malformed JSON');}
}
export function makeServer({seed=[{id:1,name:'Pen',priceCents:150},{id:2,name:'Notebook',priceCents:500}]}={}){
  const products=seed.map(x=>({...x}));let nextId=Math.max(0,...products.map(x=>x.id))+1;
  const clients=new Set(),bus=new EventEmitter();
  function send(res,event,data){
    if(!res.destroyed&&!res.write('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n'))res.destroy();
  }
  bus.on('created',product=>{for(const client of clients)send(client,'product',product);});
  async function route(req,res){
    const url=new URL(req.url,'http://localhost');
    const path=url.pathname;
    if(path==='/health'&&req.method==='GET')return json(res,200,{ok:true});
    if(path==='/products'&&req.method==='GET'){
      const {q,limit}=parseFilters(url.searchParams);
      return json(res,200,{items:products.filter(p=>p.name.toLowerCase().includes(q)).slice(0,limit)});
    }
    if(path==='/products'&&req.method==='POST'){
      const input=validateProduct(await readJson(req));
      if(products.length>=1000)throw new HttpError(503,'Lab capacity reached');
      const product={id:nextId++,...input};products.push(product);
      json(res,201,product,{Location:'/products/'+product.id});
      bus.emit('created',product);return;
    }
    const match=/^\/products\/([^/]+)$/.exec(path);
    if(match&&req.method==='GET'){
      const id=parsePositiveInt(match[1]);
      const product=products.find(p=>p.id===id);
      return product?json(res,200,product):json(res,404,{error:'Not found'});
    }
    if(path==='/events'&&req.method==='GET'){
      if(clients.size>=20)throw new HttpError(503,'Too many event clients');
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform'});
      res.write(': connected\n\n');clients.add(res);
      const timer=setInterval(()=>{if(!res.write(': heartbeat\n\n'))res.destroy();},15000);
      res.once('close',()=>{clearInterval(timer);clients.delete(res);});
      return;
    }
    if(path==='/products'||path==='/health'||path==='/events'||match)
      return json(res,405,{error:'Method not allowed'},{Allow:path==='/products'?'GET, POST':'GET'});
    return json(res,404,{error:'Not found'});
  }
  const server=createServer({requestTimeout:15000,headersTimeout:10000},(req,res)=>{
    route(req,res).catch(err=>{
      if(res.headersSent){res.destroy();return;}
      const status=err instanceof HttpError?err.status:err instanceof InputError?400:500;
      if(status===500)console.error('Unexpected request error:',err.message);
      json(res,status,{error:status===500?'Internal error':err.message},{Connection:'close'});
    });
  });
  function closeStreams(){for(const client of clients)client.end();}
  return {server,closeStreams};
}
