import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { before,after,test } from 'node:test';

const {chromium}=createRequire(new URL('../../examples/react/package.json',import.meta.url))('playwright');
const root=new URL('../../',import.meta.url);
const host='http://127.0.0.1:4183', service='http://127.0.0.1:4184';
const processes=[];
let browser,dir,state,code;
function start(file,env={}){
  const p=spawn(process.execPath,[file],{cwd:root,env:{...process.env,...env},stdio:['ignore','pipe','inherit']});
  processes.push(p);return p;
}
async function until(fn,timeout=8000){
  const end=Date.now()+timeout;
  while(Date.now()<end){if(await fn())return;await delay(35);}
  assert.fail('Expected local state did not appear');
}
before(async()=>{
  dir=await mkdtemp(join(tmpdir(),'chat-assist-'));
  state=join(dir,'state.json');
  let log='';
  start('server/inbox/serve.mjs',{
    CHAT_STATE_FILE:state,CHAT_ASSISTANT:'1',
    CHAT_KNOWLEDGE_FILE:fileURLToPath(new URL('examples/knowledge/sample.json',root))
  }).stdout.setEncoding('utf8').on('data',c=>{log+=c;});
  start('examples/inbox/serve.mjs');
  await until(async()=>Boolean(code=log.match(/Synthetic sign-in code: ([a-f0-9-]{36})/)?.[1])&&(await fetch(host).catch(()=>null))?.ok);
  browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
});
after(async()=>{
  try{await browser?.close();}
  finally{
    await Promise.all(processes.filter(p=>p.exitCode===null&&p.signalCode===null).map(async p=>{const done=once(p,'exit');p.kill();await done;}));
    if(dir)await rm(dir,{recursive:true,force:true});
  }
});
async function newPage(t){
  const p=await browser.newPage({viewport:{width:1280,height:840}});
  t.after(()=>p.context().close());p.setDefaultTimeout(7000);return p;
}
async function visitor(p){
  await p.goto(host);
  const f=p.frameLocator('mpango-chat-host iframe');
  await f.getByRole('button',{name:'Chat with us'}).click();
  return f;
}
const rows=f=>f.locator('#transcript li');
async function ask(f,text){
  await f.locator('#message').fill(text);
  await f.locator('#send').click();
}
const cases={
  en:[
    ['What are your hours?','Our demo desk is open from 8 am to 4 pm.','Cedar counter hours'],
    ['Is delivery available?','The fictional Cedar counter offers pickup only.','Cedar counter delivery policy'],
    ['What is your return policy?','The fictional Cedar counter accepts returns within five days.','Cedar counter returns policy']
  ],
  sw:[
    ['Mnafungua saa ngapi?','Dawati letu la majaribio linafunguliwa kuanzia saa mbili asubuhi hadi saa kumi alasiri.','Cedar counter hours'],
    ['Je, kuna huduma ya usafirishaji?','Kaunta ya mfano ya Cedar inaruhusu kuchukua bidhaa kauntani tu.','Cedar counter delivery policy'],
    ['Sera yenu ya kurudisha bidhaa ni ipi?','Kaunta ya mfano ya Cedar inakubali bidhaa zirudishwe ndani ya siku tano.','Cedar counter returns policy']
  ]
};

test('visitor sees six scoped bilingual answers and sources; language change preserves the originals',async t=>{
  const f=await visitor(await newPage(t));
  let i=0;const original=[];
  for(const language of ['en','sw']){
    await f.locator('#language').selectOption(language);
    for(const [q,a,src] of cases[language]){
      await ask(f,q);original.push(q,a);
      await rows(f).nth(i+1).getByText(a,{exact:true}).waitFor();
      const answer=rows(f).nth(i+1);
      assert.equal(await answer.locator('.label').textContent(),language==='en'?'AUTOMATED ASSISTANT':'MSAIDIZI OTOMATIKI');
      assert.equal(await answer.locator('small').textContent(),(language==='en'?'Source: ':'Chanzo: ')+src+' (v1)');
      i+=2;
    }
  }
  await f.locator('#language').selectOption('en');
  assert.deepEqual(await rows(f).locator('p').allTextContents(),original);
});

