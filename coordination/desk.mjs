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
const minimumSequence = 5;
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
  check(q.repository === project && q.version === 1 && Number.isSafeInteger(q.sequence) && q.sequence >= minimumSequence && Array.isArray(q.jobs), 'Invalid queue');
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
function inspectCandidate(base,s,staged=false) {
  check(sha(s) && git('show','-s','--format=%P',s) === base,'Expected one clean candidate commit on assigned base');
  const changes = git('diff-tree','--no-commit-id','-r','--no-renames','--raw','--no-abbrev','-z',base,s).split('\0');
  check(changes.length > 1 && changes.length < 202,'Missing or oversized change set');
  let bytes = 0;
  for(let i=0;i<changes.length-1;i+=2) {
    const info = changes[i], path = changes[i+1];
    const mode=staged ? /^:(000000|100644) 100644 [a-f0-9]{40} [a-f0-9]{40} [AM]$/ : /^:000000 100644 [a-f0-9]{40} [a-f0-9]{40} A$/;
    const scope=staged ? /^(widget|examples|tests|server|packages|docs)\// : /^(widget|examples\/plain-html|tests\/widget)\//;
    check(mode.test(info) && scope.test(path) &&
      /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(html|js|mjs|css|md|json|ts|cjs|svg|txt|tsx|jsx|sql|yaml|yml)$/.test(path) &&
      !/(^|\/)(node_modules|vendor|dist|build|coverage)\//i.test(path) && !/^(?:agents|claude|gemini)\.md$/i.test(path.split('/').pop()) &&
      !(staged && /^tests\/widget\/(embed|host-regression)\.test\.mjs$/i.test(path)),'Outside allowed public files: '+path);
    bytes += Number(git('cat-file','-s',s+':'+path));
    check(bytes < 1024*1024,'Candidate too large');
    const text = git('show',s+':'+path);
    check(!/\0|-----BEGIN .*PRIVATE KEY|github_pat_|gh[pousr]_[a-zA-Z0-9]{20}|sk-[a-z\d_-]{16}|(?:[a-z]:[\\/]Users[\\/]|\/(?:home|Users)\/)/i.test(text),'Check sensitive content in '+path);
  }
}
const label = (kind,r,j) => kind+'/'+r.toLowerCase()+'/'+j.id;
const fingerprint = j => hash(JSON.stringify(j.binding ? [j.id,j.base,j.binding] : [j.id,j.base,j.title,j.MJ,j.LEE]));
const allowed = { MJ:['DONE','BLOCKED'], LEE:['PASS','FAIL','BLOCKED'] };
const cache=new WeakMap();
function state(j,r) {
  if(!cache.has(j)) cache.set(j,{});
  return cache.get(j)[r] ??= inspectState(j,r);
}
function inspectState(j,r) {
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
  if(j.actor) {
    for(const oid of [claim,commit].filter(Boolean))
      check(git('show','-s','--format=%an',oid)===j.actor[r],'Unexpected Git author for '+r);
  }
  const c = meta(claim);
  check(bound(c) && c.state === 'CLAIMED','Unexpected claim or different task version');
  if(!commit) return {state:'CLAIMED',claim,target,at:c.at};
  const data = meta(commit);
  check(bound(data) && data.claim === claim && allowed[r].includes(data.state),'Result mismatch');
  if(data.state === 'DONE') {
    check(data.outputTree===tree(commit),'Mismatched MJ output tree');
    inspectCandidate(j.base,commit,!!j.binding);
  }
  report(data.report);
  evidence(j,target,data.state,data.report);
  return {state:data.state,target,commit,claim,report:data.report};
}
// Reconstruct the reached attempts only. No worker can unlock an arbitrary stage by naming it.
function expand(q) {
  const p=q.program;
  if(!p) {
    if(q.pause) {
      for(const job of q.jobs) job.enabled=false;
      return {state:'PAUSED'};
    }
    return;
  }
  const list=a=>Array.isArray(a) && a.length && a.every(x=>typeof x==='string' && x.trim());
  check(/^[a-z][a-z0-9]{1,15}$/.test(p.id) && typeof p.enabled==='boolean' &&
    q.jobs.every(j=>!j.enabled) && sha(p.baseline) && sha(p.baselineLee) && list(p.rules) &&
    Array.isArray(p.stages) && p.stages.length && new Set(p.stages.map(s=>s.id)).size===p.stages.length &&
    p.stages.every(s=>/^[a-z][a-z0-9-]{1,25}$/.test(s.id) && s.title && list(s.MJ) && list(s.LEE) && list(s.criteria)),
    'Invalid staged queue');
  if(q.pause || !p.enabled) return {state:'PAUSED'};
  const source=q.jobs.find(j=>j.id==='html-002');
  check(source,'Missing signed baseline job');
  const receipt=state({...source,enabled:true},'LEE');
  check(receipt.state==='PASS' && receipt.target===p.baseline && receipt.commit===p.baselineLee,
    'Baseline is not the approved delivery and review');
  // Catch accidental account swaps against the approved pair. Git metadata is not authentication.
  const actor=p.separateAuthors ? {MJ:git('show','-s','--format=%an',p.baseline),
    LEE:git('show','-s','--format=%an',p.baselineLee)} : undefined;
  if(actor) check(actor.MJ && actor.LEE && actor.MJ!==actor.LEE,'Distinct historical authors required');
  const ledger=join(local,p.id+'-seen.json');
  const seen=read(ledger);
  for(const [ref,oid] of Object.entries(seen))
    check(get(ref)===oid,'Previously seen branch changed or disappeared: '+ref);
  const reached=new Set();
  let base=p.baseline, previous=p.baselineLee, accepted=0;
  function finish(state,j) {
    for(const [ref,oid] of refs) {
      const name=ref.slice(origin('').length);
      if(!/^(claim|result)\/(mj|lee)\//.test(name) || !name.split('/')[2].startsWith(p.id+'-')) continue;
      check(reached.has(name),'Unreached stage or premature receipt: '+name);
      seen[name]=oid;
    }
    save(ledger,seen);
    return {state,program:p.id,accepted,total:p.stages.length,current:j?.id,base,previous};
  }
  for(const stage of p.stages) {
    let feedback;
    for(let round=1;;round++) {
      const id=p.id+'-'+stage.id+'-r'+round;
      const j={...stage,id,enabled:true,base,feedback,actor,
        binding:hash(JSON.stringify([p.id,p.rules,stage,previous,round,actor]))};
      q.jobs.push(j);
      for(const kind of ['claim','result']) reached.add(label(kind,'MJ',j));
      const mj=state(j,'MJ');
      if(mj.state==='BLOCKED') return finish('NEEDS_CTO',j);
      if(mj.state!=='DONE') return finish('RUNNING',j);
      for(const kind of ['claim','result']) reached.add(label(kind,'LEE',j));
      const lee=state(j,'LEE');
      if(lee.state==='BLOCKED') return finish('NEEDS_CTO',j);
      if(!['PASS','FAIL'].includes(lee.state)) return finish('RUNNING',j);
      base=mj.commit;
      previous=lee.commit;
      if(lee.state==='PASS') { accepted++; break; }
      feedback={candidate:base,receipt:previous,report:lee.report};
    }
  }
  return finish('COMPLETE');
}
function evidence(j,target,verdict,body) {
  if(!j.binding) return;
  const lines=body.checks.split('\n').map(x=>x.trim()).filter(Boolean);
  check(lines.shift()===j.id+' '+target,'First checks line must match the exact job ID and target SHA');
  if(verdict==='BLOCKED') return;
  check(lines.some(x=>/^RUN \S.{7,}/.test(x)),'Include a RUN line with environment, command and measured counts');
  if(verdict!=='DONE') check(lines.some(x=>/^INDEPENDENT \S.{7,}/.test(x)),'Missing independent observation');
  const observations=lines.filter(x=>/^C\d+\b/.test(x));
  for(const line of observations) {
    const match=/^C([1-9]\d*) (PASS|FAIL) \S.{3,}/.exec(line);
    check(match && Number(match[1])<=j.criteria.length,'Invalid criterion observation');
  }
  const ids=new Set(observations.map(l=>l.split(' ')[0]));
  check(ids.size===observations.length,'Duplicate criterion');
  const failed=observations.some(l=>l.split(' ')[1]==='FAIL');
  check(verdict==='FAIL' ? failed : !failed && ids.size===j.criteria.length,
    'FAIL requires a failing observation; DONE and PASS require all criteria');
}
function assignment(q,j) {
  return {task:instructions(q,j),acceptance:j.criteria||j.MJ,
    rules:j.binding?q.program.rules:undefined,feedback:j.feedback};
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
    check(sha(actual),'Invalid connector SHA');
    if(existsSync(f+'.sha')) check(readFileSync(f+'.sha','utf8')===actual,'Conflicting connector SHA');
    else writeFileSync(f+'.sha',actual,{flag:'wx'});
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
  return out({step:'WORK',id,role,claim:remoteSha,path,target:s.target,...assignment(q,j)});
}
// Delivery instructions are signed with the queue, outside the immutable original job fingerprint.
function instructions(q,j) {
  return role === 'LEE' && j.leeReceipt ? [...j.LEE,q.leeDelivery.instruction,j.leeReceipt.evidence] : j[role];
}
function main() {
  check(['resume','take','submit','check','status','register','poll','claim','finish','retry','review'].includes(cmd),'Use status | register ROLE | poll ROLE | claim ROLE ID | finish ROLE ID VERDICT report.json | retry ROLE ID | review CTO ID');
  const q = sync();
  const flow=expand(q);
  if(cmd === 'status') {
    const registered = roles.filter(r=> {
      const s=get('ready/'+r.toLowerCase());
      if(!s) return false;
      const m=meta(s);
      return m.role === r && m.state === 'REGISTERED';
    });
    return out({flow,sequence:q.sequence,dispatch:get('dispatch'),registered,jobs:q.jobs.map(j=>({id:j.id,title:j.title,MJ:state(j,'MJ'),LEE:state(j,'LEE')}))});
  }
  check(cmd === 'review' ? role === 'CTO' : roles.includes(role),'Invalid role');
  if(cmd === 'register') {
    check(!flow,'Registration is not used for staged work');
    const name='ready/'+role.toLowerCase();
    check(q.jobs.length,'Empty queue');
    if(get(name)) check(meta(get(name)).role===role && meta(get(name)).state==='REGISTERED','Bad registration');
    return out({role,registered:get(name)||send(name,{role,state:'REGISTERED',target:q.jobs[0].base,at:time()})});
  }
  if(cmd === 'poll' && flow && flow.state!=='RUNNING') return out([flow]);
  if(cmd === 'poll') return out(q.jobs.filter(j=>!flow||j.id===flow.current).map(j=>{
    const s=state(j,role);
    const row={id:j.id,state:s.state,target:s.target,at:s.at,commit:s.commit};
    if(j.binding) Object.assign(row,{flow,title:j.title,...assignment(q,j)});
    if(role==='LEE' && j.leeReceipt && ['READY','CLAIMED'].includes(s.state))
      row.upload={instruction:q.leeDelivery.instruction,...j.leeReceipt};
    return row;
  }));
  const j=q.jobs.find(x=>x.id===id);
  check(j && j.enabled,'Unknown or paused job');
  if(j.actor) check(!['claim','finish','retry'].includes(cmd),'This program uses the two existing GitHub connectors');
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
    return out({id,role,claim,path,target:s.target,...assignment(q,j)});
  }
  check(s.state==='CLAIMED' && read(owner).s===s.claim,'Not claimed by this checkout or already finished');
  if(cmd==='resume') {
    check(!existsSync(pending) && !existsSync(join(local,resultName.replaceAll('/','-')+'.json')),'Resume pending delivery first');
    if(!existsSync(path)) clone(path,s.target);
    check(existsSync(join(path,'.git')) && gitAt(path,'rev-parse','--show-toplevel').replaceAll('\\','/')===path.replaceAll('\\','/'),
      'Missing or wrong work copy');
    const head=gitAt(path,'rev-parse','HEAD');
    check(head===s.target || (role==='MJ' && gitAt(path,'show','-s','--format=%P',head)===s.target),'Unexpected local revision');
    return out({step:'WORK',id,role,claim:s.claim,path,head,target:s.target,...assignment(q,j)});
  }
  if(cmd==='retry') {
    const data=read(pending);
    check(data.name===resultName && sha(data.s) && meta(data.s).claim===s.claim,'No matching pending result');
    publish(data.name,data.s);
    return out({id,role,commit:data.s});
  }
  check(allowed[role].includes(outcome) && filename && !existsSync(pending),'Bad verdict or result already prepared. Use retry if needed.');
  const body=read(resolve(filename));
  report(body);
  evidence(j,s.target,outcome,body);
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
    inspectCandidate(j.base,candidate,!!j.binding);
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
