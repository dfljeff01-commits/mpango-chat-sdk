import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {root,service,start,stop,launch,page,open,ask,signIn,reply,transcript,wait} from './local-browser.mjs';

const host='http://127.0.0.1:4197/saas/';
const stateOf=async file=>JSON.parse(await readFile(file,'utf8'));
const guest=async p=>{await p.getByRole('link',{name:'Anonymous support'}).click();return open(p);};
const login=async (p,label)=>{
  await p.getByRole('button',{name:label?'Sign in: '+label:'Sign out',exact:true}).click();
  await p.locator('#identity').filter({hasText:label??'Signed out'}).waitFor();
};
const see=(f,text)=>f.getByText(text,{exact:true}).waitFor();

test('SaaS identity transition fences old anonymous transcript, draft and delayed response; normal refresh holds',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'bridge-identity-')), state=join(dir,'state.json');
  const config=fileURLToPath(new URL('examples/session/apps.json',root));
  const box=await start(t,root,'server/inbox/serve.mjs',[],service+'/inbox',{CHAT_APPS_FILE:config,CHAT_STATE_FILE:state});
  const site=await start(t,root,'examples/session/serve.mjs',[],host,{CHAT_APPS_FILE:config});
  const b=await launch();
  t.after(async()=>{await b.close();await Promise.all([box.p,site.p].map(stop));await rm(dir,{recursive:true,force:true});});
  const p=await page(b,host+'guest');
  let f=await open(p);
  await p.evaluate(()=>sessionStorage.setItem('host-ordinary-preferences','keep'));
  await p.frames().find(x=>x.url().includes('/v1/frame.html')).evaluate(()=>
    sessionStorage.setItem('another-app-work','keep'));
  await ask(p,f,'Earlier anonymous visitor question.');
  await f.locator('#message').fill('An anonymous unsent draft.');
  await p.reload();
  f=await open(p);
  await see(f,'Earlier anonymous visitor question.');
  assert.equal(await f.locator('#message').inputValue(),'An anonymous unsent draft.');
  const agent=await signIn(b,(await stateOf(state)).accounts.find(x=>x.id==='linden-help').code);
  // Hold an authentic response after the guest POST completed, then change identity.
  await p.bringToFront();
  let release, arrived=false, finished=false;
  const hold=new Promise(r=>{release=r;});
  const routePattern=service+'/api/conversation/*/message';
  await p.route(routePattern,async route=>{
    try {
      const response=await route.fetch();
      assert.equal(response.status(),201);
      arrived=true;
      await hold;
      await route.fulfill({response}).catch(()=>{});
    }finally{finished=true;}
  });
  try{
    await f.locator('#message').fill('An anonymous message whose acknowledgement is late.');
    await f.locator('#send').click();
    await wait(()=>arrived,'Guest acknowledgment was not held after actual persistence');
    await login(p,'Linden / Lee');
    release();
    await wait(()=>finished,'Guest acknowledgment was not released');
  }finally{release();}
  await p.unroute(routePattern);
  await reply(agent,'linden_guest','Earlier anonymous visitor question.','An unread old anonymous reply.');
  await p.bringToFront();
  f=await open(p);
  await ask(p,f,'Only Linden Lee owns this member help.');
  await login(p);
  await login(p,'Rowan / Lee');
  f=await guest(p);
  assert.deepEqual(await transcript(f),[]);
  assert.equal(await f.locator('#message').inputValue(),'');
  assert.equal(await f.locator('#reception').isVisible(),false);
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('host-ordinary-preferences')),'keep');
  const guestFrame=p.frames().find(x=>x.url().includes('/v1/frame.html'));
  assert.equal(await guestFrame.evaluate(()=>sessionStorage.getItem('another-app-work')),'keep');
  await ask(p,f,'A fresh anonymous question.');
  await p.reload();
  f=await open(p);
  await see(f,'A fresh anonymous question.');
  assert.deepEqual(await transcript(f),['A fresh anonymous question.']);
  await login(p,'Linden / Lee');
  f=await open(p);
  await see(f,'Only Linden Lee owns this member help.');
  assert.deepEqual(await transcript(f),['Only Linden Lee owns this member help.']);
  const original=Object.values((await stateOf(state)).conversations).find(c=>c.messages.some(m=>m.text==='Earlier anonymous visitor question.'));
  assert.equal(original.messages.find(m=>m.text==='An unread old anonymous reply.').displayed,false);
  await p.getByLabel('Sample preference').fill('Saved normally');
  await p.getByRole('button',{name:'Save preferences'}).click();
  await p.getByRole('heading',{name:'Sample preferences saved.'}).waitFor();
});

test('fresh package and runtime state support a path with spaces and non-ASCII names',async t=>{
  const parent=await mkdtemp(join(tmpdir(),'bridge-path-'));
  const bundle=join(parent,'Fresh package 接入示例'), state=join(parent,'Private state 状态','chat state.json');
  const {execFile}=await import('node:child_process');
  const {promisify}=await import('node:util');
  t.after(()=>rm(parent,{recursive:true,force:true}));
  await promisify(execFile)(process.execPath,['examples/handoff/pack.mjs',bundle],{cwd:root});
  const {pathToFileURL}=await import('node:url');
  const pathRoot=pathToFileURL(bundle+'/');
  const config=fileURLToPath(new URL('examples/handover/apps.json',pathRoot));
  const knowledge=fileURLToPath(new URL('examples/handover/knowledge.json',pathRoot));
  assert.equal(config,join(bundle,'examples','handover','apps.json'));
  const box=await start(t,pathRoot,'server/inbox/serve.mjs',[],service+'/inbox',{
    CHAT_APPS_FILE:config,CHAT_KNOWLEDGE_FILE:knowledge,CHAT_STATE_FILE:state,CHAT_ASSISTANT:'1'
  });
  try {
    const seat=(await stateOf(state)).accounts.find(x=>x.id==='elm-intake');
    assert.equal(seat.org,'elm');
    assert.equal(JSON.parse(await readFile(knowledge,'utf8')).entries.length,4);
  }finally{await stop(box.p);}
});
