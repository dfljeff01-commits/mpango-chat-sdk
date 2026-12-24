import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const file=process.env.CHAT_STATE_FILE ? resolve(process.env.CHAT_STATE_FILE) : null;
function fresh() {
  return {
    version:1,
    accounts:[
      {id:'cedar-sales',org:'Cedar',apps:['local_html','local_react','local_handoff'],code:randomUUID()},
      {id:'cedar-shop-only',org:'Cedar',apps:['local_html'],code:randomUUID()},
      {id:'harbor-support',org:'Harbor',apps:['local_harbor'],code:randomUUID()},
      {id:'cedar-observer',org:'Cedar',apps:[],code:randomUUID()},
      {id:'cedar-handoff',org:'Cedar',apps:['local_html','local_react','local_handoff'],code:randomUUID()}
    ],
    guests:{}, agents:{}, conversations:{}
  };
}
function load() {
  if (!file) return fresh();
  try {
    const saved=JSON.parse(readFileSync(file,'utf8'));
    if (saved.version!==1 || !Array.isArray(saved.accounts) || !saved.guests ||
        !saved.agents || !saved.conversations) throw new Error('Unknown state format');
    for (const fixture of fresh().accounts) {
      const prior=saved.accounts.find(a=>a.id===fixture.id);
      if (prior) Object.assign(prior,{org:fixture.org,apps:fixture.apps});
      else saved.accounts.push(fixture);
    }
    return saved;
  } catch (err) {
    if (err.code==='ENOENT') return fresh();
    throw err;
  }
}
export let state=load();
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
