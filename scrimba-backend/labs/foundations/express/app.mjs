import express from 'express';
export function makeApp(){
  const app=express();app.disable('x-powered-by');app.use(express.json({limit:'16kb'}));
  const items=[{id:1,name:'Pen'}];let next=2;
  app.get('/health',(_,res)=>res.json({ok:true}));
  app.get('/items',(_,res)=>res.json({items}));
  app.post('/items',(req,res)=>{
    if(!req.is('application/json'))return res.status(415).json({error:'Expected JSON'});
    const data=req.body;
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>k!=='name')||
      typeof data.name!=='string'||!data.name.trim()||Buffer.byteLength(data.name)>100)
      return res.status(400).json({error:'Invalid item'});
    if(items.length>=1000)return res.status(503).json({error:'Lab full'});
    const item={id:next++,name:data.name.trim()};items.push(item);
    res.status(201).location('/items/'+item.id).json(item);
  });
  app.get('/items/:id',(req,res)=>{
    if(!/^\d+$/.test(req.params.id)||!Number.isSafeInteger(Number(req.params.id))||Number(req.params.id)<1)
      return res.status(400).json({error:'Invalid ID'});
    const item=items.find(x=>x.id===Number(req.params.id));
    return item?res.json(item):res.status(404).json({error:'Not found'});
  });
  app.use((_,res)=>res.status(404).json({error:'Not found'}));
  app.use((err,req,res,next)=>{
    if(res.headersSent)return next(err);
    const status=Number.isInteger(err.status)&&err.status>=400&&err.status<500?err.status:500;
    if(status===500)console.error('Unexpected error:',err.message);
    res.status(status).json({error:status===500?'Internal error':'Invalid request'});
  });
  return app;
}
