import {createReadStream,createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {createGzip} from 'node:zlib';
import {StringDecoder} from 'node:string_decoder';
import {rm} from 'node:fs/promises';

export async function summarizeLog(path,{maxBytes=8*1024*1024,maxReasons=1000,maxLine=4096}={}) {
  if(![maxBytes,maxReasons,maxLine].every(x=>Number.isSafeInteger(x)&&x>0))throw Error('Invalid limits');
  const decoder=new StringDecoder('utf8'),counts=new Map();
  let bytes=0,total=0,errors=0,invalid=0,carry='',discard=false;
  function consume(line){
    total++;
    if(line.endsWith('\r'))line=line.slice(0,-1);
    if(discard||line.length>maxLine||!/^(INFO|WARN|ERROR) .+/.test(line)){invalid++;return;}
    if(!line.startsWith('ERROR '))return;
    const reason=line.slice(6);
    if(!counts.has(reason)&&counts.size>=maxReasons)throw Error('Too many unique reasons');
    counts.set(reason,(counts.get(reason)??0)+1);errors++;
  }
  function ingest(text){
    // Keep at most maxLine+1 chars of an unfinished line; discard the rest until newline.
    let from=0;
    for(let i=0;i<=text.length;i++){
      if(i<text.length&&text[i]!=='\n')continue;
      const part=text.slice(from,i);
      if(!discard){
        if(carry.length+part.length>maxLine+1){carry='';discard=true;}
        else carry+=part;
      }
      if(i<text.length){consume(carry);carry='';discard=false;}
      from=i+1;
    }
  }
  for await(const chunk of createReadStream(path)){
    bytes+=chunk.length;
    if(bytes>maxBytes)throw Error('Log exceeds byte limit');
    ingest(decoder.write(chunk));
  }
  ingest(decoder.end());
  if(carry.length||discard)consume(carry);
  return {total,errors,invalid,reasons:[...counts].map(([reason,count])=>({reason,count})).sort((a,b)=>b.count-a.count||(a.reason<b.reason?-1:a.reason>b.reason?1:0))};
}
export async function gzipFile(source,destination) {
  // Exclusive destination creation. Never delete an existing file on EEXIST.
  const out=createWriteStream(destination,{flags:'wx'});
  let created=false;
  out.once('open',()=>{created=true;});
  try {await pipeline(createReadStream(source),createGzip(),out);}
  catch(e){if(created)await rm(destination,{force:true});throw e;}
}
