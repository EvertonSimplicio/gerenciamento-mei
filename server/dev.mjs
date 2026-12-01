import { createApp } from './index.mjs';
const {server} = createApp();
server.listen(3001,'127.0.0.1',()=>console.log('API local: http://127.0.0.1:3001'));
