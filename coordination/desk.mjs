// This file stays pinned at the bootstrap revision. Never run a fetched copy automatically.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID, verify } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const project = 'dfljeff01-commits/mpango-chat-sdk';
const remote = 'https://github.com/' + project + '.git';
const key = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAs3Bz4gHvXsGzFIA8d4miNYrivg2uEBqniHXZoKDJDcI=\n-----END PUBLIC KEY-----';
const [cmd, role, id, outcome, filename] = process.argv.slice(2);
const roles = ['MJ', 'LEE'];
const check = (ok, why) => { if (!ok) throw new Error(why); };
const hash = data => createHash('sha256').update(data).digest('hex');
const out = data => console.log(JSON.stringify(data, null, 2));
const sha = s => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s);
const env = { ...process.env, GIT_TERMINAL_PROMPT:'0', GIT_NO_REPLACE_OBJECTS:'1',
  GIT_AUTHOR_NAME:'Chat coordination', GIT_COMMITTER_NAME:'Chat coordination',
  GIT_AUTHOR_EMAIL:'chat-bot@users.noreply.github.com', GIT_COMMITTER_EMAIL:'chat-bot@users.noreply.github.com' };
const gitAt=(...args)=>gitAtRaw(...args).trimEnd();
function gitAtRaw(cwd, ...args) {
  return execFileSync('git', ['-c','core.hooksPath=' + join(root,'.git','disabled-hooks'), ...args],
    { cwd, env, encoding:'utf8', timeout:120000, maxBuffer:4*1024*1024, stdio:['ignore','pipe','pipe'] });
}
const git = (...args) => gitAt(root, ...args);
const local = join(root, '.git', 'chat-desk');
const origin = name => 'refs/remotes/origin/chat/' + name;
const refs = new Map();
const get = name => refs.get(origin(name));
const read = name => existsSync(name) ? JSON.parse(readFileSync(name, 'utf8')) : {};
function save(name, value) {
  const temp = name + '.' + randomUUID();
  writeFileSync(temp, JSON.stringify(value), { flag:'wx' });
  renameSync(temp, name);
}
function sync() {
  check(git('remote','get-url','origin') === remote && git('remote','get-url','--push','--all','origin') === remote,
    'Expected canonical HTTPS origin for ' + project);
  git('fetch','--atomic','--no-tags','--no-recurse-submodules','--prune','origin',
      '+refs/heads/chat/*:refs/remotes/origin/chat/*');
  for (const line of git('for-each-ref','--format=%(refname) %(objectname)','refs/remotes/origin/chat/').split('\n')) {
    const [ref, oid] = line.split(' ');
    refs.set(ref, oid);
  }
  const tip = get('dispatch');
  check(sha(tip), 'Missing dispatch');
  const file = p => git('show',tip + ':coordination/' + p);
  const data = file('queue.json') + '\n';
  check(verify(null, Buffer.from(data), key, Buffer.from(file('queue.sig'),'base64')), 'Invalid CTO signature');
  const q = JSON.parse(data);
  check(q.repository === project && q.version === 1 && Number.isSafeInteger(q.sequence) && q.sequence > 0 && Array.isArray(q.jobs), 'Invalid queue');
  mkdirSync(local,{recursive:true});
  const saved = join(local, 'last.json');
  const prev = read(saved);
  check(!prev.sequence || q.sequence > prev.sequence || (q.sequence === prev.sequence && hash(data) === prev.hash), 'Queue rollback or conflicting version');
  const names = new Set();
  for (const j of q.jobs) {
    check(/^[a-z][a-z0-9-]{1,48}$/.test(j.id) && !names.has(j.id) && sha(j.base) &&
      typeof j.enabled === 'boolean' && roles.every(r=>Array.isArray(j[r]) && j[r].every(x=>typeof x === 'string')), 'Bad job');
    if (j.leeReceipt) {
      check(q.leeDelivery?.required === true && typeof q.leeDelivery.instruction === 'string' &&
        sha(j.leeReceipt.target) && j.leeReceipt.branch === 'chat/result/lee/'+j.id &&
        typeof j.leeReceipt.evidence === 'string', 'Invalid signed receipt instructions');
    }
    names.add(j.id);
  }
  save(saved, {sequence:q.sequence,hash:hash(data)});
  return q;
}
const tree = s => git('rev-parse',s+'^{tree}');
function meta(s) {
  const m = JSON.parse(git('show','-s','--format=%B',s));
  check(m.v === 1 && sha(m.target) && git('show','-s','--format=%P',s) === m.target && (m.state === 'DONE' || tree(s) === tree(m.target)), 'Invalid record binding');
  return m;
}
function send(name, record, pending) {
  const s = git('commit-tree',record.outputTree || tree(record.target),'-p',record.target,'-m',JSON.stringify({v:1,...record,nonce:randomUUID()}));
  if (pending) {
    git('update-ref','refs/chat-pending/'+name+'/'+s,s);
    writeFileSync(pending,JSON.stringify({name,s}),{flag:'wx'});
  }
  publish(name,s);
  return s;
}
function publish(name,s) {
  const ref = 'refs/heads/chat/' + name;
  // A lease with an empty expected value can ONLY create a new branch.
  git('push','--no-verify','--porcelain','--force-with-lease='+ref+':','origin',s+':'+ref);
  check(git('ls-remote','--refs','origin',ref).split('\t')[0] === s, 'Remote confirmation failed, refresh status');
}
function safeText(t) {
  check(typeof t === 'string' && t.trim() && t.length < 4000 && !/[\x00-\x08\x0b-\x1f\x7f]/.test(t),'Invalid public report text');
  check(!/(?:[a-z]:[\\/]|\/(?:Users|home)\/|[\w.+-]+@[\w.-]+\.[a-z]+|BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_|github_pat_|sk-[a-z\d_-]{15}|bearer\s+\S{8})/i.test(t),'Remove private material from public report');
}
function report(r) {
  check(r && Object.keys(r).sort().join(',') === 'checks,limitations,summary','Expected summary, checks and limitations');
  for (const v of Object.values(r)) safeText(v);
}
function inspectCandidate(base,s) {
  check(sha(s) && git('show','-s','--format=%P',s) === base,'Expected one clean candidate commit on assigned base');
  const changes = git('diff-tree','--no-commit-id','-r','--no-renames','--raw','--no-abbrev','-z',base,s).split('\0');
  check(changes.length > 1 && changes.length < 202,'Missing or oversized change set');
  let bytes = 0;
  for(let i=0;i<changes.length-1;i+=2) {
    const info = changes[i], path = changes[i+1];
    check(/^:000000 100644 [a-f0-9]{40} [a-f0-9]{40} A$/.test(info) &&
      /^(widget|examples\/plain-html|tests\/widget)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(html|js|mjs|css|md|json|ts|cjs|svg|txt)$/.test(path) &&
      !/(^|\/)(node_modules|vendor|dist|build)\//i.test(path) && !/^(?:agents|claude|gemini)\.md$/i.test(path.split('/').pop()),'Outside allowed public files: '+path);
    bytes += Number(git('cat-file','-s',s+':'+path));
    check(bytes < 1024*1024,'Candidate too large');
    const text = git('show',s+':'+path);
    check(!/\0|-----BEGIN .*PRIVATE KEY|github_pat_|gh[pousr]_[a-zA-Z0-9]{20}|sk-[a-z\d_-]{16}|(?:[a-z]:[\\/]Users[\\/]|\/(?:home|Users)\/)/i.test(text),'Check sensitive content in '+path);
  }
}
const label = (kind,r,j) => kind+'/'+r.toLowerCase()+'/'+j.id;
const fingerprint = j => hash(JSON.stringify([j.id,j.base,j.title,j.MJ,j.LEE]));
const allowed = { MJ:['DONE','BLOCKED'], LEE:['PASS','FAIL','BLOCKED'] };
function state(j,r) {
  let target = j.base;
  if(!j.enabled) return {state:'PAUSED'};
  if(r === 'LEE') {
    const mj = state(j,'MJ');
    if(mj.state !== 'DONE') return {state:'WAIT_MJ'};
    target = mj.commit;
    if (j.leeReceipt) check(j.leeReceipt.target === target,'Signed receipt target differs from MJ delivery');
  }
  const claim = get(label('claim',r,j));
  const commit = get(label('result',r,j));
  const bound = x => x.role === r && x.id === j.id && x.target === target && x.job === fingerprint(j);
  if(!claim) {
    check(!commit,'Result without claim');
    return {state:'READY',target};
  }
  const c = meta(claim);
  check(bound(c) && c.state === 'CLAIMED','Unexpected claim or different task version');
  if(!commit) return {state:'CLAIMED',claim,target,at:c.at};
  const data = meta(commit);
  check(bound(data) && data.claim === claim && allowed[r].includes(data.state),'Result mismatch');
  if(data.state === 'DONE') inspectCandidate(j.base,commit);
  report(data.report);
  return {state:data.state,target,commit,claim,report:data.report};
}
const time = () => new Date().toISOString();
// Agent bridge: Git is read-only over HTTPS. An authorized GitHub connector performs the writes.
function request(name, record) {
  const file=join(local, name.replaceAll('/','-')+'.json');
  if(!existsSync(file)) {
    const payload={v:1,...record,nonce:randomUUID()};
    writeFileSync(file,JSON.stringify({name,payload}),{flag:'wx'});
  }
  const saved=read(file);
  const {at, ...identity}=record;
  check(saved.name===name && Object.entries(identity).every(([k,v])=>JSON.stringify(saved.payload[k])===JSON.stringify(v)), 'Pending request differs; inspect before resuming');
  return emit(saved);
}
function emit({name,payload}) {
  const repository_full_name=project;
  const parent_sha=payload.target, tree_sha=payload.outputTree||tree(parent_sha);
  const data={step:'PUBLISH',branch_name:'chat/'+name,create_commit:{repository_full_name,parent_sha,tree_sha,message:JSON.stringify(payload)}};
  if(payload.state==='DONE') {
    const files=git('diff','--name-only','-z',parent_sha,tree_sha).split('\0').filter(Boolean);
    const tree_elements=files.map(path=>{
      const obj=tree_sha+':'+path;
      const content=gitAtRaw(root,'cat-file','blob',obj);
      check(Buffer.byteLength(content)===Number(git('cat-file','-s',obj)) && !content.includes('\ufffd'),'Only UTF-8 files are supported');
      return {path,mode:'100644',type:'blob',content};
    });
    data.create_tree={repository_full_name,base_tree_sha:tree(parent_sha),tree_elements};
  }
  return out(data);
}
function bridge(q,j,s,name,owner,path,kind,actual) {
  const f=join(local,name.replaceAll('/','-')+'.json');
  const req=read(f), p=req.payload;
  check(req.name===name && p?.role===role && p.id===j.id && p.job===fingerprint(j) && p.target===s.target, 'No matching local request');
  const taking=kind==='claim';
  check(taking ? p.state==='CLAIMED' : allowed[role].includes(p.state) && p.claim===s.claim && read(owner).s===s.claim,'Wrong owner');
  if(actual) {
    check(sha(actual) && !req.actual,'Missing or already recorded connector SHA');
    writeFileSync(f+'.sha',actual,{flag:'wx'});
  }
  const expected=existsSync(f+'.sha') ? readFileSync(f+'.sha','utf8') : undefined;
  const remoteSha=get(name);
  if(!remoteSha) {
    check(taking ? s.state==='READY' && !existsSync(owner) : s.state==='CLAIMED','Invalid state');
    if(!expected) return emit(req);
    check(sha(expected),'Invalid pending SHA');
    return out({step:'CREATE_ONLY',create_branch:{repository_full_name:project,branch_name:'chat/'+name,sha:expected}});
  }
  check(expected===remoteSha && JSON.stringify(meta(remoteSha))===JSON.stringify(p) &&
    tree(remoteSha)===(p.outputTree||tree(s.target)),'Remote does not match this machine. Do not run.');
  if(!taking) return out({step:'DELIVERED',id,role,commit:remoteSha,state:s.state});
  check(s.state==='CLAIMED' && s.claim===remoteSha,'No active claim');
  if(existsSync(owner)) {
    check(read(owner).s===remoteSha,'Owner mismatch');
    return out({step:'ALREADY_CLAIMED',id,role,claim:remoteSha});
  }
  check(!existsSync(path),'Work copy already exists');
  writeFileSync(owner,JSON.stringify({s:remoteSha,name}),{flag:'wx'});
  clone(path,s.target);
  return out({step:'WORK',id,role,claim:remoteSha,path,target:s.target,task:instructions(q,j),acceptance:j.MJ});
}
// Delivery instructions are signed with the queue, outside the immutable original job fingerprint.
function instructions(q,j) {
  return role === 'LEE' && j.leeReceipt ? [...j.LEE,q.leeDelivery.instruction,j.leeReceipt.evidence] : j[role];
}
function main() {
  check(['take','submit','check','status','register','poll','claim','finish','retry','review'].includes(cmd),'Use status | register ROLE | poll ROLE | claim ROLE ID | finish ROLE ID VERDICT report.json | retry ROLE ID | review CTO ID');
  const q = sync();
  if(cmd === 'status') {
    const registered = roles.filter(r=> {
      const s=get('ready/'+r.toLowerCase());
      if(!s) return false;
      const m=meta(s);
      return m.role === r && m.state === 'REGISTERED';
    });
    return out({sequence:q.sequence,dispatch:get('dispatch'),registered,jobs:q.jobs.map(j=>({id:j.id,title:j.title,MJ:state(j,'MJ'),LEE:state(j,'LEE')}))});
  }
  check(cmd === 'review' ? role === 'CTO' : roles.includes(role),'Invalid role');
  if(cmd === 'register') {
    const name='ready/'+role.toLowerCase();
    check(q.jobs.length,'Empty queue');
    if(get(name)) check(meta(get(name)).role===role && meta(get(name)).state==='REGISTERED','Bad registration');
    return out({role,registered:get(name)||send(name,{role,state:'REGISTERED',target:q.jobs[0].base,at:time()})});
  }
  if(cmd === 'poll') return out(q.jobs.map(j=>{
    const s=state(j,role);
    const row={id:j.id,state:s.state,target:s.target,at:s.at,commit:s.commit};
    if(role==='LEE' && j.leeReceipt && ['READY','CLAIMED'].includes(s.state))
      row.upload={instruction:q.leeDelivery.instruction,...j.leeReceipt};
    return row;
  }));
  const j=q.jobs.find(x=>x.id===id);
  check(j && j.enabled,'Unknown or paused job');
  if(cmd === 'review') {
    const mj=state(j,'MJ'), lee=state(j,'LEE');
    check(mj.state==='DONE' && ['PASS','FAIL','BLOCKED'].includes(lee.state) && lee.target===mj.commit,'No matching candidate and review');
    const path = join(dirname(root),'review-'+id+'-'+mj.commit.slice(0,12));
    if(!existsSync(path)) clone(path,mj.commit);
    check(gitAt(path,'rev-parse','HEAD')===mj.commit && !gitAt(path,'status','--porcelain','--untracked-files=all'),'Dirty or mismatched review directory');
    return out({path,base:j.base,candidate:mj.commit,lee:lee.commit,verdict:lee.state,scope:'CTO_REVIEW_REQUIRED'});
  }
  const s = state(j,role);
  const claimName=label('claim',role,j), resultName=label('result',role,j);
  const owner=join(local,role+'-'+id+'.claim');
  const pending=join(local,role+'-'+id+'.result');
  const path=join(dirname(root),'work-'+role+'-'+id);
  const base={role,id,job:fingerprint(j),target:s.target,at:time()};
  if(cmd==='check') {
    check(['claim','result'].includes(outcome),'Use check ROLE ID claim|result [commit-sha]');
    return bridge(q,j,s,outcome==='claim'?claimName:resultName,owner,path,outcome,filename);
  }
  if(cmd==='take') {
    check(s.state==='READY' && !existsSync(path) && !existsSync(owner),'Not ready');
    return request(claimName,{...base,state:'CLAIMED'});
  }
  if(cmd==='claim') {
    check(s.state==='READY' && !existsSync(path) && !existsSync(owner),'Not ready or previous local claim. Check status before retry.');
    const claim=send(claimName,{...base,state:'CLAIMED'},owner);
    clone(path,s.target);
    return out({id,role,claim,path,target:s.target,task:instructions(q,j),acceptance:j.MJ});
  }
  check(s.state==='CLAIMED' && read(owner).s===s.claim,'Not claimed by this checkout or already finished');
  if(cmd==='retry') {
    const data=read(pending);
    check(data.name===resultName && sha(data.s) && meta(data.s).claim===s.claim,'No matching pending result');
    publish(data.name,data.s);
    return out({id,role,commit:data.s});
  }
  check(allowed[role].includes(outcome) && filename && !existsSync(pending),'Bad verdict or result already prepared. Use retry if needed.');
  const body=read(resolve(filename));
  report(body);
  if (role==='LEE' && j.leeReceipt && outcome!=='BLOCKED') {
    check(body.checks.includes(s.target) && body.checks.includes(j.id),
      'Include this job ID and full tested SHA in checks, along with actual commands and results');
  }
  const record={...base,state:outcome,claim:s.claim,report:body};
  if(outcome==='DONE') {
    check(!gitAt(path,'status','--porcelain','--untracked-files=all'),'Create a single clean local commit in the work copy first');
    const candidate=gitAt(path,'rev-parse','HEAD');
    git('fetch','--no-tags','--no-recurse-submodules',path,'HEAD');
    check(git('rev-parse','FETCH_HEAD') === candidate,'Local candidate moved');
    inspectCandidate(j.base,candidate);
    record.outputTree=tree(candidate);
  } else if(role==='LEE' && outcome!=='BLOCKED') {
    check(gitAt(path,'rev-parse','HEAD')===s.target && !gitAt(path,'status','--porcelain','--untracked-files=all'),'Review must be on the clean assigned SHA');
  }
  if(cmd==='submit') return request(resultName,record);
  const commit=send(resultName,record,pending);
  return out({id,role,outcome,commit});
}
function clone(path,target) {
  git('clone','--quiet','--no-checkout','--no-hardlinks','--local',root,path);
  gitAt(path,'remote','remove','origin');
  gitAt(path,'config','core.autocrlf','false');
  gitAt(path,'config','user.name','Chat local worker');
  gitAt(path,'config','user.email','chat-bot@users.noreply.github.com');
  gitAt(path,'switch','--detach',target);
  check(gitAt(path,'rev-parse','HEAD')===target,'Wrong checkout');
}
try { main(); } catch(e) {
  console.error(e.status != null ? 'Git operation failed. Check network, repository access and status before retry. ' + (e.stderr||'').slice(0,450) : e.message);
  process.exitCode=1;
}
