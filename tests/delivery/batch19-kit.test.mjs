import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {copyFile,cp,mkdtemp,readFile,realpath,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {test} from 'node:test';
import {verifyV18} from '../../examples/v4/package-check.mjs';
import {ask,launch,open,page,reply,root,service,signIn,start,stop,wait} from './local-browser.mjs';

const host='http://127.0.0.1:4198';
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const disk=async file=>JSON.parse(await readFile(file,'utf8'));
const card=(p,title)=>p.locator('article').filter({has:p.getByRole('heading',{name:title,exact:true})});
const mark=()=>performance.now();
const insert=(blank,snippet)=>blank.replace('</body>',snippet+'\n</body>');
const next=async (parent,file)=>new URL(file,parent);
async function logIn(browser,state,org,url=service+'/setup'){
  const admin=await page(browser,url);
  await admin.getByLabel('Administrator code').fill((await disk(state)).setupAdmins[org]);
  await button(admin,'Sign in to setup').click();
  await admin.getByRole('heading',{name:'Shop: '+org}).waitFor();
  return admin;
}
async function hostSave(p,value){
  await p.getByLabel('Sample preference').fill(value);
  await button(p,'Save preference').click();
  await p.getByRole('heading',{name:'Host form saved.'}).waitFor();
  await p.getByRole('link',{name:'Home',exact:true}).click();
  await p.getByRole('link',{name:'Existing support',exact:true}).click();
  await p.getByRole('heading',{name:'Existing support'}).waitFor();
  await p.getByRole('link',{name:'Home',exact:true}).click();
}
async function launchPractice(t,dir){
  const env={...process.env,TMPDIR:dir,TEMP:dir,TMP:dir};
  const worker=spawn(process.execPath,['examples/v4/start.mjs'],{cwd:root,env,stdio:['pipe','pipe','pipe']});
  const done=once(worker,'exit');let out='',err='';
  worker.stdout.on('data',chunk=>{out+=chunk;});worker.stderr.on('data',chunk=>{err+=chunk;});
  t.after(async()=>{
    if(worker.exitCode===null&&worker.signalCode===null){
      worker.stdin.end('stop\n');
      const kill=setTimeout(()=>worker.kill(),3500);
      try{await done;}finally{clearTimeout(kill);}
    }
  });
  await wait(()=>out.includes('Private rehearsal directory: ')||worker.exitCode!==null,'Batch 19 launcher readiness');
  const match=out.match(/Private rehearsal directory: ([^\r\n]+)/);
  assert.ok(match,err);
  assert.match(out,/START-HERE\.md/);
  return match[1];
}

test('Batch 19: launch a clean kit, follow the handoff, remove and reconnect once',{timeout:90000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'batch19-kit-'));
  const since=mark(),privateDir=await launchPractice(t,dir), browser=await launch();
  t.after(async()=>{await browser.close();await rm(dir,{recursive:true,force:true});});
  const state=join(privateDir,'state.json'),file=join(privateDir,'merchant.html'),blank=await readFile(file,'utf8');
  const visitor=await page(browser,host);
  await hostSave(visitor,'Unchanged before installing');
  const op=await page(browser,service+'/onboard');
  await op.getByLabel('Local operator code').fill((await disk(state)).setupOperator);
  for(const [name,value] of [['org','baobab'],['first','desk'],['backup','relief']])await op.locator('[name='+name+']').fill(value);
  await button(op,'Create rehearsal shop').click();
  await op.getByRole('heading',{name:'Private handoff'}).waitFor();
  await button(op,'Clear displayed codes').click();
  const prepared=mark();
  const setupLink=await visitor.getByRole('link',{name:'Set up chat for this practice page'}).getAttribute('href');
  const origin=new URL(setupLink);assert.equal(origin.origin,service);
  const admin=await logIn(browser,state,'baobab',origin.href);
  await admin.getByLabel('Application name').fill('Baobab Kiosk');
  await admin.getByLabel('App ID').fill('kiosk');
  await button(admin,'Use the blank practice page address').click();
  await admin.getByLabel('Receiving group').selectOption('baobab-desk');
  await admin.getByLabel('Backup agent (optional)').selectOption('baobab-relief');
  await button(admin,'Review configuration').click();
  await button(admin,'Confirm and create preview').click();
  let app=card(admin,'Baobab Kiosk');
  await button(app,'Generate HTML instructions').click();
  const [download]=await Promise.all([admin.waitForEvent('download',{timeout:8000}),button(admin,'Download instructions').click()]);
  const guide=await readFile(await download.path(),'utf8'),snippet=guide.match(/<script async[^\n]+<\/script>/)?.[0];
  assert.ok(snippet);assert.match(guide,/Preview \/ disabled/);
  const configured=mark(),id='baobab_kiosk';
  await writeFile(file,insert(blank,snippet));
  await button(app,'Enable application').click();
  await button(app,'Disable application').waitFor();
  await visitor.reload();
  const panel=visitor.locator('#installation-check');
  await panel.locator('summary').click();
  await panel.locator('[data-field=app]').fill(id);
  await panel.locator('[data-field=origin]').fill(host);
  await panel.locator('[data-field=enabled]').selectOption('yes');
  await panel.getByRole('button').click();
  await panel.locator('[data-state=ready]').waitFor();
  const installed=mark();
  const frame=await open(visitor);
  const question='Kit B19: where is the fictional counter?';
  const answer='Kit B19: beside the sample box.';
  await ask(visitor,frame,question);
  const agent=await signIn(browser,(await disk(state)).accounts.find(x=>x.id==='baobab-desk').code);
  await reply(agent,id,question,answer);
  await visitor.bringToFront();
  await frame.locator('li').filter({hasText:answer}).getByText('HUMAN SUPPORT',{exact:true}).waitFor();
  const first=mark();
  console.log('Batch 19 scripted ms: prepare+roles=%d shop/card=%d install/check=%d human reply=%d (not human elapsed)',
    ...[prepared-since,configured-prepared,installed-configured,first-installed].map(Math.round));
  await hostSave(visitor,'Unchanged after installing');
  await button(app,'Disable application').click();await button(app,'Enable application').waitFor();
  const outgoing=new Set(visitor.frames().filter(f=>f!==visitor.mainFrame()));
  const request=[];
  const listener=r=>{
    if(!r.url().startsWith(service))return;
    try{if(outgoing.has(r.frame()))return;}catch{}
    request.push(r.method());
  };
  visitor.on('request',listener);
  await writeFile(file,blank);await visitor.reload();
  assert.equal(await visitor.locator('mpango-chat-host').count(),0);
  await hostSave(visitor,'Unchanged after removal');assert.deepEqual(request,[]);
  visitor.off('request',listener);
  await writeFile(file,insert(blank,snippet));await button(app,'Enable application').click();
  await button(app,'Disable application').waitFor();
  await visitor.reload();
  const reconnected=await open(visitor);
  await reconnected.getByText(answer,{exact:true}).waitFor();
  assert.equal(await visitor.locator('mpango-chat-host').count(),1);
});

