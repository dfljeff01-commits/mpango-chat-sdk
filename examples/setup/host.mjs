import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const assets=new Map([
 ['/react.js','../react/node_modules/react/umd/react.development.js'],
 ['/react-dom.js','../react/node_modules/react-dom/umd/react-dom.development.js'],
 ['/react-bridge.mjs','../react/react-bridge.mjs'],
 ['/hook.mjs','../../packages/react/index.mjs']
]);
for(const [port,type,index] of [[4201,'HTML',2],[4202,'React',3],[4203,'HTML',4]]){
  const file=process.argv[index];
  if(!file)continue;
  createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    const reply=(code,html,mime='text/html')=>res.writeHead(code,{'Content-Type':mime+'; charset=utf-8'}).end(html);
    try{
      if(req.method==='GET'&&assets.has(req.url))return reply(200,await readFile(new URL(assets.get(req.url),import.meta.url)),'text/javascript');
      if(req.method==='POST'&&req.url==='/saved'){req.resume();return reply(200,'<h1>Sample saved</h1><a href="/">Back</a>');}
      if(req.method!=='GET'||req.url!=='/')return reply(404,'Page not found');
      const paste=await readFile(resolve(file),'utf8');
      const shell='<h1>Independent '+type+' shop</h1><form method="post" action="/saved"><label>Sample <input required name="sample"></label><button>Save sample</button></form>';
      const app=type==='HTML'?paste:`<div id="root"></div><script src="/react.js"></script><script src="/react-dom.js"></script>
      <script type="importmap">{"imports":{"react":"/react-bridge.mjs"}}</script><script type="module">
       import {useMpangoChat} from '/hook.mjs';
       function Help(){${paste}return null;}
       ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Help));
      </script>`;
      reply(200,'<!doctype html><meta charset="utf-8">'+shell+app);
    }catch{return reply(503,'Host not ready; prepare its sample file.');}
  }).listen(port,'127.0.0.1');
}
