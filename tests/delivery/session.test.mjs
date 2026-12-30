import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {root,service,start,stop,launch,page,open,ask,signIn,reply,transcript,wait} from './local-browser.mjs';

const host='http://127.0.0.1:4197';
const saas=host+'/saas/';
async function fixture(t){
  const temp=await mkdtemp(join(tmpdir(),'chat-member-'));
  const state=join(temp,'state.json');
  const config=fileURLToPath(new URL('examples/session/apps.json',root));
  const box=await start(t,root,'server/inbox/serve.mjs',[],service+'/inbox',{CHAT_APPS_FILE:config,CHAT_STATE_FILE:state});
  let site;
  const boot=async(off=false)=>{site=await start(t,root,'examples/session/serve.mjs',[],saas,
    {CHAT_APPS_FILE:config,SESSION_CHAT:off?'0':'1'});};
  await boot();
  const browser=await launch();
  t.after(async()=>{await browser.close();await Promise.all([box.p,site.p].map(stop));await rm(temp,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(state,'utf8'));
  return {browser,disk,stopHost:()=>stop(site.p),boot};
}
async function identity(p,label){
  await p.bringToFront();
  const [response]=await Promise.all([
    p.waitForResponse(r=>r.url().startsWith(saas+'identity')&&r.request().method()==='POST'),
    p.getByRole('button',{name:label==='Signed out'?'Sign out':'Sign in: '+label,exact:true}).click()
  ]);
  assert.equal(response.status(),303,'Synthetic host login/logout did not redirect');
  await p.locator('#identity').filter({hasText:label}).waitFor();
}
async function read(f,text){
  await f.getByText(text,{exact:true}).waitFor();
}
async function noOtherLane(f){
  assert.deepEqual(await transcript(f),[]);
  assert.equal(await f.locator('#message').inputValue(),'');
  assert.equal(await f.locator('#reception').isVisible(),false);
}
const conversations=s=>Object.values(s.conversations);
const linden='Linden / Lee', river='Linden / River', rowan='Rowan / Lee';

test('member help C1: resume across pages, separate guest history, ordinary agent help, no stored ticket',async t=>{
  const h=await fixture(t), p=await page(h.browser,saas+'guest');
  const memory=[];
  p.on('request',r=>{if(r.url().startsWith(service+'/api/'))memory.push(r.url());});
  let f=await open(p);
  await ask(p,f,'Guest questions belong here.');
  await identity(p,linden);
  f=await open(p);
  await noOtherLane(f);
  await ask(p,f,'Member wants help changing display settings.');
  await p.reload();
  f=await open(p);
  await read(f,'Member wants help changing display settings.');
  await p.getByRole('link',{name:'Account page'}).click();
  f=await open(p);
  await read(f,'Member wants help changing display settings.');
  assert.deepEqual(await transcript(f),['Member wants help changing display settings.']);
  const s=await h.disk();
  const account=s.accounts.find(a=>a.id==='linden-help');
  const inbox=await signIn(h.browser,account.code);
  await reply(inbox,'linden_member','Member wants help changing display settings.','Use the sample display panel.');
  await p.bringToFront();
  if(!await f.locator('#chat').isVisible())f=await open(p);
  await read(f,'Use the sample display panel.');
  const inner=p.frames().find(x=>x.url().includes('/v1/frame.html'));
  assert.deepEqual(await inner.evaluate(()=>Object.keys(sessionStorage).map(k=>JSON.parse(sessionStorage.getItem(k))?.draft).filter(Boolean)),[]);
  assert.equal(await inner.evaluate(()=>Object.keys(sessionStorage).some(k=>k.includes('linden_member'))),false);
  assert.equal(await p.evaluate(()=>document.cookie.includes('synth_saas')),false);
  assert(memory.every(url=>[...new URL(url).searchParams.keys()].every(k=>['app','parent'].includes(k))));
  const chats=conversations(await h.disk());
  assert.deepEqual(chats.map(c=>[c.app,c.org,c.member??null]),[
    ['linden_guest','linden',null],['linden_member','linden','lee']
  ]);
  assert.equal(chats[1].messages.length,2);
});

test('member help C2: account and company changes, sign-out, expiry and a held old acknowledgment',async t=>{
  const h=await fixture(t),p=await page(h.browser,saas);
  await identity(p,linden);
  let f=await open(p);
  await ask(p,f,'The original member history.');
  await f.getByRole('button',{name:'Ask a human agent'}).click();
  await read(f,'Waiting for a human agent.');
  let release, arrived=false, done=false;
  const disposed=new Promise(r=>{release=r;});
  const delayed=service+'/api/conversation/*/message';
  await p.route(delayed,async route=>{
    try{
      const response=await route.fetch();
      assert.equal(response.status(),201);
      arrived=true;
      await disposed;
      await route.fulfill({response}).catch(()=>{});
    }finally{done=true;}
  });
  await f.locator('#message').fill('Old request already saved before switching.');
  await f.locator('#send').click();
  await wait(()=>arrived,'Old response was not held after the actual save');
  try{
    await identity(p,river);
    f=await open(p);
    await noOtherLane(f);
    release();
    await wait(()=>done,'Held reply was not released');
    await noOtherLane(f);
    await p.unroute(delayed);
  }finally{release();}
  await ask(p,f,'River has different help.');
  await f.locator('#message').fill('Leave this unsent River draft.');
  await identity(p,rowan);
  f=await open(p);
  await noOtherLane(f);
  await ask(p,f,'Same member name, other company.');
  await identity(p,'Signed out');
  await p.locator('mpango-chat-host').waitFor({state:'detached'});
  await identity(p,linden);
  f=await open(p);
  await read(f,'Old request already saved before switching.');
  assert.deepEqual(await transcript(f),['The original member history.','Old request already saved before switching.']);
  await f.locator('#message').fill('An unsent draft before expiry.');
  await p.getByRole('button',{name:'Simulate session expiry'}).click();
  await p.locator('mpango-chat-host .waiting').filter({hasText:'Sign in for account help.'}).waitFor();
  await p.locator('mpango-chat-host iframe').waitFor({state:'detached'});
  await identity(p,river);
  f=await open(p);
  await read(f,'River has different help.');
  assert.equal(await f.locator('#message').inputValue(),'');
  assert.deepEqual(await transcript(f),['River has different help.']);
  const chats=conversations(await h.disk()).map(c=>[c.org,c.member,c.messages.length]);
  assert.deepEqual(chats,[['linden','lee',2],['linden','river',1],['rowan','lee',1]]);
  assert.equal(JSON.stringify(await h.disk()).includes('Leave this unsent'),false);
});

test('member help C3: unavailable identity fails closed; disabled CHAT does not break host',async t=>{
  const h=await fixture(t),p=await page(h.browser,saas);
  await identity(p,linden);
  const f=await open(p);
  await ask(p,f,'A private synthetic help question.');
  await h.stopHost();
  await p.locator('mpango-chat-host .waiting').filter({hasText:'Account help unavailable.'}).waitFor();
  await p.locator('mpango-chat-host iframe').waitFor({state:'detached'});
  assert.equal(await p.getByText('Accepted by local service.',{exact:true}).count(),0);
  await h.boot(true);
  const requests=[];
  p.on('request',r=>{if(r.url().startsWith(service))requests.push(r.url());});
  await p.goto(saas);
  await p.getByText('Account chat disabled.',{exact:false}).waitFor();
  await identity(p,river);
  await p.getByRole('link',{name:'Account page'}).click();
  await p.getByRole('heading',{name:'Account help'}).waitFor();
  await p.getByLabel('Sample preference').fill('Plain sample');
  await p.getByRole('button',{name:'Save preferences'}).click();
  await p.getByRole('heading',{name:'Sample preferences saved.'}).waitFor();
  await p.getByRole('link',{name:'Dashboard'}).click();
  await identity(p,'Signed out');
  assert.deepEqual(requests,[]);
  assert.equal(conversations(await h.disk()).length,1);
});

test('managed account help: new merchant, separate member and guest work, restart and rollback',async t=>{
  const temp=await mkdtemp(join(tmpdir(),'managed-account-')),state=join(temp,'state.json');
  const config=fileURLToPath(new URL('examples/session/apps.json',root));
  const boxEnv={CHAT_APPS_FILE:config,CHAT_STATE_FILE:state,CHAT_SETUP:'1',CHAT_ONBOARD:'1'};
  const siteEnv={CHAT_APPS_FILE:config,SESSION_MANAGED_SHOP:'spruce:spruce_help:en',SESSION_SECOND_SHOP:'willow:willow_help:en'};
  const bootBox=()=>start(t,root,'server/inbox/serve.mjs',[],service+'/inbox',boxEnv);
  const bootSite=(off=false)=>start(t,root,'examples/session/serve.mjs',[],saas,{...siteEnv,SESSION_CHAT:off?'0':'1'});
  let box=await bootBox(), site=await bootSite();
  const browser=await launch();
  t.after(async()=>{await browser.close();await Promise.all([box.p,site.p].map(stop));await rm(temp,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(state,'utf8'));
  const op=await page(browser,service+'/onboard');
  await op.getByLabel('Local operator code').fill((await disk()).setupOperator);
  await op.locator('[name=org]').fill('spruce');
  await op.locator('[name=first]').fill('care');
  await op.locator('[name=backup]').fill('evening');
  await op.getByRole('button',{name:'Create rehearsal shop'}).click();
  await wait(async()=>Boolean((await disk()).setupAdmins.spruce),'New merchant not provisioned');
  async function admin(org){
    const p=await page(browser,service+'/setup');
    await p.getByLabel('Administrator code').fill((await disk()).setupAdmins[org]);
    await p.getByRole('button',{name:'Sign in to setup'}).click();
    await p.getByRole('heading',{name:'Shop: '+org}).waitFor();
    return p;
  }
  async function create(p,title,team){
    await p.getByLabel('Application name').fill(title);
    await p.getByLabel('App ID').fill('help');
    await p.getByLabel('Site origin').fill(host);
    await p.getByLabel('Receiving group').selectOption(team);
    assert.equal(await p.getByLabel('Support type').inputValue(),'anonymous');
    await p.getByLabel('Support type').selectOption('member');
    assert.equal(await p.getByLabel('Offer trial inquiries in chat').isDisabled(),true);
    await p.getByText('Ask the host developer',{exact:false}).waitFor();
    await p.getByRole('button',{name:'Create preview'}).click();
    const card=p.locator('article').filter({hasText:title});
    await card.getByText('Signed-in account help · Manual only · Host developer required',{exact:true}).waitFor();
    assert.equal(await card.getByRole('button',{name:'Manage local knowledge'}).count(),0);
    const snippet=await card.getByLabel('HTML snippet').inputValue();
    for(const value of [...Object.values((await disk()).setupAdmins),...(await disk()).accounts.map(a=>a.code)])
      assert(!snippet.includes(value));
    await card.getByRole('button',{name:'Enable application'}).click();
    await card.getByRole('button',{name:'Disable application'}).waitFor();
    return {card,snippet};
  }
  const spruce=await admin('spruce'), willow=await admin('willow');
  const {snippet}=await create(spruce,'Spruce account help','spruce-care');
  await create(willow,'Willow account help','willow-care');
  const ctx=await browser.newContext({viewport:{width:1280,height:840}});
  const p=await ctx.newPage();p.setDefaultTimeout(8000);
  await p.goto(saas+'guest');
  let f=await open(p);
  await ask(p,f,'The anonymous question stays anonymous.');
  await identity(p,linden);
  const html=await (await p.request.get(saas)).text();
  assert(html.includes(snippet),'The host emits the managed snippet for the confirmed session');
  f=await open(p);await noOtherLane(f);
  await ask(p,f,'Spruce member needs the sample settings.');
  const seat=await signIn(browser,(await disk()).accounts.find(a=>a.id==='spruce-care').code);
  await reply(seat,'spruce_help','Spruce member needs the sample settings.','Open the sample settings panel.');
  await p.bringToFront();
  if(!await f.locator('#chat').isVisible())f=await open(p);
  await read(f,'Open the sample settings panel.');

  let release, arrived=false, done=false;
  const dispose=new Promise(resolve=>{release=resolve;});
  const delayed=service+'/api/conversation/*/message';
  await p.route(delayed,async route=>{
    try{
      const response=await route.fetch();
      assert.equal(response.status(),201);arrived=true;
      await dispose;await route.fulfill({response}).catch(()=>{});
    }finally{done=true;}
  });
  await f.locator('#message').fill('Saved for Spruce before the switch.');
  await f.locator('#send').click();
  try{
    await wait(()=>arrived,'Old account reply not held');
    await identity(p,rowan);
    f=await open(p);await noOtherLane(f);
    release();await wait(()=>done,'Old response not released');
    await noOtherLane(f);
  }finally{release();await p.unroute(delayed);}
  await ask(p,f,'Same member slug, Willow has a separate question.');
  await f.locator('#message').fill('Willow unsent draft.');
  const otherTab=await p.context().newPage();
  await otherTab.goto(saas);
  await identity(otherTab,river);
  await p.bringToFront();
  await p.locator('mpango-chat-host iframe').waitFor({state:'detached'});
  await p.reload();
  f=await open(p);await noOtherLane(f);
  await ask(p,f,'River has a separate question.');
  await f.locator('#message').fill('River unsent draft.');
  await p.getByRole('button',{name:'Simulate session expiry'}).click();
  await p.locator('mpango-chat-host .waiting').filter({hasText:'Sign in for account help.'}).waitFor();
  await p.locator('mpango-chat-host iframe').waitFor({state:'detached'});
  await identity(p,'Signed out');
  assert.equal(await p.locator('mpango-chat-host').count(),0);
  await identity(p,linden);
  f=await open(p);await read(f,'Saved for Spruce before the switch.');
  assert.deepEqual(await transcript(f),['Spruce member needs the sample settings.','Open the sample settings panel.','Saved for Spruce before the switch.']);
  assert.equal(await f.locator('#message').inputValue(),'');

  await stop(site.p);
  await p.locator('mpango-chat-host .waiting').filter({hasText:'Account help unavailable.'}).waitFor();
  await p.locator('mpango-chat-host iframe').waitFor({state:'detached'});
  await stop(box.p);box=await bootBox();site=await bootSite();
  await p.goto(saas);await identity(p,linden);
  f=await open(p);await read(f,'Open the sample settings panel.');
  const refreshed=await admin('spruce'), card=refreshed.locator('article').filter({hasText:'Spruce account help'});
  assert.equal(await card.getByLabel('HTML snippet').inputValue(),snippet);
  await card.getByRole('button',{name:'Edit routing and website'}).click();
  await card.getByLabel('Website address').fill('http://127.0.0.1:4397');
  await card.getByRole('button',{name:'Save routing'}).click();
  await card.getByText('http://127.0.0.1:4397 · spruce-care · en',{exact:true}).waitFor();
  await p.bringToFront();
  await p.locator('mpango-chat-host iframe').waitFor({state:'detached'});
  assert.equal(await p.getByText('Existing account support:',{exact:false}).count(),1);
  await card.getByRole('button',{name:'Edit routing and website'}).click();
  await card.getByLabel('Website address').fill(host);
  await card.getByRole('button',{name:'Save routing'}).click();
  await card.getByText(host+' · spruce-care · en',{exact:true}).waitFor();
  await p.reload();f=await open(p);await read(f,'Open the sample settings panel.');
  await card.getByRole('button',{name:'Disable application'}).click();
  await card.getByRole('button',{name:'Enable application'}).waitFor();
  await p.bringToFront();
  await read(f,'Chat is unavailable for this application.');
  await p.getByText('Existing account support:',{exact:false}).waitFor();
  await p.goto(saas+'?chat=off');
  await p.getByRole('link',{name:'Account page'}).click();
  await p.getByRole('heading',{name:'Account help'}).waitFor();
  assert.equal(await p.locator('mpango-chat-host').count(),0);
  await p.getByLabel('Sample preference').fill('Works without CHAT');
  await p.getByRole('button',{name:'Save preferences'}).click();
  await p.getByRole('heading',{name:'Sample preferences saved.'}).waitFor();
  await p.getByRole('link',{name:'Dashboard'}).click();
  await identity(p,'Signed out');
  await identity(p,river);
  await p.getByText('Existing account support:',{exact:false}).waitFor();
  assert.equal(await p.locator('mpango-chat-host').count(),0);
  const saved=await disk();
  assert.deepEqual(conversations(saved).map(c=>[c.app,c.member??null,c.messages.length]),[
    ['linden_guest',null,1],['spruce_help','lee',3],['willow_help','lee',1],['spruce_help','river',1]
  ]);
  assert(conversations(saved).filter(c=>c.member).every(c=>c.queuedAt&&!c.trial&&c.messages.every(m=>m.role!=='assistant')));
  assert(!JSON.stringify(saved).includes('unsent draft'));
});

async function selfHelpFixture(t,{held=false,newShop,verifyHeld=false}={}){
  const temp=await mkdtemp(join(tmpdir(),'member-self-help-')),file=join(temp,'state.json');
  const config=fileURLToPath(new URL('examples/session/apps.json',root));
  const runner=join(temp,'inference.mjs'), gate=join(temp,'infer'), verifyGate=join(temp,'verify');
  if(held)await writeFile(runner,[
    "import {writeFile,access} from 'node:fs/promises';",
    "import {setTimeout as wait} from 'node:timers/promises';",
    "import {startInbox} from "+JSON.stringify(new URL('server/inbox/serve.mjs',root).href)+";",
    "startInbox({assistantTimeoutMs:12000,infer:async({candidates,signal})=>{",
    "const gate="+JSON.stringify(gate)+";",
    "await writeFile(gate+'.ready','1'); try{while(!signal.aborted){",
    "try{await access(gate+'.release');break;}catch{await wait(30,null,{signal});}",
    "}return candidates[0]?.id;}finally{await writeFile(gate+'.ended','1');}}});"
  ].join('\n'));
  if(verifyHeld)await writeFile(runner,[
    "import {readFile,writeFile,rename,access,appendFile} from 'node:fs/promises';",
    "import {setTimeout as wait} from 'node:timers/promises';",
    "import {startInbox} from "+JSON.stringify(new URL('server/inbox/serve.mjs',root).href)+";",
    "const gate="+JSON.stringify(verifyGate)+", original=globalThis.fetch;",
    "globalThis.fetch=async(input,init)=>{",
    "const verify=typeof input==='string'&&input.endsWith('/chat-verify');let response;",
    "try{response=await original(input,init);}catch(err){if(verify)await appendFile(gate+'.events','unavailable\\n');throw err;}",
    "if(!verify)return response;await appendFile(gate+'.events',String(response.status)+'\\n');",
    "if(response.status!==200)return response;",
    "let tag;try{tag=await readFile(gate+'.arm','utf8');await rename(gate+'.arm',gate+'.claimed-'+tag);}catch{return response;}",
    "const raw=await response.text();await writeFile(gate+'.ready-'+tag,'200');",
    "const until=performance.now()+2200;let released=false;while(performance.now()<until){",
    "try{await access(gate+'.release-'+tag);released=true;break;}catch{await wait(15);}}",
    "if(!released)throw Error('Test verification gate was never released');",
    "await writeFile(gate+'.returned-'+tag,'1');return new Response(raw,{status:200,headers:response.headers});};",
    "startInbox();"
  ].join('\n'));
  const startSupport=()=>start(t,root,held||verifyHeld?runner:'server/inbox/serve.mjs',[],service+'/setup',{
    CHAT_APPS_FILE:config,CHAT_STATE_FILE:file,CHAT_SETUP:'1',...(newShop?{CHAT_ONBOARD:'1'}:{})
  });
  let support=await startSupport();
  const site=await start(t,root,'examples/session/serve.mjs',[],saas,{
    CHAT_APPS_FILE:config,SESSION_MANAGED_SHOP:newShop?newShop+':'+newShop+'_help:en':'alder:alder_help:en',SESSION_SECOND_SHOP:'willow:willow_help:en'
  });
  const browser=await launch();
  t.after(async()=>{await browser.close();await rm(temp,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(file,'utf8'));
  if(newShop){
    const op=await page(browser,service+'/onboard');
    await op.getByLabel('Local operator code').fill((await disk()).setupOperator);
    for(const [name,value] of [['org',newShop],['first','day'],['backup','night']])
      await op.locator('[name='+name+']').fill(value);
    await op.getByRole('button',{name:'Create rehearsal shop'}).click();
    await op.getByRole('heading',{name:'Private handoff'}).waitFor();
    await op.getByRole('button',{name:'Clear displayed codes'}).click();
  }
  async function shop(org,answer,{backup}={}){
    const p=await page(browser,service+'/setup');
    await p.getByLabel('Administrator code').fill((await disk()).setupAdmins[org]);
    await p.getByRole('button',{name:'Sign in to setup'}).click();
    await p.getByRole('heading',{name:'Shop: '+org}).waitFor();
    await p.getByLabel('Application name').fill(org+' Help');
    await p.getByLabel('App ID').fill('help');
    await p.getByLabel('Site origin').fill(host);
    await p.getByLabel('Receiving group').selectOption((await disk()).accounts.find(a=>a.org===org).id);
    if(backup)await p.getByLabel('Backup agent').selectOption(backup);
    await p.getByLabel('Support type').selectOption('member');
    await p.getByRole('button',{name:'Create preview'}).click();
    const card=p.locator('article').filter({has:p.getByRole('heading',{name:org+' Help',exact:true})});
    await card.getByRole('button',{name:'Enable application',exact:true}).click();
    await card.getByRole('button',{name:'Disable application',exact:true}).waitFor();
    await card.getByRole('button',{name:'Manage signed-in self-help'}).click();
    const enable=card.getByRole('button',{name:'Enable signed-in self-help'});
    await enable.waitFor();
    assert.equal(Boolean((await disk()).managedApps.find(a=>a.id===org+'_help').assistant),false);
    const data={'Knowledge ID':'stock-guide','English question':'Where are my orders?',
      'English answer':answer,'English source':org+' orders guide',
      'Kiswahili question':'Maagizo yangu yako wapi?','Kiswahili answer':answer+' kwa Kiswahili.',
      'Kiswahili source':org+' mwongozo'};
    for(const [label,value] of Object.entries(data))await card.getByLabel(label,{exact:true}).fill(value);
    await card.getByRole('button',{name:'Save knowledge draft'}).click();
    await card.getByRole('button',{name:'Publish knowledge draft'}).and(card.locator(':enabled')).waitFor();
    return {p,card,enable,publish:card.getByRole('button',{name:'Publish knowledge draft'})};
  }
  return {browser,shop,disk,gate,verifyGate,stopHost:()=>stop(site.p),stopSupport:()=>stop(support.p),restart:async()=>{await stop(support.p);support=await startSupport();}};
}
test('V5 member self-help: opt-in, bilingual sourced replies, no waiting item, restore manual and isolate shops',async t=>{
  const h=await selfHelpFixture(t);
  const a=await h.shop('alder','Open the Alder orders page.');
  const b=await h.shop('willow','Open the Willow account page.');
  await b.publish.click();
  await b.enable.click();
  await b.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  await a.enable.click();
  await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);
  await p.setViewportSize({width:390,height:840});
  await identity(p,linden);
  let f=await open(p);
  await ask(p,f,'Where are my orders?');
  await read(f,'I don’t have a reliable answer. You can keep asking questions.');
  assert.equal(await f.locator('#reception').isVisible(),false);
  await a.publish.click();
  await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await p.bringToFront();
  await f.locator('#language').selectOption('sw');
  await f.locator('#message').fill('Maagizo yangu yako wapi?');
  await f.locator('#send').focus();await f.locator('#send').press('Enter');
  await read(f,'Open the Alder orders page. kwa Kiswahili.');
  await f.locator('[data-speaker=assistant]').last().getByText('MSAIDIZI OTOMATIKI',{exact:true}).waitFor();
  assert((await f.locator('[data-speaker=assistant]').last().textContent()).includes('alder mwongozo (v1)'));
  await p.reload();
  f=await open(p);
  await read(f,'Open the Alder orders page. kwa Kiswahili.');
  assert.equal((await transcript(f)).filter(m=>m.includes('Alder orders')).length,1);
  let state=await h.disk();
  assert.equal(conversations(state).find(c=>c.app==='alder_help').queuedAt,undefined);
  await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).click();
  await p.bringToFront();
  await f.getByText('Open the Alder orders page. kwa Kiswahili.',{exact:true}).waitFor({state:'detached'});
  await f.locator('#message').press('Escape');
  await f.locator('#chat').waitFor({state:'hidden'});
  await identity(p,river);f=await open(p);await noOtherLane(f);
  await f.locator('#message').press('Escape');
  await f.locator('#chat').waitFor({state:'hidden'});
  await identity(p,rowan);f=await open(p);await noOtherLane(f);
  await ask(p,f,'Where are my orders?');
  await read(f,'Open the Willow account page.');
  await b.card.getByRole('button',{name:'Disable signed-in self-help'}).click();
  await b.enable.waitFor();
  await p.bringToFront();await p.reload();f=await open(p);
  await ask(p,f,'A new manual question.');
  state=await h.disk();
  assert(conversations(state).find(c=>c.app==='willow_help').queuedAt);
  await f.locator('#message').press('Escape');
  await f.locator('#chat').waitFor({state:'hidden'});
  await identity(p,'Signed out');
  await p.locator('#existing').waitFor();
  await p.getByLabel('Sample preference').fill('fictional setting');
  await p.getByRole('button',{name:'Save preferences'}).click();
  await p.getByRole('heading',{name:'Sample preferences saved.'}).waitFor();
  await p.getByRole('link',{name:'Dashboard'}).click();
  await p.getByRole('link',{name:'Account page'}).click();
  await p.getByRole('heading',{name:'Account help'}).waitFor();
});
test('V5 member self-help: a result held by inference cannot commit after host expiry',async t=>{
  const h=await selfHelpFixture(t,{held:true});
  const a=await h.shop('alder','Do not persist this late answer.');
  await a.publish.click();await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await a.enable.click();await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await identity(p,linden);
  const f=await open(p);await ask(p,f,'Where are my orders?');
  await wait(async()=>(await readFile(h.gate+'.ready','utf8').catch(()=>''))==='1','Inference did not wait');
  const [response]=await Promise.all([
    p.waitForResponse(r=>r.url().endsWith('/saas/expire')&&r.request().method()==='POST'),
    p.getByRole('button',{name:'Simulate session expiry'}).click()
  ]);
  assert(response.ok());
  // The fixture schedules expiry 700 ms after its acknowledgment. Release
  // only after the signed-in frame has actually recognized that expiry.
  await p.locator('mpango-chat-host .waiting').filter({hasText:'Sign in for account help.'}).waitFor();
  await p.locator('mpango-chat-host iframe').waitFor({state:'detached'});
  await writeFile(h.gate+'.release','1');
  await wait(async()=>(await readFile(h.gate+'.ended','utf8').catch(()=>''))==='1','Held inference did not finish');
  await p.locator('mpango-chat-host').waitFor({state:'hidden'});
  await identity(p,linden);
  const reopened=await open(p);
  await read(reopened,'Where are my orders?');
  assert.deepEqual(await transcript(reopened),['Where are my orders?']);
  assert(!conversations(await h.disk()).some(c=>c.messages.some(m=>m.role==='assistant')));
});

test('V5 operation guidance: English and Kiswahili aliases, explicit per-answer feedback, no account lookup',async t=>{
  const h=await selfHelpFixture(t);
  const {card,enable,publish}=await h.shop('alder','In this fictional exercise, ask your administrator where order records are kept.');
  await card.getByLabel('English aliases (one per line)',{exact:true}).fill('How do I find the order list?');
  await card.getByLabel('Kiswahili aliases (one per line)',{exact:true}).fill('Ninawezaje kuona maagizo?');
  await card.getByLabel('Kiswahili answer',{exact:true}).fill('Katika zoezi hili la kubuni, muulize msimamizi wako rekodi za maagizo zilipo.');
  await card.getByRole('button',{name:'Save knowledge draft'}).click();
  await publish.click();
  await card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await enable.click();
  await card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await p.setViewportSize({width:320,height:640});
  await identity(p,linden);let f=await open(p);
  await ask(p,f,'How do I find the order list?');
  await read(f,'In this fictional exercise, ask your administrator where order records are kept.');
  const english=f.locator('[data-speaker=assistant]').last();
  const resolved=english.getByRole('button',{name:'Resolved',exact:true});
  await resolved.waitFor();
  assert.equal(await resolved.getAttribute('aria-pressed'),'false');
  await resolved.focus();await resolved.press('Enter');
  await english.getByRole('status').getByText('Feedback saved.',{exact:true}).waitFor();
  assert.equal(await resolved.getAttribute('aria-pressed'),'true');
  await ask(p,f,'How much does Sample Shop owe?');
  await read(f,'I can explain how to use the system, but I cannot check actual balances or orders or take actions for you.');
  await ask(p,f,'Balances');
  await read(f,'Which task do you need help with: finding balances or viewing orders?');
  await f.locator('#language').selectOption('sw');
  await f.locator('#message').fill('Ninawezaje kuona maagizo?');
  await f.locator('#send').focus();await f.locator('#send').press('Enter');
  await read(f,'Katika zoezi hili la kubuni, muulize msimamizi wako rekodi za maagizo zilipo.');
  const sw=f.locator('[data-speaker=assistant]').last();
  await sw.getByRole('button',{name:'Bado nahitaji msaada'}).click();
  await sw.getByRole('status').getByText('Maoni yamehifadhiwa.',{exact:true}).waitFor();
  const chat=conversations(await h.disk()).find(c=>c.app==='alder_help');
  const answers=chat.messages.filter(m=>m.role==='assistant');
  assert.deepEqual(answers.map(m=>m.feedback),['resolved',undefined,undefined,'needs_help']);
  assert.equal(chat.queuedAt,undefined);assert.equal(chat.trial,undefined);
  await p.reload();f=await open(p);
  const resumed=f.locator('[data-speaker=assistant] .answer-feedback button[aria-pressed="true"]');
  await resumed.nth(1).waitFor();
  assert.deepEqual(await resumed.evaluateAll(nodes=>nodes.map(n=>n.dataset.feedback)),['resolved','needs_help']);
});

test('V5 callback: cancel, sole confirmed receipt after a lost response, and independent in-person request',async t=>{
  const h=await selfHelpFixture(t);
  const a=await h.shop('alder','Fictional local help.');
  await a.enable.click();
  await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await p.setViewportSize({width:390,height:800});
  await identity(p,linden);let f=await open(p);
  const openCallback=()=>f.getByRole('button',{name:'Request a callback',exact:true}).click();
  await openCallback();
  await f.getByLabel('Issue summary').fill('Do not keep this cancelled draft.');
  await f.getByRole('button',{name:'Cancel',exact:true}).click();
  const current=async()=>conversations(await h.disk()).find(c=>c.app==='alder_help');
  assert.equal((await current()).callbacks,undefined);
  await openCallback();
  assert.equal(await f.getByLabel('Issue summary').inputValue(),'');
  await f.getByLabel('Issue summary').fill('Fictional follow-up question.');
  await f.getByLabel('Fictional phone number').fill('202-555-0142');
  await f.getByLabel('I agree to save these details for follow-up.').check();
  let interrupted=false, savedStatus;
  await p.route('**/api/conversation/*/callback',async route=>{
    if(route.request().method()!=='POST'||interrupted)return route.continue();
    interrupted=true;
    const result=await route.fetch();savedStatus=result.status();
    await route.abort();
  });
  const button=f.getByRole('button',{name:'Confirm callback'});
  assert.equal(await f.locator('#callback-form').evaluate(form=>form.checkValidity()),true);
  await button.focus();await button.press('Enter');
  await f.getByText('Request not confirmed. Retry the same request or reopen to check receipts.',{exact:true}).waitFor().catch(async error=>{
    throw new Error('status='+await f.locator('#callback-status').textContent()+'; intercepted='+interrupted+'; saved='+savedStatus,{cause:error});
  });
  assert.equal(savedStatus,201);
  const first=(await current()).callbacks[0].receipt;
  await f.getByRole('button',{name:'Retry same request'}).click();
  await f.getByText('Callback receipt: '+first,{exact:true}).waitFor();
  assert.equal((await current()).callbacks.length,1);
  await openCallback();
  await f.getByLabel('Follow-up method').selectOption('in_person');
  await f.getByLabel('Fictional meeting place').fill('Demo reception desk');
  await f.getByLabel('Issue summary').fill('Separate fictional follow-up.');
  await f.getByLabel('I agree to save these details for follow-up.').check();
  await f.getByRole('button',{name:'Confirm callback'}).click();
  await wait(async()=> (await current()).callbacks.length===2,'Second receipt not persisted');
  const chat=await current();
  assert.deepEqual(chat.callbacks.map(c=>c.method),['phone','in_person']);
  assert.equal(chat.queuedAt,undefined);assert.equal(chat.trial,undefined);
  await ask(p,f,'A new question can still be asked.');
  await read(f,'I don’t have a reliable answer. You can keep asking questions.');
  await h.restart();
  await p.reload();f=await open(p);await openCallback();
  await f.getByText('Callback receipt: '+first,{exact:true}).waitFor();
  assert.equal((await current()).callbacks.length,2);
});

test('V5 callback: consent and a member switch leave no request or draft in the next identity',async t=>{
  const h=await selfHelpFixture(t);
  const a=await h.shop('alder','Fictional local help.');
  await a.enable.click();
  await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await p.setViewportSize({width:320,height:640});
  await identity(p,linden);let f=await open(p);
  await f.locator('#language').selectOption('sw');
  await f.getByRole('button',{name:'Omba ufuatiliaji'}).click();
  await f.getByLabel('Muhtasari wa tatizo').fill('Muhtasari wa kubuni.');
  await f.getByLabel('Nambari ya simu ya kubuni').fill('202-555-0143');
  await f.getByRole('button',{name:'Thibitisha ufuatiliaji'}).click();
  assert.equal(await f.locator('#callback-consent').evaluate(el=>el.validity.valueMissing),true);
  assert.equal(conversations(await h.disk()).some(c=>c.callbacks?.length),false);
  await f.locator('#callback-summary').press('Escape');
  await f.locator('#chat').waitFor({state:'hidden'});
  await identity(p,river);f=await open(p);
  await f.getByRole('button',{name:'Request a callback',exact:true}).click();
  assert.equal(await f.getByLabel('Issue summary').inputValue(),'');
  assert.equal(await f.getByLabel('Fictional phone number').inputValue(),'');
  assert.equal(await f.getByLabel('I agree to save these details for follow-up.').isChecked(),false);
  assert.equal(conversations(await h.disk()).some(c=>c.callbacks?.length),false);
});

test('V5 callback inbox: no live reply required, scoped contact, owner handoff and distinct outcomes',async t=>{
  const h=await selfHelpFixture(t);
  const people=(await h.disk()).accounts.filter(x=>x.org==='alder');
  const [primary,backup]=people;
  const a=await h.shop('alder','Fictional guide.',{backup:backup.id});
  await a.enable.click();
  await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);
  await identity(p,linden);const f=await open(p);
  await f.getByRole('button',{name:'Request a callback'}).click();
  await f.getByLabel('Fictional phone number').fill('202-555-0145');
  await f.getByLabel('Issue summary').fill('A fictional order guide follow-up.');
  await f.getByLabel('I agree to save these details for follow-up.').check();
  await f.getByRole('button',{name:'Confirm callback'}).click();
  const receiptText=f.locator('#callback-status span');
  await receiptText.waitFor();
  const receipt=(await receiptText.textContent()).split(': ')[1];
  await f.getByRole('button',{name:'Request a callback'}).click();
  await f.getByLabel('Fictional phone number').fill('202-555-0149');
  await f.getByLabel('Issue summary').fill('Separate unassigned request.');
  await f.getByLabel('I agree to save these details for follow-up.').check();
  await f.getByRole('button',{name:'Confirm callback'}).click();
  await f.locator('#callback-status span').nth(1).waitFor();
  const caseRow=(tab)=>tab.getByRole('button',{name:new RegExp('^'+receipt)});
  const select=async(tab)=>{await tab.getByRole('button',{name:'Callback work list'}).click();await caseRow(tab).click();};
  const apply=async(tab,value)=>{
    await tab.locator('#cb-action').selectOption(value);
    await tab.getByRole('button',{name:'Save callback action'}).click();
  };
  const bad=await signIn(h.browser,(await h.disk()).accounts.find(x=>x.org==='willow').code);
  await bad.getByRole('button',{name:'Callback work list'}).click();
  assert.equal(await caseRow(bad).count(),0);
  const desk=await signIn(h.browser,primary.code);
  await select(desk);
  await desk.getByText(receipt,{exact:true}).waitFor();
  assert.equal(await desk.getByText('202-555-0145',{exact:true}).count(),0);
  await apply(desk,'claim');
  await desk.getByText('A fictional order guide follow-up.',{exact:true}).waitFor();
  assert.equal(await desk.getByText('202-555-0145',{exact:true}).count(),0);
  await desk.getByRole('button',{name:'Show contact details'}).click();
  await desk.getByText('202-555-0145',{exact:true}).waitFor();
  await desk.locator('#cb-owner').selectOption('unassigned');
  await caseRow(desk).waitFor({state:'detached'});
  assert.equal(await desk.locator('#cb-contact').textContent(),'');
  assert.equal(await desk.getByRole('button',{name:'Save callback action'}).isVisible(),false);
  await desk.locator('#cb-owner').selectOption('');
  await caseRow(desk).click();
  await desk.getByText('A fictional order guide follow-up.',{exact:true}).waitFor();
  await apply(desk,'result:not_reached');
  await caseRow(desk).getByText(/Not reached/).waitFor();
  await apply(desk,'transfer:'+backup.id);
  await desk.getByText('A fictional order guide follow-up.',{exact:true}).waitFor({state:'detached'});
  const next=await signIn(h.browser,backup.code);
  await select(next);
  await next.getByText('A fictional order guide follow-up.',{exact:true}).waitFor();
  await apply(next,'result:contacted');
  await caseRow(next).getByText(/Contacted/).waitFor();
  await apply(next,'result:resolved');
  await caseRow(next).getByText(/Resolved/).waitFor();
  const saved=conversations(await h.disk()).find(c=>c.app==='alder_help');
  assert.equal(saved.queuedAt,undefined);
  assert.equal(saved.trial,undefined);
  assert.deepEqual(saved.callbacks[0].history.map(x=>x.action),['claim','result','transfer','result','result']);
  await next.locator('#language').selectOption('sw');
  await next.getByRole('button',{name:'Orodha ya ufuatiliaji'}).waitFor();
  await next.locator('#cb-state').selectOption('resolved');
  await caseRow(next).getByText(/Imetatuliwa/).waitFor();
  await a.card.getByRole('button',{name:'Edit routing and website'}).click();
  await a.card.getByLabel('Relief seat').selectOption('');
  await a.card.getByRole('button',{name:'Save routing'}).click();
  await caseRow(next).waitFor({state:'detached'});
  await desk.locator('#cb-action').selectOption('claim');
  await desk.getByRole('button',{name:'Save callback action'}).click();
  await desk.getByText('A fictional order guide follow-up.',{exact:true}).waitFor();
  await apply(desk,'archive:no_further_action');
  await caseRow(desk).getByText(/Archived/).waitFor();
  const [archived]=conversations(await h.disk()).find(c=>c.app==='alder_help').callbacks;
  assert.equal(archived.status,'archived');
  assert.equal(archived.history.at(-1).value,'no_further_action');
  assert.equal(archived.history.filter(x=>x.value==='contacted').length,1);
  await h.restart();
  await desk.reload();
  await select(desk);
  await caseRow(desk).getByText(/Archived/).waitFor();
});

test('V5 callback inbox: stale competing claim is rejected without overwriting',async t=>{
  const h=await selfHelpFixture(t);
  const [one,two]=(await h.disk()).accounts.filter(x=>x.org==='alder');
  const a=await h.shop('alder','Fictional help.',{backup:two.id});
  await a.enable.click();
  await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await identity(p,linden);const f=await open(p);
  await f.getByRole('button',{name:'Request a callback'}).click();
  await f.getByLabel('Issue summary').fill('Synthetic request for the owner race.');
  await f.getByLabel('Fictional phone number').fill('202-555-0146');
  await f.getByLabel('I agree to save these details for follow-up.').check();
  await f.getByRole('button',{name:'Confirm callback'}).click();
  await f.locator('#callback-status span').waitFor();
  const first=await signIn(h.browser,one.code), second=await signIn(h.browser,two.code);
  for(const tab of [first,second]){
    await tab.getByRole('button',{name:'Callback work list'}).click();
    await tab.getByRole('button',{name:/^CB-/}).click();
    await tab.locator('#cb-action').selectOption('claim');
  }
  let release, held;
  const blocked=new Promise(resolve=>{held=resolve;});
  await second.route('**/api/callbacks/CB-*',async route=>{
    if(route.request().method()!=='POST')return route.continue();
    await new Promise(resolve=>{release=resolve;held();});
    await route.continue();
  });
  await second.getByRole('button',{name:'Save callback action'}).click();
  await blocked;
  await first.getByRole('button',{name:'Save callback action'}).click();
  await first.getByText('Synthetic request for the owner race.',{exact:true}).waitFor();
  release();
  await second.getByText('Request changed. Review the current details.',{exact:true}).waitFor();
  const [saved]=conversations(await h.disk()).find(c=>c.app==='alder_help').callbacks;
  assert.equal(saved.owner,one.id);assert.equal(saved.revision,1);assert.equal(saved.history.length,1);
});

test('V5 self-help insights: scoped dashboard uses explicit feedback and bilingual aggregate labels',async t=>{
  const h=await selfHelpFixture(t);
  const a=await h.shop('alder','Fictional guidance for this shop.');
  await a.publish.click();
  await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await a.enable.click();
  await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await identity(p,linden);let f=await open(p);
  await ask(p,f,'Where are my orders?');await read(f,'Fictional guidance for this shop.');
  await f.getByRole('button',{name:'Resolved',exact:true}).click();
  await f.getByText('Feedback saved.',{exact:true}).waitFor();
  await ask(p,f,'Which region covers orders for Demo Place?');
  await read(f,'I don’t have a reliable answer. You can keep asking questions.');
  await p.reload();f=await open(p);await read(f,'Fictional guidance for this shop.');
  await a.p.setViewportSize({width:390,height:800});
  await a.p.getByRole('button',{name:'Self-help insights'}).focus();
  await a.p.getByRole('button',{name:'Self-help insights'}).press('Enter');
  const metric=label=>a.p.locator('#ins-data dt').getByText(label,{exact:true}).locator('xpath=following-sibling::dd[1]');
  await metric('Eligible questions').waitFor();
  assert.equal(await metric('Eligible questions').textContent(),'2');
  assert.equal(await metric('Explicitly resolved').textContent(),'1');
  assert.equal(await metric('No published match').textContent(),'1');
  assert.equal(await metric('Orders').textContent(),'1');
  assert.equal(await metric('Answers / eligible questions').textContent(),'1 / 2 (50.0%)');
  assert.doesNotMatch(await a.p.locator('#ins-data').textContent(),/Demo Place|Fictional guidance/);
  await a.p.locator('#ins-language').selectOption('sw');
  await metric('Maswali yanayohesabiwa').waitFor();
  await a.p.locator('#insights-filter [name=from]').fill('2020-01-01');
  await a.p.locator('#insights-filter [name=to]').fill('2020-01-01');
  await a.p.getByRole('button',{name:'Sasisha takwimu'}).click();
  await a.p.locator('#ins-data').getByText('Hakuna idadi ya kugawanya',{exact:true}).first().waitFor();
});

test('V5 pilot: new private shop journeys reconcile and leave the host intact after removal',async t=>{
  const startTime=performance.now();
  const org='kijani', h=await selfHelpFixture(t,{newShop:org});
  const a=await h.shop(org,'In this fictional shop, ask a maintainer for the order guide.',{backup:org+'-night'});
  await a.publish.click();await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await a.enable.click();await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas+'?view=react');await p.setViewportSize({width:390,height:844});
  await identity(p,linden);
  let f=await open(p);
  await ask(p,f,'Where are my orders?');
  await read(f,'In this fictional shop, ask a maintainer for the order guide.');
  await f.getByRole('button',{name:'Resolved',exact:true}).click();
  await f.getByText('Feedback saved.',{exact:true}).waitFor();
  await f.locator('#message').press('Escape');
  await f.locator('#chat').waitFor({state:'hidden'});
  await identity(p,river);f=await open(p);await noOtherLane(f);
  await ask(p,f,'Which orders process should I use for a fictional replacement?');
  await read(f,'I don’t have a reliable answer. You can keep asking questions.');
  await f.getByRole('button',{name:'Request a callback'}).click();
  await f.getByLabel('Issue summary').fill('Explain fictional replacements.');
  await f.getByLabel('Fictional phone number').fill('202-555-0148');
  await f.getByLabel('I agree to save these details for follow-up.').check();
  await f.getByRole('button',{name:'Confirm callback'}).click();
  await f.locator('#callback-status span').waitFor();
  await f.locator('#message').press('Escape');await f.locator('#chat').waitFor({state:'hidden'});
  const [day,night]=(await h.disk()).accounts.filter(x=>x.org===org);
  const getDesk=async seat=>{
    const desk=await signIn(h.browser,seat.code);
    await desk.getByRole('button',{name:'Callback work list'}).click();
    await desk.getByRole('button',{name:/^CB-/}).click();
    return desk;
  };
  const work=async(desk,action)=>{
    await desk.locator('#cb-action').selectOption(action);
    await desk.getByRole('button',{name:'Save callback action'}).click();
  };
  const d=await getDesk(day);
  await work(d,'claim');await d.getByText('Explain fictional replacements.',{exact:true}).waitFor();
  await work(d,'transfer:'+night.id);
  await d.getByText('Explain fictional replacements.',{exact:true}).waitFor({state:'detached'});
  const n=await getDesk(night);
  await work(n,'result:contacted');
  await n.getByRole('button',{name:/^CB-.*Contacted/}).waitFor();
  await work(n,'result:resolved');
  await n.getByRole('button',{name:/^CB-.*Resolved/}).waitFor();
  const metric=label=>a.p.locator('#ins-data dt').getByText(label,{exact:true}).locator('xpath=following-sibling::dd[1]');
  await a.p.getByRole('button',{name:'Self-help insights'}).click();await metric('Eligible questions').waitFor();
  for(const [label,value] of [['Eligible questions','2'],['Explicitly resolved','1'],['Consented requests in period','1'],
    ['Requests actually contacted in period','1'],['Manually resolved in period','1'],['Pending now (all dates)','0']])
    assert.equal(await metric(label).textContent(),value);
  await h.stopSupport();
  await p.getByLabel('Sample preference').fill('Host works with support stopped.');
  await p.getByRole('button',{name:'Save preferences'}).click();
  await p.getByRole('heading',{name:'Sample preferences saved.'}).waitFor();
  await h.restart();await p.getByRole('link',{name:'Dashboard'}).click();f=await open(p);
  await f.getByRole('button',{name:'Request a callback'}).click();
  await f.locator('#callback-status span').waitFor();
  await f.locator('#message').press('Escape');await f.locator('#chat').waitFor({state:'hidden'});
  const oldFrames=new Set(p.frames().filter(x=>x!==p.mainFrame()));
  const newRequests=[];
  p.on('request',req=>{
    if(!req.url().startsWith(service))return;
    try{if(!oldFrames.has(req.frame()))newRequests.push(req.method());}catch{}
  });
  await p.getByRole('button',{name:'Remove account widget'}).click();
  await p.locator('mpango-chat-host').waitFor({state:'detached'});
  await p.getByLabel('Sample preference').fill('Host works after uninstall.');
  await p.getByRole('button',{name:'Save preferences'}).click();
  await p.getByRole('heading',{name:'Sample preferences saved.'}).waitFor();
  assert.deepEqual(newRequests,[]);
  console.log('V5 pilot scripted wall ms (not first-user elapsed):',Math.round(performance.now()-startTime));
});

test('V5 repair: published period guidance, scoped insights and stale two-window exports',async t=>{
  const h=await selfHelpFixture(t);
  const a=await h.shop('alder','Open the fictional order guide.');
  const en='How do I view orders from the last 30 days?', sw='Ninawezaje kuona maagizo ya siku 30 zilizopita?';
  await a.card.getByLabel('English question',{exact:true}).fill(en);
  await a.card.getByLabel('English aliases (one per line)',{exact:true}).fill('How can I find orders for the past 30 days?');
  await a.card.getByLabel('Kiswahili question',{exact:true}).fill(sw);
  await a.card.getByLabel('Kiswahili aliases (one per line)',{exact:true}).fill('Nawezaje kuangalia maagizo ya siku 30 zilizopita?');
  await a.card.getByRole('button',{name:'Save knowledge draft'}).click();
  await a.publish.click();await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await a.enable.click();await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await identity(p,linden);const f=await open(p);
  await ask(p,f,en);await read(f,'Open the fictional order guide.');
  await ask(p,f,'How can I find orders for the past 30 days?');
  await f.locator('[data-speaker=assistant]').last().getByText(/alder orders guide/).waitFor();
  await ask(p,f,'How much is order 30?');
  await read(f,'I can explain how to use the system, but I cannot check actual balances or orders or take actions for you.');
  await f.locator('#language').selectOption('sw');
  await f.locator('#message').fill(sw);await f.locator('#send').click();
  await read(f,'Open the fictional order guide. kwa Kiswahili.');
  await f.locator('#message').fill('Nawezaje kuangalia maagizo ya siku 30 zilizopita?');await f.locator('#send').click();
  await f.locator('[data-speaker=assistant]').last().getByText(/alder mwongozo/).waitFor();
  await a.p.bringToFront();
  const createEmpty=a.p.locator('#create');
  await createEmpty.getByLabel('Application name').fill('Empty member insights');
  await createEmpty.getByLabel('App ID').fill('empty');
  await createEmpty.getByLabel('Site origin').fill(host);
  await createEmpty.getByLabel('Receiving group').selectOption((await h.disk()).accounts.find(x=>x.org==='alder').id);
  await createEmpty.getByLabel('Support type').selectOption('member');
  await createEmpty.getByRole('button',{name:'Create preview'}).click();
  await a.p.getByRole('heading',{name:'Empty member insights'}).waitFor();

  const report=a.p.locator('#ins-data');
  let release, arrived, completed;
  const held=new Promise(resolve=>{arrived=resolve;});
  const finished=new Promise(resolve=>{completed=resolve;});
  let used=false;
  await a.p.route('**/api/setup/insights?*',async route=>{
    if(used)return route.continue();
    used=true;const old=await route.fetch();
    await new Promise(resolve=>{release=resolve;arrived();});
    await route.fulfill({response:old});completed();
  });
  await a.p.getByRole('button',{name:'Self-help insights'}).click();
  await held;
  await a.p.locator('#insights-filter [name=app]').selectOption('alder_empty');
  release();await finished;
  await a.p.getByText('Filters changed. Choose Refresh insights to apply.',{exact:true}).waitFor();
  assert.equal(await report.locator('h3').count(),0);
  await a.p.getByRole('button',{name:'Refresh insights'}).click();
  await report.getByText('No denominator',{exact:true}).first().waitFor();
  await report.getByText(/Applied range:.*alder_empty/).waitFor();
  await a.p.locator('#insights-filter [name=app]').selectOption('alder_help');
  await a.p.getByRole('button',{name:'Refresh insights'}).click();
  await report.getByText(/Applied range:.*alder_help/).waitFor();
  const count=label=>report.locator('dt').getByText(label,{exact:true}).locator('xpath=following-sibling::dd[1]');
  assert.equal(await count('Sourced automatic answers').textContent(),'4');

  const admin=await page(h.browser,service+'/setup');
  await admin.getByLabel('Administrator code').fill((await h.disk()).setupAdmins.alder);
  await admin.getByRole('button',{name:'Sign in to setup'}).click();
  await admin.getByRole('heading',{name:'Shop: alder'}).waitFor();
  const myCard=admin.locator('article').filter({has:admin.getByRole('heading',{name:'alder Help',exact:true})});
  const toggle=async(enabled)=>{
    const target=myCard.getByRole('button',{name:enabled?'Enable signed-in self-help':'Disable signed-in self-help',exact:true});
    if(!(await target.isVisible()))await myCard.getByRole('button',{name:'Manage signed-in self-help'}).click();
    await target.click();
    await myCard.getByRole('button',{name:enabled?'Disable signed-in self-help':'Enable signed-in self-help'}).waitFor();
  };
  for(const [kind,action] of [['HTML','Download instructions'],['React','Copy instructions']]){
    const gen=a.card.getByRole('button',{name:'Generate '+kind+' instructions'});
    await gen.click();
    await a.p.getByText(/Settings are checked again before copying or downloading/).waitFor();
    assert.match(await a.p.locator('#integration-text').inputValue(),/confirm a sourced automatic answer/);
    await toggle(false);
    await a.p.getByRole('button',{name:action}).click();
    await a.p.getByText(/Generate a new card for the current application/).waitFor();
    assert.equal(await a.p.locator('#integration-text').inputValue(),'');
    await gen.click();
    await a.p.getByText(/Settings are checked again before copying or downloading/).waitFor();
    assert.match(await a.p.locator('#integration-text').inputValue(),/confirm a human reply/);
    await toggle(true);
    const reverse=action==='Download instructions'?'Copy instructions':'Download instructions';
    await a.p.getByRole('button',{name:reverse}).click();
    await a.p.getByText(/Generate a new card for the current application/).waitFor();
    await gen.click();
    await a.p.getByText(/Settings are checked again before copying or downloading/).waitFor();
    assert.match(await a.p.locator('#integration-text').inputValue(),/confirm a sourced automatic answer/);
    await a.p.getByRole('button',{name:'Close instructions'}).click();
  }
});


test('V5 wording: exact published period question and aliases preserve bilingual source and conservative data boundary',async t=>{
  const h=await selfHelpFixture(t);
  const a=await h.shop('alder','Use the fictional order date-range filter.');
  const en='How do I view the last 30 days of orders?', aliases=['How do I view orders from the last 30 days?','How can I see recent orders?','How can we see the past 14 days of orders?','How do I find orders for the past 14 days?'];
  const sw='Ninawezaje kuona maagizo ya siku 30 zilizopita?', swAlias='Nawezaje kuangalia maagizo ya siku 30 zilizopita?';
  await a.card.getByLabel('English question',{exact:true}).fill(en);
  await a.card.getByLabel('English aliases (one per line)',{exact:true}).fill([...aliases,'How many orders in the last 30 days?'].join('\n'));
  await a.card.getByLabel('Kiswahili question',{exact:true}).fill(sw);
  await a.card.getByLabel('Kiswahili aliases (one per line)',{exact:true}).fill(swAlias);
  await a.card.getByRole('button',{name:'Save knowledge draft'}).click();
  await a.publish.click();await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await a.enable.click();await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await identity(p,linden);const f=await open(p);
  const answer=async(q,language)=>{
    const rows=f.locator('[data-speaker=assistant]');
    const count=await rows.count();
    await ask(p,f,q);
    const row=rows.nth(count);
    await row.getByText(language==='en'?'Use the fictional order date-range filter.':'Use the fictional order date-range filter. kwa Kiswahili.',{exact:true}).waitFor();
    await row.getByText(language==='en'?'AUTOMATED ASSISTANT':'MSAIDIZI OTOMATIKI',{exact:true}).waitFor();
    assert.match(await row.textContent(),language==='en'?/alder orders guide \(v1\)/:/alder mwongozo \(v1\)/);
  };
  for(const q of [en,...aliases])await answer(q,'en');
  const forbidden=['How much is order 30?','How many orders in the last 30 days?','Cancel order 30','How do I view order 30?','How do I view the last 30 days of orders for user@example.test?'];
  for(const q of forbidden){
    const rows=f.locator('[data-speaker=assistant]'),count=await rows.count();
    await ask(p,f,q);
    await rows.nth(count).getByText('I can explain how to use the system, but I cannot check actual balances or orders or take actions for you.',{exact:true}).waitFor();
    assert(!(await rows.nth(count).textContent()).includes('alder orders guide'));
  }
  const count=await f.locator('[data-speaker=assistant]').count();
  await ask(p,f,'How do I view the last 21 days of orders?');
  await f.locator('[data-speaker=assistant]').nth(count).getByText('I don’t have a reliable answer. You can keep asking questions.',{exact:true}).waitFor();
  await f.locator('#language').selectOption('sw');
  for(const q of [sw,swAlias])await answer(q,'sw');
  await a.card.getByLabel('Knowledge entry').selectOption('');
  for(const [label,value] of Object.entries({
    'Knowledge ID':'conflicting-period','English question':en,'English answer':'Conflicting fictional steps.',
    'English source':'Conflicting order guide','Kiswahili question':sw,'Kiswahili answer':'Hatua tofauti za kubuni.','Kiswahili source':'Mwongozo tofauti'
  }))await a.card.getByLabel(label,{exact:true}).fill(value);
  await a.card.getByRole('button',{name:'Save knowledge draft'}).click();
  await a.publish.click();await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await p.bringToFront();await f.locator('#language').selectOption('en');
  await ask(p,f,en);
  const latest=f.locator('[data-speaker=assistant]').last();
  await latest.getByText('Which task do you need help with: finding balances or viewing orders?',{exact:true}).waitFor().catch(async error=>{throw new Error('Conflict reply: '+await latest.textContent(),{cause:error});});
  assert(!(await latest.textContent()).includes('guide'));
  await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).click();
  await a.card.getByRole('button',{name:'Publish knowledge draft'}).waitFor();
  await a.card.getByLabel('Knowledge entry').selectOption('stock-guide');
  await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).click();
  await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor({state:'hidden'});
  await p.bringToFront();await f.locator('#language').selectOption('en');
  await ask(p,f,en);
  await f.locator('[data-speaker=assistant]').last().getByText('I don’t have a reliable answer. You can keep asking questions.',{exact:true}).waitFor();
});


