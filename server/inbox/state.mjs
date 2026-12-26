import { fixtureSeats, setupOrganizations, mountManaged, apps } from './apps.mjs';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const file=process.env.CHAT_STATE_FILE ? resolve(process.env.CHAT_STATE_FILE) : null;
function fresh() {
  return {
    version:1,
    accounts:fixtureSeats.map(a=>({...a,code:randomUUID()})),
    guests:{}, agents:{}, conversations:{}
  };
}
function load() {
  if (!file) return fresh();
  try {
    const saved=JSON.parse(readFileSync(file,'utf8'));
    if (saved.version!==1 || !Array.isArray(saved.accounts) || !saved.guests ||
        !saved.agents || !saved.conversations) throw new Error('Unknown state format');
    const previous=saved.accounts;
    const extra=[];
    if(setupOrganizations.size)for(const shop of saved.setupShops??[]){
      if(!/^[a-z][a-z0-9-]{2,14}$/.test(shop.org)||setupOrganizations.has(shop.org)||
        !Array.isArray(shop.seats)||shop.seats.length<2||new Set(shop.seats).size!==shop.seats.length||
        shop.seats.some(id=>!new RegExp('^'+shop.org+'-[a-z][a-z0-9-]{1,14}$').test(id)||fixtureSeats.some(s=>s.id===id)||extra.some(s=>s.id===id)))
        throw Error('Invalid saved shop');
      setupOrganizations.set(shop.org,shop.seats);
      for(const id of shop.seats)extra.push({id,org:shop.org,apps:[]});
    }
    saved.accounts=[...fresh().accounts,...extra].map(fixture=>{
      const prior=saved.accounts.find(a=>a.id===fixture.id&&a.org===fixture.org);
      return {...fixture,code:prior?.code??fixture.code??randomUUID()};
    });
    for(const [token,id] of Object.entries(saved.agents))
      if(!saved.accounts.some(a=>a.id===id&&previous.some(old=>old.id===id&&old.org===a.org)))delete saved.agents[token];
    return saved;
  } catch (err) {
    if (err.code==='ENOENT') return fresh();
    throw err;
  }
}
export let state=load();
if(setupOrganizations.size){
  state.setupAdmins=Object.fromEntries([...setupOrganizations.keys()].map(org=>[org,state.setupAdmins?.[org]??randomUUID()]));
  state.managedApps??=[];
  state.setupShops??=[];
  if(process.env.CHAT_ONBOARD==='1')state.setupOperator??=randomUUID();
  for(const app of state.managedApps){
    const seats=setupOrganizations.get(app.org);
    if(!seats||!seats.includes(app.team)||(app.backup&&!seats.includes(app.backup))||apps.has(app.id))throw Error('Invalid saved setup application');
    for(const seat of [app.team,...(app.backup?[app.backup]:[])])state.accounts.find(a=>a.id===seat&&a.org===app.org).apps.push(app.id);
    mountManaged(app);
  }
}
// Single writer. Swap memory only after a successful atomic replacement.
// The local demo supports one backend process per file, not concurrent workers.
export function mutate(fn) {
  const next=structuredClone(state);
  const result=fn(next);
  if (file) {
    mkdirSync(dirname(file),{recursive:true,mode:0o700});
    const temporary=file+'.'+randomUUID()+'.tmp';
    writeFileSync(temporary, JSON.stringify(next), {mode:0o600,flag:'wx',flush:true});
    renameSync(temporary,file);
  }
  state=next;
  return result;
}
if (file) mutate(()=>{});
