import { readFileSync } from 'node:fs';

export const localService='http://127.0.0.1:4184';
const defaultApp=(org,port)=>({org,parents:['http://127.0.0.1:'+port],enabled:true});
export const apps=new Map([
  ['local_html',defaultApp('Cedar',4183)], ['local_handoff',defaultApp('Cedar',4186)],
  ['local_react',defaultApp('Cedar',4175)], ['local_harbor',defaultApp('Harbor',4183)]
]);
export const fixtureSeats=[
  {id:'cedar-sales',org:'Cedar',apps:['local_html','local_react','local_handoff']},
  {id:'cedar-shop-only',org:'Cedar',apps:['local_html']},
  {id:'harbor-support',org:'Harbor',apps:['local_harbor']},
  {id:'cedar-observer',org:'Cedar',apps:[]},
  {id:'cedar-handoff',org:'Cedar',apps:['local_html','local_react','local_handoff']}
];
const slug=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(x);
export function loopback(value){
  const u=new URL(value);
  if(u.origin!==value||!u.port||u.hostname!=='127.0.0.1'||u.origin===localService||u.protocol!=='http:')
    throw Error('Expected an explicit http://127.0.0.1:PORT origin');
  return u.origin;
}
export function addConfiguredApps(file){
  const raw=readFileSync(file,'utf8');
  if(Buffer.byteLength(raw)>65536)throw Error('App config exceeds 64 KiB');
  const doc=JSON.parse(raw);
  if(doc?.schema!==1||!Array.isArray(doc.apps)||doc.apps.length>24)throw Error('Invalid app config');
  const known=new Set([...apps.keys(),'public_demo']);
  const groups=new Map(fixtureSeats.map(a=>[a.id,a.org]));
  for(const a of doc.apps){
    if(!slug(a?.id)||known.has(a.id)||!slug(a.org)||typeof a.title!=='string'||!a.title.trim()||a.title.length>80||
      (a.trial!==undefined&&typeof a.trial!=='boolean')||!['en','sw'].includes(a.locale)||typeof a.enabled!=='boolean'||typeof a.assistant!=='boolean'||!slug(a.knowledgeScope)||
      !Array.isArray(a.parents)||a.parents.length<1||a.parents.length>8||
      !Array.isArray(a.team)||a.team.length<1||a.team.length>8||new Set(a.team).size!==a.team.length||
      !a.team.every(id=>slug(id)&&(!groups.has(id)||groups.get(id)===a.org)))
      throw Error('Invalid application or receiving group');
    const parents=a.parents.map(loopback);
    if(new Set(parents).size!==parents.length)throw Error('Duplicate origin');
    if(a.memberOrigin!==undefined&&(!parents.includes(a.memberOrigin)||a.trial||a.assistant))
      throw Error('Member help needs a registered session authority and manual mode');
    if(a.guestOrigin!==undefined&&(!parents.includes(a.guestOrigin)||a.memberOrigin))
      throw Error('Guest scope needs a separate registered application and session authority');
    known.add(a.id);
    const row={id:a.id,org:a.org,title:a.title,locale:a.locale,enabled:a.enabled,assistant:a.assistant,
      knowledgeScope:a.knowledgeScope,trial:a.trial===true,memberOrigin:a.memberOrigin,guestOrigin:a.guestOrigin,parents,custom:true};
    apps.set(a.id,row);
    for(const id of a.team){
      groups.set(id,a.org);
      let seat=fixtureSeats.find(x=>x.id===id);
      if(!seat)fixtureSeats.push(seat={id,org:a.org,apps:[]});
      seat.apps.push(a.id);
    }
  }
}
if(process.env.CHAT_APPS_FILE)addConfiguredApps(process.env.CHAT_APPS_FILE);
export const setupOrganizations=process.env.CHAT_SETUP==='1'&&process.env.CHAT_STATE_FILE ?
  new Map([['alder',['alder-care','alder-orders']],['willow',['willow-care']]]) : new Map();
for(const [org,seats] of setupOrganizations)for(const id of seats){
  if(fixtureSeats.some(x=>x.id===id))throw Error('Setup fixture conflicts with a static seat');
  fixtureSeats.push({id,org,apps:[]});
}
export function mountManaged(row){
  const member=row.supportMode==='member';
  apps.set(row.id,{...row,managed:true,custom:true,assistant:!member&&row.assistant===true,trial:!member&&row.trial===true,
    ...(member?{memberOrigin:row.origin}:{}),knowledgeScope:row.id,parents:[row.origin]});
}

export function embed(app){
  const row=apps.get(app);
  if(!row?.custom)throw Error('Expected a configured application');
  return publicEmbed(app,row.locale,row.memberOrigin?'host':row.guestOrigin?'guest':null);
}

export function publicEmbed(app,locale,mode){
  const query=new URLSearchParams({appId:app,mode:'human',locale});
  const url=localService+'/v1/widget.js?'+query;
  const marker=mode?' data-mpango-session="/saas/'+(mode==='guest'?'guest-session':'chat-session')+'"':'';
  return {html:'<script async'+marker+' src="'+url.replaceAll('&','&amp;')+'"></script>',react:mode?url+'&session='+mode:url};
}