test('V5 member continuity: a held successful identity check crossing knowledge withdrawal preserves the open unsent draft',async t=>{
  const h=await selfHelpFixture(t,{verifyHeld:true});
  const a=await h.shop('alder','Published fictional steps for the order screen.');
  await a.publish.click();await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await a.enable.click();await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas+'?view=react');await identity(p,linden);
  const f=await open(p), q='Where are my orders?', answer='Published fictional steps for the order screen.';
  const history=async()=>conversations(await h.disk()).find(c=>c.app==='alder_help'&&c.member==='lee');
  const ready=tag=>wait(async()=>(await readFile(h.verifyGate+'.ready-'+tag,'utf8').catch(()=>''))==='200','Actual host verification did not return success');
  let autoPosts=0;
  p.on('request',r=>{if(r.url().startsWith(service+'/api/conversation/')&&r.url().endsWith('/message')&&r.method()==='POST')autoPosts++;});
  for(let i=1;i<=3;i++){
    await ask(p,f,q);await read(f,answer);
    await wait(async()=>Boolean((await history())?.messages.at(-1)?.displayed),'Initial published response was not displayed');
    const prior=await history(), sent=autoPosts, frame=p.frames().find(x=>x.url().includes('/v1/frame.html'));
    const draft='Unsent fictional draft '+i+' – preserve exactly.';
    await f.locator('#message').fill(draft);
    await p.bringToFront();await writeFile(h.verifyGate+'.arm',String(i));
    await ready(i);
    const response=p.waitForResponse(r=>r.url()===service+'/api/conversation/'+prior.id&&r.request().method()==='GET');
    try{
      await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).click();
      await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor({state:'hidden'});
      await p.bringToFront();
    }finally{await writeFile(h.verifyGate+'.release-'+i,'1');}
    const status=(await response).status();
    if(status===503){
      await wait(()=>!p.frames().includes(frame),'Old frame was not disposed on 503');
      const reopened=await open(p);
      assert.equal(await reopened.locator('#message').inputValue(),'');
      assert.equal(autoPosts,sent);
      console.log('Baseline observation: 503; old member frame detached; reopening loses unsent draft, no auto-submit.');
    }
    assert.equal(status,200,'Valid unchanged identity must not fail on a knowledge-only revision');
    await f.getByText(answer,{exact:true}).waitFor({state:'detached'});
    assert.equal(p.frames().find(x=>x.url().includes('/v1/frame.html')),frame,'Original member frame must remain');
    assert(await f.locator('#chat').isVisible());
    assert.equal(await f.locator('#message').inputValue(),draft);
    assert.equal(autoPosts,sent);
    assert.deepEqual((await history()).messages,prior.messages);
    assert(!JSON.stringify(await h.disk()).includes(draft));
    await ask(p,f,q);
    await wait(async()=>{const current=await history();const last=current.messages.at(-1);return last?.role==='assistant'&&last.replyTo===current.messages.at(-2)?.id&&last.kind==='fallback'&&last.text==='I don’t have a reliable answer. You can keep asking questions.';},'New fallback was not recorded for the latest question');
    await f.locator('[data-speaker=assistant]').last().getByText('I don’t have a reliable answer. You can keep asking questions.',{exact:true}).waitFor();
    assert.equal(await f.getByText(answer,{exact:true}).count(),0);
    if(i!==3){
      await a.card.getByRole('button',{name:'Restore knowledge version 1'}).click();
      await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
    }
  }
  // A real sign-out must still dispose the old frame and its unsent draft.
  await f.locator('#message').fill('Do not carry this draft on sign-out.');
  await identity(p,'Signed out');
  await p.locator('mpango-chat-host iframe').waitFor({state:'detached'});
  await identity(p,river);
  const next=await open(p);await noOtherLane(next);
  assert(!JSON.stringify(await h.disk()).includes('Do not carry this draft'));
});


