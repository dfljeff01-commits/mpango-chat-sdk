import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {embed,publicEmbed} from '../../server/inbox/apps.mjs';

const origin='http://127.0.0.1:4197';
const base='/saas';
const personas=new Map([
  ['linden-lee',{app:'linden_member',org:'linden',member:'lee',label:'Linden / Lee'}],
  ['linden-river',{app:'linden_member',org:'linden',member:'river',label:'Linden / River'}],
  ['rowan-lee',{app:'rowan_member',org:'rowan',member:'lee',label:'Rowan / Lee'}]
]);
// Optional local fixture for the managed-app walkthrough. These values are
// operator-chosen public app IDs, not session credentials or browser claims.
const managed=[process.env.SESSION_MANAGED_SHOP,process.env.SESSION_SECOND_SHOP].map(value=>{
  if(!value)return null;
  const [org,app,locale,...extra]=value.split(':');
  if(extra.length||!/^[a-z][a-z0-9-]{2,14}$/.test(org)||!app?.startsWith(org+'_')||
     !/^[a-z][a-z0-9_-]{0,47}$/.test(app)||!['en','sw'].includes(locale))
    throw Error('Expected a local managed fixture as shop:app_id:en or shop:app_id:sw.');
  return {org,app,locale};
});
if((managed[1]&&!managed[0])||(managed[0]&&managed[1]?.org===managed[0].org))
  throw Error('Choose two different shops for the managed fixture.');
