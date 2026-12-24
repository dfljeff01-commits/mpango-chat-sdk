// Offline fixture only. No GitHub access, live task signing key or real worker needed.
import { execFileSync, spawn } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const work=mkdtempSync(join(tmpdir(),'chat-desk-'));
const path=(...args)=>join(work,...args);
const remote=path('mock.git').replaceAll('\\','/');
const env={...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:path('no-config'),GIT_ALLOW_PROTOCOL:'file',
  GIT_AUTHOR_NAME:'offline',GIT_AUTHOR_EMAIL:'offline@example.invalid',GIT_COMMITTER_NAME:'offline',GIT_COMMITTER_EMAIL:'offline@example.invalid'};
const git=(cwd,...args)=>execFileSync('git',args,{env,cwd,encoding:'utf8',stdio:'pipe'}).trim();
const cmd=(dir,...args)=>[path(dir,'control','coordination','desk.mjs'),...args];
const run=(dir,...args)=>JSON.parse(execFileSync(process.execPath,cmd(dir,...args),{env,cwd:path(dir),encoding:'utf8',stdio:['ignore','pipe','pipe']}));
function reject(pattern, ...args) {
  assert.throws(()=>run(...args), e=>pattern.test(e.stderr?.toString()));
}
function race(dir) {
  return new Promise(resolve=>{
    const proc=spawn(process.execPath,cmd(dir,'claim','MJ','html-001'),{env,cwd:path(dir),stdio:'ignore'});
    proc.on('close',code=>resolve({dir,code}));
  });
}
try {
  git(work,'init','--bare','-b','main',remote);
  const src=path('issuer');
  git(work,'init','-b','main',src);
  git(src,'commit','--allow-empty','-m','base');
  const base=git(src,'rev-parse','HEAD');
  git(src,'switch','-c','chat/dispatch');
  git(src,'remote','add','origin',remote);
  mkdirSync(join(src,'coordination'));
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const key=publicKey.export({type:'spki',format:'pem'});
  const raw=readFileSync(new URL('./desk.mjs',import.meta.url),'utf8');
  const agent=raw.replace(/^const remote = .*;$/m,()=> 'const remote = '+JSON.stringify(remote)+';')
    .replace('const minimumSequence = 5;', 'const minimumSequence = 1;')
    .replace(/^const key = .*;$/m,()=> 'const key = '+JSON.stringify(key)+';');
  assert(agent.includes(JSON.stringify(remote)));
  const write=(name,body)=>writeFileSync(join(src,'coordination',name),body);
  write('desk.mjs',agent);
  const data={version:1,sequence:1,repository:'dfljeff01-commits/mpango-chat-sdk',
    jobs:[{id:'html-001',base,title:'demo',enabled:true,MJ:['demo'],LEE:['verify']}]};
  const dispatch=(valid=true)=>{
    git(src,'read-tree','HEAD');
    const body=JSON.stringify(data)+'\n';
    write('queue.json',body);
    if(valid) write('queue.sig',sign(null,Buffer.from(body),privateKey).toString('base64')+'\n');
    git(src,'add','coordination');
    git(src,'commit','-m','dispatch');
    git(src,'push','origin','chat/dispatch','main');
  };
  dispatch();
  for(const dir of ['mj1','mj2','lee','cto']) {
    mkdirSync(path(dir));
    git(path(dir),'clone','-b','chat/dispatch',remote,'control');
    writeFileSync(path(dir,'report.json'),JSON.stringify({summary:'demo',checks:'test',limitations:'offline'}));
  }
  assert.equal(run('lee','poll','LEE')[0].state,'WAIT_MJ');
  reject(/Not ready/,'lee','claim','LEE','html-001');
  for(const [d,r] of [['lee','LEE'],['mj1','MJ']]) run(d,'register',r);
  const results=await Promise.all([race('mj1'),race('mj2')]);
  assert.equal(results.filter(r=>r.code===0).length,1,'only one winner');
  const mj=results.find(r=>r.code===0).dir;
  const w=path(mj,'work-MJ-html-001');
  assert.equal(git(w,'rev-parse','HEAD'),base);
  reject(/Not ready/,'mj2','claim','MJ','html-001');
  assert.equal(run(mj,'poll','MJ')[0].state,'CLAIMED');
  assert.equal(run('lee','poll','LEE')[0].state,'WAIT_MJ');
  writeFileSync(join(w,'not-permitted.txt'),'private');
  git(w,'add','not-permitted.txt');
  git(w,'commit','-m','invalid');
  reject(/Outside allowed/ ,mj,'finish','MJ','html-001','DONE','report.json');
  git(w,'rm','not-permitted.txt');
  mkdirSync(join(w,'widget'));
  writeFileSync(join(w,'widget','demo.js'),'console.log(1)\n');
  git(w,'add','widget');
  git(w,'commit','--amend','-m','demo');
  const hold='refs/heads/chat/result/mj/html-001';
  git(work,'--git-dir',remote,'config','receive.denyNonFastForwards','true');
  const block=path('mock.git','hooks','pre-receive');
  writeFileSync(block,'#!/bin/sh\nexit 1\n',{mode:0o755});
  reject(/Git operation failed/,mj,'finish','MJ','html-001','DONE','report.json');
  rmSync(block);
  assert.equal(run('lee','poll','LEE')[0].state,'WAIT_MJ');
  const candidate=run(mj,'retry','MJ','html-001').commit;
  assert.equal(git(work,'--git-dir',remote,'rev-parse',hold),candidate);
  assert.equal(git(w,'rev-parse','HEAD^{tree}'),git(work,'--git-dir',remote,'rev-parse',candidate+'^{tree}'));
  assert.equal(run('lee','claim','LEE','html-001').target,candidate);
  reject(/No matching/,'cto','review','CTO','html-001');
  const lee=run('lee','finish','LEE','html-001','PASS','report.json');
  const review=run('cto','review','CTO','html-001');
  assert.equal(lee.commit,review.lee);
  assert.equal(candidate,git(review.path,'rev-parse','HEAD'));
  assert.equal(run('cto','status').registered.length,2);
  assert.equal(git(work,'--git-dir',remote,'rev-parse','main'),base);
  git(work,'--git-dir',remote,'update-ref',hold,base);
  reject(/JSON|Invalid|Unexpected/,'cto','review','CTO','html-001');
  git(work,'--git-dir',remote,'update-ref',hold,candidate);
  data.sequence=2;
  dispatch(false);
  reject(/Invalid CTO signature/,'cto','status');
  dispatch();
  assert.equal(run('cto','status').sequence,2);
  data.sequence=1;
  dispatch();
  reject(/rollback/,'cto','status');
  // Exercise the connector without any credentials or HTTPS push.
  const job={...data.jobs[0],id:'html-002'};
  data.sequence=3;
  data.jobs.push(job);
  dispatch();
  const prepare=d=>run(d,'take','MJ',job.id);
  const a=prepare('mj1'), b=prepare('mj2');
  assert.equal(JSON.stringify(a),JSON.stringify(prepare('mj1')));
  const commit=({create_commit:c,create_tree:t})=>{
    try { git(src,'cat-file','-e',c.parent_sha); }
    catch { git(src,'fetch','origin',c.parent_sha); }
    if(t) {
      assert.equal(t.base_tree_sha,git(src,'rev-parse',c.parent_sha+'^{tree}'));
      git(src,'read-tree',t.base_tree_sha);
      for(const file of t.tree_elements) {
        const abs=join(src,file.path);
        mkdirSync(join(abs,'..'),{recursive:true});
        writeFileSync(abs,file.content);
        git(src,'add',file.path);
      }
      assert.equal(git(src,'write-tree'),c.tree_sha);
    }
    const prev=env.GIT_AUTHOR_NAME;
    env.GIT_AUTHOR_NAME=JSON.parse(c.message).role==='MJ'?'demo-mj':'demo-lee';
    try { return git(src,'commit-tree',c.tree_sha,'-p',c.parent_sha,'-m',c.message); }
    finally { env.GIT_AUTHOR_NAME=prev; }
  };
  const check=(d,r,k,...args)=>run(d,'check',r,job.id,k,...args);
  const publish=(d,r,k,sha,id=job.id)=>{
    const result=run(d,'check',r,id,k,sha);
    assert.equal(result.step,'CREATE_ONLY');
    assert.equal(result.create_branch.sha,sha);
    git(src,'push','origin',sha+':refs/heads/'+result.create_branch.branch_name);
    return run(d,'check',r,id,k);
  };
  const shaA=commit(a), shaB=commit(b);
  assert.notEqual(shaA,shaB);
  assert.equal(check('mj2','MJ','claim',shaB).step,'CREATE_ONLY');
  const start=publish('mj1','MJ','claim',shaA);
  assert.equal(start.step,'WORK');
  reject(/does not match/,'mj2','check','MJ',job.id,'claim');
  assert.equal(check('mj1','MJ','claim').step,'ALREADY_CLAIMED');
  const file=join(start.path,'widget');
  mkdirSync(file);
  writeFileSync(join(file,'chat.js'),'// café 测试\n\n');
  git(start.path,'add','widget');
  git(start.path,'commit','-m','local only');
  const result=run('mj1','submit','MJ',job.id,'DONE','report.json');
  assert.equal(result.create_tree.tree_elements[0].content,'// café 测试\n\n');
  const done=publish('mj1','MJ','result',commit(result));
  assert.equal(done.step,'DELIVERED');
  // Add a signed reporting requirement after MJ has delivered. Prior claims and results must stay valid.
  data.sequence++;
  data.leeDelivery={required:true,instruction:'Publish the report'};
  job.leeReceipt={target:done.commit,branch:'chat/result/lee/'+job.id,evidence:'Describe host interaction'};
  dispatch();
  const queue=run('lee','poll','LEE');
  assert.equal(queue[0].state,'PASS');
  assert.equal(queue[1].upload.target,done.commit);
  assert.equal(queue[1].upload.instruction,data.leeDelivery.instruction);
  assert.equal(run('cto','status').jobs[1].MJ.commit,done.commit);
  const l=run('lee','take','LEE',job.id);
  const verify=publish('lee','LEE','claim',commit(l));
  assert.equal(verify.target,done.commit);
  assert(verify.task.includes(job.leeReceipt.evidence));
  reject(/Include this job ID/,'lee','submit','LEE',job.id,'PASS','report.json');
  reject(/Include this job ID/,'lee','finish','LEE',job.id,'FAIL','report.json');
  writeFileSync(path('lee','report.json'),JSON.stringify({summary:'offline fixture',checks:job.id+' '+done.commit+' test example',limitations:'offline'}));
  const passed=run('lee','submit','LEE',job.id,'PASS','report.json');
  const baselineLee=publish('lee','LEE','result',commit(passed));
  assert.equal(baselineLee.step,'DELIVERED');
  assert.equal(run('cto','review','CTO',job.id).candidate,done.commit);
  assert.equal(run('lee','poll','LEE')[1].commit,run('cto','status').jobs[1].LEE.commit);
  data.sequence++;
  job.leeReceipt.target=base;
  dispatch();
  reject(/differs from MJ/,'lee','poll','LEE');

  // Replay remains bound to the approved legacy delivery even with all old jobs disabled.
  job.leeReceipt.target=done.commit;
  for(const old of data.jobs) old.enabled=false;
  data.program={id:'chat1',enabled:true,baseline:done.commit,baselineLee:baselineLee.commit,rules:['local only'],
    stages:[{id:'react',title:'React',MJ:['code'],LEE:['verify'],criteria:['check demo']},
      {id:'inbox',title:'Inbox',MJ:['code'],LEE:['verify'],criteria:['check inbox']}]};
  const update=()=>{data.sequence++; dispatch();};
  update();
  const r1='chat1-react-r1', r2='chat1-react-r2', inbox='chat1-inbox-r1';
  const poll=(d='mj1',r='MJ')=>{
    const rows=run(d,'poll',r);
    assert.equal(rows.length,1);
    return rows[0];
  };
  const flow=()=>run('cto','status').flow;
  const record=(d,id,target,...lines)=>writeFileSync(path(d,'report.json'),JSON.stringify({
    summary:'offline fixture',checks:[id+' '+target,...lines].join('\n'),limitations:'offline'}));
  const ok='RUN node test 1 passed 0 failed 0 skipped', observed='C1 PASS observed actual value';
  const independent='INDEPENDENT my separate host check';
  assert.equal(flow().state,'RUNNING');
  const first=poll();
  assert.equal(first.id,r1);
  assert.equal(first.target,done.commit);
  reject(/Unknown or paused/,'mj1','take','MJ',inbox);
  reject(/Unknown or paused/,'mj2','take','MJ',r2);
  reject(/Not ready/,'lee','claim','LEE',r1);

  data.program.separateAuthors=true;
  update();
  reject(/existing GitHub connectors/,'mj1','claim','MJ',r1);

  const take=(d,r,i)=>publish(d,r,'claim',commit(run(d,'take',r,i)),i);
  const submit=(d,r,i,v)=>publish(d,r,'result',commit(run(d,'submit',r,i,v,'report.json')),i);
  const react=publish('mj1','MJ','claim',commit(run('mj1','take','MJ',r1)),r1);
  assert.equal(run('mj1','check','MJ',r1,'claim',react.claim).step,'ALREADY_CLAIMED');
  reject(/Conflicting connector SHA/,'mj1','check','MJ',r1,'claim',base);
  const resumed=run('mj1','resume','MJ',r1);
  assert.equal(resumed.step,'WORK');
  assert.equal(resumed.path,react.path);
  assert.equal(resumed.target,done.commit);
  reject(/Not claimed/,'mj2','resume','MJ',r1);
  writeFileSync(join(react.path,'widget','chat.js'),'// change\n');
  mkdirSync(join(react.path,'examples','react'),{recursive:true});
  writeFileSync(join(react.path,'examples','react','index.html'),'<p>demo</p>\n');
  git(react.path,'add','widget','examples');
  git(react.path,'commit','-m','modify widget and add example');
  record('mj1',r1,done.commit,ok);
  reject(/all criteria/,'mj1','submit','MJ',r1,'DONE','report.json');
  record('mj1',r1,done.commit,ok,observed);
  const packet=run('mj1','submit','MJ',r1,'DONE','report.json');
  assert.deepEqual(packet.create_tree.tree_elements.map(f=>f.path).sort(),['examples/react/index.html','widget/chat.js']);
  assert.deepEqual(run('mj1','check','MJ',r1,'result'),packet);
  const firstDone=publish('mj1','MJ','result',commit(packet),r1);
  assert.equal(firstDone.step,'DELIVERED');
  assert.equal(git(src,'rev-parse',firstDone.commit+'^{tree}'),git(react.path,'rev-parse','HEAD^{tree}'));
  assert.equal(poll('lee','LEE').target,firstDone.commit);
  reject(/Unknown or paused/,'mj1','take','MJ',inbox);
  assert.equal(take('lee','LEE',r1).target,firstDone.commit);
  record('lee',r1,firstDone.commit,ok,observed);
  reject(/independent observation/,'lee','submit','LEE',r1,'PASS','report.json');
  record('lee',r1,firstDone.commit,'RUN node test 0 passed 1 failed 0 skipped','C1 FAIL observed actual value',independent);
  const failed=submit('lee','LEE',r1,'FAIL');
  const revision=poll();
  assert.equal(revision.id,r2);
  assert.equal(revision.target,firstDone.commit);
  assert.equal(revision.feedback.receipt,failed.commit);
  assert.match(revision.feedback.report.checks,/C1 FAIL/);
  const fix=take('mj1','MJ',r2);
  assert.equal(git(fix.path,'rev-parse','HEAD'),firstDone.commit);
  writeFileSync(join(fix.path,'widget','chat.js'),'// fixed\n');
  git(fix.path,'commit','-am','fix demo');
  record('mj1',r2,firstDone.commit,ok,observed);
  const fixed=submit('mj1','MJ',r2,'DONE');
  assert.equal(take('lee','LEE',r2).target,fixed.commit);
  record('lee',r2,firstDone.commit,ok,observed,independent);
  reject(/exact job ID/,'lee','submit','LEE',r2,'PASS','report.json');
  record('lee',r2,fixed.commit,ok,observed,independent);
  submit('lee','LEE',r2,'PASS');
  const next=poll();
  assert.equal(next.id,inbox);
  assert.equal(next.target,fixed.commit);
  assert.equal(flow().accepted,1);
  const savedStage=data.program.stages.pop();
  update();
  assert.equal(poll().state,'COMPLETE');
  assert.equal(flow().accepted,1);
  data.program.stages.push(savedStage);
  data.pause=true;
  update();
  assert.equal(poll().state,'PAUSED');
  reject(/Unknown or paused/,'mj1','take','MJ',inbox);
  data.pause=false;
  update();
  assert.equal(take('mj1','MJ',inbox).target,fixed.commit);
  record('mj1',inbox,fixed.commit);
  submit('mj1','MJ',inbox,'BLOCKED');
  assert.equal(flow().state,'NEEDS_CTO');
  assert.equal(poll('lee','LEE').state,'NEEDS_CTO');
  reject(/Not ready/,'lee','take','LEE',inbox);
  assert.equal(git(work,'--git-dir',remote,'rev-parse','main'),base);
  const inboxRef='refs/heads/chat/result/mj/'+inbox;
  git(work,'--git-dir',remote,'update-ref','-d',inboxRef);
  reject(/Previously seen branch/,'cto','status');
  console.log('PASS staged: resume, modify and add, evidence, revision, advancement, pause, escalation, main unchanged');
  console.log('PASS receipt: signed update after delivery, prior receipts, report binding, target mismatch');
  console.log('PASS connector: two machines, nonce conflict, UTF-8 content, interrupted response, exact candidate, independent review');
  console.log('PASS offline: registration, gated claim race, file scope, retry, exact review, substituted result, signature, rollback, main unchanged');
} catch(e) {
  if(e.stderr) console.error(e.stderr.toString());
  throw e;
} finally {
  rmSync(work,{recursive:true,force:true,maxRetries:3});
}
