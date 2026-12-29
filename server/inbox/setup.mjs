import {randomUUID} from 'node:crypto';
import {apps,embed,loopback,mountManaged,setupOrganizations,fixtureSeats} from './apps.mjs';
import {insightsReport,usageReport,hasActivity,trialPending,needsHuman} from './usage.mjs';
import {knowledgePair} from './knowledge.mjs';
import {state,mutate} from './state.mjs';

const sessions=new Map();
const fields=['title','en','sw','color','dock'];
const defaults=row=>({title:row.title,en:'Welcome! How can we help?',sw:'Karibu! Tunaweza kukusaidiaje?',color:'#0a504a',dock:'right'});
const history=row=>row.brandHistory??[{version:1,values:defaults(row),actor:null,at:null,changed:[],action:'initial'}];
const openWork=c=>(!c.closed&&hasActivity(c)&&needsHuman(c))||trialPending(c);
const view=row=>({...row,...embed(row.id),brandHistory:history(row),pendingCount:Object.values(state.conversations).filter(c=>c.app===row.id&&c.org===row.org&&openWork(c)).length});
export async function onboard(req,res,{json,body,apiError}){
  if(process.env.CHAT_ONBOARD!=='1'||!setupOrganizations.size)return apiError(res,404,'Local merchant onboarding is disabled.');
  if(req.method!=='POST')return apiError(res,405,'Use the operator form.');
  const {passcode,org,first,backup}=await body(req);
  if(!state.setupOperator||passcode!==state.setupOperator)return apiError(res,401,'Use the local operator code.');
  if(typeof org!=='string'||!/^[a-z][a-z0-9-]{2,14}$/.test(org)||
    ![first,backup].every(x=>typeof x==='string'&&/^[a-z][a-z0-9-]{1,14}$/.test(x))||first===backup)
    return apiError(res,400,'Use a 3–15 character shop slug and two different seat slugs, starting with a letter.');
  const ids=[org+'-'+first,org+'-'+backup];
  if(setupOrganizations.has(org)||[...apps.values()].some(a=>a.org===org)||
    ids.some(id=>fixtureSeats.some(s=>s.id===id)||state.accounts.some(s=>s.id===id)))
    return apiError(res,409,'A shop or seat with this name already exists.');
  if(state.setupShops.length>=20)return apiError(res,409,'Local shop limit reached.');
  const admin=randomUUID(), seats=ids.map(id=>({id,code:randomUUID(),org,apps:[]}));
  mutate(next=>{
    next.setupShops.push({org,seats:ids,createdAt:new Date().toISOString()});
    next.setupAdmins[org]=admin;
    next.accounts.push(...seats);
  });
  setupOrganizations.set(org,ids);
  return json(res,201,{org,admin,seats:seats.map(({id,code})=>({id,code}))});
}
function brandValues(raw){
  if(!raw||!['title','en','sw'].every(key=>typeof raw[key]==='string'&&raw[key].trim()&&raw[key].trim().length<=(key==='title'?80:480))||
    !/^#[0-9a-f]{6}$/i.test(raw.color??'')||!['left','right'].includes(raw.dock)) return;
  return Object.fromEntries(fields.map(key=>[key,key==='color'?raw[key].toLowerCase():raw[key].trim()]));
}
export function publicBrand(row){
  if(!row.managed)return;
  const b=history(row).at(-1).values;
  const luminance=[1,3,5].map(i=>parseInt(b.color.slice(i,i+2),16)/255)
    .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  return {...b,ink:luminance>.179?'#000':'#fff'};
}
const appId=/^[a-z][a-z0-9_-]{2,29}$/;
export async function setup(req,res,path,{json,body,apiError,query}){
  const method=req.method;
  if(!setupOrganizations.size)return apiError(res,503,'Ask the operator to prepare the local setup demo.');
  if(path==='/api/setup/login'&&method==='POST'){
    const {passcode}=await body(req);
    const org=[...setupOrganizations.keys()].find(x=>state.setupAdmins[x]===passcode);
    if(!org)return apiError(res,401,'Use the administrator code provided for your own shop.');
    const now=Date.now();
    for(const [token,session] of sessions)if(session.until<=now)sessions.delete(token);
    const token=randomUUID();
    sessions.set(token,{org,until:now+3600000});
    return json(res,200,{token});
  }
  const token=req.headers.authorization?.match(/^Bearer ([a-f0-9-]{36})$/)?.[1];
  const operator=sessions.get(token);
  if(!operator||operator.until<=Date.now())return apiError(res,401,'Sign in as your shop administrator.');
  const {org}=operator,teams=setupOrganizations.get(org);
  if(path==='/api/setup/logout'&&method==='POST'){
    sessions.delete(token);return json(res,200,{ok:true});
  }
  if(path==='/api/setup/insights'&&method==='GET'){
    const data=insightsReport(state,org,query);
    if(data.missing)return apiError(res,404,'Choose an application from your shop.');
    if(data.error)return apiError(res,400,data.error);
    return json(res,200,data);
  }
  if(path==='/api/setup/usage'&&method==='GET'){
    const data=usageReport(state,org,query);
    if(data.missing)return apiError(res,404,'Choose an application from your shop.');
    if(data.error)return apiError(res,400,data.error);
    return json(res,200,data);
  }
  if(path==='/api/setup/apps'&&method==='GET')
    return json(res,200,{org,teams,apps:state.managedApps.filter(a=>a.org===org).map(view)});
  if(path==='/api/setup/apps'&&method==='POST'){
    const {title,slug,origin,team,locale,backup,trial,supportMode='anonymous'}=await body(req);
    if(typeof title!=='string'||!title.trim()||title.trim().length>80)return apiError(res,400,'Enter an application name from 1 to 80 characters.');
    if(typeof slug!=='string'||!appId.test(slug))return apiError(res,400,'Use 3–30 lowercase letters, digits, hyphens or underscores for the app ID; start with a letter.');
    const id=org+'_'+slug;
    if(!teams.includes(team))return apiError(res,400,'Choose a receiving group from this shop’s list.');
    if(backup&&(!teams.includes(backup)||backup===team))return apiError(res,400,'Choose a different backup agent from this shop.');
    if(trial!==undefined&&trial!=='on')return apiError(res,400,'Choose whether to offer trial inquiries.');
    if(!['anonymous','member'].includes(supportMode)||supportMode==='member'&&trial)
      return apiError(res,400,'Choose an anonymous website or manual signed-in help without trial inquiries.');
    if(!['en','sw'].includes(locale))return apiError(res,400,'Choose English or Kiswahili.');
    try{loopback(origin);}catch{return apiError(res,400,'Use the exact site origin: http://127.0.0.1:PORT, without a path or trailing slash.');}
    if(apps.has(id))return apiError(res,409,'That app ID is already in use. Choose another ID.');
    if(state.managedApps.filter(a=>a.org===org).length>=20)return apiError(res,409,'This shop has reached the 20-app demo limit.');
    const row={id,org,title:title.trim(),origin,team,locale,enabled:false,...(supportMode==='member'?{supportMode}:{}),...(backup?{backup}:{}),...(trial==='on'?{trial:true}:{})};
    row.brandHistory=[{...history(row)[0],actor:org+' administrator',at:new Date().toISOString()}];
    mutate(next=>{
      next.managedApps.push(row);
      for(const seat of [team,...(backup?[backup]:[])])next.accounts.find(a=>a.org===org&&a.id===seat).apps.push(id);
    });
    mountManaged(row);
    return json(res,201,view(row));
  }
  if(path==='/api/setup/knowledge'&&method==='POST'){
    const {id,action,entryId,values,version,revision,enabled}=await body(req,12288);
    const own=state.managedApps.find(a=>a.org===org&&a.id===id);
    if(!own)return apiError(res,404,'Choose an application from your shop.');
    if(revision!==(own.knowledgeRevision??0))return apiError(res,409,'Knowledge changed. Reload setup before editing again.');
    const entries=structuredClone(own.managedKnowledge??[]);
    const updated={...own,managedKnowledge:entries,knowledgeRevision:revision+1};
    if(action==='toggle'){
      if(typeof enabled!=='boolean')return apiError(res,400,'Choose Enable or Disable.');
      updated.assistant=enabled;
      if(enabled!==(own.assistant===true))updated.autoReplyGate=(own.autoReplyGate??0)+1;
    }else{
      if(typeof entryId!=='string'||!/^[a-z][a-z0-9-]{2,23}$/.test(entryId))return apiError(res,400,'Use a 3–24 character entry ID.');
      let entry=entries.find(x=>x.id===entryId);
      if(action==='draft'){
        const draft=knowledgePair(values);
        if(!draft)return apiError(res,400,'Both languages need a question, answer and source. Add at most five aliases each.');
        if(!entry){
          if(entries.length>=20)return apiError(res,409,'This app has reached the local knowledge limit.');
          entry={id:entryId,versions:[]};entries.push(entry);
        }
        entry.draft=draft;
      }else{
        if(!entry)return apiError(res,404,'Choose an entry first.');
        const active=entry.versions.at(-1);
        let snapshot;
        if(action==='publish'){
          if(!entry.draft)return apiError(res,409,'Save a draft before publishing.');
          snapshot=entry.draft;delete entry.draft;
        }else if(action==='withdraw'){
          if(!active?.values)return apiError(res,409,'No published entry to withdraw.');
          snapshot=null;
        }else if(action==='restore'){
          snapshot=entry.versions.find(v=>v.number===version)?.values;
          if(!snapshot)return apiError(res,400,'Choose an earlier published version.');
        }else return apiError(res,400,'Choose a knowledge action.');
        entry.versions.push({number:(active?.number??0)+1,action,values:snapshot,at:new Date().toISOString(),actor:org+' administrator'});
        entry.versions=entry.versions.slice(-20);
      }
    }
    mutate(next=>{next.managedApps[next.managedApps.findIndex(a=>a.id===id)]=updated;});
    mountManaged(updated);
    return json(res,200,view(updated));
  }
  if(path==='/api/setup/routing'&&method==='POST'){
    const {id,origin,team,backup,revision}=await body(req);
    const own=state.managedApps.find(a=>a.org===org&&a.id===id);
    if(!own)return apiError(res,404,'Choose an application from your shop.');
    if(revision!==(own.routingRevision??0))return apiError(res,409,'Routing changed. Reload setup and try again.');
    if(!teams.includes(team)||typeof backup!=='string'||(backup&&(!teams.includes(backup)||backup===team)))
      return apiError(res,400,'Choose different receiving and backup seats from your shop.');
    try{loopback(origin);}catch{return apiError(res,400,'Use an exact loopback origin without a trailing slash or path.');}
    if(origin===own.origin&&team===own.team&&backup===(own.backup??''))return json(res,200,view(own));
    const at=new Date().toISOString(), actor=org+' administrator', permitted=new Set([team,...(backup?[backup]:[])]);
    // When the named primary changes, that seat's work follows the new primary,
    // even when the outgoing seat remains eligible as an explicit backup.
    const moved=Object.values(state.conversations).filter(c=>c.app===id&&c.org===org&&openWork(c)&&
      c.assignedTo&&(!permitted.has(c.assignedTo)||(own.team!==team&&c.assignedTo===own.team)));
    const updated={...own,origin,team,backup,routingRevision:revision+1,
      ...(origin!==own.origin?{autoReplyGate:(own.autoReplyGate??0)+1}:{}),
      routingHistory:[...(own.routingHistory??[]),{at,actor,from:{origin:own.origin,team:own.team,backup:own.backup??''},
        to:{origin,team,backup},handoffs:moved.map(c=>({id:c.id,from:c.assignedTo,to:team}))}].slice(-50)};
    mutate(next=>{
      next.managedApps[next.managedApps.findIndex(a=>a.id===id)]=updated;
      for(const seat of next.accounts.filter(a=>a.org===org)){
        seat.apps=seat.apps.filter(app=>app!==id);
        if(permitted.has(seat.id))seat.apps.push(id);
      }
      for(const c of moved){
        const thread=next.conversations[c.id];
        thread.assignedTo=team;
        thread.transfers=(thread.transfers??0)+1;
        if(trialPending(thread))thread.trial.lastAction={at,agentId:actor};
      }
    });
    mountManaged(updated);return json(res,200,view(updated));
  }
  if(path==='/api/setup/availability'&&method==='POST'){
    const {id,enabled}=await body(req);
    const own=state.managedApps.find(a=>a.org===org&&a.id===id);
    if(!own)return apiError(res,404,'Choose an application from your shop.');
    if(typeof enabled!=='boolean')return apiError(res,400,'Choose Enable or Disable.');
    if(enabled===own.enabled)return json(res,200,view(own));
    const at=new Date().toISOString(), actor=org+' administrator';
    const updated={...own,enabled,autoReplyGate:(own.autoReplyGate??0)+1,availabilityHistory:[...(own.availabilityHistory??[]),{enabled,at,actor}].slice(-50)};
    mutate(next=>{
      next.managedApps[next.managedApps.findIndex(a=>a.id===id)]=updated;
      if(!enabled)for(const c of Object.values(next.conversations).filter(c=>c.org===org&&c.app===id&&openWork(c)&&!c.assignedTo)){
        c.assignedTo=own.team;
        c.takeoverReason??='agent_takeover';
        if(trialPending(c))c.trial.lastAction={at,agentId:actor};
      }
    });
    mountManaged(updated);
    return json(res,200,view(updated));
  }
  if(path==='/api/setup/brand'&&method==='POST'){
    const {id,action,values,version,revision}=await body(req);
    const own=state.managedApps.find(a=>a.org===org&&a.id===id);
    if(!own)return apiError(res,404,'Choose an application from your shop.');
    if(revision!==(own.brandRevision??0))return apiError(res,409,'Brand settings changed. Reload setup and try again.');
    const versions=history(own), current=versions.at(-1), updated={...own,brandRevision:revision+1};
    if(action==='save'){
      updated.brandDraft=brandValues(values);
      if(!updated.brandDraft)return apiError(res,400,'Enter a name, both welcome messages, a valid color and a dock direction.');
    }else if(action==='publish'||action==='restore'){
      const old=action==='restore'?versions.find(v=>v.version===version&&v!==current):null;
      const next=action==='publish'?own.brandDraft:old?.values;
      if(!next)return apiError(res,400,'Save a draft to publish or choose an earlier version.');
      const changed=fields.filter(key=>next[key]!==current.values[key]);
      if(!changed.length)return apiError(res,409,'This brand is already published.');
      updated.brandHistory=[...versions,{version:current.version+1,values:next,changed,
        actor:org+' administrator',at:new Date().toISOString(),action,...(old?{restoredFrom:old.version}:{})}].slice(-50);
      if(action==='publish')delete updated.brandDraft;
    }else return apiError(res,400,'Choose Save draft, Publish saved draft or Restore.');
    mutate(next=>{next.managedApps[next.managedApps.findIndex(a=>a.id===id)]=updated;});
    mountManaged(updated);
    return json(res,200,view(updated));
  }
  return apiError(res,404,'Setup action not found.');
}
