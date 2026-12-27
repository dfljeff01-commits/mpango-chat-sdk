import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { before,after,test } from 'node:test';

const root=new URL('../../',import.meta.url);
const {chromium}=createRequire(new URL('../../examples/react/package.json',import.meta.url))('playwright');
const service='http://127.0.0.1:4184', host='http://127.0.0.1:4183';
const query='What are your hours?', answer='Our demo desk is open from 8 am to 4 pm.';
let dir,state,browser,server,site,log,codes;
async function until(fn,label='Expected local state',timeout=8000){
  const end=Date.now()+timeout;
  while(Date.now()<end){if(await fn())return;await delay(25);}
  assert.fail(label);
}
async function stop(p){
  if(p&&p.exitCode===null&&p.signalCode===null){const done=once(p,'exit');p.kill();await done;}
}
async function start(){
  log='';
  server=spawn(process.execPath,['--input-type=module','-e',`
    import {createInterface} from 'node:readline';
    import {startInbox} from './server/inbox/serve.mjs';
    let armed=false, release;
    createInterface({input:process.stdin}).on('line',line=>{
      if(line==='arm'){armed=true;console.log('Test gate armed');}
      if(line==='release'){release?.();release=undefined;console.log('Test gate released');}
    });
    startInbox({assistantTimeoutMs:6000,infer:async({candidates})=>{
      if(armed){armed=false;await new Promise(resolve=>{release=resolve;console.log('Test inference held');});}
      return candidates[0]?.id;
    }});
  `],{cwd:root,stdio:['pipe','pipe','inherit'],
    env:{...process.env,CHAT_ASSISTANT:'1',CHAT_KNOWLEDGE_FILE:'examples/knowledge/sample.json',CHAT_STATE_FILE:state}});
  server.stdout.setEncoding('utf8').on('data',c=>{log+=c;});
  await until(()=>log.includes('cedar-handoff code:'),'Local inbox did not start');
  codes=['Synthetic sign-in','cedar-handoff','harbor-support'].map(name=>log.match(new RegExp(name+' code: ([a-f0-9-]{36})'))[1]);
}
async function gate(command,marker){
  const count=log.split(marker).length;
  server.stdin.write(command+'\n');
  await until(()=>log.split(marker).length>count,marker);
}
before(async()=>{
  dir=await mkdtemp(join(tmpdir(),'chat-takeover-'));state=join(dir,'state.json');
  await start();
  site=spawn(process.execPath,['examples/inbox/serve.mjs'],{cwd:root,stdio:'ignore'});
  await until(async()=>Boolean((await fetch(host).catch(()=>null))?.ok));
  browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
});
after(async()=>{
  try{await browser?.close();}
  finally{await stop(server);await stop(site);if(dir)await rm(dir,{recursive:true,force:true});}
});
const disk=async()=>JSON.parse(await readFile(state,'utf8')).conversations;
async function page(t){
  const p=await browser.newPage();
  t.after(()=>p.context().close());p.setDefaultTimeout(7000);return p;
}
async function openVisitor(p,language='en',refresh=false){
  if(refresh)await p.reload();else await p.goto(host);
  const f=p.frameLocator('mpango-chat-host iframe');
  await f.getByRole('button',{name:refresh&&language==='sw'?'Zungumza nasi':'Chat with us',exact:true}).click();
  await f.locator('#language').selectOption(language);
  return f;
}
async function agent(t,i){
  const p=await page(t);await p.goto(service+'/inbox');
  await p.locator('#code').fill(codes[i]);
  await p.getByRole('button',{name:'Sign in',exact:true}).click();
  await p.locator('#identity').waitFor();
  return p;
}
const row=(p,id)=>p.locator('#c-'+id+' button');
async function send(f,value){
  await f.locator('#message').fill(value);await f.locator('#send').click();
}
async function identify(text){
  let found;
  await until(async()=>Boolean(found=Object.values(await disk()).find(c=>c.messages.some(m=>m.text===text))));
  return found.id;
}
async function assertCount(f,count){
  await until(async()=>await f.locator('#transcript [data-speaker=assistant]').count()===count);
}

test('visitor can request human before any question; waiting and assigned are localized and durable',async t=>{
  const p=await page(t), f=await openVisitor(p);
  const existing=new Set(Object.keys(await disk()));
  const a=await agent(t,0), harbor=await agent(t,2);
  let receipts;
  await p.route(service+'/api/conversation/*/human',async route=>{
    const first=await route.fetch();
    const repeat=await route.fetch();
    receipts=[first.status(),repeat.status(),await first.json(),await repeat.json()];
    await route.fulfill({response:first});
  });
  await f.getByRole('button',{name:'Ask a human agent',exact:true}).click();
  await f.getByText('Waiting for a human agent.',{exact:true}).waitFor();
  const waiting={humanRequested:true,reception:'waiting'};
  assert.deepEqual(receipts,[200,200,waiting,waiting]);
  const id=Object.keys(await disk()).find(key=>!existing.has(key));
  assert(id);
  await row(a,id).getByText(/Human support requested/).waitFor();
  assert.equal(await row(harbor,id).count(),0);
  assert.equal((await disk())[id].takeoverReason,'visitor_request');
  await f.locator('#language').selectOption('sw');
  await f.getByText('Unasubiri mhudumu.',{exact:true}).waitFor();
  const again=await openVisitor(p,'sw',true);
  await again.getByText('Unasubiri mhudumu.',{exact:true}).waitFor();
  assert.equal(Object.keys(await disk()).filter(key=>!existing.has(key)).length,1);
  await row(a,id).click();
  await a.getByRole('button',{name:'Accept conversation'}).click();
  await again.getByText('Mhudumu amepokea mazungumzo haya.',{exact:true}).waitFor();
  await again.locator('#language').selectOption('en');
  await again.getByText('A human agent has accepted this conversation.',{exact:true}).waitFor();
  await send(again,query);
  await a.getByText('Visitor: '+query,{exact:true}).waitFor();
  await assertCount(again,0);
});

