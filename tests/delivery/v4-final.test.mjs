import assert from 'node:assert/strict';
import {copyFile,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {test} from 'node:test';
import {root,service,start,stop,launch,page,open,ask,signIn,reply,transcript} from './local-browser.mjs';

const site='http://127.0.0.1:4198',saas='http://127.0.0.1:4197/saas/';
const db=async f=>JSON.parse(await readFile(f,'utf8'));
const path=(base,file)=>fileURLToPath(new URL(file,base));
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const seen=(p,value)=>p.getByText(value,{exact:true}).waitFor();
const notice=(p,value)=>seen(p.getByRole('status'),value);
const rows=s=>Object.values(s.conversations);
const mark=()=>performance.now();
const spans=(...t)=>t.slice(1).map((x,i)=>Math.round(x-t[i]));
async function lab(t){
  const dir=await mkdtemp(join(tmpdir(),'v4-rehearsal-')),b=await launch();
  const active=[];
  t.after(async()=>{await b.close();await Promise.all(active.map(x=>stop(x.p)));await rm(dir,{recursive:true,force:true});});
  return {dir,b,boot:async(...args)=>{const proc=await start(t,...args);active.push(proc);return proc;}};
}
async function admin(b,file,org){
  const a=await page(b,service+'/setup');
  await a.getByLabel('Administrator code').fill((await db(file)).setupAdmins[org]);
  await button(a,'Sign in to setup').click();
  await a.getByRole('heading',{name:'Shop: '+org}).waitFor();
  return a;
}
async function create(a,title,slug,team,backup){
  for(const [label,value] of [['Application name',title],['App ID',slug],['Site origin',site]])
    await a.getByLabel(label).fill(value);
  await a.getByLabel('Receiving group').selectOption(team);
  await a.getByLabel('Backup agent (optional)').selectOption(backup);
  await a.getByLabel('Offer trial inquiries in chat').check();
  await button(a,'Create preview').click();await notice(a,'Preview created. Review the details before enabling.');
  return a.locator('article').filter({has:a.getByRole('heading',{name:title,exact:true})});
}
const insert=(html,snippet)=>html.replace('</body>',snippet+'\n</body>');
async function enable(card){
  await button(card,'Enable application').click();await button(card,'Disable application').waitFor();
}
async function confirm(f){
  await button(f,'Ask about a trial').click();await button(f,'Review request').click();await button(f,'Confirm request').click();
  await f.getByText(/Trial inquiry received/).waitFor();
}
async function usage(a){
  if(!(await a.locator('#usage').isVisible()))await button(a,'Usage and work queue').click();
  const ready=a.waitForResponse(r=>r.url().includes('/api/setup/usage?')&&r.ok());
  await button(a,'Refresh usage').click();await ready;
  await a.getByRole('heading',{name:'Activity in selected UTC dates'}).waitFor();
  return a.locator('#usage-data');
}
async function brand(a,name){
  await a.locator('summary').filter({hasText:'Brand settings'}).click();
  await a.getByLabel('Brand name').fill(name);
  await a.getByLabel('English welcome').fill('Welcome to the practice store.');
  await a.getByLabel('Kiswahili welcome').fill('Karibu kwenye duka la mazoezi.');
  await button(a,'Save draft').click();await a.getByRole('status').getByText(/Draft saved/).waitFor();
  await button(a,'Publish saved draft').click();await a.getByRole('status').getByText(/Brand published/).waitFor();
}

test('V4 clean package: timed new-shop HTML human reception, bilingual knowledge and closed trial handover',async t=>{
  const started=mark(),{dir,b,boot}=await lab(t),file=join(dir,'state.json'),html=join(dir,'store.html');
  const blank=await readFile(path(root,'examples/handover/blank.html'),'utf8');
  await writeFile(html,blank);
  await boot(root,'server/inbox/serve.mjs',[],service+'/inbox',{CHAT_SETUP:'1',CHAT_ONBOARD:'1',CHAT_STATE_FILE:file});
  await boot(root,'examples/handover/host.mjs',[html],site);
  const operator=(await db(file)).setupOperator,prepared=mark();
  assert.deepEqual((await db(file)).setupShops,[]);
  assert.deepEqual((await db(file)).managedApps,[]);
  const op=await page(b,service+'/onboard');
  await op.getByLabel('Local operator code').fill(operator);
  for(const [name,value] of [['org','marula'],['first','day'],['backup','night']])await op.locator('[name='+name+']').fill(value);
  await button(op,'Create rehearsal shop').click();
  await op.getByRole('heading',{name:'Private handoff'}).waitFor();
  await button(op,'Clear displayed codes').click();
  const ready=mark();
  const a=await admin(b,file,'marula');
  const card=await create(a,'Marula help','help','marula-day','marula-night');
  await a.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:service});
  await a.bringToFront();await button(card,'Copy HTML snippet').click();await notice(a,'HTML snippet copied.');
  const snippet=await a.evaluate(()=>navigator.clipboard.readText());
  assert.equal(snippet,await card.getByLabel('HTML snippet').inputValue());
  assert(!snippet.includes(operator));
  const copied=mark(),p=await page(b,site);
  assert.equal(await p.locator('mpango-chat-host').count(),0);
  await writeFile(html,insert(blank,snippet));await enable(card);
  await p.reload();const f=await open(p),embedded=mark();
  await ask(p,f,'Does the sample order need a reference?');
  const seat=async id=>signIn(b,(await db(file)).accounts.find(x=>x.id===id).code);
  const day=await seat('marula-day');
  await reply(day,'marula_help','Does the sample order need a reference?','Use the fictional reference on the sample order.');
  await p.bringToFront();await seen(f,'Use the fictional reference on the sample order.');
  const first=mark();
  console.log('V4 scripted timing ms (prepare, onboard, configure/copy, embed/enable, first reply, total after roles):',
    ...spans(started,prepared,ready,copied,embedded,first),Math.round(first-ready));
  assert(first-ready<600000);
  await button(a,'Manage local knowledge').click();
  await a.getByLabel('Knowledge ID').fill('collection');
  for(const [lang,question,answer] of [['English','Where is collection?','Use the sample collection desk.'],['Kiswahili','Je, nichukue wapi?','Chukua kwenye dawati la mfano.']]){
    await a.getByLabel(lang+' question').fill(question);
    await a.getByLabel(lang+' answer').fill(answer);
    await a.getByLabel(lang+' source').fill(lang+' Marula collection rehearsal');
  }
  await button(a,'Save knowledge draft').click();await notice(a,'Knowledge draft saved privately.');
  await button(a,'Publish knowledge draft').click();await notice(a,'Knowledge published.');
  await button(a,'Enable local assistant').click();await notice(a,'Local assistant enabled for this app.');
  const q=await page(b,site),g=await open(q);
  await ask(q,g,'Where is collection?');await seen(g,'Use the sample collection desk.');
  await g.locator('#language').selectOption('sw');
  await ask(q,g,'Je, nichukue wapi?');await seen(g,'Chukua kwenye dawati la mfano.');
  assert.match(await g.locator('#transcript small').last().textContent(),/Kiswahili Marula collection rehearsal \(v1\)/);
  await g.locator('#language').selectOption('en');
  await button(g,'Ask a human agent').click();await seen(g,'Waiting for a human agent.');
  await confirm(g);
  const trial=rows(await db(file)).find(x=>x.trial);
  await day.locator('#c-'+trial.id).getByRole('button').click();await button(day,'Accept conversation').click();
  await button(day,'End conversation').click();await day.getByText('Conversation ended.',{exact:true}).last().waitFor();
  let report=await usage(a);await seen(report,'Closed chat inquiries still pending: 1');
  await button(a,'Edit routing and website').click();
  await a.getByLabel('Primary seat').selectOption('marula-night');
  await a.getByLabel('Relief seat').selectOption('marula-day');
  await button(a,'Save routing').click();
  await a.getByText(site+' · marula-night · en',{exact:true}).waitFor();
  const night=await seat('marula-night');
  await night.locator('#c-'+trial.id).getByRole('button').click();
  await night.getByLabel('Archive reason').selectOption('no_reply_channel');
  await button(night,'Archive inquiry').click();
  await night.getByText(/Archived inquiry .*marula-night.*no reply channel/).waitFor();
  report=await usage(a);
  assert.deepEqual(await report.locator('dd:nth-of-type(odd)').allTextContents(),['2','2','1','0']);
  await seen(report,'Closed chat inquiries still pending: 0');
  await report.getByText('Archived in selected dates: 1',{exact:false}).waitFor();
  const saved=(await db(file)).conversations[trial.id];
  assert.equal(saved.closed,true);assert.equal(saved.assignedTo,'marula-night');assert.equal(saved.trial.followedUp,undefined);
  assert.deepEqual(saved.messages.map(m=>m.role),['visitor','assistant','visitor','assistant']);
  await brand(a,'Marula refreshed');
  assert.equal(await a.getByLabel('HTML snippet').inputValue(),snippet);
  await button(a,'Restore version 1').click();await a.getByRole('status').getByText(/Earlier brand restored/).waitFor();
  await button(a,'Disable application').click();await button(a,'Enable application').waitFor();
  await writeFile(html,blank);
  // A poll started by the outgoing iframe during navigation is not a
  // request made by the new page. Classify only that exact old frame.
  const outgoing=new Set(p.frames().filter(frame=>frame!==p.mainFrame()));
  const requests=[], outgoingRequests=[];
  p.on('request',request=>{
    if(!request.url().startsWith(service))return;
    let old=false;
    try{old=outgoing.has(request.frame());}catch{}
    (old?outgoingRequests:requests).push(request.method());
  });
  await p.reload();await p.getByRole('link',{name:'Existing support'}).click();
  await p.getByRole('heading',{name:'Existing support'}).waitFor();
  assert.equal(await p.locator('mpango-chat-host').count(),0);
  assert.deepEqual(requests,[]);
  assert(outgoingRequests.every(method=>method==='GET'));
  console.log('V4 removal: outgoing iframe polls %d; replacement page CHAT requests %d',outgoingRequests.length,requests.length);
});

