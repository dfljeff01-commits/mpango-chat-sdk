import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const assets = new Map([['/','index.html'],['/harbor','index.html'],['/host.css','host.css'],['/request-received.html','request-received.html'],['/contact.html','contact.html']]);
createServer(async (req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1:4183').pathname;
  const name=assets.get(path);
  if (req.method!=='GET'||!name) return res.writeHead(404).end();
  try {
    const file=await readFile(new URL('../plain-html/'+name,import.meta.url),'utf8');
    const app=path==='/harbor'?'local_harbor':'local_html';
    const html=file.replace('http://127.0.0.1:4174/v1/widget.js" data-app-id="public_demo','http://127.0.0.1:4184/v1/widget.js" data-app-id="'+app);
    res.writeHead(200,{'Content-Type':name.endsWith('.css')?'text/css':'text/html; charset=utf-8'}).end(html);
  } catch {res.writeHead(500).end();}
}).listen(4183,'127.0.0.1',()=>console.log('HTML host: http://127.0.0.1:4183'));
