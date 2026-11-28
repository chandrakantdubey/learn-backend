import {randomUUID} from 'node:crypto';
import {readSmallJson,replaceJson} from './files.mjs';
const MAX_TASKS=1000;
function validateState(state){
  if(!state||state.version!==1||!Array.isArray(state.items)||state.items.length>MAX_TASKS||
    state.items.some(x=>!x||typeof x.id!=='string'||!x.id||typeof x.title!=='string'||
      !x.title.trim()||Buffer.byteLength(x.title)>200||typeof x.done!=='boolean')||
    new Set(state.items.map(x=>x.id)).size!==state.items.length)
    throw Error('Invalid task store');
  return state;
}
export async function loadTasks(path){
  try{return validateState(await readSmallJson(path));}
  catch(e){if(e.code==='ENOENT')return {version:1,items:[]};throw e;}
}
export async function addTask(path,title){
  if(typeof title!=='string'||!title.trim()||Buffer.byteLength(title)>200)throw Error('Invalid task title');
  const state=await loadTasks(path);
  if(state.items.length>=MAX_TASKS)throw Error('Task store full');
  const item={id:randomUUID(),title:title.trim(),done:false};
  state.items.push(item);
  await replaceJson(path,state);
  return item;
}
export async function completeTask(path,id){
  const state=await loadTasks(path);
  const item=state.items.find(x=>x.id===id);
  if(!item)throw Error('Task not found');
  item.done=true;
  await replaceJson(path,state);
  return item;
}
