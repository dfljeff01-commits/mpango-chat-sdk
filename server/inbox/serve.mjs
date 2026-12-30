import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { apps,localService as service } from './apps.mjs';
import { hasActivity, trialPending, needsHuman } from './usage.mjs';
import { setup, publicBrand, onboard } from './setup.mjs';
import { state, mutate } from './state.mjs';
import { assistantEvidence, queryKnowledge, evidence, managedSources } from './knowledge.mjs';

import { decideReply, memberIntent } from './assistant.mjs';

const knowledgeFile=process.env.CHAT_KNOWLEDGE_FILE;
const assistantEnabled=Boolean(knowledgeFile && process.env.CHAT_ASSISTANT==='1');
// If provided, even an empty allowlist selects only its explicit app IDs.
const assistantApps=process.env.CHAT_ASSISTANT_APPS===undefined?null:
  new Set(process.env.CHAT_ASSISTANT_APPS.split(',').map(id=>id.trim()).filter(Boolean));
function appActive(chat){
  const row=apps.get(chat.app);
  return Boolean(row?.enabled&&row.org===chat.org&&(!chat.parent||row.parents.includes(chat.parent)));
}
const formerSite=(chat,row=apps.get(chat.app))=>Boolean(
  row?.managed&&row.org===chat.org&&chat.parent&&!row.parents.includes(chat.parent));
const internalActions=new Set(['take','transfer','close','trial-archive']);
const assistantFor=chat=>{
  const row=apps.get(chat.app);
  return appActive(chat)&&(row.managed?row.assistant===true&&Boolean(row.memberOrigin)===Boolean(chat.member):
    !chat.member&&assistantEnabled&&row.assistant!==false&&(!assistantApps||assistantApps.has(chat.app)));
};
const eligibleEvidence=(chat,query)=>{
  const row=apps.get(chat.app);
  return row.managed?evidence(managedSources(row),chat,query,true):assistantEvidence(knowledgeFile,apps,chat,query);
};
function visitorHistory(chat){
  if(!chat.member)return chat.messages;
  const row=apps.get(chat.app);
  const questions=new Map(chat.messages.filter(m=>m.role==='visitor').map(m=>[m.id,m.text]));
  return chat.messages.filter(m=>{
    if(m.role!=='assistant')return true;
    if(!row?.managed||!row.assistant||!appActive(chat)||m.memberReplyGate!==(row.autoReplyGate??0))return false;
    if(m.kind!=='answer')return true;
    const found=eligibleEvidence(chat,{language:m.language,question:questions.get(m.replyTo)});
    return found.length===1&&found[0].id===m.entryId&&found[0].version===m.version&&
      found[0].source===m.source&&found[0].answer===m.text;
  });
}
const guestWrites=new Map();
function orderedVisitorWrite(id,work) {
  let lane=guestWrites.get(id);
  if(!lane)guestWrites.set(id,lane={running:false,pending:[]});
  return new Promise((resolve,reject)=>{
    lane.pending.push(()=>work().then(resolve,reject));
    if(lane.running)return;
    lane.running=true;
    (async()=>{
      while(lane.pending.length)await lane.pending.shift()();
      if(guestWrites.get(id)===lane)guestWrites.delete(id);
    })();
  });
}
function releaseVisitorLane(id){
  // State is already human-owned. Previously queued writes now save in arrival
  // order without waiting for the in-flight selector to finish.
  const lane=guestWrites.get(id);
  if(lane)for(const start of lane.pending.splice(0))void start();
}
const fallbackText={
  en:'I don’t have a reliable answer. You can ask a human agent.',
  sw:'Sina jibu la kuaminika. Unaweza kuomba msaada wa mhudumu.'
};

const memberGuidance={
  clarify:{en:'Which task do you need help with: finding balances or viewing orders?',
    sw:'Unahitaji maelekezo ya kazi gani: kuangalia salio au kuona maagizo?'},
  data:{en:'I can explain how to use the system, but I cannot check actual balances or orders or take actions for you.',
    sw:'Naweza kueleza jinsi ya kutumia mfumo, lakini siwezi kuangalia salio au maagizo halisi wala kufanya vitendo kwa niaba yako.'}
};
const memberFallback={
  en:'I don’t have a reliable answer. You can keep asking questions.',
  sw:'Sina jibu la kuaminika. Unaweza kuendelea kuuliza maswali.'
};

