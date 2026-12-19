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
    .replace(/^const key = .*;$/m,()=> 'const key = '+JSON.stringify(key)+';');
  assert(agent.includes(JSON.stringify(remote)));
  const write=(name,body)=>writeFileSync(join(src,'coordination',name),body);
  write('desk.mjs',agent);
  const data={version:1,sequence:1,repository:'dfljeff01-commits/mpango-chat-sdk',
    jobs:[{id:'html-001',base,title:'demo',enabled:true,MJ:['demo'],LEE:['verify']}]};
  const dispatch=(valid=true)=>{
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
    if(t) {
      assert.equal(t.base_tree_sha,git(src,'rev-parse',base+'^{tree}'));
      git(src,'read-tree',t.base_tree_sha);
      for(const file of t.tree_elements) {
        const abs=join(src,file.path);
        mkdirSync(join(abs,'..'),{recursive:true});
        writeFileSync(abs,file.content);
        git(src,'add',file.path);
      }
      assert.equal(git(src,'write-tree'),c.tree_sha);
    }
    return git(src,'commit-tree',c.tree_sha,'-p',c.parent_sha,'-m',c.message);
  };
  const check=(d,r,k,...args)=>run(d,'check',r,job.id,k,...args);
  const publish=(d,r,k,sha)=>{
    const result=check(d,r,k,sha);
    assert.equal(result.step,'CREATE_ONLY');
    assert.equal(result.create_branch.sha,sha);
    git(src,'push','origin',sha+':refs/heads/'+result.create_branch.branch_name);
    return check(d,r,k);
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
  git(src,'read-tree','HEAD');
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
  assert.equal(publish('lee','LEE','result',commit(passed)).step,'DELIVERED');
  assert.equal(run('cto','review','CTO',job.id).candidate,done.commit);
  assert.equal(run('lee','poll','LEE')[1].commit,run('cto','status').jobs[1].LEE.commit);
  data.sequence++;
  job.leeReceipt.target=base;
  dispatch();
  reject(/differs from MJ/,'lee','poll','LEE');
  console.log('PASS receipt: signed update after delivery, prior receipts, report binding, target mismatch');
  console.log('PASS connector: two machines, nonce conflict, UTF-8 content, interrupted response, exact candidate, independent review');
  console.log('PASS offline: registration, gated claim race, file scope, retry, exact review, substituted result, signature, rollback, main unchanged');
} catch(e) {
  if(e.stderr) console.error(e.stderr.toString());
  throw e;
} finally {
  rmSync(work,{recursive:true,force:true,maxRetries:3});
}
