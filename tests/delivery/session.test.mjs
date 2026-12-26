import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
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
