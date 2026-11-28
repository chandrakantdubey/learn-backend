import {makeApp} from './app.mjs';
const server=makeApp().listen(3000,'127.0.0.1',()=>console.log('Local Express lab :3000'));
process.once('SIGTERM',()=>server.close());