test('V18 preflight verifies package contents and rejects missing paths, aliases, and wrong packages',async t=>{
  const current=fileURLToPath(root), old=await verifyV18(current,process.env);
  const scratch=await mkdtemp(join(tmpdir(),'v18-preflight '));
  t.after(()=>rm(scratch,{recursive:true,force:true}));
  const copy=join(scratch,'old package copy'),wrong=join(scratch,'candidate copy'),alias=join(scratch,'alias');
  await cp(old,copy,{recursive:true,filter:path=>!path.endsWith(join('examples','react','node_modules'))});
  const env=value=>({...process.env,MPANGO_V18_PACKAGE:value});
  assert.equal(await verifyV18(current,env(copy)),await realpath(copy));
  await assert.rejects(verifyV18(current,env('')),/Set MPANGO_V18_PACKAGE/);
  await assert.rejects(verifyV18(current,env(join(scratch,'missing'))),/existing package directory/);
  await assert.rejects(verifyV18(current,env(current)),/distinct package directories/);
  await symlink(await realpath(current),alias,process.platform==='win32'?'junction':'dir');
  await assert.rejects(verifyV18(current,env(alias)),/distinct package directories/);
  const pack=spawnSync(process.execPath,['examples/handoff/pack.mjs',wrong],{cwd:current,encoding:'utf8'});
  assert.equal(pack.status,0,pack.stderr);
  function checkEntry(path,match){
    const check=spawnSync(process.execPath,['examples/v4/verify.mjs'],{cwd:current,env:env(path),encoding:'utf8',timeout:10000});
    assert.equal(check.error,undefined);
    assert.equal(check.status,1);
    assert.equal(check.stdout,'');
    assert.match(check.stderr,match);
  }
  await assert.rejects(verifyV18(current,env(wrong)),/not the frozen package/);
  checkEntry(wrong,/not the frozen package/);
  const changed=join(copy,'examples','v4','MAINTAINER.md');
  await writeFile(changed,Buffer.concat([await readFile(changed),Buffer.from(' ')]));
  await assert.rejects(verifyV18(current,env(copy)),/content differs/);
  checkEntry(copy,/content differs/);
});

