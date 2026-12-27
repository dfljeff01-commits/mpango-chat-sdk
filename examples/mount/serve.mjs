import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {embed} from '../../server/inbox/apps.mjs';

const localAssets=new Map([
  ['/react.js','../react/node_modules/react/umd/react.development.js'],
  ['/react-dom.js','../react/node_modules/react-dom/umd/react-dom.development.js'],
  ['/react-bridge.mjs','../react/react-bridge.mjs'],
  ['/react-hook.mjs','../../packages/react/index.mjs'],
  ['/trade.mjs','trade.mjs']
]);
for(const [port,id,react] of [[4191,'bracken_counter',false],[4192,'bracken_trade',true],[4193,'tilia_catalog',false]]){
  const link=embed(id);
  createServer(async(req,res)=>{
    try{
      if(req.method!=='GET')return res.writeHead(405).end();
      const path=new URL(req.url,'http://127.0.0.1:'+port).pathname;
      res.setHeader('Cache-Control','no-store');
      if(path==='/contact')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<h1>Existing wholesale contact</h1><p>Fictional contact counter remains available.</p>');
      if(path==='/'||path==='/without-chat'){
        let html=await readFile(new URL(react?'trade.html':'counter.html',import.meta.url),'utf8');
        if(path==='/')html=react?html.replace('<div id="root">','<meta name="support-embed" content="'+link.react.replaceAll('&','&amp;')+'"><div id="root">'):
          html.replace('<!-- Insert the public snippet here. -->',link.html);
        return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);
      }
      if(react&&localAssets.has(path))return res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(new URL(localAssets.get(path),import.meta.url)));
      res.writeHead(404).end();
    }catch{res.writeHead(503).end('Demo unavailable');}
  }).listen(port,'127.0.0.1');
}