test('V4 upgrade and rollback: actual V3 package, intact backup, new data stays in isolated archive',async t=>{
  const dir3=process.env.MPANGO_V3_PACKAGE;
  assert(dir3,'Set MPANGO_V3_PACKAGE to the separate frozen V3 package.');
  const old=pathToFileURL(dir3.replace(/[\\/]$/,'')+'/');
  const {dir,b,boot}=await lab(t),before=join(dir,'v3-live.json'),backup=join(dir,'v3-backup.json'),
    candidate=join(dir,'v4-copy.json'),archive=join(dir,'v4-archive.json'),restored=join(dir,'v3-restored.json'),html=join(dir,'legacy.html');
  const config={CHAT_APPS_FILE:path(old,'examples/session/apps.json')};
  const box=(base,file)=>boot(base,'server/inbox/serve.mjs',[],service+'/inbox',{...config,CHAT_SETUP:'1',CHAT_STATE_FILE:file});
  let s=await box(old,before);
  const blank=await readFile(path(old,'examples/handover/blank.html'),'utf8');
  await writeFile(html,blank);
  await boot(old,'examples/handover/host.mjs',[html],site);
  await boot(old,'examples/session/serve.mjs',[],saas,config);
  let a=await admin(b,before,'alder');
  const card=await create(a,'Alder original','legacy','alder-care','alder-orders');
  const snippet=await card.getByLabel('HTML snippet').inputValue();
  await enable(card);await writeFile(html,insert(blank,snippet));
  await brand(a,'Alder V3 published');
  const p=await page(b,site);let f=await open(p);
  await ask(p,f,'Alder V3 question awaiting follow-up.');await confirm(f);
  const trial=rows(await db(before)).find(c=>c.trial);
  const agent=await signIn(b,(await db(before)).accounts.find(x=>x.id==='alder-care').code);
  await reply(agent,'alder_legacy','Alder V3 question awaiting follow-up.','Alder V3 reply stays in the backup.');
  await p.bringToFront();await seen(f,'Alder V3 reply stays in the backup.');
  const react=await page(b,saas+'?view=react');
  await button(react,'Sign in: Linden / Lee').click();
  let rf=await open(react);await ask(react,rf,'Signed-in React help from V3.');
  await agent.close();
  await stop(s.p);await copyFile(before,backup);await copyFile(backup,candidate);
  const bytes=await readFile(backup), prior=await db(backup);
  s=await box(root,candidate);
  assert.deepEqual((await db(candidate)).managedApps,prior.managedApps);
  a=await admin(b,candidate,'alder');assert.equal(await a.getByLabel('HTML snippet').inputValue(),snippet);
  await p.reload();f=await open(p);
  await seen(f,'Alder V3 reply stays in the backup.');
  assert.equal(await f.locator('#title').textContent(),'Alder V3 published');
  let report=await usage(a);await seen(report,'Open trial inquiries not marked followed up: 1');
  await react.getByRole('link',{name:'Account page'}).click();rf=await open(react);
  await seen(rf,'Signed-in React help from V3.');
  await ask(react,rf,'This React message only exists after upgrading.');
  await button(react,'Remove account widget').click();
  await react.locator('mpango-chat-host').waitFor({state:'detached'});
  await react.getByLabel('Sample preference').fill('Local preference');
  await button(react,'Save preferences').click();await react.getByRole('heading',{name:'Sample preferences saved.'}).waitFor();
  const closer=await signIn(b,(await db(candidate)).accounts.find(x=>x.id==='alder-care').code);
  await closer.locator('#c-'+trial.id).getByRole('button').click();
  await button(closer,'End conversation').click();await closer.getByText('Conversation ended.',{exact:true}).last().waitFor();
  report=await usage(a);await seen(report,'Closed chat inquiries still pending: 1');
  await stop(s.p);await copyFile(candidate,archive);await copyFile(backup,restored);
  assert.deepEqual(await readFile(restored),bytes);
  await box(old,restored);
  await p.reload();f=await open(p);await seen(f,'Alder V3 reply stays in the backup.');
  assert.deepEqual(await transcript(f),prior.conversations[trial.id].messages.map(m=>m.text));
  await react.goto(saas+'?view=react');rf=await open(react);await seen(rf,'Signed-in React help from V3.');
  assert.deepEqual(await transcript(rf),['Signed-in React help from V3.']);
  assert.equal((await db(restored)).conversations[trial.id].closed,prior.conversations[trial.id].closed);
  assert.equal((await db(archive)).conversations[trial.id].closed,true);
  assert(rows(await db(archive)).some(c=>c.messages.some(m=>m.text==='This React message only exists after upgrading.')));
  assert.deepEqual(await readFile(backup),bytes);
  assert.deepEqual(await readFile(archive),await readFile(candidate));
});
