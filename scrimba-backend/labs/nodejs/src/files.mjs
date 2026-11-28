import {readdir,readFile,writeFile,rename,rm,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {join,dirname,basename,extname} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';

export async function readSmallJson(path,maxBytes=1_048_576) {
  // A bounded stream, rather than relying on a stat that can race with writes.
  let size=0;
  const chunks=[];
  for await(const chunk of createReadStream(path)){
    size+=chunk.length;
    if(size>maxBytes)throw Error('File exceeds size limit');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function replaceJson(path,value) {
  // Single-writer lab: rename in same directory gives atomic visibility on supported filesystems,
  // not a multi-writer transaction or guarantee of crash durability.
  const temp=join(dirname(path),'.'+basename(path)+'.'+randomUUID()+'.tmp');
  try{
    await writeFile(temp,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
    await rename(temp,path);
  }finally{await rm(temp,{force:true});}
}
export async function fileDigest(path) {
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(path))hash.update(chunk);
  return hash.digest('hex');
}
export async function manifest(dir) {
  // Nonrecursive; excludes symlinks. Trusted, isolated input directory only.
  const entries=await readdir(dir,{withFileTypes:true});
  const result=[];
  for(const entry of entries.filter(e=>e.isFile()).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
    const path=join(dir,entry.name);
    const info=await stat(path);
    result.push({name:entry.name,bytes:info.size,extension:extname(entry.name),sha256:await fileDigest(path)});
  }
  return result;
}
