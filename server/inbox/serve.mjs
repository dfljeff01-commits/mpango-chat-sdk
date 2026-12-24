import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const service = 'http://127.0.0.1:4184';
const apps = new Map([['local_html','http://127.0.0.1:4183'],['local_react','http://127.0.0.1:4175']]);
const passcode = randomUUID();
const agents = new Set();
const sessions = new Map();
const conversations = new Map();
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
        const parent = apps.get(url.searchParams.get('appId'));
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
      if (!apps.has(app) || apps.get(app) !== parent) return apiError(res,400,'Unknown app');
      const id = randomUUID();
      const token = randomUUID();
      conversations.set(id,{id,app, messages:[], assignedTo:null});
      sessions.set(token,id);
      return json(res,201,{id,token});
    }
    if (method === 'POST' && path === '/api/login') {
      if ((await body(req)).passcode !== passcode) return apiError(res,401,'Invalid demo code');
      const token = randomUUID();
      agents.add(token);
      return json(res,200,{token});
    }
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    const agent = agents.has(token);
    if (path === '/api/inbox' && method === 'GET') {
      if (!agent) return apiError(res,401,'Sign in to the inbox');
      return json(res,200,{conversations:[...conversations.values()].filter(c=>c.messages.length).map(c=>({
        id:c.id,app:c.app,assigned:c.assignedTo===token,claimed:Boolean(c.assignedTo),
        unread:c.messages.filter(m=>m.role==='visitor' && !m.displayed).length
      }))});
    }
    const match = /^\/api\/conversation\/([a-f0-9-]{36})(?:\/(take|seen|message))?$/.exec(path);
    if (!match) return apiError(res,404,'Not found');
    const [,id,action] = match;
    if (!agent && sessions.get(token) !== id) return apiError(res,401,'Not a conversation member');
    const chat = conversations.get(id);
    if (!chat) return apiError(res,404,'Unknown conversation');
    if (agent && chat.assignedTo && chat.assignedTo !== token) return apiError(res,403,'Another agent is handling this conversation');
    if (method === 'POST' && action === 'take' && agent) {
      chat.assignedTo=token;
      return json(res,200,{ok:true});
    }
    if (agent && chat.assignedTo !== token) return apiError(res,403,'Accept the conversation first');
    if (method === 'GET' && !action) return json(res,200,{messages:chat.messages});
    if (method !== 'POST') return apiError(res,405,'Method not allowed');
    const role = agent ? 'agent' : 'visitor';
    const data = await body(req);
    if (action === 'seen') {
      if (!Array.isArray(data.ids)) return apiError(res,400,'Message IDs required');
      for (const m of chat.messages) if (m.role !== role && data.ids.includes(m.id)) m.displayed=true;
      return json(res,200,{ok:true});
    }
    if (action === 'message') {
      if (typeof data.text !== 'string' || !data.text.trim() || data.text.length>500 ||
          typeof data.requestId!=='string' || !/^[a-f0-9-]{36}$/.test(data.requestId)) return apiError(res,400,'Invalid message');
      const prior=chat.messages.find(m=>m.requestId===data.requestId && m.role===role);
      if (prior) {
        if (prior.text !== data.text) return apiError(res,409,'Retry text changed');
        return json(res,200,{message:prior});
      }
      const message={id:randomUUID(),requestId:data.requestId,role,text:data.text,displayed:false};
      chat.messages.push(message);
      return json(res,201,{message});
    }
    return apiError(res,404,'Not found');
  } catch {
    if (!res.headersSent) apiError(res,400,'Request could not be processed');
    else res.end();
  }
}).listen(4184,'127.0.0.1',()=>console.log('Agent inbox: '+service+'/inbox\nSynthetic sign-in code: '+passcode));
