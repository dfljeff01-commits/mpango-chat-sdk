import {randomUUID} from 'node:crypto';
import {apps,embed,loopback,mountManaged,setupOrganizations} from './apps.mjs';
import {usageReport} from './usage.mjs';
import {state,mutate} from './state.mjs';

const sessions=new Map();
const fields=['title','en','sw','color','dock'];
const defaults=row=>({title:row.title,en:'Welcome! How can we help?',sw:'Karibu! Tunaweza kukusaidiaje?',color:'#0a504a',dock:'right'});
const history=row=>row.brandHistory??[{version:1,values:defaults(row),actor:null,at:null,changed:[],action:'initial'}];
const view=row=>({...row,...embed(row.id),brandHistory:history(row)});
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
  if(path==='/api/setup/usage'&&method==='GET'){
    const data=usageReport(state,org,query);
    if(data.missing)return apiError(res,404,'Choose an application from your shop.');
    if(data.error)return apiError(res,400,data.error);
    return json(res,200,data);
  }
  if(path==='/api/setup/apps'&&method==='GET')
    return json(res,200,{org,teams,apps:state.managedApps.filter(a=>a.org===org).map(view)});
  if(path==='/api/setup/apps'&&method==='POST'){
    const {title,slug,origin,team,locale,backup,trial}=await body(req);
    if(typeof title!=='string'||!title.trim()||title.trim().length>80)return apiError(res,400,'Enter an application name from 1 to 80 characters.');
    if(typeof slug!=='string'||!appId.test(slug))return apiError(res,400,'Use 3–30 lowercase letters, digits, hyphens or underscores for the app ID; start with a letter.');
    const id=org+'_'+slug;
    if(!teams.includes(team))return apiError(res,400,'Choose a receiving group from this shop’s list.');
    if(backup&&(!teams.includes(backup)||backup===team))return apiError(res,400,'Choose a different backup agent from this shop.');
    if(trial!==undefined&&trial!=='on')return apiError(res,400,'Choose whether to offer trial inquiries.');
    if(!['en','sw'].includes(locale))return apiError(res,400,'Choose English or Kiswahili.');
    try{loopback(origin);}catch{return apiError(res,400,'Use the exact site origin: http://127.0.0.1:PORT, without a path or trailing slash.');}
    if(apps.has(id))return apiError(res,409,'That app ID is already in use. Choose another ID.');
    if(state.managedApps.filter(a=>a.org===org).length>=20)return apiError(res,409,'This shop has reached the 20-app demo limit.');
    const row={id,org,title:title.trim(),origin,team,locale,enabled:false,...(backup?{backup}:{}),...(trial==='on'?{trial:true}:{})};
    row.brandHistory=[{...history(row)[0],actor:org+' administrator',at:new Date().toISOString()}];
    mutate(next=>{
      next.managedApps.push(row);
      for(const seat of [team,...(backup?[backup]:[])])next.accounts.find(a=>a.org===org&&a.id===seat).apps.push(id);
    });
    mountManaged(row);
    return json(res,201,view(row));
  }
  if(path==='/api/setup/availability'&&method==='POST'){
    const {id,enabled}=await body(req);
    const own=state.managedApps.find(a=>a.org===org&&a.id===id);
    if(!own)return apiError(res,404,'Choose an application from your shop.');
    if(typeof enabled!=='boolean')return apiError(res,400,'Choose Enable or Disable.');
    const updated={...own,enabled};
    mutate(next=>{next.managedApps[next.managedApps.findIndex(a=>a.id===id)]=updated;});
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
