import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { before, after, test } from 'node:test';

const require=createRequire(new URL('../../examples/react/package.json',import.meta.url));
const {chromium}=require('playwright');
const service='http://127.0.0.1:4184';
const html='http://127.0.0.1:4183';
const react='http://127.0.0.1:4175/human';
const servers=[];
let browser,backend,code;
async function until(fn,what) {
  const deadline=Date.now()+8000;
  while (Date.now()<deadline) {
    if (await fn()) return;
    await delay(40);
  }
  assert.fail(what);
}
function run(file) {
  const p=spawn(process.execPath,[file],{cwd:new URL('../../',import.meta.url),stdio:['ignore','pipe','inherit']});
  servers.push(p);
  return p;
}
async function stop(p) {
  if (p.exitCode!==null || p.signalCode!==null) return;
  const exited=once(p,'exit');
  p.kill();
  await exited;
}
before(async()=>{
  backend=run('server/inbox/serve.mjs');
  let serverOutput='';
  backend.stdout.setEncoding('utf8').on('data',chunk=>{
    serverOutput+=chunk;
    code=serverOutput.match(/Synthetic sign-in code: ([0-9a-f-]{36})/)?.[1];
  });
  run('examples/inbox/serve.mjs');
  run('examples/react/serve.mjs');
  await until(async()=>{
    assert(servers.every(p=>p.exitCode===null));
    if (!code) return false;
    try {
      const r=await Promise.all([service+'/inbox',html,react,'http://127.0.0.1:4175/react.js'].map(u=>fetch(u)));
      return r.every(x=>x.ok);
    } catch {return false;}
  },'Inbox demos failed to start');
  browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
  console.log('Local human inbox, Chromium',browser.version());
});
after(async()=>{
  try {await browser?.close();}
  finally {await Promise.all(servers.map(stop));}
});
async function page(t,url) {
  const ctx=await browser.newContext({viewport:{width:1280,height:800}});
  t.after(()=>ctx.close());
  const p=await ctx.newPage();
  p.setDefaultTimeout(8000);
  await p.goto(url);
  return p;
}
const chat = p=>p.frameLocator('mpango-chat-host iframe');
const input = p=>chat(p).getByRole('textbox',{name:'Message'});
const conversation = p=>chat(p).getByRole('log');
const reply = a=>a.getByRole('textbox',{name:'Reply'});
async function visitorSend(p,text) {
  await p.bringToFront();
  await input(p).fill(text);
  await chat(p).getByRole('button',{name:'Send',exact:true}).click();
  await conversation(p).getByText(text,{exact:true}).waitFor();
}
async function agentSend(a,text) {
  await a.bringToFront();
  await reply(a).fill(text);
  await a.getByRole('button',{name:'Send reply'}).click();
  await a.getByText('You: '+text,{exact:false}).waitFor();
}
async function visitor(t,url) {
  const p=await page(t,url);
  await chat(p).getByRole('button',{name:'Chat with us'}).click();
  return p;
}
const entry=(a,app)=>a.getByRole('button',{name:new RegExp('^'+app+' · ')});

