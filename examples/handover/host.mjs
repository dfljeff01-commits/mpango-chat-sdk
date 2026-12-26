import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const origin='http://127.0.0.1:4198';
const file=process.argv[2];
if(!file)throw Error('Pass the blank host HTML file (outside the clean template).');
const old='<h1>Existing support</h1><p>Independent local contact remains available.</p><a href="/">Home</a>';
createServer(async(req,res)=>{
  const reply=(code,html)=>res.writeHead(code,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html);
  if(req.headers.host!=='127.0.0.1:4198')return reply(403,'Invalid host.');
  if(req.method==='GET'&&req.url==='/existing')return reply(200,old);
  if(req.method==='POST'&&req.url==='/saved'){
    req.resume();
    return reply(200,'<h1>Host form saved.</h1><a href="/">Home</a>');
  }
  if(req.method!=='GET'||req.url!=='/')return reply(404,'Not found.');
  try{return reply(200,await readFile(resolve(file)));}
  catch{return reply(404,'Create the blank host HTML first; the existing support page remains available.');}
}).listen(4198,'127.0.0.1',()=>console.log('Blank HTML: '+origin));