test('unknown question can be handed to a human; inbox and visitor distinguish their replies',async t=>{
  const f=await visitor(await newPage(t));
  const question='Can your fictional store repair a bicycle?';
  await ask(f,question);
  await f.getByText('I don’t have a reliable answer. You can ask a human agent.',{exact:true}).waitFor();
  const handoff=f.getByRole('button',{name:'Ask a human agent',exact:true});
  await handoff.click();
  await f.getByText('Human support requested.',{exact:true}).waitFor();

  // Select the exact conversation through normal application state, not row order.
  const record=Object.values(JSON.parse(await readFile(state,'utf8')).conversations).find(c=>c.messages.some(m=>m.text===question));
  assert(record.humanRequested);
  const inbox=await newPage(t);
  await inbox.goto(service+'/inbox');
  await inbox.locator('#code').fill(code);
  await inbox.getByRole('button',{name:'Sign in',exact:true}).click();
  await inbox.locator('#identity').waitFor();
  const candidate=inbox.getByRole('button',{name:new RegExp(record.id.slice(0,8))});
  await candidate.click();
  await inbox.getByRole('button',{name:'Accept conversation'}).click();
  await inbox.getByText('Automated assistant: I don’t have a reliable answer. You can ask a human agent.',{exact:true}).waitFor();
  const reply='A person has reviewed your question.';
  await inbox.locator('#draft').fill(reply);
  await inbox.getByRole('button',{name:'Send reply'}).click();
  await f.getByText(reply,{exact:true}).waitFor();
  assert.deepEqual(await rows(f).locator('.label').allTextContents(),['YOU · DISPLAYED TO AGENT','AUTOMATED ASSISTANT','HUMAN SUPPORT']);
  await ask(f,'What are your hours?');
  await inbox.getByText('Visitor: What are your hours?',{exact:true}).waitFor();
  assert.equal(await rows(f).count(),4);
  assert.equal(await f.locator('#transcript li[data-speaker="assistant"]').count(),1);
  const updated=JSON.parse(await readFile(state,'utf8')).conversations[record.id];
  assert.deepEqual(updated.messages.map(m=>m.role),['visitor','assistant','agent','visitor']);
});

test('stored question retried three times yields one ordered pair and one unread visitor question',async t=>{
  const p=await newPage(t),f=await visitor(p);
  const statuses=[],ids=[];
  let conversation;
  await p.route(service+'/api/conversation/*/message',async route=>{
    ids.push(route.request().postDataJSON().requestId);
    conversation=new URL(route.request().url()).pathname.split('/')[3];
    const r=await route.fetch();statuses.push(r.status());
    if(statuses.length<4)await route.abort();else await route.fulfill({response:r});
  });
  const question='When do you open?';
  await ask(f,question);
  for(let retry=0;retry<3;retry++){
    await f.getByText('Message unconfirmed. Draft kept; not marked delivered.',{exact:true}).waitFor();
    assert.equal(await f.locator('#message').inputValue(),question);
    await f.locator('#send').click();
  }
  await f.getByText(cases.en[0][1],{exact:true}).waitFor();
  await until(()=>statuses.length===4);
  assert.deepEqual(statuses,[201,200,200,200]);
  assert.equal(new Set(ids).size,1);
  assert.deepEqual(await rows(f).locator('p').allTextContents(),[question,cases.en[0][1]]);
  const record=JSON.parse(await readFile(state,'utf8')).conversations[conversation];
  assert.deepEqual(record.messages.map(m=>m.role),['visitor','assistant']);
  assert.equal(record.messages[1].replyTo,record.messages[0].id);
  const login=await fetch(service+'/api/login',{method:'POST',headers:{origin:service,'content-type':'application/json'},body:JSON.stringify({passcode:code})}).then(r=>r.json());
  const unread=await fetch(service+'/api/inbox',{headers:{authorization:'Bearer '+login.token}}).then(r=>r.json());
  assert.equal(unread.conversations.find(x=>x.id===conversation).unread,1);
});