if(managed[0]){
  for(const [key,who] of personas){
    const row=managed[key.startsWith('linden-')?0:1];
    if(row)Object.assign(who,row);
    else personas.delete(key);
  }
}
const sessions=new Map(), tickets=new Map();
const guests=new Map(), guestTickets=new Map();
function deleteGuest(id){
  const old=guests.get(id);
  if(old)guestTickets.delete(old.ticket);
  guests.delete(id);
}
function getGuest(id){
  const guest=guests.get(id);
  if(guest&&guest.until>Date.now()&&(!guest.identity||getSession(guest.identity)))return guest;
  if(guest)deleteGuest(id);
}
const assets=new Map([
  ['/react.js','../react/node_modules/react/umd/react.development.js'],
  ['/react-dom.js','../react/node_modules/react-dom/umd/react-dom.development.js'],
  ['/react-bridge.mjs','../react/react-bridge.mjs'],
  ['/react-hook.mjs','../../packages/react/index.mjs'],
  ['/saas/support.mjs','support.mjs']
]);
function getSession(id){
  const session=sessions.get(id);
  if(session&&session.until>Date.now())return session;
  if(session){tickets.delete(session.ticket);sessions.delete(id);}
}
function clearSession(id){
  const prior=sessions.get(id);
  if(prior)tickets.delete(prior.ticket);
  sessions.delete(id);
}
const cookie=(name,id)=>name+'='+id+'; Path=/saas; HttpOnly; SameSite=Strict; Max-Age='+(id?600:0);
function cookieId(req,name){
  return req.headers.cookie?.match(new RegExp('(?:^|; )'+name+'=([a-f0-9-]{36})(?:;|$)'))?.[1];
}
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('X-Content-Type-Options','nosniff');
  const reply=(n,content,type='text/html')=>res.writeHead(n,{'Content-Type':type+'; charset=utf-8'}).end(content);
  const json=(n,data)=>reply(n,JSON.stringify(data),'application/json');
  if(req.headers.host!=='127.0.0.1:4197')return json(403,{});
  try{
    const url=new URL(req.url,origin),{pathname}=url;
    const id=cookieId(req,'synth_saas'), guestId=cookieId(req,'synth_guest');
    const session=getSession(id);
    const off=process.env.SESSION_CHAT==='0'||url.searchParams.get('chat')==='off';
    const react=url.searchParams.get('view')==='react';
    const flags=new URLSearchParams();
    if(off)flags.set('chat','off');
    if(react)flags.set('view','react');
    const q=flags.size?'?'+flags.toString():'';
    if(req.method==='GET'&&assets.has(pathname))
      return reply(200,await readFile(new URL(assets.get(pathname),import.meta.url)),'text/javascript');
    if(pathname==='/chat-verify'&&req.method==='POST'){
      if(req.headers.origin||req.headers['content-type']!=='application/json')return json(403,{});
      const auth=req.headers.authorization?.match(/^HostSession ([a-f0-9-]{36})$/)?.[1];
      const owner=getSession(tickets.get(auth));
      if(!owner||owner.lease<=Date.now())return json(401,{});
      const requested=JSON.parse(await readBody(req));
      if(requested.app!==owner.app||getSession(tickets.get(auth))!==owner||owner.lease<=Date.now())return json(401,{});
      return json(200,{app:owner.app,org:owner.org,member:owner.member});
    }
    if(pathname==='/chat-guest-verify'&&req.method==='POST'){
      if(req.headers.origin||req.headers['content-type']!=='application/json')return json(403,{});
      const auth=req.headers.authorization?.match(/^HostGuest ([a-f0-9-]{36})$/)?.[1];
      const requested=JSON.parse(await readBody(req)), guest=getGuest(guestTickets.get(auth));
      if(!guest||guest.lease<=Date.now()||requested?.app!=='linden_guest')return json(401,{});
      return json(200,{app:'linden_guest',org:'linden',scope:guest.scope});
    }
    if(pathname===base+'/guest-session'&&req.method==='GET'){
      if(process.env.SESSION_CHAT==='0')return json(401,{});
      const identity=session?id:null;
      let guest=getGuest(guestId);
      if(!guest||guest.identity!==identity){
        deleteGuest(guestId);
        const freshId=randomUUID(), ticket=randomUUID();
        guest={identity,ticket,scope:randomUUID(),until:Date.now()+600000,lease:0};
        guests.set(freshId,guest);
        guestTickets.set(ticket,freshId);
        res.setHeader('Set-Cookie',cookie('synth_guest',freshId));
      }
      guest.lease=Date.now()+3500;
      return json(200,{ticket:guest.ticket});
    }
    if(pathname===base+'/chat-session'&&req.method==='GET'){
      if(!session||process.env.SESSION_CHAT==='0')return json(401,{});
      session.lease=Date.now()+3500;
      return json(200,{ticket:session.ticket});
    }
    if(req.method==='POST'){
      if(req.headers.origin!==origin)return json(403,{});
      const fields=new URLSearchParams(await readBody(req));
      if(pathname===base+'/identity'){
        const selection=fields.get('who');
        if(selection!==''&&!personas.has(selection))return json(400,{});
        clearSession(id);
        deleteGuest(guestId);
        const newId=selection?randomUUID():'';
        if(newId){
          const ticket=randomUUID();
          sessions.set(newId,{...personas.get(selection),ticket,until:Date.now()+600000,lease:0});
          tickets.set(ticket,newId);
        }
        res.setHeader('Set-Cookie',[cookie('synth_saas',newId),cookie('synth_guest','')]);
        res.writeHead(303,{Location:base+'/'+q}).end();
        return;
      }
      if(pathname===base+'/expire'&&session){
        // Fixture: leave the current page open and expire the server record.
        session.until=Date.now()+700;
        return json(200,{scheduled:true});
      }
      if(pathname===base+'/saved')return reply(200,'<h1>Sample preferences saved.</h1><a href="'+base+'/'+q+'">Dashboard</a>');
      return reply(404,'Not found');
    }
    if(req.method!=='GET'||!['/saas/','/saas/help','/saas/guest'].includes(pathname))return reply(404,'Not found');
    const guest=pathname==='/saas/guest';
    const guestOn=Boolean(process.env.CHAT_APPS_FILE);
    const cfg=off?null:guest?(guestOn?embed('linden_guest'):null):session?(managed[0]?publicEmbed(session.app,session.locale,'host'):embed(session.app)):null;
    const reactHelp=react&&!guest;
    const reactHtml=reactHelp?`<section id="support-root"${cfg?' data-script="'+cfg.react.replaceAll('&','&amp;')+'"':''}></section>
      <script src="/react.js"></script><script src="/react-dom.js"></script><script type="importmap">{"imports":{"react":"/react-bridge.mjs"}}</script><script type="module" src="/saas/support.mjs"></script>`:'';
    const snippet=reactHelp?reactHtml:cfg?.html??'';
    reply(200,`<!doctype html><html lang="en"><meta charset="utf-8"><title>Fictional SaaS</title>
      <h1>${guest?'Visitor support':pathname==='/saas/help'?'Account help':'Sample dashboard'}</h1>
      <p id="identity">${session?.label??'Signed out'}</p>
      <nav><a href="/saas/${q}">Dashboard</a> <a href="/saas/help${q}">Account page</a> ${guestOn?`<a href="/saas/guest${q}">Anonymous support</a>`:''}</nav>
      <form id="identity-form" method="post" action="/saas/identity${q}">
      ${[...personas].map(([id,who])=>'<button name="who" value="'+id+'">Sign in: '+who.label+'</button>').join('')}
      <button name="who" value="">Sign out</button></form>
      <button id="expire" type="button" ${session?'':'hidden'}>Simulate session expiry</button>
      <form action="/saas/saved${q}" method="post"><label>Sample preference<input name="sample" required></label><button>Save preferences</button></form>
      <p id="existing">Existing account support: use the local help desk.</p>
      ${off?'<p>Account chat disabled. Existing help remains available.</p>':''}
      ${snippet || (!off?'<p>Sign in for account help.</p>':'')}
      <script>
        document.getElementById('identity-form').addEventListener('submit',()=>window.dispatchEvent(new Event('mpango:identity-changing')));
        document.getElementById('expire').addEventListener('click',()=>fetch('/saas/expire',{method:'POST',body:new URLSearchParams()}));
      </script></html>`);
  }catch{if(!res.headersSent)json(400,{});else res.end();}
}).listen(4197,'127.0.0.1');
async function readBody(req){
  let value='';
  for await(const part of req){value+=part;if(value.length>2048)throw Error('Request too large');}
  return value;
}
