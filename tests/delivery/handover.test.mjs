import assert from 'node:assert/strict';
import {copyFile,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {test} from 'node:test';
import {root,service,react,start,stop,launch,page,open,ask,signIn,reply,answer,transcript} from './local-browser.mjs';

const config=fileURLToPath(new URL('examples/handover/apps.json',root));
const knowledge=fileURLToPath(new URL('examples/handover/knowledge.json',root));
const site='http://127.0.0.1:4198', saas='http://127.0.0.1:4197/saas/';
const snippet='<script async src="'+service+'/v1/widget.js?appId=elm_preview&amp;mode=human&amp;locale=en"></script>';
const read=(f,text)=>f.getByText(text,{exact:true}).waitFor();
const oldRoute=react+'/human#catalog';
const stateAt=file=>readFile(file,'utf8').then(JSON.parse);
const memberConfig={CHAT_APPS_FILE:config,CHAT_KNOWLEDGE_FILE:knowledge,CHAT_ASSISTANT:'1',CHAT_ASSISTANT_APPS:'elm_preview'};
async function setup(t){
  const dir=await mkdtemp(join(tmpdir(),'mpango-handover-test-'));
  const browser=await launch();
  t.after(async()=>{await browser.close();await rm(dir,{recursive:true,force:true});});
  return {dir,browser};
}
async function box(t,dir,state,env={}){
  return start(t,dir,'server/inbox/serve.mjs',[],service+'/inbox',{...env,CHAT_STATE_FILE:state});
}
async function sign(p,label){
  await p.getByRole('button',{name:'Sign in: '+label,exact:true}).click();
  await p.locator('#identity').filter({hasText:label}).waitFor();
}
async function removed(p){
  await p.locator('mpango-chat-host').waitFor({state:'detached'});
}

test('handover C1 automated companion: guide HTML, cited answers, consent, agent reply and old entry', async t=>{
  const {dir,browser}=await setup(t);
  const state=join(dir,'state.json');
  const serviceProc=await box(t,root,state,memberConfig);
  const hostFile=join(dir,'blank.html');
  const blank=await readFile(new URL('examples/handover/blank.html',root),'utf8');
  await writeFile(hostFile,blank);
  await start(t,root,'examples/handover/host.mjs',[hostFile],site);
  const p=await page(browser,site);
  await p.getByRole('heading',{name:'Fictional wholesale landing page'}).waitFor();
  assert.equal(await p.locator('mpango-chat-host').count(),0);
  await writeFile(hostFile,blank.replace('</body>',snippet+'\n</body>'));
  await p.reload();
  let f=await open(p);
  await ask(p,f,'When are you open?');
  await answer(f,'The fictional Elm desk opens at ten in the morning.','Source: Elm sample desk hours (v1)');
  await f.locator('#language').selectOption('sw');
  await ask(p,f,'Mnafungua lini?');
  await answer(f,'Dawati la mfano la Elm linafunguliwa saa nne asubuhi.','Chanzo: Saa za mfano za Elm (v1)','MSAIDIZI OTOMATIKI');
  await f.locator('#language').selectOption('en');
  await f.getByRole('button',{name:'Ask about a trial'}).click();
  await f.getByRole('button',{name:'Review request'}).click();
  assert.equal(Object.values((await stateAt(state)).conversations)[0].trial,undefined);
  await f.getByRole('button',{name:'Confirm request'}).click();
  await read(f,'Trial inquiry received. Waiting for a human agent.');
  const seat=(await stateAt(state)).accounts.find(x=>x.id==='elm-intake');
  const agent=await signIn(browser,seat.code);
  await reply(agent,'elm_preview','When are you open?','Welcome. We can show you the fictional sample catalog.');
  await p.bringToFront();
  await read(f,'Welcome. We can show you the fictional sample catalog.');
  assert.equal(Object.values((await stateAt(state)).conversations)[0].trial.topic,'overview');
  await stop(serviceProc.p);
  await writeFile(hostFile,blank);
  const requests=[];
  p.on('request',r=>{if(r.url().startsWith(service))requests.push(r.url());});
  await p.reload();
  await p.getByRole('link',{name:'Existing support'}).click();
  await p.getByRole('heading',{name:'Existing support'}).waitFor();
  await p.getByRole('link',{name:'Home'}).click();
  await p.getByLabel('Sample preference').fill('Keep host local');
  await p.getByRole('button',{name:'Save preference'}).click();
  await p.getByRole('heading',{name:'Host form saved.'}).waitFor();
  assert.deepEqual(requests,[]);
});

test('handover C2 React: member help, destination switch, disable, remove and original help',async t=>{
  const {dir,browser}=await setup(t);
  await box(t,root,join(dir,'state.json'),memberConfig);
  await start(t,root,'examples/session/serve.mjs',[],saas,{CHAT_APPS_FILE:config});
  const p=await page(browser,saas+'?view=react');
  await sign(p,'Linden / Lee');
  let f=await open(p);
  await ask(p,f,'Only Linden Lee needs help with this page.');
  await p.getByRole('link',{name:'Account page'}).click();
  f=await open(p);
  await read(f,'Only Linden Lee needs help with this page.');
  await f.locator('#message').fill('Unsent draft before the company changes');
  await sign(p,'Rowan / Lee');
  f=await open(p);
  assert.equal(await f.locator('#title').textContent(),'Rowan account help');
  assert.deepEqual(await transcript(f),[]);
  assert.equal(await f.locator('#message').inputValue(),'');
  await p.getByRole('button',{name:'Disable account widget',exact:true}).click();
  await removed(p);
  await p.getByRole('button',{name:'Enable account widget',exact:true}).click();
  f=await open(p);
  await ask(p,f,'This is only the Rowan help thread.');
  await p.getByRole('button',{name:'Remove account widget',exact:true}).click();
  await removed(p);
  const requests=[];
  p.on('request',r=>{if(r.url().startsWith(service))requests.push(r.url());});
  await p.goto(saas+'?view=react&chat=off');
  await p.getByText('Existing account support:',{exact:false}).waitFor();
  await p.getByText('React host ready without account chat.',{exact:true}).waitFor();
  await p.getByLabel('Sample preference').fill('Restore the old entry');
  await p.getByRole('button',{name:'Save preferences'}).click();
  await p.getByRole('heading',{name:'Sample preferences saved.'}).waitFor();
  assert.deepEqual(requests,[]);
});

test('handover C2 actual V2 backup: preserve old conversation, isolate new records, restore exact prior package',async t=>{
  assert(process.env.MPANGO_V2_PACKAGE,'Set MPANGO_V2_PACKAGE to a separate package of commit 30d6680e');
  const v2=pathToFileURL(process.env.MPANGO_V2_PACKAGE.replace(/[\\/]$/,'')+'/');
  const {dir,browser}=await setup(t);
  const active=join(dir,'active.json'), backup=join(dir,'backup.json'), restored=join(dir,'restored.json');
  let inbox=await box(t,v2,active);
  let host=await start(t,v2,'examples/react/serve.mjs',[],react+'/react.js');
  const p=await page(browser,oldRoute);
  let f=await open(p);
  await ask(p,f,'Record before V2.5.');
  const existing=(await stateAt(active)).conversations;
  const id=Object.keys(existing)[0];
  const seat=(await stateAt(active)).accounts.find(a=>a.id==='cedar-sales');
  const agent=await signIn(browser,seat.code);
  await reply(agent,'local_react','Record before V2.5.','Reply kept by the V2 backup.');
  await p.bringToFront();
  await read(f,'Reply kept by the V2 backup.');
  await agent.close();
  await Promise.all([stop(inbox.p),stop(host.p)]);
  await copyFile(active,backup);
  const original=await readFile(backup);
  inbox=await box(t,root,active,memberConfig);
  host=await start(t,root,'examples/react/serve.mjs',[],react+'/react.js');
  await p.reload();
  f=await open(p);
  await read(f,'Reply kept by the V2 backup.');
  await ask(p,f,'New information during V2.5.');
  const upgraded=await stateAt(active);
  assert.deepEqual(upgraded.conversations[id].messages.map(m=>m.text),[
    'Record before V2.5.','Reply kept by the V2 backup.','New information during V2.5.'
  ]);
  await Promise.all([stop(inbox.p),stop(host.p)]);
  await copyFile(backup,restored);
  assert.deepEqual(await readFile(restored),original);
  await box(t,v2,restored);
  await start(t,v2,'examples/react/serve.mjs',[],react+'/react.js');
  await p.reload();
  f=await open(p);
  await read(f,'Reply kept by the V2 backup.');
  assert.deepEqual(await transcript(f),['Record before V2.5.','Reply kept by the V2 backup.']);
  assert.equal((await stateAt(restored)).conversations[id].messages.length,2);
  assert.deepEqual(await readFile(backup),original);
  assert.equal((await stateAt(active)).conversations[id].messages.length,3);
});
