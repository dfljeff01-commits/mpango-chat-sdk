import {randomUUID} from 'node:crypto';
import {apps,embed,loopback,mountManaged,setupOrganizations} from './apps.mjs';
import {state,mutate} from './state.mjs';

const sessions=new Map();
const view=row=>({...row,...embed(row.id)});
const appId=/^[a-z][a-z0-9_-]{2,29}$/;
export async function setup(req,res,path,{json,body,apiError}){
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
  if(path==='/api/setup/apps'&&method==='GET')
    return json(res,200,{org,teams,apps:state.managedApps.filter(a=>a.org===org).map(view)});
  if(path==='/api/setup/apps'&&method==='POST'){
    const {title,slug,origin,team,locale}=await body(req);
    if(typeof title!=='string'||!title.trim()||title.trim().length>80)return apiError(res,400,'Enter an application name from 1 to 80 characters.');
    if(typeof slug!=='string'||!appId.test(slug))return apiError(res,400,'Use 3–30 lowercase letters, digits, hyphens or underscores for the app ID; start with a letter.');
    const id=org+'_'+slug;
    if(!teams.includes(team))return apiError(res,400,'Choose a receiving group from this shop’s list.');
    if(!['en','sw'].includes(locale))return apiError(res,400,'Choose English or Kiswahili.');
    try{loopback(origin);}catch{return apiError(res,400,'Use the exact site origin: http://127.0.0.1:PORT, without a path or trailing slash.');}
    if(apps.has(id))return apiError(res,409,'That app ID is already in use. Choose another ID.');
    if(state.managedApps.filter(a=>a.org===org).length>=20)return apiError(res,409,'This shop has reached the 20-app demo limit.');
    const row={id,org,title:title.trim(),origin,team,locale,enabled:false};
    mutate(next=>{
      next.managedApps.push(row);
      next.accounts.find(a=>a.org===org&&a.id===team).apps.push(id);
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
  return apiError(res,404,'Setup action not found.');
}
