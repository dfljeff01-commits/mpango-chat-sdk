import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { before,after,test } from 'node:test';

const require=createRequire(new URL('../../examples/react/package.json',import.meta.url));
const {chromium}=require('playwright');
const service='http://127.0.0.1:4184', host='http://127.0.0.1:4186';
const commands=[];
let browser,dir,file,codes;
async function until(fn,what) {
  const end=Date.now()+8000;
  while(Date.now()<end){if(await fn())return;await delay(60);}
  assert.fail(what);
}
function start(...args) {
  const p=spawn(process.execPath,args,{cwd:new URL('../../',import.meta.url),stdio:['ignore','pipe','inherit'],
    env:{...process.env,CHAT_STATE_FILE:''}});
  commands.push(p);
  return p;
}
before(async()=>{
  dir=await mkdtemp(join(tmpdir(),'chat-handoff-'));
  file=join(dir,'index.html');
  await writeFile(file,'<!doctype html><title>Blank shop</title>\n');
  let log='';
  start('server/inbox/serve.mjs').stdout.setEncoding('utf8').on('data',c=>{log+=c;});
  start('examples/handoff/host.mjs',file);
  await until(()=>log.includes('cedar-handoff code:'),'Demo inbox did not start');
  codes=Object.fromEntries(['Synthetic sign-in','cedar-handoff','harbor-support'].map(name=>
    [name,log.match(new RegExp(name+' code: ([a-f0-9-]{36})'))[1]]));
  await until(async()=>{try{return (await fetch(host)).ok;}catch{return false;}},'Host not available');
  browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
});
after(async()=>{
  try{await browser?.close();}
  finally{
    await Promise.all(commands.filter(p=>p.exitCode===null&&p.signalCode===null).map(async p=>{const done=once(p,'exit');p.kill();await done;}));
    if(dir) await rm(dir,{recursive:true,force:true});
  }
});
async function page(t,url) {
  const ctx=await browser.newContext({viewport:{width:1280,height:800}});
  t.after(()=>ctx.close());
  const p=await ctx.newPage();
  p.setDefaultTimeout(8000);
  await p.goto(url);
  return p;
}
async function login(p,code,sw=false) {
  const result=p.waitForResponse(r=>r.url()===service+'/api/login' && r.status()===200);
  await p.locator('#code').fill(codes[code]);
  await p.getByRole('button',{name:sw?'Ingia':'Sign in',exact:true}).click();
  await p.locator('#identity').waitFor();
  return (await (await result).json()).token;
}
const chat=p=>p.frameLocator('mpango-chat-host iframe');
const line=(p,s)=>chat(p).locator('#transcript p').getByText(s,{exact:true});
const app=(p)=>p.getByRole('button',{name:/^local_handoff · /}).last();
async function send(p,text) {
  await p.bringToFront();
  await chat(p).locator('#message').fill(text);
  await chat(p).locator('#send').click();
  await line(p,text).waitFor();
}
async function answer(p,text,name) {
  await p.bringToFront();
  await p.locator('#draft').fill(text);
  await p.getByRole('button',{name,exact:true}).click();
}
async function post(id,token,path,data) {
  return fetch(service+'/api/conversation/'+id+'/'+path,{
    method:'POST',headers:{origin:service,'content-type':'application/json',authorization:'Bearer '+token},
    body:JSON.stringify(data)
  });
}
const newWrite=text=>({text,requestId:crypto.randomUUID()});

test('C1: timed blank HTML integration using the public one-page snippet',async t=>{
  const startTime=performance.now();
  const docs=await readFile(new URL('../../examples/handoff/README.md',import.meta.url),'utf8');
  const snippet=docs.match(/<script async[^\n]+<\/script>/)[0];
  await writeFile(file,'<!doctype html><title>Blank shop</title>\n'+snippet+'\n');
  const p=await page(t,host);
  const a=await page(t,service+'/inbox');
  await login(a,'Synthetic sign-in');
  await chat(p).getByRole('button',{name:'Chat with us'}).click();
  await send(p,'Is the fictional blue bag available?');
  await app(a).click();
  await a.getByRole('button',{name:'Accept conversation'}).click();
  await a.getByText('Visitor: Is the fictional blue bag available?',{exact:true}).waitFor();
  await answer(a,'Yes, the blue bag is available.','Send reply');
  await p.bringToFront();
  await line(p,'Yes, the blue bag is available.').waitFor();
  const seconds=(performance.now()-startTime)/1000;
  console.log('Blank HTML to visible human reply: '+seconds.toFixed(2)+' seconds; guide only, no interactive help');
  assert(seconds<600);
});

