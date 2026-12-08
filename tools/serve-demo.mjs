
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const publicFiles=new Map([['/demo/',['demo/index.html','text/html; charset=utf-8']],['/demo/demo.mjs',['demo/demo.mjs','text/javascript; charset=utf-8']],['/demo/style.css',['demo/style.css','text/css; charset=utf-8']],['/src/workbench.js',['src/workbench.js','text/javascript; charset=utf-8']],['/src/sample-data.mjs',['src/sample-data.mjs','text/javascript; charset=utf-8']]]);
const port=Number(process.argv[2]||4173);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');
createServer(async(req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  const name=req.url?.split('?')[0];
  if(name==='/'||name==='/demo'){res.writeHead(302,{Location:'/demo/'}).end();return;}
  const entry=publicFiles.get(name);if(!entry){res.writeHead(404).end('Not found');return;}
  try{
    const data=await readFile(new URL('../'+entry[0],import.meta.url));
    res.writeHead(200,{'Content-Type':entry[1],'Content-Length':data.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(500).end('Cannot read public demo asset');}
}).listen(port,'127.0.0.1',()=>console.log('Demo: http://127.0.0.1:'+port+'/demo/'));