test('V5 member continuity: disable across a held successful check clears local member state without auto-submit',async t=>{
  const h=await selfHelpFixture(t,{verifyHeld:true}), a=await h.shop('alder','Published steps before disabling.');
  await a.publish.click();await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await a.enable.click();await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await identity(p,linden);const f=await open(p);
  const history=async()=>conversations(await h.disk()).find(c=>c.app==='alder_help'&&c.member==='lee');
  await ask(p,f,'Where are my orders?');await read(f,'Published steps before disabling.');
  await wait(async()=>Boolean((await history())?.messages.at(-1)?.displayed),'Initial reply not displayed');
  const prior=await history(), draft='Unsent draft must disappear on disable.';
  let posts=0;p.on('request',r=>{if(r.url().startsWith(service+'/api/conversation/')&&r.url().endsWith('/message')&&r.method()==='POST')posts++;});
  await f.locator('#message').fill(draft);
  await p.bringToFront();await writeFile(h.verifyGate+'.arm','disable');
  await wait(async()=>(await readFile(h.verifyGate+'.ready-disable','utf8').catch(()=>''))==='200','Actual host verification did not return success');
  const response=p.waitForResponse(r=>r.url()===service+'/api/conversation/'+prior.id&&r.request().method()==='GET');
  try{
    await a.card.getByRole('button',{name:'Disable application',exact:true}).click();
    await a.card.getByRole('button',{name:'Enable application',exact:true}).waitFor();
    await p.bringToFront();
  }finally{await writeFile(h.verifyGate+'.release-disable','1');}
  assert.equal((await response).status(),410);
  await f.getByText('Chat is unavailable for this application.',{exact:true}).waitFor();
  assert.equal(await f.locator('#message').inputValue(),'');
  assert.deepEqual(await transcript(f),[]);
  assert.equal(posts,0);assert(!JSON.stringify(await h.disk()).includes(draft));
  await a.card.getByRole('button',{name:'Enable application',exact:true}).click();
  await a.card.getByRole('button',{name:'Disable application',exact:true}).waitFor();
  await p.bringToFront();await f.locator('#compose').waitFor();
  assert.equal(await f.locator('#message').inputValue(),'');
  assert.equal(posts,0);
  assert.equal((await history()).member,'lee');
  assert.equal(conversations(await h.disk()).filter(c=>c.app==='alder_help').length,1);
});