for(const lang of ['en','sw']) test('C3/C4: '+lang+' offline retry, transfer, explicit close and fresh conversation',async t=>{
  const sw=lang==='sw';
  const p=await page(t,host),a=await page(t,service+'/inbox'),b=await page(t,service+'/inbox'),x=await page(t,service+'/inbox');
  if(sw) for(const z of [a,b]) await z.locator('#language').selectOption('sw');
  const aToken=await login(a,'Synthetic sign-in',sw);
  await login(b,'cedar-handoff',sw);
  const wrong=await login(x,'harbor-support');
  await chat(p).getByRole('button',{name:'Chat with us'}).click();
  if(sw) await chat(p).locator('#language').selectOption('sw');
  const first=sw?'Je, mfuko wa samawati upo?':'Do you stock the fictional blue bag?';
  const response=sw?'Ndiyo, upo.':'Yes, it is available.';
  const second=sw?'Naweza kupata mifuko miwili?':'Can I get two bags?';
  const final=sw?'Ndiyo, mifuko miwili ipo.':'Yes, two bags are available.';
  await a.getByRole('button',{name:/^local_handoff · /}).first().waitFor();
  const existing=await a.getByRole('button',{name:/^local_handoff · /}).count();
  await send(p,first);
  await until(async()=>await a.getByRole('button',{name:/^local_handoff · /}).count()>existing,'New visitor not listed');
  const created=(await app(a).textContent()).split(' · ')[1];
  await app(a).click();
  await a.getByRole('button',{name:sw?'Pokea mazungumzo':'Accept conversation'}).click();
  await a.locator('#messages li').filter({hasText:first}).waitFor();
  await answer(a,response,sw?'Tuma jibu':'Send reply');
  await p.bringToFront();
  await line(p,response).waitFor();
  await chat(p).locator('#language').selectOption(sw?'en':'sw');
  await line(p,first).waitFor();
  await line(p,response).waitFor();
  await chat(p).locator('#language').selectOption(lang);

  let blocked=true;
  await p.route(u=>u.origin===service&&u.pathname.endsWith('/message'),route=>blocked?route.abort():route.continue());
  await chat(p).locator('#message').fill(second);
  await chat(p).locator('#send').click();
  await chat(p).getByText(sw?/haujathibitishwa/:/Message unconfirmed/).waitFor();
  assert.equal(await chat(p).locator('#message').inputValue(),second);
  blocked=false;
  await send(p,second);
  await a.bringToFront();
  await a.getByLabel(sw?'Hamishia kwa':'Transfer to',{exact:true}).selectOption('cedar-handoff');
  await a.getByRole('button',{name:sw?'Hamisha mazungumzo':'Transfer conversation',exact:true}).click();
  await a.locator('#thread-status').getByText(sw?'Yamekabidhiwa mhudumu mwingine':'Assigned to another agent',{exact:true}).waitFor();
  await p.bringToFront();
  await chat(p).locator('#lifecycle').getByText(sw?'Mazungumzo yamehamishiwa mhudumu mwingine.':'Conversation transferred to another agent.',{exact:true}).waitFor();
  assert.equal((await post(created,aToken,'message',newWrite('Old agent'))).status,403);
  assert.equal((await post(created,wrong,'message',newWrite('Unassigned scope'))).status,403);
  assert.equal(await a.locator('#reply').isVisible(),false);
  await b.bringToFront();
  await app(b).click();
  await answer(b,final,sw?'Tuma jibu':'Send reply');
  await p.bringToFront();
  await line(p,final).waitFor();
  assert.deepEqual(await chat(p).locator('#transcript p').allTextContents(),[first,response,second,final]);

  const request=b.waitForRequest(r=>r.url().endsWith('/close'));
  await b.getByRole('button',{name:sw?'Funga mazungumzo':'End conversation',exact:true}).click();
  const closeReq=await request;
  const token=(await closeReq.headerValue('authorization')).split(' ')[1];
  await p.bringToFront();
  await chat(p).locator('#lifecycle').getByText(sw?'Mazungumzo yamefungwa.':'Conversation ended.',{exact:true}).waitFor();
  assert.equal((await post(created,token,'message',newWrite('Closed thread'))).status,409);
  assert.equal(await chat(p).locator('#compose').isVisible(),false);
  await chat(p).getByRole('button',{name:sw?'Anzisha mazungumzo mapya':'Start a new conversation'}).click();
  await send(p,sw?'Swali jipya':'A new question');
  assert.equal(await chat(p).locator('#transcript p').count(),1);
  await until(async()=>!(await app(b).textContent()).includes(created),'New conversation did not get a new ID');
});
