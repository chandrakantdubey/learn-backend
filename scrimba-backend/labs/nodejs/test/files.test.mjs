import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {readSmallJson,replaceJson,manifest} from '../src/files.mjs';
import {summarizeLog,gzipFile} from '../src/streams.mjs';
import {loadTasks,addTask,completeTask} from '../src/tasks.mjs';
async function lab(t){
  const dir=await mkdtemp(join(tmpdir(),'course-test-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;
}
test('bounded JSON and atomic replacement',async t=>{
  const dir=await lab(t),file=join(dir,'data.json');
  await replaceJson(file,{n:1});assert.deepEqual(await readSmallJson(file),{n:1});
  await replaceJson(file,{n:2});assert.deepEqual(await readSmallJson(file),{n:2});
  await assert.rejects(readSmallJson(file,1),/limit/);
  await writeFile(file,'{');await assert.rejects(readSmallJson(file),SyntaxError);
});
test('manifest stable order and log statistics',async t=>{
  const dir=await lab(t),file=join(dir,'b.log');
  await writeFile(file,'INFO boot\r\nERROR timeout\nERROR db\nERROR timeout\ninvalid\n');
  await writeFile(join(dir,'a.txt'),'a');
  const files=await manifest(dir);assert.deepEqual(files.map(x=>x.name),['a.txt','b.log']);
  assert.equal(files[0].sha256.length,64);
  assert.deepEqual(await summarizeLog(file),{total:5,errors:3,invalid:1,reasons:[{reason:'timeout',count:2},{reason:'db',count:1}]});
  await assert.rejects(summarizeLog(file,{maxBytes:1}),/limit/);
  const long=join(dir,'long.log');await writeFile(long,'ERROR '+'x'.repeat(10000)+'\nERROR db');
  assert.deepEqual(await summarizeLog(long,{maxLine:64}),{total:2,errors:1,invalid:1,reasons:[{reason:'db',count:1}]});
  await assert.rejects(summarizeLog(join(dir,'missing')),e=>e.code==='ENOENT');
});
test('gzip round trip and no overwrite',async t=>{
  const dir=await lab(t),src=join(dir,'a.txt'),dest=join(dir,'a.gz');
  await writeFile(src,'hello');await gzipFile(src,dest);
  assert.equal(gunzipSync(await readFile(dest)).toString(),'hello');
  await assert.rejects(gzipFile(src,dest),e=>e.code==='EEXIST');
  assert.equal(gunzipSync(await readFile(dest)).toString(),'hello');
});
test('task store lifecycle and corrupt data',async t=>{
  const dir=await lab(t),file=join(dir,'state.json');
  assert.deepEqual(await loadTasks(file),{version:1,items:[]});
  const item=await addTask(file,' Learn streams ');assert.equal(item.title,'Learn streams');
  assert.equal((await completeTask(file,item.id)).done,true);
  assert.equal((await loadTasks(file)).items[0].done,true);
  await assert.rejects(completeTask(file,'missing'),/not found/);
  await writeFile(file,'{}');await assert.rejects(loadTasks(file),/Invalid task store/);
});
