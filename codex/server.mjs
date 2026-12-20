import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

const assets=new Map([
  ['/',['index.html','text/html']],
  ['/index.html',['index.html','text/html']],
  ['/raum-chess.html',['raum-chess.html','text/html']],
  ['/rules.html',['rules.html','text/html']],
  ['/styles.css',['styles.css','text/css']],
  ...['app','scene','pieces','effects','engine','bot','bot-worker'].map(name=>[
    '/'+name+'.mjs',[name+'.mjs','text/javascript']
  ])
]);
const port=Number(process.env.PORT??4173);
const bindAddress=process.env.RAUM_BIND||'127.0.0.1';
const server=createServer(async (req,res) => {
  if (req.method!=='GET'&&req.method!=='HEAD') {
    res.writeHead(405,{Allow:'GET, HEAD'}).end();
    return;
  }
  const path=req.url.split('?')[0];
  if (path==='/favicon.ico') {
    res.writeHead(204).end();
    return;
  }
  const asset=assets.get(path);
  if (!asset) {
    res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'}).end('Page not found');
    return;
  }
  try {
    const [file,type]=asset;
    const data=await readFile(new URL('./'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Content-Length':data.length,'X-Content-Type-Options':'nosniff'});
    res.end(req.method==='GET'?data:undefined);
  } catch (error) {
    console.error(error.message);
    res.writeHead(500).end('Unable to read asset');
  }
});
server.on('error',error=>{
  console.error('Unable to start the local server:',error.message);
  if (error.code==='EPERM'||error.code==='EACCES') {
    console.error('Open raum-chess.html directly in your browser to play without a server.');
  } else if (error.code==='EADDRINUSE') {
    console.error('Choose a free port, for example: PORT=4174 npm start');
  }
  process.exitCode=1;
});
server.listen(port,bindAddress,()=>{
  const {address,port}=server.address();
  const urlHost=address.includes(':')?'['+address+']':address;
  console.log('Raum Chess is running at http://'+urlHost+':'+port);
});
