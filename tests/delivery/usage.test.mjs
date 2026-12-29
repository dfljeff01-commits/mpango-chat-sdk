import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {root,service,start,stop,launch,page,open,ask} from './local-browser.mjs';
import {insightsReport,usageReport} from '../../server/inbox/usage.mjs';

test('usage projection: UTC boundary, current vs period, stable events and shop scope',()=>{
  const app={id:'alder_demo',org:'alder',team:'alder-care',enabled:true};
  const base={app:app.id,org:app.org,messages:[{role:'visitor',displayed:false}]};
  const state={managedApps:[app],conversations:{
    first:{...base,id:'first',startedAt:'2026-01-01T23:59:59.990Z',closed:true,
      queuedAt:'2026-01-01T23:59:59.999Z',trial:{receivedAt:'2026-01-02T00:00:00.000Z',
        followedUp:{at:'2026-01-02T04:00:00.000Z'}}},
    second:{...base,id:'second',startedAt:'2026-01-03T00:00:00.000Z',queuedAt:'2026-01-03T00:00:00.000Z'},
    legacy:{...base,id:'legacy'}, other:{...base,org:'willow',id:'other',startedAt:'2026-01-02T04:00:00.000Z'}
  }};
  const q=new URLSearchParams({from:'2026-01-02',to:'2026-01-02',app:app.id});
  const data=usageReport(state,'alder',q);
  assert.deepEqual(data.counts,{newConversations:0,waitingEntries:0,trialInquiries:1,followUps:1});
  assert.deepEqual(data.current,{waiting:2,trialToFollow:0});
  assert.equal(data.undated,1);
  assert.deepEqual(data.events.map(e=>[e.type,e.conversation]),[['trialInquiries','first'],['followUps','first']]);
  assert.deepEqual(usageReport(state,'willow',q),{missing:true});
  q.set('from','2026-02-30');assert(usageReport(state,'alder',q).error);
});

