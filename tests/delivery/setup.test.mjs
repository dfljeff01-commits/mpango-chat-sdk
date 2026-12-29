import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {test} from 'node:test';
import {root,service,start,stop,launch,page,open,ask,signIn,reply,wait} from './local-browser.mjs';

test('merchant setup: normal admin preview, HTML and React routing, independent shops and restart',async t=>{
  const d=await mkdtemp(join(tmpdir(),'setup-test-')),state=join(d,'state.json');
  const paths=['a','b','c'].map(x=>join(d,x+'.txt'));
  for(const f of paths)await writeFile(f,'');
  const env={CHAT_STATE_FILE:state,CHAT_SETUP:'1'};
  const live=()=>start(t,root,'server/inbox/serve.mjs',[],service+'/inbox',env);
  let s=await live();
  const site=await start(t,root,'examples/setup/host.mjs',paths,'http://127.0.0.1:4201');
  const b=await launch();
  t.after(async()=>{await b.close();await Promise.all([site.p,s.p].map(stop));await rm(d,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(state,'utf8'));
  const admin=async org=>{
    const p=await page(b,service+'/setup');
    await p.getByLabel('Administrator code').fill((await disk()).setupAdmins[org]);
    await p.getByRole('button',{name:'Sign in to setup'}).click();
    await p.getByRole('heading',{name:'Shop: '+org}).waitFor();
    return p;
  };
  const create=async(p,name,id,origin,team,locale='en',valid=true)=>{
    await p.getByLabel('Application name').fill(name);
    await p.getByLabel('App ID').fill(id);
    await p.getByLabel('Site origin').fill(origin);
    await p.getByLabel('Receiving group').selectOption(team);
    await p.getByLabel('Language').selectOption(locale);
    await p.getByRole('button',{name:'Create preview'}).click();
    await p.getByRole('status').filter({hasText:valid?'Preview created.':'without a path'}).waitFor();
    return p.locator('article').filter({hasText:name});
  };
  const seatAsAdmin=await page(b,service+'/setup');
  await seatAsAdmin.getByLabel('Administrator code').fill((await disk()).accounts.find(x=>x.id==='alder-care').code);
  await seatAsAdmin.getByRole('button',{name:'Sign in to setup'}).click();
  await seatAsAdmin.getByRole('status').filter({hasText:'administrator code'}).waitFor();
  assert.equal(await seatAsAdmin.getByRole('heading',{name:'Shop: alder'}).count(),0);
  await seatAsAdmin.close();
  const a=await admin('alder');
  const htmlOrigin='http://127.0.0.1:4201',reactOrigin='http://127.0.0.1:4202';
  await create(a,'Bad origin','bad',htmlOrigin+'/bad','alder-care','en',false);
  assert.equal((await disk()).managedApps.length,0);
  const html=await create(a,'Care desk','care',htmlOrigin,'alder-care');
  await a.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:service});
  await a.bringToFront();
  await html.getByRole('button',{name:'Copy HTML snippet'}).click();
  await a.getByRole('status').filter({hasText:'HTML snippet copied.'}).waitFor();
  const snippet=await a.evaluate(()=>navigator.clipboard.readText());
  assert.equal(snippet,await html.getByLabel('HTML snippet').inputValue());
  assert(!snippet.includes((await disk()).setupAdmins.alder));
  assert.match(snippet,/appId=alder_care/);
  await writeFile(paths[0],snippet);
  const p=await page(b,htmlOrigin);
  let f=await open(p);
  await f.getByText('Chat is unavailable for this application.',{exact:true}).waitFor();
  await html.getByRole('button',{name:'Enable application'}).click();
  await html.getByRole('button',{name:'Disable application'}).waitFor();
  await f.locator('#compose').waitFor();
  await ask(p,f,'Alder care first question.');
  const seat=async id=>signIn(b,(await disk()).accounts.find(a=>a.id===id).code);
  const care=await seat('alder-care');
  await reply(care,'alder_care','Alder care first question.','Care agent replying.');
  await p.bringToFront();
  await f.getByText('Care agent replying.',{exact:true}).waitFor();
  const react=await create(a,'Order desk','orders',reactOrigin,'alder-orders','sw');
  const jsx=await react.getByLabel('React snippet').inputValue();
  assert.match(jsx,/appId=alder_orders.*locale=sw/);
  await writeFile(paths[1],jsx);
  await react.getByRole('button',{name:'Enable application'}).click();
  await react.getByRole('button',{name:'Disable application'}).waitFor();
  const rp=await page(b,reactOrigin),rf=rp.frameLocator('mpango-chat-host iframe');
  await rf.getByRole('button',{name:'Zungumza nasi'}).click();
  await ask(rp,rf,'Swahili app first question.');
  const orders=await seat('alder-orders');
  await reply(orders,'alder_orders','Swahili app first question.','Order agent replying.');
  await rp.bringToFront();
  await rf.getByText('Order agent replying.',{exact:true}).waitFor();
  assert.equal(await orders.getByRole('button',{name:/^alder_care ·/}).count(),0);
  const w=await admin('willow');
  assert.equal(await w.locator('article').count(),0);
  assert.deepEqual(await w.locator('[name=team] option').allTextContents(),['willow-care']);
  await create(w,'Willow desk','care','http://127.0.0.1:4203','willow-care');
  assert.equal(await a.locator('article').filter({hasText:'Willow desk'}).count(),0);
  await html.getByRole('button',{name:'Disable application'}).click();
  await html.getByRole('button',{name:'Enable application'}).waitFor();
  await stop(s.p);s=await live();
  const again=await admin('alder'), restored=again.locator('article').filter({hasText:'Care desk'});
  assert.equal(await restored.getByLabel('HTML snippet').inputValue(),snippet);
  await restored.getByRole('button',{name:'Enable application'}).waitFor();
  const fresh=await page(b,htmlOrigin),freshFrame=await open(fresh);
  await freshFrame.getByText('Chat is unavailable for this application.',{exact:true}).waitFor();
  assert.equal(Object.values((await disk()).conversations).filter(c=>c.app==='alder_care').length,1);
  await fresh.getByLabel('Sample',{exact:true}).fill('host stays usable');
  await fresh.getByRole('button',{name:'Save sample'}).click();
  await fresh.getByRole('heading',{name:'Sample saved'}).waitFor();
  await restored.getByRole('button',{name:'Enable application'}).click();
  await restored.getByRole('button',{name:'Disable application'}).waitFor();
  await p.reload();f=await open(p);
  await f.getByText('Care agent replying.',{exact:true}).waitFor();
  await ask(p,f,'Existing embed works after re-enable.');
});