for(const mode of ['expired','offline'])test('V5 member continuity: a held successful check cannot bypass '+mode+' host authority after knowledge changes',async t=>{
  const h=await selfHelpFixture(t,{verifyHeld:true}), a=await h.shop('alder','Previously published fictional steps.');
  await a.publish.click();await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor();
  await a.enable.click();await a.card.getByRole('button',{name:'Disable signed-in self-help'}).waitFor();
  const p=await page(h.browser,saas);await identity(p,linden);const f=await open(p);
  const history=async()=>conversations(await h.disk()).find(c=>c.app==='alder_help'&&c.member==='lee');
  await ask(p,f,'Where are my orders?');await read(f,'Previously published fictional steps.');
  await wait(async()=>Boolean((await history())?.messages.at(-1)?.displayed),'Initial reply not displayed');
  const prior=await history(), draft='Do not carry this unsent draft after '+mode+'.';
  let posts=0;p.on('request',r=>{if(r.url().startsWith(service+'/api/conversation/')&&r.url().endsWith('/message')&&r.method()==='POST')posts++;});
  await f.locator('#message').fill(draft);
  const oldFrame=p.frames().find(x=>x.url().includes('/v1/frame.html'));
  await p.bringToFront();await writeFile(h.verifyGate+'.arm',mode);
  await wait(async()=>(await readFile(h.verifyGate+'.ready-'+mode,'utf8').catch(()=>''))==='200','Actual host verification did not return success');
  try{
    await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).click();
    await a.card.getByRole('button',{name:'Withdraw knowledge entry'}).waitFor({state:'hidden'});
    await p.bringToFront();
    if(mode==='expired')await p.getByRole('button',{name:'Simulate session expiry'}).click();
    else await h.stopHost();
    await wait(()=>!p.frames().includes(oldFrame),'Old member frame not disposed by host revocation');
  }finally{await writeFile(h.verifyGate+'.release-'+mode,'1');}
  const expected=mode==='expired'?'401':'unavailable';
  await wait(async()=>(await readFile(h.verifyGate+'.events','utf8')).split('\n').includes(expected),'Fresh host verification did not reject the expired or unavailable authority');
  assert(!p.frames().includes(oldFrame));
  assert.equal(posts,0);
  assert.deepEqual((await history()).messages,prior.messages);
  assert(!JSON.stringify(await h.disk()).includes(draft));
  if(mode==='expired'){await identity(p,river);const next=await open(p);await noOtherLane(next);}
});
