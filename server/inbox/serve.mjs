import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { state, mutate } from './state.mjs';
import { queryKnowledge } from './knowledge.mjs';

const knowledgeFile=process.env.CHAT_KNOWLEDGE_FILE;

const service = 'http://127.0.0.1:4184';
const apps = new Map([
  ['local_html',{org:'Cedar',parent:'http://127.0.0.1:4183'}],
  ['local_handoff',{org:'Cedar',parent:'http://127.0.0.1:4186'}],
  ['local_react',{org:'Cedar',parent:'http://127.0.0.1:4175'}],
  ['local_harbor',{org:'Harbor',parent:'http://127.0.0.1:4183'}]
]);
const lookup=(object,key)=>Object.hasOwn(object,key) ? object[key] : undefined;
const authorized=(account,chat)=>account && account.org===chat.org && account.apps.includes(chat.app);
const root = new URL('../../', import.meta.url);
const files = new Map([
  ['/inbox', ['server/inbox/index.html','text/html']],
  ['/inbox.mjs', ['server/inbox/inbox.mjs','text/javascript']],
  ...['widget.js','shell.css','frame.html','frame.js','frame.css'].map(file =>
    ['/v1/'+file, ['widget/v1/'+file, file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'text/html']])
]);

function json(res, code, data) {
  res.writeHead(code, {'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data));
}
async function body(req) {
  let length=0;
  const parts=[];
  for await (const part of req) {
    length += part.length;
    if (length > 4096) throw new Error('Request too large');
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
const apiError = (res, code, error) => json(res,code,{error});

createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  if (req.headers.host !== '127.0.0.1:4184') return apiError(res,403,'Invalid host');
  try {
    const url = new URL(req.url, service);
    const path = url.pathname;
    const method = req.method;
    if (!path.startsWith('/api/')) {
      const file = files.get(path);
      if (method !== 'GET' || !file) return apiError(res,404,'Not found');
      if (path === '/inbox') res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
      if (path === '/v1/frame.html') {
        const parent = apps.get(url.searchParams.get('appId'))?.parent;
        res.setHeader('Content-Security-Policy',"frame-ancestors "+(parent ?? "'none'"));
      }
      res.writeHead(200,{'Content-Type':file[1]+'; charset=utf-8'}).end(await readFile(new URL(file[0],root)));
      return;
    }
    if ((req.headers.origin && req.headers.origin !== service) ||
        (method === 'POST' && (req.headers.origin !== service || req.headers['content-type'] !== 'application/json'))) {
      return apiError(res,403,'Invalid request origin or content type');
    }
    if (method === 'POST' && path === '/api/visitor') {
      const {app, parent} = await body(req);
      const registration=apps.get(app);
      if (!registration || registration.parent!==parent) return apiError(res,400,'Unknown app');
      const id=randomUUID(), token=randomUUID();
      mutate(next=>{
        next.conversations[id]={id,app,org:registration.org,messages:[],assignedTo:null};
        next.guests[token]=id;
      });
      return json(res,201,{id,token});
    }
    if (method === 'POST' && path === '/api/login') {
      const {passcode}=await body(req);
      const account=state.accounts.find(a=>a.code===passcode);
      if (!account) return apiError(res,401,'Invalid demo code');
      const token=randomUUID();
      mutate(next=>{next.agents[token]=account.id;});
      return json(res,200,{token,identity:account.id,org:account.org});
    }
    dispatch(req,res,path,method==='POST'?await body(req):undefined);
  } catch {
    if (!res.headersSent) apiError(res,400,'Request could not be processed');
    else res.end();
  }
}).listen(4184,'127.0.0.1',()=>{
  console.log('Agent inbox: '+service+'/inbox\nSynthetic sign-in code: '+state.accounts[0].code);
  for (const a of state.accounts.slice(1)) console.log(a.id+' code: '+a.code);
});

function dispatch(req,res,path,data) {
  const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  const account=state.accounts.find(a=>a.id===lookup(state.agents,token));
  const guestId=lookup(state.guests,token);
  const method=req.method;
  if (path==='/api/agent' && method==='GET') {
    if (!account) return apiError(res,401,'Sign in to the inbox');
    return json(res,200,{identity:account.id,org:account.org});
  }
  if (path==='/api/logout' && method==='POST') {
    if (!account && !guestId) return apiError(res,401,'Not signed in');
    mutate(next=>{delete next.agents[token];delete next.guests[token];});
    return json(res,200,{ok:true});
  }
  if (path==='/api/inbox' && method==='GET') {
    if (!account) return apiError(res,401,'Sign in to the inbox');
    return json(res,200,{conversations:Object.values(state.conversations)
      .filter(c=>authorized(account,c)&&c.messages.length).map(c=>({
        id:c.id,app:c.app,assigned:c.assignedTo===account.id,claimed:Boolean(c.assignedTo),closed:Boolean(c.closed),
        unread:c.messages.filter(m=>m.role==='visitor'&&!m.displayed).length
      }))});
  }
  const match=/^\/api\/conversation\/([a-f0-9-]{36})(?:\/(take|seen|message|transfer|close|knowledge))?$/.exec(path);
  if (!match) return apiError(res,404,'Not found');
  const [,id,action]=match;
  if (!account && guestId!==id) return apiError(res,401,'Not a conversation member');
  const chat=lookup(state.conversations,id);
  if (!chat || (account && !authorized(account,chat))) return apiError(res,403,'Not a conversation member');
  if (account && chat.assignedTo && chat.assignedTo!==account.id) return apiError(res,403,'Another agent is handling this conversation');
  if (method==='POST' && action==='take' && account) {
    if (chat.closed) return apiError(res,409,'Conversation ended');
    if (chat.assignedTo!==account.id) mutate(next=>{next.conversations[id].assignedTo=account.id;});
    return json(res,200,{ok:true});
  }
  if (account && chat.assignedTo!==account.id) return apiError(res,403,'Accept the conversation first');
  if (method==='GET' && !action) return json(res,200,{messages:chat.messages,closed:Boolean(chat.closed),transfers:chat.transfers??0,
    ...(account?{recipients:state.accounts.filter(a=>a.id!==account.id&&authorized(a,chat)).map(a=>a.id)}:{})});
  if (method!=='POST') return apiError(res,405,'Method not allowed');
  if (action==='knowledge') {
    if (account) return apiError(res,403,'Visitor action required');
    if (chat.closed) return apiError(res,409,'Conversation ended');
    const result=queryKnowledge(knowledgeFile,apps,chat,data);
    if (result.status==='invalid') return apiError(res,400,'Invalid knowledge query');
    return json(res,200,result);
  }
  if (action==='transfer'||action==='close'||action==='message') {
    if (chat.closed) return apiError(res,409,'Conversation ended');
  }
  if (action==='transfer'||action==='close') {
    if (!account) return apiError(res,403,'Agent action required');
    if (action==='transfer') {
      const recipient=state.accounts.find(a=>a.id===data?.recipient&&a.id!==account.id&&authorized(a,chat));
      if (!recipient) return apiError(res,403,'Recipient is not authorized for this app');
      mutate(next=>{
        const active=next.conversations[id];
        active.assignedTo=recipient.id;
        active.transfers=(active.transfers??0)+1;
      });
    } else mutate(next=>{next.conversations[id].closed=true;});
    return json(res,200,{ok:true});
  }
  const role=account?'agent':'visitor';
  if (action==='seen') {
    if (!Array.isArray(data?.ids)) return apiError(res,400,'Message IDs required');
    const ids=new Set(data.ids);
    if (chat.messages.some(m=>m.role!==role&&!m.displayed&&ids.has(m.id))) {
      mutate(next=>{
        for (const message of next.conversations[id].messages) {
          if (message.role!==role && ids.has(message.id)) message.displayed=true;
        }
      });
    }
    return json(res,200,{ok:true});
  }
  if (action==='message') {
    if (typeof data?.text!=='string'||!data.text.trim()||data.text.length>500 ||
        typeof data.requestId!=='string'||!/^([0-9a-f-]{36})$/.test(data.requestId)) return apiError(res,400,'Invalid message');
    const prior=chat.messages.find(m=>m.requestId===data.requestId&&m.role===role);
    if (prior) {
      if (prior.text!==data.text) return apiError(res,409,'Retry text changed');
      return json(res,200,{message:prior});
    }
    const message={id:randomUUID(),requestId:data.requestId,role,text:data.text,displayed:false};
    mutate(next=>{next.conversations[id].messages.push(message);});
    return json(res,201,{message});
  }
  return apiError(res,404,'Not found');
}