test('merchant usage: authorized handoff and reconciled events across retries, restart and close',async t=>{
  const d=await mkdtemp(join(tmpdir(),'usage-test-')),file=join(d,'state.json');
  const paths=['a','b','c'].map(x=>join(d,x+'.txt'));
  for(const path of paths)await writeFile(path,'');
  const live=()=>start(t,root,'server/inbox/serve.mjs',[],service+'/inbox',{CHAT_SETUP:'1',CHAT_STATE_FILE:file});
  let s=await live();
  const html='http://127.0.0.1:4201',react='http://127.0.0.1:4202',other='http://127.0.0.1:4203';
  const h=await start(t,root,'examples/setup/host.mjs',paths,html);
  const b=await launch();
  t.after(async()=>{await b.close();await Promise.all([h.p,s.p].map(stop));await rm(d,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(file,'utf8'));
  const admin=async org=>{
    const p=await page(b,service+'/setup');
    await p.getByLabel('Administrator code').fill((await disk()).setupAdmins[org]);
    await p.getByRole('button',{name:'Sign in to setup'}).click();
    await p.getByRole('heading',{name:'Shop: '+org}).waitFor();
    return p;
  };
  async function create(p,title,slug,origin,team,{backup,trial}={}){
    const form=p.locator('#create');
    await form.getByLabel('Application name').fill(title);
    await form.getByLabel('App ID').fill(slug);
    await form.getByLabel('Site origin').fill(origin);
    await form.getByLabel('Receiving group').selectOption(team);
    if(backup)await form.getByLabel('Backup agent').selectOption(backup);
    if(trial)await form.getByLabel('Offer trial inquiries in chat').check();
    await form.getByRole('button',{name:'Create preview'}).click();
    const card=p.locator('article').filter({has:p.getByRole('heading',{name:title,exact:true})});
    await card.getByRole('button',{name:'Enable application'}).click();
    await card.getByRole('button',{name:'Disable application'}).waitFor();
    return card;
  }
  let a=await admin('alder');
  const w=await admin('willow');
  const primary=await create(a,'Amber desk','amber',html,'alder-care',{backup:'alder-orders',trial:true});
  const secondary=await create(a,'Pear desk','pear',react,'alder-orders');
  const willow=await create(w,'Birch desk','birch',other,'willow-care',{trial:true});
  await writeFile(paths[0],await primary.getByLabel('HTML snippet').inputValue());
  await writeFile(paths[1],await secondary.getByLabel('React snippet').inputValue());
  await writeFile(paths[2],await willow.getByLabel('HTML snippet').inputValue());
  const p=await page(b,html), f=await open(p);
  const refresh=async(p,app)=>{
    if(!await p.locator('#usage').isVisible())await p.getByText('Usage and work queue',{exact:true}).click();
    if(app!==undefined)await p.getByLabel('Usage application').selectOption(app);
    const ready=p.waitForResponse(r=>r.url().includes('/api/setup/usage?')&&r.ok());
    await p.getByRole('button',{name:'Refresh usage'}).click();await ready;
    await p.getByRole('heading',{name:'Activity in selected UTC dates'}).waitFor();
    return p.locator('#usage-data');
  };
  const totals=box=>box.locator('dd:nth-of-type(odd)').allTextContents();
  assert.deepEqual(await totals(await refresh(a,'alder_amber')),['0','0','0','0']);
  const question='Could I try the sample catalog?';
  await ask(p,f,question);
  const thread=async(app='alder_amber')=>Object.values((await disk()).conversations).find(c=>c.app===app&&c.messages.length);
  const id=(await thread()).id;
  await f.getByRole('button',{name:'Ask about a trial'}).click();
  await f.getByLabel('Trial topic').selectOption('catalog');
  await f.getByRole('button',{name:'Review request'}).click();
  await f.getByText('We cannot contact you outside this chat.',{exact:false}).waitFor();
  assert.equal((await thread()).trial,undefined);
  const statuses=[];
  await p.route(service+'/api/conversation/*/trial',async route=>{
    const response=await route.fetch();
    statuses.push(response.status());
    if(statuses.length<4)await route.abort();else await route.fulfill({response});
  });
  await f.getByRole('button',{name:'Confirm request'}).click();
  for(let i=0;i<3;i++)await f.getByRole('button',{name:'Retry request'}).click();
  await f.getByText('Trial inquiry received. Waiting for a human agent.',{exact:true}).waitFor();
  assert.deepEqual(statuses,[201,200,200,200]);
  const trialStamp=(await thread()).trial.receivedAt;
  const wp=await page(b,other), wf=await open(wp);await ask(wp,wf,'Birch queue only.');
  const rp=await page(b,react), rf=await open(rp);await ask(rp,rf,'Pear queue only.');
  let box=await refresh(a,'alder_amber');
  assert.deepEqual(await totals(box),['1','1','1','0']);
  await box.getByText('Waiting for an agent now: 1',{exact:true}).waitFor();
  assert.deepEqual(await totals(await refresh(a,'')),['2','2','1','0']);
  const wb=await refresh(w,'');
  assert.deepEqual(await totals(wb),['1','1','0','0']);assert.equal(await wb.getByText(id,{exact:false}).count(),0);
  box=await refresh(a,'alder_amber');
  const href=await box.getByRole('link',{name:'Open in agent inbox'}).getAttribute('href');
  assert.equal(href,'/inbox?conversation='+id);
  const agent=async(seat)=>{
    const agent=await page(b,new URL(href,service).href);
    await agent.locator('#code').fill((await disk()).accounts.find(x=>x.id===seat).code);
    await agent.getByRole('button',{name:'Sign in',exact:true}).click();
    return agent;
  };
  const wrong=await agent('willow-care');
  await wrong.getByText('Conversation not available under this sign-in.',{exact:true}).waitFor();
  assert.equal(await wrong.locator('#c-'+id).count(),0);
  const care=await agent('alder-care');
  await care.getByText('Selected '+id,{exact:true}).waitFor();
  await care.getByRole('button',{name:'Accept conversation'}).click();
  await care.getByText('Visitor: '+question,{exact:true}).waitFor();
  await care.getByLabel('Transfer to').selectOption('alder-orders');
  await care.getByRole('button',{name:'Transfer conversation'}).click();
  const backup=await agent('alder-orders');
  await backup.getByText('Visitor: '+question,{exact:true}).waitFor();
  // The visitor actually leaves before the reply, so no display ack is possible.
  await p.close();
  await backup.locator('#draft').fill('This reply stays in chat.');
  await backup.getByRole('button',{name:'Send reply'}).click();
  await backup.getByText('You: This reply stays in chat. · Accepted by local service',{exact:true}).waitFor();
  let calls=0;
  await backup.route(service+'/api/conversation/*/follow-up',async route=>{
    const first=await route.fetch(), second=await route.fetch();
    assert.equal(first.status(),200);assert.equal(second.status(),200);
    calls+=2;await route.fulfill({response:first});
  });
  await backup.getByRole('button',{name:'Mark followed up'}).click();
  await backup.getByText('Followed up',{exact:true}).waitFor();
  assert.equal(calls,2);
  box=await refresh(a,'alder_amber');
  assert.deepEqual(await totals(box),['1','1','1','1']);
  await box.getByText(/Marked followed up.*Latest reply not yet shown/).waitFor();
  await box.getByText('Waiting for an agent now: 0',{exact:true}).waitFor();
  await box.getByText('Open trial inquiries not marked followed up: 0',{exact:true}).waitFor();
  const before=await thread();
  const refs=[before.startedAt,before.queuedAt,trialStamp,before.trial.followedUp.at];
  await box.getByText('Event details for selected dates (4)',{exact:true}).click();
  const lines=await box.getByRole('list',{name:'Usage events'}).locator('li').allTextContents();
  assert.equal(lines.length,4);
  for(const stamp of refs)assert(lines.some(x=>x.startsWith(stamp+' · alder_amber · '+id)));
  assert.equal(before.assignedTo,'alder-orders');
  assert.equal(before.messages.find(x=>x.role==='agent').displayed,false);
  await backup.getByRole('button',{name:'End conversation'}).click();
  await backup.getByText('Conversation ended.',{exact:true}).last().waitFor();
  await stop(s.p);s=await live();
  a=await admin('alder');
  box=await refresh(a,'alder_amber');
  assert.deepEqual(await totals(box),['1','1','1','1']);
  assert.equal(await box.getByRole('link',{name:'Open in agent inbox'}).count(),0);
  assert.deepEqual(await thread(),{...before,closed:true});
  const prior=new Date(Date.parse(trialStamp)-86400000).toISOString().slice(0,10);
  await a.getByLabel('From date (UTC)').fill(prior);await a.getByLabel('Through date (UTC)').fill(prior);
  assert.deepEqual(await totals(await refresh(a)),['0','0','0','0']);
  const fresh=await page(b,html), ff=await open(fresh);await ask(fresh,ff,'A new visitor after close.');
  const testDay=trialStamp.slice(0,10);
  await a.getByLabel('From date (UTC)').fill(testDay);await a.getByLabel('Through date (UTC)').fill(new Date().toISOString().slice(0,10));
  box=await refresh(a);
  assert.deepEqual(await totals(box),['2','2','1','1']);
  await box.getByText('Waiting for an agent now: 1',{exact:true}).waitFor();
  assert.equal(Object.values((await disk()).conversations).filter(c=>c.app==='alder_amber').length,2);

  // The first inquiry was followed up and closed. Close a second without a reply.
  const secondId=Object.values((await disk()).conversations).find(c=>c.app==='alder_amber'&&c.id!==id).id;
  await ff.getByRole('button',{name:'Ask about a trial'}).click();
  await ff.getByRole('button',{name:'Review request'}).click();
  await ff.getByRole('button',{name:'Confirm request'}).click();
  await ff.getByText('Trial inquiry received. Waiting for a human agent.',{exact:true}).waitFor();
  const secondAgent=async seat=>{
    const p=await page(b,service+'/inbox?conversation='+secondId);
    await p.locator('#code').fill((await disk()).accounts.find(x=>x.id===seat).code);
    await p.getByRole('button',{name:'Sign in',exact:true}).click();
    await p.getByText('Selected '+secondId,{exact:true}).waitFor();
    return p;
  };
  const closer=await secondAgent('alder-care');
  await closer.getByRole('button',{name:'Accept conversation'}).click();
  await closer.getByText('Ending the conversation keeps this inquiry pending.',{exact:false}).waitFor();
  await fresh.close();
  await closer.getByRole('button',{name:'End conversation'}).click();
  await closer.getByText('Conversation ended.',{exact:true}).last().waitFor();
  box=await refresh(a,'alder_amber');
  await box.getByText('Closed chat inquiries still pending: 1',{exact:true}).waitFor();
  assert.deepEqual(await totals(box),['2','2','2','1']);
  await a.getByLabel('Inquiry view').selectOption('closed');
  let item=box.getByRole('listitem').filter({hasText:secondId});
  await item.getByRole('link',{name:'Open in agent inbox'}).waitFor();
  assert.equal(await box.getByRole('list',{name:'Active conversations'}).locator('li').count(),1);
  assert.match(await item.textContent(),/Chat ended.*No agent reply yet.*alder-care/);
  await stop(s.p);
  // Rehearse a legacy V3 closed record without the newer optional handling metadata.
  const legacy=await disk();
  delete legacy.conversations[secondId].trial.lastAction;
  await writeFile(file,JSON.stringify(legacy));s=await live();
  a=await admin('alder');
  box=await refresh(a,'alder_amber');
  await box.getByText('Closed chat inquiries still pending: 1',{exact:true}).waitFor();
  const reopened=await secondAgent('alder-care');
  await reopened.getByText('Last handled (UTC): Not recorded',{exact:false}).waitFor();
  assert.equal(await reopened.getByRole('button',{name:'Send reply'}).isVisible(),false);
  assert.equal(await reopened.getByRole('button',{name:'Mark followed up'}).isVisible(),false);
  await reopened.getByLabel('Transfer to').selectOption('alder-orders');
  await reopened.getByRole('button',{name:'Transfer inquiry'}).click();
  const reviewer=await secondAgent('alder-orders');
  await reviewer.getByText('Owner: alder-orders',{exact:false}).waitFor();
  await reviewer.getByLabel('Archive reason').selectOption('no_reply_channel');
  const archiveCodes=[];
  await reviewer.route(service+'/api/conversation/*/trial-archive',async route=>{
    const first=await route.fetch(), second=await route.fetch();
    archiveCodes.push(first.status(),second.status());await route.fulfill({response:second});
  });
  await reviewer.getByRole('button',{name:'Archive inquiry'}).click();
  await reviewer.getByText(/Archived inquiry .*alder-orders.*no reply channel/).waitFor();
  assert.deepEqual(archiveCodes,[200,200]);
  const saved=(await disk()).conversations[secondId];
  assert.equal(saved.closed,true);
  assert.equal(saved.assignedTo,'alder-orders');
  assert.equal(saved.trial.archived.reason,'no_reply_channel');
  assert.equal(saved.trial.archived.agentId,'alder-orders');
  assert.equal(saved.trial.followedUp,undefined);
  assert.equal(saved.messages.some(m=>m.role==='agent'),false);
  box=await refresh(a,'alder_amber');
  await box.getByText('Closed chat inquiries still pending: 0',{exact:true}).waitFor();
  assert.deepEqual(await totals(box),['2','2','2','1']);
  await box.getByText('Archived in selected dates: 1',{exact:false}).waitFor();
  await a.getByLabel('Inquiry view').selectOption('archived');
  await box.getByText(/Archived: Closed chat; no reply channel/).waitFor();
  await box.getByText('Event details for selected dates (8)',{exact:true}).click();
  await box.getByText(saved.trial.archived.at+' · alder_amber · '+secondId+' · Inquiry archived',{exact:true}).waitFor();
  await stop(s.p);s=await live();
  assert.deepEqual((await disk()).conversations[secondId],saved);
});


test('legacy closed trial remains pending without fabricated follow-up or handling time',()=>{
  const state={managedApps:[{id:'demo',org:'shop',team:'seat',enabled:true}],
    conversations:{legacy:{id:'legacy',app:'demo',org:'shop',assignedTo:'seat',closed:true,messages:[],
      trial:{receivedAt:'2026-01-02T04:00:00.000Z'}}}};
  const q=new URLSearchParams({from:'2026-01-02',to:'2026-01-02'});
  const result=usageReport(state,'shop',q);
  assert.equal(result.closedPending,1);
  assert.equal(result.counts.trialInquiries,1);
  assert.equal(result.counts.followUps,0);
  assert.equal(result.archivedInRange,0);
  assert.equal(result.tasks[0].handledAt,null);
  assert.equal(result.tasks[0].team,'seat');
  assert.equal(result.tasks[0].closed,true);
});

test('V5 insight projection reconciles question cohorts, explicit feedback, and independent dated callback events',()=>{
  const at='2026-03-08T23:59:59.999Z', tomorrow='2026-03-09T00:00:00.000Z';
  const question=id=>({id,role:'visitor',selfHelpAt:at,text:'Private question 202-555-0100'});
  const request={receipt:'private-receipt',contact:'private phone',consentedAt:tomorrow,status:'archived',
    history:[{action:'result',value:'contacted',at},{action:'result',value:'contacted',at},{action:'archive',value:'duplicate',at}]};
  const own={org:'alder',app:'help',member:'private member',messages:[question('a'),question('a'),question('b'),question('c'),
    {role:'assistant',replyTo:'a',kind:'answer',insightAt:at,feedbackEvents:[{value:'needs_help',at},{value:'needs_help',at},{value:'resolved',at:tomorrow}]},
    {role:'assistant',replyTo:'b',kind:'answer',insightAt:at},
    {role:'assistant',replyTo:'c',kind:'fallback',insightAt:at,gapTopic:'no_match',knowledgeArea:'orders'}],
    callbacks:[request,request,{receipt:'other-receipt',consentedAt:at,status:'pending'}]};
  const state={managedApps:[{id:'help',org:'alder',supportMode:'member'},{id:'other',org:'willow',supportMode:'member'}],
    conversations:{one:own,two:{...own,org:'willow',app:'other'}}};
  const query=new URLSearchParams({from:'2026-03-08',to:'2026-03-08'});
  const result=insightsReport(state,'alder',query);
  assert.deepEqual(result.questions,{eligible:3,automatic:2,resolved:0,unresolved:1,noFeedback:1,insufficient:1});
  assert.deepEqual(result.areas,{balances:0,orders:1,other:0});
  assert.deepEqual(result.callbacks,{consented:1,actualContact:1,manualResolved:0,pendingNow:1});
  assert(!JSON.stringify(result).includes('private'));
  query.set('app','other');assert.deepEqual(insightsReport(state,'alder',query),{missing:true});
});
