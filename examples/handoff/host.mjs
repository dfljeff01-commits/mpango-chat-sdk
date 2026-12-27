import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const file=process.argv[2];
if(!file) throw new Error('Usage: node examples/handoff/host.mjs path/to/index.html');
createServer(async(req,res)=>{
  if(req.method!=='GET'||req.url!=='/') return res.writeHead(404).end();
  try {
    const html=await readFile(resolve(file));
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html);
  } catch {res.writeHead(404).end('Create your HTML file first.');}
}).listen(4186,'127.0.0.1',()=>console.log('Blank HTML host: http://127.0.0.1:4186'));