const lookup=(object,key)=>Object.hasOwn(object,key) ? object[key] : undefined;
// Waiting is a request, not evidence of an online or assigned agent.
function reception(chat){
  if(chat.closed)return 'closed';
  if(chat.assignedTo)return 'received';
  if(chat.humanRequested)return 'waiting';
  if(chat.queuedAt&&apps.get(chat.app)?.managed)return 'manual';
  return assistantFor(chat)?'assistant':'manual';
}
const reason=chat=>chat.takeoverReason??(chat.humanRequested?'visitor_request':chat.assignedTo?'agent_takeover':null);
const authorized=(account,chat)=>account && account.org===chat.org && account.apps.includes(chat.app);
const presentMessage=({agentId,memberReplyGate,selfHelpAt,insightAt,gapTopic,knowledgeArea,feedbackEvents,...message},account,managed=false)=>{
  if(!account||message.role!=='agent')return message;
  return {...message,...(managed&&agentId&&state.accounts.some(a=>a.id===agentId&&a.org===account.org)?{originalSeat:agentId}:{}),author:agentId===account.id?'self':
    state.accounts.some(a=>a.id===agentId)?'other':'unknown'};
};
const root = new URL('../../', import.meta.url);
const files = new Map([
  ['/setup', ['server/inbox/setup.html','text/html']],
  ['/onboard', ['server/inbox/onboard.html','text/html']],
  ['/onboard.mjs', ['server/inbox/onboard-ui.mjs','text/javascript']],
  ['/setup.css', ['server/inbox/setup.css','text/css']],
  ['/setup.mjs', ['server/inbox/setup-ui.mjs','text/javascript']],
  ['/inbox', ['server/inbox/index.html','text/html']],
  ['/inbox.mjs', ['server/inbox/inbox.mjs','text/javascript']],
  ...['widget.js','shell.css','frame.html','frame.js','frame.css'].map(file =>
    ['/v1/'+file, ['widget/v1/'+file, file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'text/html']])
]);

