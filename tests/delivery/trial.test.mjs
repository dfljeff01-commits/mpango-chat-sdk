import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {root,service,start,stop,launch,page,ask,signIn,transcript,wait} from './local-browser.mjs';

const host='http://127.0.0.1:4195';
const ui={
 en:{launch:'Chat with us',open:'Ask about a trial',review:'Review request',cancel:'Cancel request',
   confirm:'Confirm request',retry:'Retry request',topic:'Trial topic',human:'Ask a human agent',
   wait:'Waiting for a human agent.',received:'Trial inquiry received. Waiting for a human agent.',
   accepted:'Trial inquiry received and accepted by an agent.',unknown:'Trial inquiry not confirmed. Retry the same request.',
   summary:'Topic: Orders.',question:'Does the fictional software organize orders?',added:'I want to learn about a weekly order.',answer:'We can walk through a sample order.'},
 sw:{launch:'Zungumza nasi',open:'Uliza kuhusu jaribio',review:'Kagua ombi',cancel:'Ghairi ombi',
   confirm:'Thibitisha ombi',retry:'Jaribu kutuma ombi tena',topic:'Mada ya jaribio',human:'Omba msaada wa mhudumu',
   wait:'Unasubiri mhudumu.',received:'Ombi la jaribio limepokelewa. Unasubiri mhudumu.',
   accepted:'Ombi la jaribio limepokelewa na mhudumu.',unknown:'Ombi la jaribio halijathibitishwa. Jaribu kutuma ombi lilelile tena.',
   summary:'Mada: Maagizo.',question:'Je, programu ya mfano hupanga maagizo?',added:'Nataka kujifunza kuhusu agizo la kila wiki.',answer:'Tunaweza kupitia agizo la mfano.'}
};

