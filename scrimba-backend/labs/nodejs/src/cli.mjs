#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {manifest} from './files.mjs';
import {summarizeLog,gzipFile} from './streams.mjs';
import {loadTasks,addTask,completeTask} from './tasks.mjs';
import {diagnostics,childNodeVersion} from './system.mjs';
import {sumInWorker} from './worker-client.mjs';
import {parsePositiveInt} from './domain.mjs';

const help=`Usage: node src/cli.mjs <command> [args] [--json]
  diagnostics                 runtime information
  log-report <file>           count errors from a bounded log
  manifest <directory>        nonrecursive SHA-256 manifest
  gzip <source> <destination> exclusive destination, no overwrite
  task-list <state.json>
  task-add <state.json> <title>
  task-done <state.json> <id>
  worker-sum <n>              CPU worker demonstration
Use trusted disposable paths; task files assume one writer at a time.`;
async function main(){
  const {values,positionals}=parseArgs({options:{json:{type:'boolean'},help:{type:'boolean'}},allowPositionals:true,strict:true});
  if(values.help){console.log(help);return;}
  const [cmd,...args]=positionals;
  const count=n=>{if(args.length!==n)throw Error('Invalid arguments');};
  let result;
  switch(cmd){
    case 'diagnostics': count(0);result={...diagnostics(),childVersion:await childNodeVersion()};break;
    case 'log-report': count(1);result=await summarizeLog(args[0]);break;
    case 'manifest': count(1);result=await manifest(args[0]);break;
    case 'gzip': count(2);await gzipFile(args[0],args[1]);result={written:args[1]};break;
    case 'task-list': count(1);result=(await loadTasks(args[0])).items;break;
    case 'task-add': count(2);result=await addTask(args[0],args[1]);break;
    case 'task-done': count(2);result=await completeTask(args[0],args[1]);break;
    case 'worker-sum': count(1);result={sum:await sumInWorker(parsePositiveInt(args[0],10_000_000))};break;
    default:throw Error('Unknown or missing command; use --help');
  }
  console.log(JSON.stringify(result,null,values.json?0:2));
}
main().catch(err=>{console.error('Error: '+err.message);process.exitCode=1;});
