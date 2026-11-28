import {makeServer} from './http.mjs';
import {parsePositiveInt} from './domain.mjs';
const port=parsePositiveInt(process.env.PORT??'3000',65535);
const host=process.env.HOST??'127.0.0.1';
if(!['127.0.0.1','0.0.0.0'].includes(host))throw Error('Invalid HOST');
const {server,closeStreams}=makeServer();
server.listen(port,host,()=>console.log('Lab listening on '+host+':'+port));
let stopping=false;
function stop(){
  if(stopping)return;stopping=true;
  closeStreams();
  const timer=setTimeout(()=>{server.closeAllConnections();process.exitCode=1;},5000);
  timer.unref();
  server.close(err=>{clearTimeout(timer);if(err)process.exitCode=1;});
}
process.once('SIGINT',stop);process.once('SIGTERM',stop);