test('same-tab shop switch clears drafts, fences a late save, and resets an expired session',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'setup-switch-')), file=join(dir,'state.json');
  const app=await start(t,root,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_STATE_FILE:file,CHAT_SETUP:'1'});
  const b=await launch();
  t.after(async()=>{await b.close();await stop(app.p);await rm(dir,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(file,'utf8'));
  const p=await page(b,service+'/setup');
  const fresh=await page(b,service+'/setup');
  const sign=async(p,org)=>{
    await p.getByLabel('Administrator code').fill((await disk()).setupAdmins[org]);
    await p.getByRole('button',{name:'Sign in to setup'}).click();
    await p.getByRole('heading',{name:'Shop: '+org}).waitFor();
  };
  const fill=async(p,name,id)=>{
    await p.getByLabel('Application name').fill(name);
    await p.getByLabel('App ID').fill(id);
    await p.getByLabel('Site origin').fill('http://127.0.0.1:4291');
    await p.locator('#create [name=locale]').selectOption('sw');
    await p.getByLabel('Offer trial inquiries in chat').check();
  };
  const snapshot=p=>p.locator('#create').evaluate(f=>Object.fromEntries(new FormData(f)));
  const out=p=>p.getByRole('button',{name:'Sign out'}).click();
  await sign(fresh,'willow');
  const baseline=await snapshot(fresh);
  await sign(p,'alder');
  await fill(p,'Unsaved Alder title','unsaved');
  await p.getByLabel('Receiving group').selectOption('alder-orders');
  await p.getByLabel('Backup agent').selectOption('alder-care');
  await p.getByRole('button',{name:'Usage and work queue'}).click();
  await p.getByLabel('From date (UTC)').fill('2025-01-02');
  await p.evaluate(()=>localStorage.setItem('unrelated-host-preference','keep'));
  await out(p);await sign(p,'willow');
  assert.deepEqual(await snapshot(p),baseline,'Same-tab defaults must equal a fresh Willow window');
  assert.equal(await p.locator('#usage').isVisible(),false);
  assert.equal(await p.getByLabel('From date (UTC)').inputValue(),await fresh.getByLabel('From date (UTC)').inputValue());
  assert.equal(await p.evaluate(()=>localStorage.getItem('unrelated-host-preference')),'keep');
  let release, marked;
  const hold=new Promise(r=>release=r), arrived=new Promise(r=>marked=r);
  await out(p);await sign(p,'alder');
  await fill(p,'Saved Alder preview','persist');
  const intercept=async route=>{
    if(route.request().method()!=='POST')return route.continue();
    const response=await route.fetch();
    assert.equal(response.status(),201);
    marked();
    await hold;
    await route.fulfill({response}).catch(()=>{});
  };
  await p.route(service+'/api/setup/apps',intercept);
  await p.getByRole('button',{name:'Create preview'}).click();
  await arrived;
  await out(p);await sign(p,'willow');
  release();await p.unroute(service+'/api/setup/apps',intercept);
  assert.deepEqual(await snapshot(p),baseline);
  assert.equal(await p.getByText('Saved Alder preview',{exact:true}).count(),0);
  assert.equal(await p.locator('#notice').textContent(),'Signed in.');
  await fill(p,'Unsubmitted expired draft','expired');
  const expired=route=>route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'Expired fixture session'})});
  await p.route(service+'/api/setup/usage?*',expired);
  await p.getByRole('button',{name:'Usage and work queue'}).click();
  await p.getByRole('button',{name:'Sign in to setup'}).waitFor();
  await p.unroute(service+'/api/setup/usage?*',expired);
  await sign(p,'alder');
  await p.getByRole('heading',{name:'Saved Alder preview',exact:true}).waitFor();
  assert.equal(await p.getByLabel('Application name').inputValue(),'');
  assert.equal(await p.getByLabel('Offer trial inquiries in chat').isChecked(),false);
  await p.getByText('Brand settings',{exact:true}).click();
  await p.getByLabel('Brand name').fill('Unpublished Alder edit');
  let signal, unblock, completed;
  const entered=new Promise(r=>signal=r), delayError=new Promise(r=>unblock=r), finished=new Promise(r=>completed=r);
  const late=async route=>{signal();await delayError;await expired(route).catch(()=>{});completed();};
  await p.route(service+'/api/setup/usage?*',late);
  await p.getByRole('button',{name:'Usage and work queue'}).click();
  await entered;await out(p);await sign(p,'willow');
  unblock();await finished;await p.unroute(service+'/api/setup/usage?*',late);
  assert.equal(await p.locator('#notice').textContent(),'Signed in.');
  assert.equal(await p.getByLabel('Brand name').count(),0);
  assert.equal(await p.locator('#usage-status').textContent(),'');
  await out(p);await sign(p,'alder');
  await p.getByText('Brand settings',{exact:true}).click();
  assert.equal(await p.getByLabel('Brand name').inputValue(),'Saved Alder preview');
  await fill(p,'Alder can still create','ordinary');
  await p.getByRole('button',{name:'Create preview'}).click();
  await p.getByRole('heading',{name:'Alder can still create',exact:true}).waitFor();
  assert.equal((await disk()).managedApps.length,2);
});

test('operator opens a third shop; routing changes preserve app, authorship and pending trial across restart',async t=>{
  const d=await mkdtemp(join(tmpdir(),'setup-onboard-')),file=join(d,'state.json');
  const wrongFile=join(d,'wrong.txt'), correctFile=join(d,'correct.txt');
  await writeFile(wrongFile,'');await writeFile(correctFile,'');
  const env={CHAT_STATE_FILE:file,CHAT_SETUP:'1',CHAT_ONBOARD:'1'};
  const live=()=>start(t,root,'server/inbox/serve.mjs',[],service+'/setup',env);
  let s=await live();
  const previous='http://127.0.0.1:4201', correct='http://127.0.0.1:4203';
  const h=await start(t,root,'examples/setup/host.mjs',[wrongFile,'',correctFile],previous);
  const b=await launch();
  t.after(async()=>{await b.close();await Promise.all([h.p,s.p].map(stop));await rm(d,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(file,'utf8'));
  const ops=await page(b,service+'/onboard');
  await ops.getByLabel('Local operator code').fill((await disk()).setupOperator);
  for(const [label,value] of [['Shop slug','spruce'],['First seat slug','alpha'],['Backup seat slug','beta']])await ops.getByLabel(label).fill(value);
  await ops.getByRole('button',{name:'Create rehearsal shop'}).click();
  await ops.getByRole('status').getByText('Shop spruce created.',{exact:true}).waitFor();
  const roleCodes=await ops.locator('#codes dd').allTextContents();
  assert.equal(new Set(roleCodes).size,3);
  await ops.getByRole('button',{name:'Clear displayed codes'}).click();
  assert.equal(await ops.locator('#codes dd').count(),0);
  const admin=async(org,code)=>{
    const p=await page(b,service+'/setup');
    await p.getByLabel('Administrator code').fill(code);
    await p.getByRole('button',{name:'Sign in to setup'}).click();
    await p.getByRole('heading',{name:'Shop: '+org}).waitFor();
    return p;
  };
  let a=await admin('spruce',roleCodes[0]);
  for(const [label,value] of [['Application name','Spruce reception'],['App ID','intake'],['Site origin',previous]])await a.getByLabel(label).fill(value);
  await a.getByLabel('Receiving group').selectOption('spruce-alpha');
  await a.getByLabel('Backup agent').selectOption('spruce-beta');
  await a.getByLabel('Offer trial inquiries in chat').check();
  await a.getByRole('button',{name:'Create preview'}).click();
  const status=message=>a.getByRole('status').getByText(message,{exact:false}).waitFor();
  await a.getByRole('button',{name:'Enable application'}).click();
  await a.getByRole('button',{name:'Disable application'}).waitFor();
  await a.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:service});await a.bringToFront();
  await a.getByRole('button',{name:'Copy HTML snippet'}).click();await status('HTML snippet copied.');
  const snippet=await a.evaluate(()=>navigator.clipboard.readText());
  assert(snippet.includes('spruce_intake')&&roleCodes.every(code=>!snippet.includes(code))&&!snippet.includes('spruce-alpha'));
  await writeFile(wrongFile,snippet);await writeFile(correctFile,snippet);
  const p=await page(b,previous), f=await open(p);
  await ask(p,f,'Is the Spruce trial ready?');
  await f.getByRole('button',{name:'Ask about a trial'}).click();
  await f.getByRole('button',{name:'Review request'}).click();
  await f.getByRole('button',{name:'Confirm request'}).click();
  await f.getByText('Trial inquiry received. Waiting for a human agent.',{exact:true}).waitFor();
  const old=await signIn(b,roleCodes[1]);
  await reply(old,'spruce_intake','Is the Spruce trial ready?','Spruce alpha replied.');
  await p.bringToFront();await f.getByText('Spruce alpha replied.',{exact:true}).waitFor();
  const before=await disk(), thread=Object.values(before.conversations).find(c=>c.app==='spruce_intake');
  for(const org of ['alder','willow']){
    const other=await admin(org,before.setupAdmins[org]);
    assert.equal(await other.getByRole('heading',{name:'Spruce reception'}).count(),0);
    assert.equal((await other.locator('select[name=team] option').allTextContents()).some(x=>x.startsWith('spruce')),false);
  }
  await a.getByRole('button',{name:'Edit routing and website'}).click();
  await a.getByLabel('Website address').fill(correct);
  await a.getByLabel('Primary seat').selectOption('spruce-beta');
  await a.getByLabel('Relief seat').selectOption('');
  await a.getByRole('button',{name:'Save routing'}).click();
  await status('Routing saved.');
  assert.equal(await a.getByLabel('HTML snippet').inputValue(),snippet);
  await old.getByRole('button',{name:/^spruce_intake ·/}).waitFor({state:'detached'});
  const next=await signIn(b,roleCodes[2]);
  await next.getByRole('button',{name:/^spruce_intake ·/}).click();
  await next.getByText(/Other agent: Spruce alpha replied.*Original seat: spruce-alpha/).waitFor();
  const q=await page(b,correct), qf=await open(q);
  await ask(q,qf,'New Spruce visitor at the corrected website.');
  await a.getByRole('button',{name:'Usage and work queue'}).click();
  await a.getByText('Open trial inquiries not marked followed up: 1',{exact:true}).waitFor();
  await a.getByRole('button',{name:'Disable application'}).click();
  await a.getByRole('button',{name:'Enable application'}).waitFor();
  await stop(s.p);s=await live();
  a=await admin('spruce',roleCodes[0]);
  await a.getByRole('button',{name:'Enable application'}).waitFor();
  const finished=await disk(), saved=finished.managedApps.find(x=>x.id==='spruce_intake');
  assert.equal(saved.origin,correct);
  assert.equal(saved.team,'spruce-beta');
  assert.equal(saved.enabled,false);
  assert.deepEqual(saved.brandHistory,before.managedApps[0].brandHistory);
  const records=Object.values(finished.conversations).filter(c=>c.app===saved.id);
  assert.equal(records.length,2);
  assert(records.every(c=>c.assignedTo==='spruce-beta'));
  assert.equal(records.find(c=>c.id===thread.id).messages.find(m=>m.role==='agent').agentId,'spruce-alpha');
  assert.equal(records.find(c=>c.id===thread.id).trial.requestId,thread.trial.requestId);
  assert.deepEqual(saved.routingHistory[0].handoffs,[{id:thread.id,from:'spruce-alpha',to:'spruce-beta'}]);
  assert.equal(finished.accounts.find(v=>v.id==='spruce-alpha').apps.length,0);
  const fresh=await page(b,correct), ff=await open(fresh);
  await ff.getByText('Chat is unavailable for this application.',{exact:true}).waitFor();
  await a.getByRole('button',{name:'Enable application'}).click();
  await a.getByRole('button',{name:'Disable application'}).waitFor();
  await p.reload();await p.locator('mpango-chat-host .retry').waitFor();
  assert.equal(await f.locator('#launcher').count(),0);
});