test('Batch 19: run the exact sequence 18 package before/after restoring its untouched backup',{timeout:80000},async t=>{
  const packagePath=await verifyV18(fileURLToPath(root),process.env);
  const old=pathToFileURL(packagePath+sep);
  const dir=await mkdtemp(join(tmpdir(),'batch18-restore-')),browser=await launch();
  t.after(async()=>{await browser.close();await rm(dir,{recursive:true,force:true});});
  const before=join(dir,'before.json'), backup=join(dir,'backup.json'), edit=join(dir,'candidate.json'),
    archive=join(dir,'candidate-archive.json'), restore=join(dir,'restored.json'), file=join(dir,'host.html');
  let server=await start(t,old,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_SETUP:'1',CHAT_STATE_FILE:before});
  const blank=await readFile(await next(old,'examples/handover/blank.html'),'utf8');
  await writeFile(file,blank);await start(t,old,'examples/handover/host.mjs',[file],host);
  const admin=await logIn(browser,before,'alder');
  await admin.getByLabel('Application name').fill('Prior Deli');
  await admin.getByLabel('App ID').fill('prior-deli');
  await admin.getByLabel('Site origin').fill(host);
  await button(admin,'Create preview').click();
  const app=card(admin,'Prior Deli'), code=await app.getByLabel('HTML snippet').inputValue();
  await button(app,'Enable application').click();await button(app,'Disable application').waitFor();
  await writeFile(file,insert(blank,code));
  const p=await page(browser,host), priorQuestion='Only sequence 18 can start this sample history.';
  let frame=await open(p);await ask(p,frame,priorQuestion);
  await stop(server.p);await copyFile(before,backup);await copyFile(backup,edit);
  const bytes=await readFile(backup);
  server=await start(t,root,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_SETUP:'1',CHAT_STATE_FILE:edit});
  await p.reload();frame=await open(p);await frame.getByText(priorQuestion,{exact:true}).waitFor();
  const newQuestion='New candidate writes this sample after the upgrade.';
  await ask(p,frame,newQuestion);await stop(server.p);
  await copyFile(edit,archive);await copyFile(backup,restore);
  assert.deepEqual(await readFile(restore),bytes);
  await start(t,old,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_SETUP:'1',CHAT_STATE_FILE:restore});
  await p.reload();frame=await open(p);
  await frame.getByText(priorQuestion,{exact:true}).waitFor();
  assert.equal(await frame.getByText(newQuestion,{exact:true}).count(),0);
  assert(await readFile(archive,'utf8').then(x=>x.includes(newQuestion)));
  assert.deepEqual(await readFile(archive),await readFile(edit));
  assert.deepEqual(await readFile(backup),bytes);
  await hostSave(p,'Unchanged after rollback');
});