function json(res, code, data) {
  res.writeHead(code, {'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data));
}
async function body(req,max=4096) {
  let length=0;
  const parts=[];
  for await (const part of req) {
    length += part.length;
    if (length > max) throw new Error('Request too large');
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
const apiError = (res, code, error) => json(res,code,{error});
const memberSlug=value=>typeof value==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(value);
// A managed knowledge update replaces the application object, even when
// its member authority did not change. Recheck only the same active authority;
// never accept a successful response tied to a replaced registration.
function memberAuthorityStatus(initial,current,parent){
  if(!current?.memberOrigin||current.id!==initial?.id||current.org!==initial.org||
    current.memberOrigin!==initial.memberOrigin||Boolean(current.managed)!==Boolean(initial.managed)||
    !current.parents.includes(parent))return 401;
  if(!current.enabled)return 410;
  // A disable/re-enable or origin change is an explicit revocation boundary.
  if((current.autoReplyGate??0)!==(initial.autoReplyGate??0))return 503;
  return 0;
}
async function memberIdentity(req, initial, parent) {
  const ticket=req.headers.authorization?.match(/^HostSession ([a-f0-9-]{36})$/)?.[1];
  if(!ticket||!initial?.memberOrigin)return {status:401};
  let confirmed;
  // At most one fresh verification of a replaced, still-authorized row.
  // Match the member again and reject persistent configuration churn.
  for(let attempt=0;attempt<2;attempt++){
    const row=apps.get(initial.id);
    const status=memberAuthorityStatus(initial,row,parent);
    if(status)return {status};
    try {
      const response=await fetch(row.memberOrigin+'/chat-verify',{
        method:'POST', redirect:'error', headers:{Authorization:'HostSession '+ticket,
          'Content-Type':'application/json'}, body:JSON.stringify({app:row.id}), signal:AbortSignal.timeout(850)
      });
      if(response.status===401)return {status:401};
      if(!response.ok)return {status:503};
      const identity=await response.json();
      if(identity?.app!==row.id||identity.org!==row.org||!memberSlug(identity.member)||
        (confirmed!==undefined&&confirmed!==identity.member))return {status:401};
      confirmed=identity.member;
      const latest=apps.get(row.id);
      const latestStatus=memberAuthorityStatus(initial,latest,parent);
      if(latestStatus)return {status:latestStatus};
      if(latest===row)return {member:confirmed,row};
    }catch{return {status:503};}
  }
  return {status:503};
}
const memberSnapshotCurrent=identity=>identity.row&&apps.get(identity.row.id)===identity.row;

const guestIdFormat=/^[a-f0-9-]{36}$/;
async function guestIdentity(req,row){
  const ticket=req.headers['x-mpango-guest'];
  if(typeof ticket!=='string'||!guestIdFormat.test(ticket)||!row?.guestOrigin)return {status:401};
  try{
    const response=await fetch(row.guestOrigin+'/chat-guest-verify',{
      method:'POST',redirect:'error',headers:{Authorization:'HostGuest '+ticket,'Content-Type':'application/json'},
      body:JSON.stringify({app:row.id}),signal:AbortSignal.timeout(850)
    });
    if(response.status===401)return {status:401};
    if(!response.ok)return {status:503};
    const data=await response.json();
    if(data?.app!==row.id||data.org!==row.org||typeof data.scope!=='string'||!guestIdFormat.test(data.scope))return {status:401};
    return {scope:data.scope};
  }catch{return {status:503};}
}
const guestError=(res,status)=>apiError(res,status,status===401?'Guest context ended':'Guest identity unavailable');
const memberError=(res,status)=>apiError(res,status,status===401?'Sign in for member help':status===410?'Application unavailable':'Host identity unavailable');

export function startInbox({infer,assistantTimeoutMs}={}) {
return createServer(async (req,res) => {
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
      if (path === '/inbox'||path==='/setup'||path==='/onboard') res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
      let content=await readFile(new URL(file[0],root),'utf8');
      if (path === '/v1/frame.html') {
        const app=url.searchParams.get('appId'), reg=apps.get(app);
        const parent=reg?.parents.includes(url.searchParams.get('parentOrigin'))?url.searchParams.get('parentOrigin'):null;
        res.setHeader('Content-Security-Policy',"frame-ancestors "+(parent??"'none'"));
        if(parent&&reg.custom){
          const info=encodeURIComponent(JSON.stringify({id:app,title:reg.title,brand:publicBrand(reg),locale:reg.locale,enabled:reg.enabled,trial:reg.trial,member:Boolean(reg.memberOrigin),scopedGuest:Boolean(reg.guestOrigin)}));
          content=content.replace('</head>','<meta name="mpango-app" content="'+info+'"></head>');
        }
      }
      res.writeHead(200,{'Content-Type':file[1]+'; charset=utf-8'}).end(content);
      return;
    }
    if ((req.headers.origin && req.headers.origin !== service) ||
        (method === 'POST' && (req.headers.origin !== service || req.headers['content-type'] !== 'application/json'))) {
      return apiError(res,403,'Invalid request origin or content type');
    }
    if(path==='/api/onboard')return await onboard(req,res,{json,body,apiError});
    if(path.startsWith('/api/setup/'))return await setup(req,res,path,{json,body,apiError,query:url.searchParams});
    if(method==='GET'&&path==='/api/app-state'){
      const row=apps.get(url.searchParams.get('app')),parent=url.searchParams.get('parent');
      return json(res,200,{enabled:Boolean(row?.enabled&&row.parents.includes(parent))});
    }
    if((method==='POST'&&path==='/api/member')||(method==='GET'&&path==='/api/member-state')){
      const data=method==='POST'?await body(req):Object.fromEntries(url.searchParams);
      let row=apps.get(data?.app);
      if(!row?.memberOrigin||!row.parents.includes(data.parent))return memberError(res,401);
      if(!row.enabled)return apiError(res,410,'Application unavailable');
      const identity=await memberIdentity(req,row,data.parent);
      if(identity.status)return memberError(res,identity.status);
      if(!memberSnapshotCurrent(identity))return memberError(res,503);
      row=identity.row;
      if(method==='GET')return json(res,200,{enabled:true});
      let chat=Object.values(state.conversations).find(c=>
        c.app===row.id&&c.org===row.org&&c.member===identity.member&&!c.closed&&!formerSite(c,row));
      if(!chat){
        // A completed help thread remains readable until the member explicitly starts a new one.
        if(data.fresh!==true)chat=Object.values(state.conversations).findLast(c=>
          c.app===row.id&&c.org===row.org&&c.member===identity.member&&!formerSite(c,row));
        if(!chat){
          const id=randomUUID();
          chat={id,app:row.id,org:row.org,member:identity.member,parent:data.parent,messages:[],assignedTo:null};
          mutate(next=>{next.conversations[id]=chat;});
        }
      }
      return json(res,200,{id:chat.id});
    }
    if(method==='GET'&&path==='/api/guest-state'){
      const row=apps.get(url.searchParams.get('app')), parent=url.searchParams.get('parent');
      if(!row?.guestOrigin||!row.parents.includes(parent))return guestError(res,401);
      if(!row.enabled)return apiError(res,410,'Application unavailable');
      const identity=await guestIdentity(req,row);
      if(identity.status)return guestError(res,identity.status);
      return json(res,200,{scope:identity.scope});
    }
    if (method === 'POST' && path === '/api/visitor') {
      const {app, parent} = await body(req);
      const registration=apps.get(app);
      if (!registration || !registration.parents.includes(parent)) return apiError(res,400,'Unknown app');
      if(registration.memberOrigin)return memberError(res,401);
      if(!registration.enabled)return apiError(res,410,'Application unavailable');
      const identity=registration.guestOrigin?await guestIdentity(req,registration):null;
      if(identity?.status)return guestError(res,identity.status);
      const id=randomUUID(), token=randomUUID();
      mutate(next=>{
        next.conversations[id]={id,app,org:registration.org,parent,messages:[],assignedTo:null,
          ...(identity?{guestScope:identity.scope}:{})};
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
    await dispatch(req,res,path,method==='POST'?await body(req):undefined,{infer,timeoutMs:assistantTimeoutMs});
  } catch {
    if (!res.headersSent) apiError(res,400,'Request could not be processed');
    else res.end();
  }
}).listen(4184,'127.0.0.1',()=>{
  console.log('Agent inbox: '+service+'/inbox\nSynthetic sign-in code: '+state.accounts[0].code);
  const opened=new Set((state.setupShops??[]).map(shop=>shop.org));
  for (const a of state.accounts.slice(1))if(!opened.has(a.org))console.log(a.id+' code: '+a.code);
});

}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)startInbox();

async function dispatch(req,res,path,data,assistantOptions) {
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
  if(path==='/api/callbacks'||path.startsWith('/api/callbacks/')){
    if(!account)return apiError(res,401,'Sign in to the inbox');
    const seats=chat=>state.accounts.filter(a=>authorized(a,chat)).map(a=>a.id);
    const cases=Object.values(state.conversations).filter(chat=>authorized(account,chat)&&
      apps.get(chat.app)?.org===chat.org).flatMap(chat=>(chat.callbacks??[]).map(item=>({chat,item})));
    const meta=(chat,item)=>({receipt:item.receipt,shop:chat.org,app:chat.app,method:item.method,
      at:item.consentedAt,status:item.status??'pending',revision:item.revision??0,
      owner:seats(chat).includes(item.owner)?item.owner:null});
    if(path==='/api/callbacks'&&method==='GET')
      return json(res,200,{items:cases.map(({chat,item})=>meta(chat,item))});
    const [,id,detail]=/^\/api\/callbacks\/(CB-[0-9a-f-]{36})(?:\/(contact))?$/u.exec(path)??[];
    const hit=cases.find(({item})=>item.receipt===id);
    if(!hit)return apiError(res,404,'Callback not found');
    const {chat,item}=hit, info=meta(chat,item), eligible=seats(chat);
    if(detail)return method==='GET'&&info.owner===account.id?json(res,200,{contact:item.contact}):
      apiError(res,404,'Callback detail not available');
    if(method==='GET'){
      return json(res,200,{...info,seats:eligible,mine:info.owner===account.id,
        ...(info.owner===account.id?{summary:item.summary,
          history:(item.history??[]).map(({by,at,action,value})=>({by,at,action,value}))}:{})});
    }
    if(method!=='POST')return apiError(res,405,'Method not allowed');
    const requestId=data?.requestId, action=data?.action;
    const value=data?.value??null;
    if(typeof requestId!=='string'||!/^[0-9a-f-]{36}$/u.test(requestId)||!Number.isSafeInteger(data?.revision))
      return apiError(res,400,'Invalid callback action');
    const duplicate=item.history?.find(h=>h.requestId===requestId);
    if(duplicate)return duplicate.by===account.id&&duplicate.action===action&&duplicate.value===value?
      json(res,200,{saved:true}):apiError(res,409,'Callback action differs from the saved request');
    if(data.revision!==info.revision)return apiError(res,409,'Callback changed; reload before saving');
    if(info.status==='archived')return apiError(res,409,'Callback archived');
    const changes={};
    if(action==='claim'&&value===null&&!info.owner)changes.owner=account.id;
    else if(info.owner!==account.id)return apiError(res,403,'Only the current owner can update this request');
    else if(action==='transfer'&&eligible.includes(value)&&value!==account.id)changes.owner=value;
    else if(action==='result'){
      const allowed={pending:['not_reached','contacted'],not_reached:['not_reached','contacted'],contacted:['resolved'],resolved:[]};
      if(!allowed[info.status]?.includes(value))return apiError(res,409,'Not a valid follow-up result');
      changes.status=value;
    }else if(action==='archive'&&['duplicate','withdrawn','no_further_action'].includes(value))
      changes.status='archived';
    else return apiError(res,400,'Invalid callback action');
    const at=new Date().toISOString();
    mutate(next=>{
      const current=next.conversations[chat.id].callbacks.find(x=>x.receipt===item.receipt);
      Object.assign(current,changes,{revision:info.revision+1});
      (current.history??=[]).push({requestId,at,by:account.id,action,value});
    });
    return json(res,200,{saved:true});
  }
  if (path==='/api/inbox' && method==='GET') {
    if (!account) return apiError(res,401,'Sign in to the inbox');
    return json(res,200,{conversations:Object.values(state.conversations)
      .filter(c=>authorized(account,c)&&hasActivity(c)).map(c=>({
        id:c.id,app:c.app,assigned:c.assignedTo===account.id,claimed:Boolean(c.assignedTo),closed:Boolean(c.closed),
        humanRequested:Boolean(c.humanRequested),reception:reception(c),takeoverReason:reason(c),
        ...(formerSite(c)?{formerSite:true}:{}),
        ...(c.trial?{hasTrial:true,trialPending:trialPending(c)}:{}),
        autoOnly:Boolean(apps.get(c.app)?.managed&&!needsHuman(c)),
        unread:(!apps.get(c.app)?.managed||needsHuman(c))?c.messages.filter(m=>m.role==='visitor'&&!m.displayed).length:0
      }))});
  }
  const match=/^\/api\/conversation\/([a-f0-9-]{36})(?:\/(take|seen|message|transfer|close|knowledge|human|trial|follow-up|trial-archive|feedback|callback))?$/.exec(path);
  if (!match) return apiError(res,404,'Not found');
  const [,id,action]=match;
  let chat=lookup(state.conversations,id);
  if(!account){
    if(chat?.member){
      const row=apps.get(chat.app);
      if(formerSite(chat,row))return memberError(res,401);
      const identity=await memberIdentity(req,row,chat.parent);
      if(identity.status)return memberError(res,identity.status);
      if(!memberSnapshotCurrent(identity))return memberError(res,503);
      if(identity.row.org!==chat.org||identity.member!==chat.member)return memberError(res,401);
      chat=lookup(state.conversations,id);
      if(!chat||chat.org!==identity.row.org||chat.member!==identity.member||formerSite(chat,identity.row))return memberError(res,401);
    }else{
      if(guestId!==id)return apiError(res,401,'Not a conversation member');
      const row=apps.get(chat?.app);
      if(row?.managed&&!row.parents.includes(chat?.parent))return apiError(res,401,'Visitor site has changed');
      if(chat?.guestScope||row?.guestOrigin){
        const identity=await guestIdentity(req,row);
        if(identity.status)return guestError(res,identity.status);
        if(identity.scope!==chat.guestScope||row.org!==chat.org)return guestError(res,401);
      }
    }
  }
  if (!chat || (account && !authorized(account,chat))) return apiError(res,403,'Not a conversation member');
  if(action==='callback'){
    if(account||!chat.member)return apiError(res,403,'Member action required');
    const row=apps.get(chat.app);
    if(!row?.managed||!row.assistant||!appActive(chat))return apiError(res,404,'Callback unavailable');
    if(method==='GET'){
      return json(res,200,{receipts:(lookup(state.conversations,id)?.callbacks??[]).map(({receipt,method})=>({receipt,method}))});
    }
    if(method!=='POST')return apiError(res,405,'Method not allowed');
    const requestId=data?.requestId, mode=data?.method;
    const summary=typeof data?.summary==='string'?data.summary.trim():'';
    const contact=typeof data?.contact==='string'?data.contact.trim():'';
    const validContact=mode==='phone'?
      /^\+?[0-9 ()-]{6,24}$/u.test(contact)&&contact.replace(/[^0-9]/gu,'').length>=7&&contact.replace(/[^0-9]/gu,'').length<=15:
      mode==='in_person'&&contact.length>=2&&contact.length<=100&&!/[\u0000-\u001f]/u.test(contact);
    if(data?.consent!==true||typeof requestId!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(requestId)||
      !summary||summary.length>240||!validContact)return apiError(res,400,'Review and confirm callback details');
    // No write before consent and a fresh host identity. Never pass these
    // contact fields to a selector or include them in an inbox snapshot.
    const identity=await memberIdentity(req,row,chat.parent);
    if(identity.status||identity.member!==chat.member)return memberError(res,identity.status??401);
    if(!memberSnapshotCurrent(identity))return memberError(res,503);
    const current=lookup(state.conversations,id);
    if(!current||current.member!==identity.member||current.org!==identity.row.org||!appActive(current)||!identity.row.assistant)
      return apiError(res,409,'Callback unavailable');
    const entries=current.callbacks??[];
    const prior=entries.find(r=>r.requestId===requestId);
    if(prior){
      if(prior.method!==mode||prior.summary!==summary||prior.contact!==contact)return apiError(res,409,'Retry details changed');
      return json(res,200,{receipt:prior.receipt,method:prior.method});
    }
    if(entries.length>=50)return apiError(res,409,'Callback limit reached for this conversation');
    const receipt='CB-'+randomUUID();
    try {
      mutate(next=>{(next.conversations[id].callbacks??=[]).push({receipt,requestId,method:mode,summary,contact,consentedAt:new Date().toISOString()});});
    } catch {return apiError(res,500,'Callback not saved');}
    return json(res,201,{receipt,method:mode});
  }
  const retired=formerSite(chat);
  const internalOnly=Boolean(account&&retired&&apps.get(chat.app)?.enabled);
  if(method==='POST'&&action!=='seen'&&!appActive(chat)&&!(internalOnly&&internalActions.has(action)))
    return apiError(res,410,'Application unavailable');
  if (account && chat.assignedTo && chat.assignedTo!==account.id) return apiError(res,403,'Another agent is handling this conversation');
  if (method==='POST' && action==='take' && account) {
    if (chat.closed&&!trialPending(chat)) return apiError(res,409,'Conversation ended');
    if (chat.assignedTo!==account.id) mutate(next=>{
      const current=next.conversations[id];
      if(apps.get(current.app)?.managed)current.queuedAt??=new Date().toISOString();
      current.assignedTo=account.id;
      if(trialPending(current))current.trial.lastAction={at:new Date().toISOString(),agentId:account.id};
      current.takeoverReason??=current.humanRequested?'visitor_request':'agent_takeover';
    });
    releaseVisitorLane(id);
    return json(res,200,{ok:true});
  }
  if (account && chat.assignedTo!==account.id) return apiError(res,403,'Accept the conversation first');
  if (method==='GET' && !action) return json(res,200,{messages:(account?chat.messages:visitorHistory(chat)).map(m=>presentMessage(m,account,apps.get(chat.app)?.managed)),closed:Boolean(chat.closed),transfers:chat.transfers??0,
    humanRequested:Boolean(chat.humanRequested),reception:reception(chat),appDisabled:!appActive(chat)&&!internalOnly,
    ...(!account&&chat.member&&apps.get(chat.app)?.managed&&apps.get(chat.app)?.assistant&&appActive(chat)?{callbackEnabled:true}:{}),
    ...(account&&retired?{formerSite:true}:{}),
    ...(account?{...(chat.trial?{trial:{topic:chat.trial.topic,source:chat.trial.source,followedUp:Boolean(chat.trial.followedUp),
      pending:trialPending(chat),archived:chat.trial.archived??null,owner:chat.assignedTo,
      canFollow:!chat.closed||chat.messages.some(m=>m.role==='agent'),
      handledAt:chat.trial.archived?.at??chat.trial.followedUp?.at??chat.trial.lastAction?.at??null}}:{}),
      takeoverReason:reason(chat),recipients:state.accounts.filter(a=>a.id!==account.id&&authorized(a,chat)).map(a=>a.id)}:{})});
  if (method!=='POST') return apiError(res,405,'Method not allowed');
  if(action==='feedback'){
    if(account||!chat.member)return apiError(res,403,'Member action required');
    if(chat.closed)return apiError(res,409,'Conversation ended');
    if(!['resolved','needs_help'].includes(data?.value)||typeof data?.messageId!=='string')
      return apiError(res,400,'Choose a feedback response');
    const target=visitorHistory(chat).find(m=>m.id===data.messageId&&m.role==='assistant'&&m.kind==='answer');
    if(!target)return apiError(res,404,'Current answer not found');
    if(target.feedback!==data.value)mutate(next=>{
      const item=next.conversations[id].messages.find(m=>m.id===target.id);
      item.feedback=data.value;
      (item.feedbackEvents??=[]).push({at:new Date().toISOString(),value:data.value});
    });
    return json(res,200,{value:data.value});
  }
  if(action==='trial'){
    if(account)return apiError(res,403,'Visitor action required');
    if(!apps.get(chat.app).trial)return apiError(res,404,'Trial inquiry unavailable');
    if(data?.confirmed!==true||!['catalog','orders','overview'].includes(data.topic)||
       typeof data.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(data.requestId))
      return apiError(res,400,'Review and confirm a trial topic');
    if(chat.trial){
      if(chat.trial.requestId!==data.requestId||chat.trial.topic!==data.topic)
        return apiError(res,409,'A trial inquiry is already recorded for this conversation');
      return json(res,200,{received:true,reception:reception(chat)});
    }
    if(chat.closed)return apiError(res,409,'Conversation ended');
    mutate(next=>{
      const current=next.conversations[id];
      current.trial={requestId:data.requestId,topic:data.topic,source:chat.parent,
        group:chat.app,receivedAt:new Date().toISOString()};
      current.startedAt??=current.trial.receivedAt;
      if(!current.assignedTo)current.queuedAt??=current.trial.receivedAt;
      current.humanRequested=true;
      current.takeoverReason??='visitor_request';
    });
    releaseVisitorLane(id);
    return json(res,201,{received:true,reception:reception(lookup(state.conversations,id))});
  }
  if(action==='follow-up'){
    if(!account)return apiError(res,403,'Agent action required');
    if(!chat.trial)return apiError(res,404,'No trial inquiry in this conversation');
    if(!chat.trial.followedUp){
      if(chat.trial.archived)return apiError(res,409,'Trial inquiry archived');
      if(chat.closed&&!chat.messages.some(m=>m.role==='agent'))return apiError(res,409,'No prior reply; archive with a reason instead');
      mutate(next=>{next.conversations[id].trial.followedUp={at:new Date().toISOString(),agentId:account.id};});
    }
    return json(res,200,{followedUp:true});
  }
  if(action==='trial-archive'){
    if(!account)return apiError(res,403,'Agent action required');
    if(!chat.trial)return apiError(res,404,'No trial inquiry in this conversation');
    if(chat.trial.archived)return json(res,200,{archived:chat.trial.archived});
    if(!trialPending(chat)||!chat.closed)return apiError(res,409,'Archive a pending inquiry only after the chat ends');
    if(!['no_reply_channel','duplicate','no_action'].includes(data?.reason))return apiError(res,400,'Select an archive reason');
    const archived={reason:data.reason,at:new Date().toISOString(),agentId:account.id};
    mutate(next=>{next.conversations[id].trial.archived=archived;});
    return json(res,200,{archived});
  }
  if (action==='human') {
    if(account)return apiError(res,403,'Visitor action required');
    if(chat.closed)return apiError(res,409,'Conversation ended');
    if(!chat.humanRequested&&!chat.assignedTo)mutate(next=>{
      const current=next.conversations[id];
      const now=new Date().toISOString();
      current.startedAt??=now;
      current.queuedAt??=now;
      current.humanRequested=true;
      current.takeoverReason='visitor_request';
    });
    releaseVisitorLane(id);
    const active=lookup(state.conversations,id);
    return json(res,200,{humanRequested:Boolean(active.humanRequested),reception:reception(active)});
  }
  if (action==='knowledge') {
    if (account) return apiError(res,403,'Visitor action required');
    if (chat.closed) return apiError(res,409,'Conversation ended');
    const result=queryKnowledge(knowledgeFile,apps,chat,data);
    if (result.status==='invalid') return apiError(res,400,'Invalid knowledge query');
    return json(res,200,result);
  }
  if (action==='transfer'||action==='close') {
    if (chat.closed&&!(action==='transfer'&&trialPending(chat))) return apiError(res,409,'Conversation ended');
  }
  if (action==='transfer'||action==='close') {
    if (!account) return apiError(res,403,'Agent action required');
    if (action==='transfer') {
      const recipient=state.accounts.find(a=>a.id===data?.recipient&&a.id!==account.id&&authorized(a,chat));
      if (!recipient) return apiError(res,403,'Recipient is not authorized for this app');
      mutate(next=>{
        const active=next.conversations[id];
        if(trialPending(active))active.trial.lastAction={at:new Date().toISOString(),agentId:account.id};
        active.assignedTo=recipient.id;
        active.transfers=(active.transfers??0)+1;
      });
    } else mutate(next=>{
      const current=next.conversations[id];
      current.closed=true;
      if(trialPending(current))current.trial.lastAction={at:new Date().toISOString(),agentId:account.id};
    });
    return json(res,200,{ok:true});
  }
  const role=account?'agent':'visitor';
  if (action==='seen') {
    if (!Array.isArray(data?.ids)) return apiError(res,400,'Message IDs required');
    const ids=new Set(data.ids);
    const visibleToCaller=m=>account?m.role==='visitor':m.role==='agent'||m.role==='assistant';
    if (chat.messages.some(m=>visibleToCaller(m)&&!m.displayed&&ids.has(m.id))) {
      mutate(next=>{
        for (const message of next.conversations[id].messages) {
          if (visibleToCaller(message) && ids.has(message.id)) message.displayed=true;
        }
      });
    }
    return json(res,200,{ok:true});
  }
  if (action==='message') {
    if (typeof data?.text!=='string'||!data.text.trim()||data.text.length>500 ||
        typeof data.requestId!=='string'||!/^([0-9a-f-]{36})$/.test(data.requestId)) return apiError(res,400,'Invalid message');
    const early=!account&&data.ackAfterSave===true;
    // A retry of an already stored visitor question can acknowledge while
    // the first request's assistant work is still queued or running.
    if(early){
      const saved=chat.messages.find(m=>m.role==='visitor'&&m.requestId===data.requestId);
      if(saved)return saved.text===data.text?json(res,200,{message:presentMessage(saved)}):apiError(res,409,'Retry text changed');
    }
    const save=async()=>{
      if(!account&&chat.guestScope&&reception(chat)==='assistant'){
        const identity=await guestIdentity(req,apps.get(chat.app));
        if(identity.status||identity.scope!==chat.guestScope)return guestError(res,identity.status??401);
      }
      if(!account&&chat.member&&apps.get(chat.app)?.managed){
        const row=apps.get(chat.app);
        if(formerSite(chat,row))return memberError(res,401);
        const identity=await memberIdentity(req,row,chat.parent);
        if(identity.status||identity.row.org!==chat.org||identity.member!==chat.member)return memberError(res,identity.status??401);
        if(!memberSnapshotCurrent(identity))return memberError(res,503);
      }
      const active=lookup(state.conversations,id);
      if(!active)return apiError(res,409,'Conversation ended');
      if(!appActive(active))return apiError(res,410,'Application unavailable');
      if(!account&&!active.member&&lookup(state.guests,token)!==id)return apiError(res,401,'Not a conversation member');
      const prior=active.messages.find(m=>m.requestId===data.requestId&&m.role===role&&
        (!account||m.agentId===account.id));
      if(prior){
        if(prior.text!==data.text)return apiError(res,409,'Retry text changed');
        return json(res,200,{message:presentMessage(prior,account)});
      }
      if(active.closed)return apiError(res,409,'Conversation ended');
      // Save the question before yielding to evidence selection. Agent actions
      // do not take the visitor write lock, and can already see the question.
      const message={id:randomUUID(),requestId:data.requestId,role,text:data.text,displayed:false,
        ...(account?{agentId:account.id}:active.member&&reception(active)==='assistant'?{selfHelpAt:new Date().toISOString()}:{} )};
      const manual=!account&&!active.assignedTo&&reception(active)==='manual';
      mutate(next=>{
        const current=next.conversations[id];
        if(!account){
          const now=new Date().toISOString();
          current.startedAt??=now;
          if(manual)current.queuedAt??=now;
        }
        if(account&&trialPending(current))current.trial.lastAction={at:new Date().toISOString(),agentId:account.id};
        current.messages.push(message);
      });
      if(early)json(res,201,{message:presentMessage(message)});
      if(!account&&reception(active)==='assistant'){
        const language=data.language==='sw'?'sw':'en';
        const query={language,question:message.text};
        const registration=apps.get(active.app), gate=registration?.autoReplyGate??0;
        const intent=active.member?memberIntent(message.text):'guide';
        const matches=intent==='guide'?eligibleEvidence(active,query):[];
        let selected=intent!=='guide'||(active.member&&matches.length>1)
          ? {kind:'fallback',text:memberGuidance[intent==='data'?'data':'clarify'][language]}
          : await decideReply(matches,{...assistantOptions,minimal:Boolean(active.member)});
        const latestApp=apps.get(active.app);
        const verified=active.member?await memberIdentity(req,latestApp,active.parent):null;
        const allowed=active.member?
          verified.member===active.member&&verified.row?.org===active.org&&memberSnapshotCurrent(verified):
          (!active.guestScope||(await guestIdentity(req,latestApp)).scope===active.guestScope)&&
            lookup(state.guests,token)===id;
        const current=lookup(state.conversations,id);
        if(allowed&&current&&(!active.member||current.member===active.member&&apps.get(active.app)===verified.row)&&reception(current)==='assistant'&&
          (!registration.managed||(apps.get(active.app)?.autoReplyGate??0)===gate)){
          // Reopen the catalog immediately before the synchronous commit.
          // Compare the evidence for this same question, scope and language.
          if(selected.kind==='answer'){
            const fresh=eligibleEvidence(current,query);
            const e=fresh[0];
            if(fresh.length!==1||e.id!==selected.entryId||e.language!==language){
              selected={kind:'fallback'};
            }else if(registration.managed&&!active.member){
              // The selector chose this entry, not its wording. Use only
              // the currently published matching snapshot of the same entry.
              selected={kind:'answer',entryId:e.id,text:e.answer,source:e.source,version:e.version};
            }else if(e.answer!==selected.text||e.source!==selected.source||e.version!==selected.version){
              selected={kind:'fallback'};
            }
          }
          const gapTopic=selected.kind==='answer'?undefined:
            intent==='data'?'business_data':intent==='clarify'||matches.length>1?'clarification':
            matches.length===1?'unavailable':'no_match';
          const q=message.text.normalize('NFKC').toLowerCase();
          const knowledgeArea=gapTopic==='no_match'||gapTopic==='clarification'?
            /\b(?:balance|balances|debt|salio|madeni)\b/u.test(q)?'balances':
            /\b(?:orders?|agizo|maagizo)\b/u.test(q)?'orders':'other':undefined;
          const answer={id:randomUUID(),role:'assistant',displayed:false,language,...selected,
            ...(active.member?{memberReplyGate:gate,insightAt:new Date().toISOString(),gapTopic,knowledgeArea}:{}),
            text:selected.text??(active.member?memberFallback:fallbackText)[language],replyTo:message.id};
          try {mutate(next=>{next.conversations[id].messages.push(answer);});}
          catch {console.error('Automatic reply was not saved. The visitor question is already recorded.');}
        }
      }
      // A later handoff or close cannot invalidate a persisted question.
      if(!early)return json(res,201,{message:presentMessage(message,account)});
    };
    return !account&&reception(chat)==='assistant'?await orderedVisitorWrite(id,save):await save();
  }
  return apiError(res,404,'Not found');
}