async function lab(t){
  const dir=await mkdtemp(join(tmpdir(),'chat-trial-'));
  const file=join(dir,'state.json'),apps=new URL('examples/trial/apps.json',root);
  const env={CHAT_APPS_FILE:fileURLToPath(apps),CHAT_STATE_FILE:file};
  let box;const boot=async()=>{box=await start(t,root,'server/inbox/serve.mjs',[],service+'/inbox',env);};
  await boot();
  const site=await start(t,root,'examples/trial/serve.mjs',[],host,{CHAT_APPS_FILE:fileURLToPath(apps)});
  const browser=await launch();
  const disk=async()=>JSON.parse(await readFile(file,'utf8'));
  t.after(async()=>{await browser.close();await Promise.all([box.p,site.p].map(stop));await rm(dir,{recursive:true,force:true});});
  return {browser,disk,restart:async()=>{await stop(box.p);await boot();},off:()=>stop(box.p)};
}
for(const lang of ['en','sw'])test('trial inquiry: consent, scoped reception, persistent dedupe and follow-up '+lang,async t=>{
  const h=await lab(t),s=ui[lang];
  const p=await page(h.browser,host+'/?mode=chat&lang='+lang);
  const outgoing=[];p.on('request',r=>outgoing.push(r.url()));
  assert.equal(await p.getByRole('link',{name:'Existing contact',exact:true}).count(),0);
  const f=p.frameLocator('mpango-chat-host iframe');
  await f.getByRole('button',{name:ui.en.launch}).click();
  await f.locator('#language').selectOption(lang);
  const btn=name=>f.getByRole('button',{name,exact:true});
  await ask(p,f,s.question);
  const thread=async()=>Object.values((await h.disk()).conversations)[0];
  const id=(await thread()).id;
  await btn(s.open).click();
  await f.getByLabel(s.topic).selectOption('orders');
  await btn(s.review).click();
  await f.getByText(s.summary,{exact:false}).waitFor();
  assert.equal((await thread()).trial,undefined);
  await btn(s.cancel).click();
  assert.equal((await thread()).trial,undefined);
  // Cancellation does not remove the ordinary human option.
  await btn(s.human).click();
  await f.getByText(s.wait,{exact:true}).waitFor();
  assert.equal((await thread()).trial,undefined);
  await btn(s.open).click();
  await f.getByLabel(s.topic).selectOption('orders');
  await btn(s.review).click();
  const posts=[];
  let marker;
  if(lang==='en')await p.route(service+'/api/conversation/*/trial',async route=>{
    if(posts.length===0)await f.getByText('Submitting trial inquiry…',{exact:true}).waitFor();
    const response=await route.fetch();
    posts.push([route.request().postDataJSON().requestId,response.status()]);
    if(!marker)marker=(await thread()).trial.receivedAt;
    if(posts.length<4)await route.abort();else await route.fulfill({response});
  });
  await btn(s.confirm).dblclick();
  if(lang==='en'){
    await f.getByText(s.unknown,{exact:true}).waitFor();
    await h.restart();
    for(let i=0;i<3;i++){
      await btn(s.retry).click();
      if(i<2)await f.getByText(s.unknown,{exact:true}).waitFor();
    }
    await f.getByText(s.received,{exact:true}).waitFor();
    assert.deepEqual(posts.map(x=>x[1]),[201,200,200,200]);
    assert.equal(new Set(posts.map(x=>x[0])).size,1);
    assert.equal((await thread()).trial.receivedAt,marker);
  }
  await f.getByText(s.received,{exact:true}).waitFor();
  assert.deepEqual(Object.keys((await thread()).trial).sort(),['group','receivedAt','requestId','source','topic']);
  const seat=async id=>(await h.disk()).accounts.find(a=>a.id===id).code;
  const wrong=await signIn(h.browser,await seat('juniper-trials'));
  const a=await signIn(h.browser,await seat('orchard-trials'));
  const row=a.locator('#c-'+id+' button');
  await row.getByText(/Trial inquiry/).waitFor();
  assert.equal(await wrong.locator('#c-'+id).count(),0);
  await a.bringToFront();await row.click();
  await a.getByRole('button',{name:'Accept conversation'}).click();
  await a.getByText('Visitor: '+s.question,{exact:true}).waitFor();
  await a.getByText('Trial source: '+host+' · Trial topic: Orders',{exact:true}).waitFor();
  await p.bringToFront();await f.getByText(s.accepted,{exact:true}).waitFor();
  await ask(p,f,s.added);
  await a.bringToFront();await a.getByText('Visitor: '+s.added,{exact:true}).waitFor();
  await a.locator('#draft').fill(s.answer);
  await a.getByRole('button',{name:'Send reply',exact:true}).click();
  let followCalls=0;
  await a.route(service+'/api/conversation/*/follow-up',async route=>{
    const first=await route.fetch(),second=await route.fetch();
    assert.equal(first.status(),200);assert.equal(second.status(),200);
    followCalls+=2;await route.fulfill({response:first});
  });
  await a.getByRole('button',{name:'Mark followed up'}).click();
  await a.getByText('Followed up',{exact:true}).waitFor();
  assert.equal(followCalls,2);
  assert.deepEqual((await thread()).trial.followedUp.agentId,'orchard-trials');
  const saved=(await thread()).trial.followedUp;
  await h.restart();
  await a.reload();await row.click();await a.getByText('Followed up',{exact:true}).waitFor();
  assert.deepEqual((await thread()).trial.followedUp,saved);
  await p.bringToFront();await f.getByText(s.answer,{exact:true}).waitFor();
  assert.deepEqual(await transcript(f),[s.question,s.added,s.answer]);
  assert.deepEqual((await thread()).messages.map(x=>x.text),[s.question,s.added,s.answer]);
  assert.equal(Object.keys((await h.disk()).conversations).length,1);
  assert(outgoing.every(u=>[host,service].includes(new URL(u).origin)));
});

test('site toggles one entry; service stopped, host POST and old contact still work',async t=>{
  const h=await lab(t),p=await page(h.browser,host);
  await p.getByRole('link',{name:'Existing contact',exact:true}).waitFor();
  assert.equal(await p.locator('mpango-chat-host').count(),0);
  await p.getByRole('link',{name:'Use chat mode'}).click();
  await p.frameLocator('mpango-chat-host iframe').getByRole('button',{name:'Chat with us'}).waitFor();
  assert.equal(await p.getByRole('link',{name:'Existing contact',exact:true}).count(),0);
  await h.off();await p.reload();
  await p.getByLabel('Sample shop name').fill('Fictional stall');
  await p.getByRole('button',{name:'Save sample shop'}).click();
  await p.getByRole('heading',{name:'Sample shop saved.'}).waitFor();
  await p.goto(host+'/?mode=chat');
  await p.getByRole('link',{name:'Use existing mode'}).click();
  await p.getByRole('link',{name:'Existing contact',exact:true}).click();
  await p.getByRole('heading',{name:'Existing contact'}).waitFor();
  assert.equal(await p.locator('mpango-chat-host').count(),0);
});