test('managed bilingual evidence stays scoped and does not inflate the human queue',async t=>{
  const d=await mkdtemp(join(tmpdir(),'managed-knowledge-')),state=join(d,'state.json');
  const paths=['a','b','c'].map(x=>join(d,x+'.txt'));
  for(const path of paths)await writeFile(path,'');
  const mark=join(d,'selector-start'), release=join(d,'selector-release'), wrapped=join(d,'local-selector.mjs');
  await writeFile(wrapped,`import {startInbox} from ${JSON.stringify(new URL('server/inbox/serve.mjs',root).href)};
import {existsSync, writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
startInbox({assistantTimeoutMs:6000,infer:async({candidates,signal})=>{
  const only=candidates[0];
  if(/held(?:-[0-9]+)? fixture/.test(only?.source??'')){
    writeFileSync(${JSON.stringify(mark)},'started');
    while(!signal.aborted&&!existsSync(${JSON.stringify(release)}))await delay(15);
  }
  return only?.id;
}});`);
  const s=await start(t,root,wrapped,[],service+'/setup',{CHAT_SETUP:'1',CHAT_STATE_FILE:state});
  const home='http://127.0.0.1:4201', other='http://127.0.0.1:4203';
  const host=await start(t,root,'examples/setup/host.mjs',paths,home);
  const b=await launch();
  t.after(async()=>{await b.close();await Promise.all([s.p,host.p].map(stop));await rm(d,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(state,'utf8'));
  async function admin(org,origin,path){
    const p=await page(b,service+'/setup');
    await p.getByLabel('Administrator code').fill((await disk()).setupAdmins[org]);
    await p.getByRole('button',{name:'Sign in to setup'}).click();
    await p.getByRole('heading',{name:'Shop: '+org}).waitFor();
    const form=p.locator('#create');
    for(const [key,value] of [['Application name',org+' knowledge'],['App ID','help'],['Site origin',origin]])await form.getByLabel(key).fill(value);
    await form.getByLabel('Offer trial inquiries in chat').check();
    await form.getByRole('button',{name:'Create preview'}).click();
    await p.getByRole('button',{name:'Enable application'}).click();
    await p.getByRole('button',{name:'Disable application'}).waitFor();
    await writeFile(path,await p.getByLabel('HTML snippet').inputValue());
    await p.getByRole('button',{name:'Manage local knowledge'}).click();
    return p;
  }
  const a=await admin('alder',home,paths[0]), w=await admin('willow',other,paths[2]);
  const status=(p,text)=>p.locator('#notice').getByText(text,{exact:true}).waitFor();
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  const rows=[
    ['hours','When do you open?','Opening hours','Open at ten.','Mnafungua lini?','Saa za kazi','Tunafungua saa nne.'],
    ['stock','Is the sample available?','Sample stock','The sample is ready.','Sampuli ipo?','Hisa ya sampuli','Sampuli ipo tayari.'],
    ['delivery','Where do you deliver?','Delivery area','We deliver to the sample market.','Mnapeleka wapi?','Eneo la usafirishaji','Tunapeleka katika soko la mfano.']
  ];
  async function draft(p,r,existing=false){
    await p.getByLabel('Knowledge entry').selectOption(existing?r[0]:'');
    if(!existing)await p.getByLabel('Knowledge ID').fill(r[0]);
    for(const [i,lang] of [[1,'English'],[4,'Kiswahili']]){
      await p.getByLabel(lang+' question').fill(r[i]);
      await p.getByLabel(lang+' aliases (one per line)').fill(r[i+1]);
      await p.getByLabel(lang+' answer').fill(r[i+2]);
      await p.getByLabel(lang+' source').fill(lang+' '+r[0]+' fixture');
    }
    await button(p,'Save knowledge draft').click();
    await status(p,'Knowledge draft saved privately.');
  }
  async function publish(p){await button(p,'Publish knowledge draft').click();await status(p,'Knowledge published.');}
  const p=await page(b,home), f=await open(p);
  assert.equal(Object.keys((await disk()).conversations).length,0);
  await draft(a,rows[0]);
  await a.getByLabel('Private knowledge preview').getByText('Open at ten.',{exact:false}).waitFor();
  assert.equal(await f.getByText('Open at ten.',{exact:true}).count(),0);
  assert.equal((await disk()).managedApps.find(x=>x.id==='alder_help').assistant,undefined);
  await publish(a);
  await draft(a,rows[1]);await publish(a);
  await draft(a,rows[2]);await publish(a);
  const willow=['hours',rows[0][1],rows[0][2],'Willow opens at noon.',rows[0][4],rows[0][5],'Willow inafungua adhuhuri.'];
  await draft(w,willow);await publish(w);
  await button(w,'Enable local assistant').click();
  await button(a,'Enable local assistant').click();
  await status(a,'Local assistant enabled for this app.');
  const verifyAnswer=async(frame,text,source)=>{
    const x=frame.locator('#transcript li').filter({has:frame.getByText(text,{exact:true})}).last();
    await x.waitFor();assert.match(await x.locator('small').textContent(),source);
  };
  for(const [i,lang] of [[1,'en'],[4,'sw']]){
    await f.locator('#language').selectOption(lang);
    for(const r of rows){
      await ask(p,f,r[i+1]);
      await verifyAnswer(f,r[i+2],new RegExp(r[0]+' fixture \\(v1\\)'));
    }
  }
  const wp=await page(b,other), wf=await open(wp);
  await ask(wp,wf,'Opening hours');await verifyAnswer(wf,willow[3],/hours fixture/);
  assert.equal(await wf.getByText('Open at ten.',{exact:true}).count(),0);
  const conflict=['other-hour','Alternate question','Opening hours','Conflicting response.','Swali jingine','Saa za kazi','Jibu linapingana.'];
  await draft(a,conflict);await publish(a);
  await f.locator('#language').selectOption('en');
  await ask(p,f,'Opening hours');
  await f.getByText('I don’t have a reliable answer. You can ask a human agent.',{exact:true}).waitFor();
  assert.equal(await f.getByText('Conflicting response.',{exact:true}).count(),0);
  await button(a,'Withdraw knowledge entry').click();
  await status(a,'Knowledge withdrawn.');
  const revised=[...rows[0]];revised[3]='We now open at eleven.';
  await draft(a,revised,true);
  await ask(p,f,'When do you open?');
  await verifyAnswer(f,'Open at ten.',/v1/);
  assert.equal(await f.getByText('We now open at eleven.',{exact:true}).count(),0);
  await publish(a);
  await ask(p,f,'When do you open?');await verifyAnswer(f,revised[3],/v2/);
  await button(a,'Restore knowledge version 1').click();
  await status(a,'Earlier knowledge published as a new version.');
  const oldHoursCount=await f.getByText('Open at ten.',{exact:true}).count();
  await ask(p,f,'When do you open?');
  // The saved question can be acknowledged before the new answer is rendered.
  // Wait for a new matching message rather than asserting on the old v1 row.
  await f.getByText('Open at ten.',{exact:true}).nth(oldHoursCount).waitFor();
  assert.equal(await f.getByText('Open at ten.',{exact:true}).count(),oldHoursCount+1);
  await verifyAnswer(f,'Open at ten.',/v3/);
  await ask(p,f,'A question with no published evidence?');
  await f.getByText('I don’t have a reliable answer. You can ask a human agent.',{exact:true}).last().waitFor();
  const adminUsage=async()=>{
    if(!await a.locator('#usage').isVisible())await button(a,'Usage and work queue').click();
    const result=a.waitForResponse(r=>r.url().includes('/api/setup/usage?')&&r.ok());
    await button(a,'Refresh usage').click();await result;
    await a.getByRole('heading',{name:'Activity in selected UTC dates'}).waitFor();
    return a.locator('#usage-data');
  };
  const tallies=box=>box.locator('dd:nth-of-type(odd)').allTextContents();
  assert.deepEqual(await tallies(await adminUsage()),['1','0','0','0']);
  const seat=await signIn(b,(await disk()).accounts.find(a=>a.id==='alder-care').code);
  assert.equal(await seat.locator('#conversations li').count(),0);
  await seat.locator('#auto-conversations').getByText(/Unread 0/).waitFor();
  await p.bringToFront();
  await f.getByRole('button',{name:'Ask a human agent'}).click();
  await f.getByText('Waiting for a human agent.',{exact:true}).waitFor();
  await seat.locator('#conversations').getByText(/alder_help ·/).waitFor();
  await f.getByRole('button',{name:'Ask about a trial'}).click();
  await f.getByRole('button',{name:'Review request'}).click();
  const posts=[];
  await p.route(service+'/api/conversation/*/trial',async route=>{
    const response=await route.fetch();posts.push(response.status());
    if(posts.length===1)await route.abort();else await route.fulfill({response});
  });
  await f.getByRole('button',{name:'Confirm request'}).click();
  await f.getByRole('button',{name:'Retry request'}).click();
  await f.getByText('Trial inquiry received. Waiting for a human agent.',{exact:true}).waitFor();
  assert.deepEqual(posts,[201,200]);
  assert.deepEqual(await tallies(await adminUsage()),['1','1','1','0']);
  await reply(seat,'alder_help','A question with no published evidence?','Alder human reception remains available.');
  await p.bringToFront();await f.getByText('Alder human reception remains available.',{exact:true}).waitFor();
  await button(a,'Disable local assistant').click();await status(a,'Local assistant disabled. Human reception remains.');
  const fresh=await page(b,home), ff=await open(fresh);
  await ask(fresh,ff,'Opening hours');
  await seat.locator('#conversations li').last().waitFor();
  assert.deepEqual(await tallies(await adminUsage()),['2','2','1','0']);
  const data=Object.values((await disk()).conversations).filter(c=>c.app==='alder_help');
  assert.equal(data.filter(c=>c.queuedAt).length,2);assert.equal(data.filter(c=>c.trial).length,1);
  assert.equal(data.find(c=>c!==data[0]).messages.filter(m=>m.role==='assistant').length,0);
  const held=['held','When does Willow ship?','Dispatch time','This withdrawn answer must not arrive.','Mlango uko wapi?','Mlango wa ghala','Mlango uko karibu.'];
  await draft(w,held);await publish(w);
  await ask(wp,wf,'Dispatch time');
  for(let n=0;n<100;n++){
    if(await readFile(mark,'utf8').catch(()=>null))break;
    await new Promise(r=>setTimeout(r,25));
  }
  assert.equal(await readFile(mark,'utf8'),'started');
  await button(w,'Withdraw knowledge entry').click();await status(w,'Knowledge withdrawn.');
  await writeFile(release,'continue');
  await wf.getByText('I don’t have a reliable answer. You can ask a human agent.',{exact:true}).waitFor();
  const first=Object.values((await disk()).conversations).find(c=>c.app==='willow_help');
  assert.equal(first.messages.filter(m=>m.text==='Dispatch time').length,1);
  assert.equal(first.messages.filter(m=>m.replyTo===first.messages.find(v=>v.text==='Dispatch time').id).length,1);
  await ask(wp,wf,'Dispatch time');
  await wf.getByText('I don’t have a reliable answer. You can ask a human agent.',{exact:true}).nth(1).waitFor();
  const willowThread=Object.values((await disk()).conversations).find(c=>c.app==='willow_help');
  assert.equal(willowThread.messages.some(m=>m.text===held[3]),false);
  assert.equal(willowThread.queuedAt,undefined);

  // Each visit sends exactly one question. The selector is held while a shop
  // admin edits its catalog using the same ordinary workflow as the guide.
  const heldCase=['race-held','Which pickup counter?','Pickup counter','Use the sample blue counter.',
    'Nichukue kaunta ipi?','Kaunta ya kuchukua','Tumia kaunta ya bluu ya mfano.'];
  const waits=[
    ['en','irrelevant'],['sw','irrelevant'],['en','withdraw'],['sw','withdraw'],
    ['en','conflict'],['sw','conflict'],['en','revise'],['sw','revise'],['en','disabled']
  ];
  for(const [index,[lang,change]] of waits.entries()){
    for(const f of [mark,release])await rm(f,{force:true});
    const item=[...heldCase];item[0]='held-'+index;
    item[1]+=' '+index;item[2]+=' '+index;item[4]+=' '+index;item[5]+=' '+index;
    await draft(w,item);await publish(w);
    const visitor=await page(b,other), frame=await open(visitor);
    await frame.locator('#language').selectOption(lang);
    const query=item[lang==='en'?2:5];
    const answerIndex=lang==='en'?3:6;
    let expected=item[answerIndex],version=1;
    await ask(visitor,frame,query);
    for(let n=0;n<100&&!await readFile(mark,'utf8').catch(()=>null);n++)await new Promise(r=>setTimeout(r,25));
    assert.equal(await readFile(mark,'utf8'),'started');
    if(change==='withdraw'){
      await button(w,'Withdraw knowledge entry').click();await status(w,'Knowledge withdrawn.');
    }else if(change==='revise'){
      const revision=[...item];revision[answerIndex]=expected+' Updated.';
      expected=revision[answerIndex];version=2;
      await draft(w,revision,true);await publish(w);
    }else if(change==='disabled'){
      await button(w,'Disable local assistant').click();await status(w,'Local assistant disabled. Human reception remains.');
      await button(w,'Enable local assistant').click();await status(w,'Local assistant enabled for this app.');
    }else{
      const extra=[...item];extra[0]='edit-'+index;extra[1]='A distinct question '+index;extra[4]='Swali tofauti '+index;
      extra[3]='A separate answer.';extra[6]='Jibu tofauti.';
      if(change==='irrelevant'){extra[2]='Unrelated EN '+index;extra[5]='Unrelated SW '+index;}
      await draft(w,extra);await publish(w);
    }
    await writeFile(release,'continue');
    const current=async()=>Object.values((await disk()).conversations).find(c=>c.messages.some(m=>m.text===query));
    if(change==='disabled'){
      // The obsolete question remains saved; the old automatic reply is not
      // revived by switching the application back on.
      await visitor.waitForTimeout(550);
      assert.deepEqual((await current()).messages.map(m=>m.role),['visitor']);
    }else{
      const fallback=lang==='en'?'I don’t have a reliable answer. You can ask a human agent.':
        'Sina jibu la kuaminika. Unaweza kuomba msaada wa mhudumu.';
      const stillValid=['irrelevant','revise'].includes(change);
      if(stillValid)await verifyAnswer(frame,expected,new RegExp((lang==='en'?'English':'Kiswahili')+' '+item[0]+String.raw` fixture \(v${version}\)`));
      else await frame.getByText(fallback,{exact:true}).waitFor();
      const c=await current();assert.deepEqual(c.messages.map(m=>m.role),['visitor','assistant']);
      assert.equal(c.messages[1].text,stillValid?expected:fallback);
      assert.equal(c.messages[1].replyTo,c.messages[0].id);
      assert.equal(c.queuedAt,undefined);
    }
    await visitor.close();
  }
});

test('managed website move leaves three old conversations actionable without moving visitor history',async t=>{
  const d=await mkdtemp(join(tmpdir(),'routing-repair-')),file=join(d,'state.json');
  const paths=[join(d,'before'),join(d,'after')];
  for(const p of paths)await writeFile(p,'');
  const prior='http://127.0.0.1:4201',next='http://127.0.0.1:4203';
  const env={CHAT_STATE_FILE:file,CHAT_SETUP:'1'};
  const boot=()=>start(t,root,'server/inbox/serve.mjs',[],service+'/setup',env);
  let s=await boot();
  const host=await start(t,root,'examples/setup/host.mjs',[paths[0],'',paths[1]],prior);
  const b=await launch();
  t.after(async()=>{await b.close();await Promise.all([s.p,host.p].map(stop));await rm(d,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(file,'utf8'));
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  const notice=(p,text)=>p.locator('#notice').getByText(text,{exact:true}).waitFor();
  const admin=async()=>{
    const a=await page(b,service+'/setup');
    await a.getByLabel('Administrator code').fill((await disk()).setupAdmins.alder);
    await button(a,'Sign in to setup').click();
    await a.getByRole('heading',{name:'Shop: alder'}).waitFor();
    return a;
  };
  let a=await admin();
  for(const [l,v] of [['Application name','Alder delivery desk'],['App ID','desk'],['Site origin',prior]])await a.getByLabel(l).fill(v);
  await a.getByLabel('Receiving group').selectOption('alder-care');
  await a.getByLabel('Backup agent').selectOption('alder-orders');
  await a.getByLabel('Offer trial inquiries in chat').check();
  await button(a,'Create preview').click();await notice(a,'Preview created. Review the details before enabling.');
  await button(a,'Enable application').click();await button(a,'Disable application').waitFor();
  const snippet=await a.getByLabel('HTML snippet').inputValue();
  for(const p of paths)await writeFile(p,snippet);
  const seat=async id=>signIn(b,(await disk()).accounts.find(x=>x.id===id).code);
  let first=await seat('alder-care');
  const pick=(p,id)=>p.locator('#c-'+id).getByRole('button').click();
  async function trial(question){
    const p=await page(b,prior),f=await open(p);
    await ask(p,f,question);
    await button(f,'Ask about a trial').click();await button(f,'Review request').click();await button(f,'Confirm request').click();
    await f.getByText(/Trial inquiry received/).waitFor();
    const c=Object.values((await disk()).conversations).find(x=>x.messages.some(m=>m.text===question));
    return {p,f,c};
  }
  const assigned=await trial('Already assigned on the first site.');
  await reply(first,'alder_desk','Already assigned on the first site.','Original reply on the first site.');
  await assigned.p.bringToFront();await assigned.f.getByText('Original reply on the first site.',{exact:true}).waitFor();
  const closed=await trial('Closed and still pending on the first site.');
  await pick(first,closed.c.id);await button(first,'Accept conversation').click();
  await button(first,'End conversation').click();await first.getByText('Conversation ended.',{exact:true}).last().waitFor();
  const waiting=await trial('Still waiting on the first site.');
  const savedText='Routing saved. The application ID and snippet did not change.';
  const fillRouting=async(origin,primary,relief)=>{
    await button(a,'Edit routing and website').click();
    await a.getByLabel('Website address').fill(origin);
    await a.getByLabel('Primary seat').selectOption(primary);await a.getByLabel('Relief seat').selectOption(relief);
  };
  const isRouting=r=>r.url()===service+'/api/setup/routing'&&r.request().method()==='POST';
  const config=async()=>{const x=(await disk()).managedApps.find(c=>c.id==='alder_desk');return [x.origin,x.team,x.backup,x.routingRevision??0];};
  const firstSave=a.waitForResponse(isRouting);
  await fillRouting(prior,'alder-orders','alder-care');
  await button(a,'Save routing').click();
  assert.equal((await firstSave).status(),200);
  await notice(a,savedText);
  assert.deepEqual(await config(),[prior,'alder-orders','alder-care',1]);
  await a.getByText('Primary: alder-orders · Relief: alder-care · Routing version 1',{exact:true}).waitFor();

  let started,release;
  const intercepted=new Promise(r=>{started=r;});
  const held=new Promise(r=>{release=r;});
  await a.route(service+'/api/setup/routing',async route=>{started();await held;await route.continue().catch(()=>{});},{times:1});
  await fillRouting(next,'alder-care','alder-orders');
  const secondSave=a.waitForResponse(isRouting);
  try{
    await button(a,'Save routing').click();await intercepted;
    assert.notEqual(await a.locator('#notice').textContent(),savedText,'Previous success cannot stand for the second save');
    await notice(a,'Saving routing…');
    assert.deepEqual(await config(),[prior,'alder-orders','alder-care',1]);
  }finally{release();}
  const secondResponse=await secondSave;
  assert.equal(secondResponse.status(),200);
  await notice(a,savedText);
  const payload=await secondResponse.json();
  assert.deepEqual([payload.origin,payload.team,payload.backup,payload.routingRevision],[next,'alder-care','alder-orders',2]);
  const configured=[next,'alder-care','alder-orders',2];
  assert.deepEqual(await config(),configured);
  await a.getByText(next+' · alder-care · en',{exact:true}).waitFor();
  await a.getByText('Primary: alder-care · Relief: alder-orders · Routing version 2',{exact:true}).waitFor();
  assert.equal(await a.getByLabel('HTML snippet').inputValue(),snippet);
  await stop(s.p);s=await boot();a=await admin();
  assert.deepEqual(await config(),configured);
  await a.getByText(next+' · alder-care · en',{exact:true}).waitFor();
  first=await seat('alder-care');
  const refresh=async()=>{
    if(!await a.locator('#usage').isVisible())await button(a,'Usage and work queue').click();
    await button(a,'Refresh usage').click();
    return a.locator('#usage-data');
  };
  let report=await refresh();
  await report.getByText('Closed chat inquiries still pending: 1',{exact:true}).waitFor();
  const link=report.getByRole('listitem').filter({hasText:waiting.c.id}).getByRole('link',{name:'Open in agent inbox'});
  const waitingURL=new URL(await link.getAttribute('href'),service);
  assert.equal(waitingURL.searchParams.get('conversation'),waiting.c.id);
  await first.goto(waitingURL.href);
  await first.getByText('Selected '+waiting.c.id,{exact:true}).waitFor();
  await button(first,'Accept conversation').click();
  await first.getByText('Visitor: Still waiting on the first site.',{exact:true}).waitFor();
  assert.equal(await button(first,'Send reply').isVisible(),false);
  const transferIds=[waiting.c.id,assigned.c.id,closed.c.id], transferRequests=[];
  for(const [index,id] of transferIds.entries()){
    await pick(first,id);
    await first.getByText('Selected '+id,{exact:true}).waitFor();
    if(id===assigned.c.id)await first.getByText(/Original reply on the first site/).waitFor();
    const transfer=button(first,id===closed.c.id?'Transfer inquiry':'Transfer conversation');
    await transfer.waitFor();
    await first.getByLabel('Transfer to').selectOption('alder-orders');
    const priorTransfers=(await disk()).conversations[id].transfers??0;
    let arrived,release;
    const held=new Promise(r=>{arrived=r;});
    const gate=new Promise(r=>{release=r;});
    await first.route(service+'/api/conversation/'+id+'/transfer',async route=>{
      transferRequests.push([id,route.request().postDataJSON().recipient]);
      const response=await route.fetch();
      assert.equal(response.status(),200);
      arrived();
      await gate;
      await route.fulfill({response});
    },{times:1});
    try{
      await transfer.click();await held;
      const nextId=transferIds[index+1]??transferIds[0];
      const nextButton=first.locator('#c-'+nextId).getByRole('button');
      await nextButton.waitFor();
      // The former UI left this button clickable but silently ignored its selection.
      if(await nextButton.isEnabled()){
        await nextButton.click();
        assert.fail('While transfer response was held, a visible clickable selection did not transition: '+await first.locator('#current').textContent());
      }
      await first.locator('#status').getByText('Transferring. Wait for confirmation before selecting another conversation.',{exact:true}).waitFor();
      assert.equal(await first.locator('#current').textContent(),'Selected '+id);
      assert(await transfer.isDisabled()||!(await transfer.isVisible()));
    }finally{release();}
    await first.locator('#status').getByText('Conversation transferred.',{exact:true}).waitFor();
    await first.locator('#c-'+(transferIds[index+1]??transferIds[0])).getByRole('button').and(first.locator(':enabled')).waitFor();
    const saved=(await disk()).conversations[id];
    assert.equal(saved.assignedTo,'alder-orders');
    assert.equal(saved.transfers,priorTransfers+1);
  }
  assert.deepEqual(transferRequests,transferIds.map(id=>[id,'alder-orders']));
  const second=await seat('alder-orders');
  const archiveResponses=[];
  await second.route(service+'/api/conversation/*/trial-archive',async route=>{
    const one=await route.fetch(),repeat=await route.fetch();
    archiveResponses.push([one.status(),repeat.status()]);
    assert.deepEqual(await one.json(),await repeat.json());
    await route.fulfill({response:one});
  });
  for(const id of [waiting.c.id,assigned.c.id,closed.c.id]){
    await pick(second,id);
    if(id!==closed.c.id){
      await button(second,'End conversation').click();
      await second.getByText('Conversation ended.',{exact:true}).last().waitFor();
    }
    await second.getByLabel('Archive reason').selectOption('no_reply_channel');
    await button(second,'Archive inquiry').click();
    await second.getByText(/Archived inquiry .*alder-orders.*no reply channel/).waitFor();
  }
  assert.deepEqual(archiveResponses,[[200,200],[200,200],[200,200]]);
  report=await refresh();await report.getByText('Archived in selected dates: 3',{exact:false}).waitFor();
  assert.deepEqual(await report.locator('dd:nth-of-type(odd)').allTextContents(),['3','3','3','0']);
  const archivedEvents=report.getByRole('list',{name:'Usage events'}).locator('li').filter({hasText:'Inquiry archived'});
  await report.locator('summary').click();
  assert.equal(await archivedEvents.count(),3);
  for(const text of await archivedEvents.allTextContents())assert.match(text,/^\d{4}-\d{2}-\d{2}T.*Inquiry archived · http:\/\/127\.0\.0\.1:4201$/);
  for(const c of [waiting,assigned,closed]){
    assert.equal((await disk()).conversations[c.c.id].parent,prior);
    assert.equal((await disk()).conversations[c.c.id].trial.followedUp,undefined);
  }
  const snapshot=(await disk()).conversations;
  assert.equal(snapshot[assigned.c.id].messages.find(m=>m.role==='agent').agentId,'alder-care');
  await waiting.p.reload();await waiting.p.locator('mpango-chat-host .retry').waitFor();
  const p=await page(b,next),f=await open(p);
  await ask(p,f,'New website still receives ordinary work.');
  const saved=(await disk()).conversations;
  const newEntry=Object.values(saved).find(c=>c.parent===next);
  assert.equal(newEntry.messages.length,1);
  report=await refresh();await report.getByText('Waiting for an agent now: 1',{exact:true}).waitFor();
  assert.deepEqual(await report.locator('dd:nth-of-type(odd)').allTextContents(),['4','4','3','0']);
  const newTask=report.getByRole('listitem').filter({hasText:newEntry.id});
  assert.match(await newTask.textContent(),/Website: http:\/\/127\.0\.0\.1:4203/);
  assert(!((await newTask.textContent()).includes('Previous site')));
  await pick(first,newEntry.id);await button(first,'Accept conversation').click();
  await first.getByText('Visitor: New website still receives ordinary work.',{exact:true}).waitFor();
  await first.locator('#draft').fill('New site reply from the current primary.');
  await button(first,'Send reply').click();
  await p.bringToFront();await f.getByText('New site reply from the current primary.',{exact:true}).waitFor();
  await wait(async()=>Boolean((await disk()).conversations[newEntry.id].messages[1]?.displayed),'New site reply was not displayed');
  const finalState=(await disk()).conversations;
  assert.equal(finalState[newEntry.id].messages[1].agentId,'alder-care');
  await stop(s.p);s=await boot();
  assert.deepEqual((await disk()).conversations,finalState);
});

test('routing save recovery distinguishes rejection, lost acknowledgment, and stale shop responses',async t=>{
  const d=await mkdtemp(join(tmpdir(),'save-routing-')),file=join(d,'state.json');
  const s=await start(t,root,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_SETUP:'1',CHAT_STATE_FILE:file});
  const b=await launch();
  t.after(async()=>{await b.close();await stop(s.p);await rm(d,{recursive:true,force:true});});
  const read=async()=>JSON.parse(await readFile(file,'utf8'));
  const origin='http://127.0.0.1:4201',next='http://127.0.0.1:4203',third='http://127.0.0.1:4206';
  const state=async()=>{const x=(await read()).managedApps.find(row=>row.id==='alder_review');return [x.origin,x.team,x.backup??'',x.routingRevision??0];};
  const a=await page(b,service+'/setup'),button=(name)=>a.getByRole('button',{name,exact:true});
  const msg=(text)=>a.locator('#notice').getByText(text,{exact:false}).waitFor();
  const saved='Routing saved. The application ID and snippet did not change.';
  async function signin(org){
    await a.getByLabel('Administrator code').fill((await read()).setupAdmins[org]);
    await button('Sign in to setup').click();
    await a.getByRole('heading',{name:'Shop: '+org}).waitFor();
  }
  async function fill(value){
    await button('Edit routing and website').click();
    await a.getByLabel('Website address').fill(value);
  }
  await signin('alder');
  for(const [k,v] of [['Application name','Routing review'],['App ID','review'],['Site origin',origin]])await a.getByLabel(k).fill(v);
  await button('Create preview').click();await msg('Preview created.');
  await fill(origin+'/not-an-origin');await button('Save routing').click();
  await msg('Routing not saved.');
  assert.deepEqual(await state(),[origin,'alder-care','',0]);

  const endpoint=service+'/api/setup/routing';
  await a.route(endpoint,route=>route.abort(),{times:1});
  await fill(next);await button('Save routing').click();
  await msg('Save not confirmed. Current routing does not match your request: '+origin);
  assert.deepEqual(await state(),[origin,'alder-care','',0]);

  const posts=[];
  await a.route(endpoint,async route=>{
    posts.push((await route.fetch()).status());
    await route.abort();
  },{times:1});
  await a.route(service+'/api/setup/apps',route=>route.abort(),{times:1});
  await fill(next);await button('Save routing').click();
  await msg('Save not confirmed. Could not check current routing.');
  assert.equal(await button('Save routing').isDisabled(),true);
  assert.deepEqual(await state(),[next,'alder-care','',1]);assert.deepEqual(posts,[200]);
  await button('Reload current routing').click();
  await msg('Current routing: '+next+' · Primary: alder-care · Relief: none · Routing version 1.');
  assert.notEqual(await a.locator('#notice').textContent(),saved);
  assert.deepEqual(await state(),[next,'alder-care','',1]);

  await a.route(endpoint,async route=>{posts.push((await route.fetch()).status());await route.abort();},{times:1});
  await fill(third);await button('Save routing').click();
  await msg('Save not confirmed. Current routing matches your request: '+third);
  assert.deepEqual(await state(),[third,'alder-care','',2]);assert.deepEqual(posts,[200,200]);

  let release,started,done;
  const seen=new Promise(r=>{started=r;}), held=new Promise(r=>{release=r;}), end=new Promise(r=>{done=r;});
  await a.route(endpoint,async route=>{
    try{
      const response=await route.fetch();
      assert.equal(response.status(),200);started();
      await held;await route.fulfill({response}).catch(()=>{});
    }finally{done();}
  },{times:1});
  await fill(next);
  try{
    await button('Save routing').click();await seen;
    await button('Sign out').click();await signin('willow');
    release();await end;
    assert.equal(await a.locator('#notice').textContent(),'Signed in.');
    assert.equal(await a.getByText('Routing review',{exact:true}).count(),0);
    assert.deepEqual(await state(),[next,'alder-care','',3]);
  }finally{release();}
});

test('interleaved routing saves keep the current cards and read-only recovery scoped to each app',async t=>{
  const d=await mkdtemp(join(tmpdir(),'routing-cards-')),file=join(d,'state.json');
  const boot=()=>start(t,root,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_SETUP:'1',CHAT_STATE_FILE:file});
  let s=await boot();
  const b=await launch();
  t.after(async()=>{await b.close();await stop(s.p);await rm(d,{recursive:true,force:true});});
  const a=await page(b,service+'/setup');
  const read=async()=>JSON.parse(await readFile(file,'utf8'));
  const origin='http://127.0.0.1:4201', siteA='http://127.0.0.1:4203', siteB='http://127.0.0.1:4206';
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  const card=name=>a.locator('article').filter({has:a.getByRole('heading',{name,exact:true})});
  const global=text=>a.locator('#notice').getByText(text,{exact:false}).waitFor();
  const status=(c,text)=>c.getByRole('note').filter({hasText:text}).waitFor();
  const signin=async()=>{
    await a.getByLabel('Administrator code').fill((await read()).setupAdmins.alder);
    await button(a,'Sign in to setup').click();
    await global('Signed in.');
  };
  const create=async(name,id)=>{
    for(const [label,value] of [['Application name',name],['App ID',id],['Site origin',origin]])await a.getByLabel(label).fill(value);
    await button(a,'Create preview').click();await card(name).waitFor();
  };
  const submit=async(c,site)=>{
    await button(c,'Edit routing and website').click();
    await c.getByLabel('Website address').fill(site);
    await button(c,'Save routing').click();
  };
  const state=async id=>{
    const row=(await read()).managedApps.find(app=>app.id==='alder_'+id);
    return [row.origin,row.routingRevision??0,row.routingHistory?.length??0];
  };
  await signin();
  await create('Orchard A','orcharda');
  const ca=card('Orchard A'),cb=card('Orchard B');
  await submit(ca,siteB);await global('Routing saved.');
  assert.deepEqual(await state('orcharda'),[siteB,1,1]);
  await create('Orchard B','orchardb');
  let release,entered;
  const held=new Promise(r=>{release=r;}), started=new Promise(r=>{entered=r;});
  const posts=[];
  await a.route(service+'/api/setup/routing',async route=>{
    const {id}=route.request().postDataJSON();posts.push(id);
    if(id==='alder_orcharda'){entered();await held;}
    await route.continue();
  });
  try{
    await submit(ca,siteA);await started;
    await submit(cb,siteB);await global('Routing saved.');
    await cb.getByText(/Routing version 1/).waitFor();
    const [replacement]=await ca.elementHandles(); // This card was recreated by B's readback.
    assert.equal(await ca.getByRole('button',{name:'Save routing',exact:true,includeHidden:true}).isDisabled(),true);
    await a.route(service+'/api/setup/apps',route=>route.abort(),{times:1});
    release();
    await global('Could not check current routing.');
    assert.equal(await replacement.evaluate(element=>element.isConnected),true);
    assert.equal(await ca.getByRole('button',{name:'Reload current routing',exact:true,includeHidden:true}).isEnabled(),true,'current A card must not remain locked after read failure');
    await status(ca,'Save acknowledged');
    await status(cb,'Routing saved.');
    assert.equal(await ca.getByRole('button',{name:'Save routing',exact:true,includeHidden:true}).isDisabled(),true);
    assert.equal(await ca.getByRole('button',{name:'Reload current routing',exact:true,includeHidden:true}).isEnabled(),true);
    assert.deepEqual(await state('orcharda'),[siteA,2,2]);
    assert.deepEqual(await state('orchardb'),[siteB,1,1]);
    await a.route(service+'/api/setup/apps',route=>route.abort(),{times:1});
    await button(ca,'Reload current routing').click();
    await status(ca,'Could not check current routing. Reload current routing before saving again.');
    assert.deepEqual(posts,['alder_orcharda','alder_orchardb']);
    await button(ca,'Reload current routing').click();
    await status(ca,'Current routing: '+siteA);
    await status(cb,'Routing saved.');
    await ca.getByText(/Routing version 2/).first().waitFor();
    await cb.getByText(/Routing version 1/).first().waitFor();
    await button(ca,'Edit routing and website').click();
    assert.equal(await ca.getByLabel('Website address').inputValue(),siteA);
    assert.equal(await button(ca,'Save routing').isEnabled(),true);
    assert.deepEqual(posts,['alder_orcharda','alder_orchardb']);
  }finally{release();}
  await stop(s.p);s=await boot();
  await a.reload();await signin();
  await ca.getByText(/Routing version 2/).waitFor();
  await cb.getByText(/Routing version 1/).waitFor();
  assert.deepEqual(await state('orcharda'),[siteA,2,2]);
  assert.deepEqual(await state('orchardb'),[siteB,1,1]);
});

test('same-shop refresh preserves unsaved routing, brand and bilingual knowledge drafts',async t=>{
  const d=await mkdtemp(join(tmpdir(),'setup-drafts-')),file=join(d,'state.json');
  const s=await start(t,root,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_SETUP:'1',CHAT_STATE_FILE:file});
  const b=await launch();
  t.after(async()=>{await b.close();await stop(s.p);await rm(d,{recursive:true,force:true});});
  const p=await page(b,service+'/setup'), other=await page(b,service+'/setup');
  const disk=async()=>JSON.parse(await readFile(file,'utf8'));
  const origin='http://127.0.0.1:4201', changed='http://127.0.0.1:4203', third='http://127.0.0.1:4206';
  const btn=(p,name)=>p.getByRole('button',{name,exact:true});
  const notice=(p,text)=>p.locator('#notice').getByText(text,{exact:false}).waitFor();
  const card=(p,id)=>p.locator('article').filter({has:p.getByRole('heading',{name:'Draft '+id,exact:true})});
  const app=async id=>(await disk()).managedApps.find(row=>row.id==='alder_draft'+id.toLowerCase());
  async function signin(p,org='alder'){
    await p.getByLabel('Administrator code').fill((await disk()).setupAdmins[org]);
    await btn(p,'Sign in to setup').click();await notice(p,'Signed in.');
  }
  await signin(p);
  for(const id of ['A','B']){
    for(const [label,value] of [['Application name','Draft '+id],['App ID','draft'+id.toLowerCase()],['Site origin',origin]])await p.getByLabel(label).fill(value);
    await btn(p,'Create preview').click();await card(p,id).waitFor();
  }
  await signin(other);
  const ca=card(p,'A'), cb=card(p,'B');
  const openRouting=c=>btn(c,'Edit routing and website').click();
  const save=c=>btn(c,'Save routing').click();
  const site=c=>c.getByLabel('Website address');
  const welcome=c=>c.getByLabel('English welcome',{exact:true});
  const answer=c=>c.getByLabel('Kiswahili answer',{exact:true});
  const field=c=>c.getByLabel('English answer',{exact:true});
  await openRouting(cb);await site(cb).fill(third);
  await cb.getByText('Brand settings',{exact:true}).click();await welcome(cb).fill('Draft welcome only');
  await btn(cb,'Manage local knowledge').click();
  await cb.getByLabel('Knowledge ID').fill('sample');
  await field(cb).fill('Draft English');await answer(cb).fill('Rasimu ya Kiswahili');
  assert.equal(await answer(cb).inputValue(),'Rasimu ya Kiswahili');
  const unchangedB=await app('B');
  const posts=[];p.on('request',q=>{
    if(q.method()==='POST'&&/\/api\/setup\/(routing|brand|knowledge)$/.test(q.url()))posts.push(q.postDataJSON().id);
  });
  await openRouting(ca);await site(ca).fill(changed);await save(ca);await notice(p,'Routing saved.');
  assert.equal(await site(cb).inputValue(),third);
  assert.equal(await welcome(cb).inputValue(),'Draft welcome only');
  assert.equal(await field(cb).inputValue(),'Draft English');
  assert.equal(await answer(cb).inputValue(),'Rasimu ya Kiswahili');
  assert.deepEqual(await app('B'),unchangedB);

  let release,arrive;
  const held=new Promise(r=>{release=r;}), seen=new Promise(r=>{arrive=r;});
  await p.route(service+'/api/setup/routing',async route=>{arrive();await held;await route.continue();},{times:1});
  try{
    await save(cb);await seen;
    await openRouting(ca);await site(ca).fill(origin);
    await ca.getByText('Brand settings',{exact:true}).click();
    await welcome(ca).fill('Retained while B saves');
    await btn(ca,'Manage local knowledge').click();
    await field(ca).fill('Another draft');
    await field(ca).evaluate(e=>e.setSelectionRange(2,5));
    release();await notice(p,'Routing saved.');
    assert.deepEqual(await field(ca).evaluate(e=>[e===document.activeElement,e.selectionStart,e.selectionEnd]),[true,2,5]);
    assert.equal(await site(ca).inputValue(),origin);
    assert.equal(await welcome(ca).inputValue(),'Retained while B saves');
    assert.equal(await welcome(cb).inputValue(),'Draft welcome only');
    assert.equal(await answer(cb).inputValue(),'Rasimu ya Kiswahili');
    assert.equal((await app('B')).routingRevision,1);
    assert.deepEqual(posts,['alder_drafta','alder_draftb']);
  }finally{release();}

  const remoteA=card(other,'A');
  await remoteA.getByText('Brand settings',{exact:true}).click();
  await welcome(remoteA).fill('New saved version from another tab');
  await btn(remoteA,'Save draft').click();await notice(other,'Draft saved.');
  await openRouting(cb);await btn(cb,'Reload current routing').click();await notice(p,'Current routing:');
  await btn(ca,'Discard edits and load current settings').waitFor();
  assert.equal(await welcome(ca).inputValue(),'Retained while B saves');
  await btn(ca,'Save draft').click();await notice(p,'Review the current settings before saving.');
  assert.deepEqual(posts,['alder_drafta','alder_draftb']);
  await btn(ca,'Discard edits and load current settings').click();
  await ca.getByText('Brand settings',{exact:true}).click();
  assert.equal(await welcome(ca).inputValue(),'New saved version from another tab');
  assert.equal(await site(ca).inputValue(),origin);
  assert.equal((await app('A')).origin,changed);

  await p.route(service+'/api/setup/usage?*',route=>route.fulfill({
    status:401,json:{error:'Expired synthetic session'}
  }),{times:1});
  await btn(p,'Usage and work queue').click();
  await btn(p,'Sign in to setup').waitFor();
  assert.equal(await cb.count(),0);
  await signin(p,'willow');
  assert.equal(await cb.count(),0);
  await btn(p,'Sign out').click();await signin(p);
  await cb.getByText('Brand settings',{exact:true}).click();
  await btn(cb,'Manage local knowledge').click();
  assert.notEqual(await welcome(cb).inputValue(),'Draft welcome only');
  assert.equal(await answer(cb).inputValue(),'');
  assert.equal((await app('B')).brandDraft,unchangedB.brandDraft);
  assert.deepEqual((await app('B')).managedKnowledge,unchangedB.managedKnowledge);
});

test('late application lists keep newer saved brand and bilingual knowledge without losing the routing change',async t=>{
  const d=await mkdtemp(join(tmpdir(),'setup-snapshot-')),file=join(d,'state.json');
  const boot=()=>start(t,root,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_SETUP:'1',CHAT_STATE_FILE:file});
  let s=await boot();
  const b=await launch();
  t.after(async()=>{await b.close();await stop(s.p);await rm(d,{recursive:true,force:true});});
  const p=await page(b,service+'/setup');
  const disk=async()=>JSON.parse(await readFile(file,'utf8'));
  const origin='http://127.0.0.1:4201';
  const btn=(c,name)=>c.getByRole('button',{name,exact:true});
  const notice=(text)=>p.locator('#notice').getByText(text,{exact:false}).waitFor();
  const view=id=>p.locator('article').filter({has:p.getByRole('heading',{name:'Snapshot '+id,exact:true})});
  const idOf=id=>'alder_snapshot'+id.toLowerCase();
  const row=async id=>(await disk()).managedApps.find(row=>row.id===idOf(id));
  const sign=async()=>{
    await p.getByLabel('Administrator code').fill((await disk()).setupAdmins.alder);
    await btn(p,'Sign in to setup').click();await notice('Signed in.');
  };
  await sign();
  for(const id of ['A','B']){
    for(const [label,value] of [['Application name','Snapshot '+id],['App ID','snapshot'+id.toLowerCase()],['Site origin',origin]])await p.getByLabel(label).fill(value);
    await btn(p,'Create preview').click();await view(id).waitFor();
  }
  const writes=[];p.on('request',q=>{
    if(q.method()==='POST'&&/\/api\/setup\/(routing|brand|knowledge)$/.test(q.url()))
      writes.push([q.url().split('/').at(-1),q.postDataJSON().id,q.postDataJSON().action??'save']);
  });
  const site=(port)=>'http://127.0.0.1:'+port;
  async function routeSave(id,port){
    const c=view(id);
    await btn(c,'Edit routing and website').click();
    await c.getByLabel('Website address').fill(site(port));await btn(c,'Save routing').click();
  }
  const welcome=c=>c.getByLabel('English welcome',{exact:true});
  const brand=async c=>{
    if(!await welcome(c).isVisible())await c.getByText('Brand settings',{exact:true}).click();
  };
  const knowledge=async c=>{
    if(!await c.getByRole('combobox',{name:/Knowledge entry/}).isVisible())await btn(c,'Manage local knowledge').click();
  };
  async function saveBrand(c,text){
    await welcome(c).fill(text);await btn(c,'Save draft').click();await notice('Draft saved.');
  }
  async function withOldList(routeId,port,assertOld,edit){
    const endpoint=service+'/api/setup/apps';
    let capture,release,complete;
    const seen=new Promise(r=>{capture=r;}), hold=new Promise(r=>{release=r;}), done=new Promise(r=>{complete=r;});
    const intercept=async route=>{
      try{
        const response=await route.fetch();
        capture(await response.json());
        await hold;await route.fulfill({response}).catch(()=>{});
      }catch(err){capture({error:err.message});}
      finally{complete();}
    };
    await p.route(endpoint,intercept,{times:1});
    try{
      await routeSave(routeId,port);
      const timeout=AbortSignal.timeout(5000);
      const snapshot=await Promise.race([seen,new Promise((_,reject)=>timeout.addEventListener('abort',()=>reject(Error('No apps read captured')),{once:true}))]);
      assert.equal(snapshot.apps.find(x=>x.id===idOf(routeId)).origin,site(port));
      assertOld(snapshot.apps);
      await edit();
      release();await done;await notice('Routing saved.');
    }finally{release();await p.unroute(endpoint,intercept);}
  }

  // Ordered save, then repeat both app orders with the genuine older response.
  for(const [routing,draft,port] of [['A','B',4203],['B','A',4206]]){
    const c=view(draft), earlier='Earlier welcome '+draft, latest='Latest welcome '+draft;
    await brand(c);await saveBrand(c,earlier);
    await routeSave(routing,port);await notice('Routing saved.');
    await brand(c);assert.equal(await welcome(c).inputValue(),earlier);
    await withOldList(routing,port+1,apps=>{
      assert.equal(apps.find(x=>x.id===idOf(draft)).brandDraft.en,earlier);
    },async()=>{
      await saveBrand(c,latest);
      assert.equal((await row(draft)).brandDraft.en,latest);
    });
    assert.equal(await welcome(c).isVisible(),true);
    assert.equal(await welcome(c).inputValue(),latest);
    assert.equal(await c.getByRole('button',{name:'Publish saved draft',exact:true}).isEnabled(),true);
    await view(routing).getByText(site(port+1)+' · alder-care · en',{exact:true}).waitFor();
    assert.equal((await row(draft)).brandHistory.at(-1).values.en,'Welcome! How can we help?');
    await btn(c,'Publish saved draft').click();await notice('Brand published.');
    assert.equal((await row(draft)).brandHistory.at(-1).values.en,latest);
  }

  const c=view('B');await knowledge(c);
  const select=c.getByRole('combobox',{name:/Knowledge entry/});
  const en=c.getByLabel('English answer',{exact:true}),sw=c.getByLabel('Kiswahili answer',{exact:true});
  await c.getByLabel('Knowledge ID').fill('season');
  for(const [label,value] of [['English question','When does the season start?'],['Kiswahili question','Msimu unaanza lini?'],['English source','Season guide'],['Kiswahili source','Mwongozo wa msimu']])
    await c.getByLabel(label,{exact:true}).fill(value);
  await en.fill('Old English answer');await sw.fill('Jibu la zamani');
  await btn(c,'Save knowledge draft').click();await notice('Knowledge draft saved');
  await withOldList('A',4210,apps=>{
    assert.equal(apps.find(x=>x.id===idOf('B')).managedKnowledge[0].draft.sw.answer,'Jibu la zamani');
  },async()=>{
    await en.fill('New English answer');await sw.fill('Jibu jipya');
    await btn(c,'Save knowledge draft').click();await notice('Knowledge draft saved');
    assert.equal((await row('B')).managedKnowledge[0].draft.sw.answer,'Jibu jipya');
  });
  assert.equal(await select.isVisible(),true);
  assert.equal(await select.inputValue(),'season');
  assert.equal(await en.inputValue(),'New English answer');assert.equal(await sw.inputValue(),'Jibu jipya');
  assert.equal((await row('B')).managedKnowledge[0].versions.length,0);
  await view('A').getByText(site(4210)+' · alder-care · en',{exact:true}).waitFor();
  await btn(c,'Publish knowledge draft').click();await notice('Knowledge published.');
  assert.equal((await row('B')).managedKnowledge[0].versions.at(-1).values.sw.answer,'Jibu jipya');
  assert.deepEqual(writes,[
    ['brand',idOf('B'),'save'],['routing',idOf('A'),'save'],['routing',idOf('A'),'save'],['brand',idOf('B'),'save'],['brand',idOf('B'),'publish'],
    ['brand',idOf('A'),'save'],['routing',idOf('B'),'save'],['routing',idOf('B'),'save'],['brand',idOf('A'),'save'],['brand',idOf('A'),'publish'],
    ['knowledge',idOf('B'),'draft'],['routing',idOf('A'),'save'],['knowledge',idOf('B'),'draft'],['knowledge',idOf('B'),'publish']
  ]);
  await stop(s.p);s=await boot();await p.reload();await sign();
  await view('A').getByText(site(4210)+' · alder-care · en',{exact:true}).waitFor();
  await brand(c);assert.equal(await welcome(c).inputValue(),'Latest welcome B');
  await knowledge(c);await select.selectOption('season');
  assert.equal(await en.inputValue(),'New English answer');assert.equal(await sw.inputValue(),'Jibu jipya');
});