test('C1–C3: independent HTML/React visitors, human rounds, unread and targeted member-only replies',async t=>{
  const h=await visitor(t,html);
  const r=await visitor(t,react);
  const a=await page(t,service+'/inbox');
  const guest=await page(t,service+'/inbox');
  await guest.getByRole('button',{name:'Sign in'}).waitFor();
  assert.equal(await guest.locator('#workspace').isVisible(),false);
  await a.getByLabel('Demo sign-in code').fill(code);
  await a.getByRole('button',{name:'Sign in'}).click();
  await Promise.all([visitorSend(h,'HTML — Is item A available?'),visitorSend(r,'React — Is item B available?')]);
  await until(async()=>/Unread 1$/.test(await entry(a,'local_html').textContent()),'HTML unread count');
  await until(async()=>/Unread 1$/.test(await entry(a,'local_react').textContent()),'React unread count');
  const htmlName=await entry(a,'local_html').textContent();
  const reactName=await entry(a,'local_react').textContent();
  const htmlId=htmlName.split(' · ')[1];
  const reactId=reactName.split(' · ')[1];
  assert.notEqual(htmlId,reactId);

  // Unauthenticated sessions cannot get or send inbox content through the service.
  assert.equal((await guest.request.get(service+'/api/inbox')).status(),401);
  assert.equal((await guest.request.get(service+'/api/conversation/'+htmlId)).status(),401);
  assert.equal((await guest.evaluate(async id=>(await fetch('/api/conversation/'+id+'/message',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'Not signed in',requestId:crypto.randomUUID()})
  })).status,htmlId)),401);

  await a.bringToFront();
  await entry(a,'local_html').click();
  await a.getByRole('button',{name:'Accept conversation'}).click();
  await a.getByText('Visitor: HTML — Is item A available?', {exact:true}).waitFor();
  await until(async()=>/Unread 0$/.test(await entry(a,'local_html').textContent()),'Accepted HTML remains unread');
  assert.match(await entry(a,'local_react').textContent(),/Unread 1$/);
  await h.bringToFront();
  await conversation(h).getByText('YOU · DISPLAYED TO AGENT',{exact:true}).waitFor();
  await chat(h).getByRole('button',{name:'Close chat'}).click();
  await agentSend(a,'Yes — four units.');
  await a.getByText('You: Yes — four units. · Accepted by local service',{exact:true}).waitFor();
  await h.bringToFront();
  await chat(h).getByRole('button',{name:'Chat with us'}).click();
  await conversation(h).getByText('Yes — four units.',{exact:true}).waitFor();
  await a.getByText('You: Yes — four units. · Displayed to visitor',{exact:true}).waitFor();
  await visitorSend(h,'Could I reserve two?');
  await a.bringToFront();
  await a.getByText('Visitor: Could I reserve two?',{exact:true}).waitFor();
  await agentSend(a,'Two reserved. Thanks!');
  await h.bringToFront();
  await conversation(h).getByText('Two reserved. Thanks!',{exact:true}).waitFor();
  assert.deepEqual(await conversation(h).locator('li p').allTextContents(),[
    'HTML — Is item A available?','Yes — four units.','Could I reserve two?','Two reserved. Thanks!'
  ]);
  assert.deepEqual((await a.locator('#messages li').allTextContents()).map(s=>s.split(' · ')[0]),[
    'Visitor: HTML — Is item A available?','You: Yes — four units.','Visitor: Could I reserve two?','You: Two reserved. Thanks!'
  ]);

  await a.bringToFront();
  await entry(a,'local_react').click();
  await a.getByRole('button',{name:'Accept conversation'}).click();
  await a.getByText('Visitor: React — Is item B available?',{exact:true}).waitFor();
  await until(async()=>/Unread 0$/.test(await entry(a,'local_react').textContent()),'Accepted React remains unread');
  await agentSend(a,'Item B restocks tomorrow.');
  await r.bringToFront();
  await conversation(r).getByText('Item B restocks tomorrow.',{exact:true}).waitFor();
  assert.deepEqual(await conversation(r).locator('li p').allTextContents(),[
    'React — Is item B available?','Item B restocks tomorrow.'
  ]);
  assert.equal(await conversation(h).getByText('Item B restocks tomorrow.',{exact:true}).count(),0);
  for (const p of [h,r]) assert.equal(await chat(p).getByText('SIMULATED REPLY',{exact:true}).count(),0);
});

test('C4: actual service stop does not claim delivery, keeps draft and leaves React Save functional',async t=>{
  const p=await visitor(t,react);
  await visitorSend(p,'A genuine local request');
  await stop(backend);
  const text='Keep this offline draft';
  await input(p).fill(text);
  await chat(p).getByRole('button',{name:'Send',exact:true}).click();
  await until(async()=>/unconfirmed|unavailable/.test(await chat(p).getByRole('status').textContent()),'Failure was not shown');
  assert.equal(await input(p).inputValue(),text);
  assert.equal(await conversation(p).getByText(text,{exact:true}).count(),0);
  assert.equal(await conversation(p).getByText('YOU · DISPLAYED TO AGENT',{exact:true}).count(),0);
  await p.getByLabel('Shop name').fill('Green Grocer');
  await p.getByRole('button',{name:'Save',exact:true}).click();
  await until(async()=>await p.locator('#saves').textContent()==='1','Host Save failed with the service unavailable');
  assert.equal(await p.getByLabel('Shop name').inputValue(),'Green Grocer');
});