for(const by of ['visitor','agent'])test('late answer is dropped after '+by+' takeover; control still answers',async t=>{
  const f=await openVisitor(await page(t)), a=await agent(t,0);
  const initial='An unsupported question for '+by+' takeover';
  await send(f,initial);
  await f.getByText(/I don’t have a reliable answer/).waitFor();
  const id=await identify(initial);
  const held=log.split('Test inference held').length;
  await gate('arm','Test gate armed');
  await send(f,query);
  await until(()=>log.split('Test inference held').length>held,'Provider did not reach the gate');
  if(by==='visitor'){
    await f.getByRole('button',{name:'Ask a human agent',exact:true}).click();
    await f.getByText('Waiting for a human agent.',{exact:true}).waitFor();
  }else{
    await row(a,id).click();
    await a.getByRole('button',{name:'Accept conversation'}).click();
    await f.getByText('A human agent has accepted this conversation.',{exact:true}).waitFor();
  }
  await gate('release','Test gate released');
  await f.getByText(query,{exact:true}).waitFor();
  await assertCount(f,1);
  assert.equal(await f.getByText(answer,{exact:true}).count(),0);
  const c=(await disk())[id];
  assert.deepEqual(c.messages.map(m=>m.role),['visitor','assistant','visitor']);
  assert.equal(c.takeoverReason,by==='visitor'?'visitor_request':'agent_takeover');
  if(by==='visitor'){
    await row(a,id).getByText(/Unread 2/).waitFor();
    await row(a,id).click();
    await a.getByRole('button',{name:'Accept conversation'}).click();
  }
  await a.getByText('Visitor: '+query,{exact:true}).waitFor();
  await row(a,id).getByText(/Unread 0/).waitFor();
  assert.equal(await a.getByText(answer,{exact:false}).count(),0);
  const control=await openVisitor(await page(t));
  await send(control,query);
  await control.getByText(answer,{exact:true}).waitFor();
});

test('restart and transfer retain human ownership, and only a new conversation resumes automation',async t=>{
  const p=await page(t), f=await openVisitor(p);
  const question='Need a human for the restart rehearsal';
  await send(f,question);
  await f.getByText(/I don’t have a reliable answer/).waitFor();
  const id=await identify(question);
  await f.getByRole('button',{name:'Ask a human agent',exact:true}).click();
  await f.getByText('Waiting for a human agent.',{exact:true}).waitFor();
  await stop(server);await start();
  let view=await openVisitor(p,'en',true);
  await view.getByText('Waiting for a human agent.',{exact:true}).waitFor();
  const a=await agent(t,0), b=await agent(t,1);
  await row(a,id).click();
  await a.getByRole('button',{name:'Accept conversation'}).click();
  await view.getByText('A human agent has accepted this conversation.',{exact:true}).waitFor();
  await a.locator('#recipient').selectOption('cedar-handoff');
  await a.getByRole('button',{name:'Transfer conversation'}).click();
  view=await openVisitor(p,'en',true);
  await view.getByText('A human agent has accepted this conversation.',{exact:true}).waitFor();
  await send(view,query);
  await row(b,id).click();
  await b.getByText('Visitor: '+query,{exact:true}).waitFor();
  await b.locator('#takeover-reason').getByText('Human support requested.',{exact:true}).waitFor();
  const reply='A fictional receiving agent replied.';
  await b.locator('#draft').fill(reply);
  await b.getByRole('button',{name:'Send reply'}).click();
  await view.getByText(reply,{exact:true}).waitFor();
  await assertCount(view,1);
  await b.getByRole('button',{name:'End conversation'}).click();
  await view.getByRole('button',{name:'Start a new conversation'}).click();
  await send(view,query);
  await view.getByText(answer,{exact:true}).waitFor();
  const records=await disk();
  assert(records[id].closed);
  assert.equal(records[id].assignedTo,'cedar-handoff');
  assert.equal(records[id].takeoverReason,'visitor_request');
  assert.deepEqual(records[id].messages.map(m=>m.role),['visitor','assistant','visitor','agent']);
  assert.deepEqual(await view.locator('#transcript p').allTextContents(),[query,answer]);
});
