import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { after,before,test } from 'node:test';

const require=createRequire(new URL('../../examples/react/package.json',import.meta.url));
const {chromium}=require('playwright');
const service='http://127.0.0.1:4184', html='http://127.0.0.1:4183', react='http://127.0.0.1:4175';
const servers=[];
let backend,dir,browser,codes;
function run(script,env=process.env) {
  const p=spawn(process.execPath,[script],{cwd:new URL('../../',import.meta.url),env,stdio:['ignore','pipe','inherit']});
  servers.push(p);
  return p;
}
async function stop(p) {
  if (p.exitCode!==null||p.signalCode!==null) return;
  const exited=once(p,'exit');
  p.kill();
  await exited;
}
async function until(fn,label) {
  const end=Date.now()+8500;
  while(Date.now()<end) {
    if(await fn()) return;
    await delay(50);
  }
  assert.fail(label);
}
async function online(url) {try {return (await fetch(url)).ok;} catch{return false;}}
async function start() {
  backend=run('server/inbox/serve.mjs',{...process.env,CHAT_STATE_FILE:join(dir,'state.json')});
  let log='';
  backend.stdout.setEncoding('utf8').on('data',chunk=>{log+=chunk;});
  const names=['Synthetic sign-in','cedar-shop-only','harbor-support','cedar-observer'];
  await until(()=>names.every(name=>log.includes(name+' code: ')), 'Demo identities did not start');
  codes=Object.fromEntries(names.map(name=>[name,log.match(new RegExp(name+' code: ([0-9a-f-]{36})'))[1]]));
  assert(await online(service+'/inbox'));
}
before(async()=>{
  dir=await mkdtemp(join(tmpdir(),'mpango-isolation-test-'));
  run('examples/inbox/serve.mjs');
  run('examples/react/serve.mjs');
  await start();
  await until(async()=>await online(html)&&await online(react+'/react.js'),'Hosts not ready');
  browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
  console.log('Authorization and persistence, Chromium',browser.version());
});
after(async()=>{
  try{await browser?.close();}
  finally{
    await Promise.all(servers.map(stop));
    if(dir) await rm(dir,{recursive:true,force:true});
  }
});
async function api(path,token,data) {
  const headers=token?{authorization:'Bearer '+token}:{};
  if(data) Object.assign(headers,{origin:service,'content-type':'application/json'});
  const res=await fetch(service+'/api/'+path,{headers,method:data?'POST':'GET',body:data&&JSON.stringify(data)});
  return {status:res.status,body:await res.json()};
}
const thread=(v,action)=>'conversation/'+v.id+(action?'/'+action:'');
async function fixture(app,parent,text) {
  const created=await api('visitor',null,{app,parent});
  assert.equal(created.status,201);
  const v=created.body;
  assert.equal((await post(v,v.token,text)).status,201);
  return v;
}
const post=(v,token,text)=>api(thread(v,'message'),token,{text,requestId:crypto.randomUUID()});
async function signInToken(name) {
  const r=await api('login',null,{passcode:codes[name]});
  assert.equal(r.status,200);
  return r.body.token;
}

test('C1: scope matrix, legal controls, read and write denials, scoped polling and no side effects',async()=>{
  const h=await fixture('local_html',html,'Fixture A');
  const h2=await fixture('local_html',html,'Fixture B');
  const r=await fixture('local_react',react,'Fixture C');
  const b=await fixture('local_harbor',html,'Fixture D');
  const full=await signInToken('Synthetic sign-in');
  const shop=await signInToken('cedar-shop-only');
  const harbor=await signInToken('harbor-support');
  const observer=await signInToken('cedar-observer');
  const ids=async token=>(await api('inbox',token)).body.conversations.map(c=>c.id);
  assert.deepEqual(await ids(full),[h.id,h2.id,r.id]);
  assert.deepEqual(await ids(shop),[h.id,h2.id]);
  assert.deepEqual(await ids(harbor),[b.id]);
  assert.deepEqual(await ids(observer),[]);
  for(const [name,token,v,allowed] of [
    ['cross-company agent',full,b,[[h,full],[b,harbor]]],
    ['same-company cross-app agent',shop,r,[[h2,shop],[r,full]]],
    ['other visitor',h2.token,h,[[h2,h2.token],[h,h.token]]],
    ['agent with no app grant',observer,h,[[h,full]]]
  ]) {
    for(const [own,member] of allowed) {
      if(![h.token,h2.token].includes(member)) assert.equal((await api(thread(own,'take'),member,{})).status,200,name);
      assert.equal((await api(thread(own),member)).status,200,name);
      assert.equal((await post(own,member,'Allowed control: '+name)).status,201,name);
    }
    const snapshot=await api(thread(v),v.token);
    assert([401,403].includes((await api(thread(v),token)).status),name);
    assert([401,403].includes((await post(v,token,'No write: '+name)).status),name);
    assert.deepEqual(await api(thread(v),v.token),snapshot,name+' changed the transcript');
  }
  // Poll again after authorized activity; unassigned scopes still never receive a row.
  assert(!(await ids(full)).includes(b.id));
  assert(!(await ids(shop)).includes(r.id));
  assert.deepEqual(await ids(observer),[]);
});

async function page(t,url) {
  const ctx=await browser.newContext({viewport:{width:1280,height:800}});
  t.after(()=>ctx.close());
  const p=await ctx.newPage();
  p.setDefaultTimeout(8500);
  await p.goto(url);
  return p;
}
const frame=p=>p.frameLocator('mpango-chat-host iframe');
const messages=p=>frame(p).getByRole('log');
const draft=p=>frame(p).getByRole('textbox',{name:'Message'});
const launch=p=>frame(p).getByRole('button',{name:'Chat with us'});
const send=p=>frame(p).getByRole('button',{name:'Send',exact:true});
async function login(a,name) {
  await a.getByLabel('Demo sign-in code').fill(codes[name]);
  await a.getByRole('button',{name:'Sign in'}).click();
  await a.locator('#identity').waitFor();
}
async function enter(p,text) {
  await p.bringToFront();
  await draft(p).fill(text);
  await send(p).click();
  await messages(p).getByText(text,{exact:true}).waitFor();
}
async function answer(a,text) {
  await a.bringToFront();
  await a.getByRole('textbox',{name:'Reply'}).fill(text);
  await a.getByRole('button',{name:'Send reply'}).click();
  await a.locator('#messages').getByText('You: '+text,{exact:false}).waitFor();
}
const entry=(a,app)=>a.getByRole('button',{name:new RegExp('^'+app+' · ')});
async function selectLatest(a,app) {
  await a.bringToFront();
  const button=entry(a,app).last();
  const id=(await button.textContent()).split(' · ')[1];
  await button.click();
  await a.getByRole('button',{name:'Accept conversation'}).click();
  await a.getByRole('textbox',{name:'Reply'}).waitFor();
  return id;
}

test('C2/C4: reload and real service restart restore order; sign-out and company switch clear identity state',async t=>{
  const v=await page(t,react+'/human');
  const a=await page(t,service+'/inbox');
  await login(a,'Synthetic sign-in');
  await launch(v).click();
  await enter(v,'Before restart: visitor');
  await until(async()=>await entry(a,'local_react').count()>=2,'React conversation did not arrive');
  await selectLatest(a,'local_react');
  await answer(a,'Before restart: agent');
  await v.bringToFront();
  await messages(v).getByText('Before restart: agent',{exact:true}).waitFor();
  await v.reload();
  await launch(v).click();
  await messages(v).getByText('Before restart: agent',{exact:true}).waitFor();
  await a.reload();
  await a.getByText('Visitor: Before restart: visitor',{exact:true}).waitFor();

  await stop(backend);
  await v.bringToFront();
  const after='After restart: kept draft';
  await draft(v).fill(after);
  await send(v).click();
  await until(async()=>await draft(v).inputValue()===after && /unconfirmed|unavailable/.test(await frame(v).getByRole('status').textContent()),'Offline draft or status wrong');
  assert.equal(await messages(v).getByText(after,{exact:true}).count(),0);
  await start();
  await v.reload();
  await launch(v).click();
  await messages(v).getByText('Before restart: agent',{exact:true}).waitFor();
  assert.equal(await draft(v).inputValue(),after);
  await send(v).click();
  await a.bringToFront();
  await a.getByText('Visitor: '+after,{exact:true}).waitFor();
  await answer(a,'After restart: agent');
  await v.bringToFront();
  await messages(v).getByText('After restart: agent',{exact:true}).waitFor();
  assert.deepEqual(await messages(v).locator('li p').allTextContents(),[
    'Before restart: visitor','Before restart: agent',after,'After restart: agent'
  ]);
  await draft(v).fill('Old visitor draft');
  await frame(v).getByRole('button',{name:'End visitor session'}).click();
  await frame(v).getByText('Visitor session ended.',{exact:true}).waitFor();
  assert.equal(await draft(v).inputValue(),'');
  assert.equal(await messages(v).locator('li').count(),0);
  await a.bringToFront();
  await a.getByRole('textbox',{name:'Reply'}).fill('Old agent draft');
  await a.getByRole('button',{name:'Sign out'}).click();
  await a.getByRole('button',{name:'Sign in'}).waitFor();
  await login(a,'harbor-support');
  await entry(a,'local_harbor').first().waitFor();
  assert.equal(await entry(a,'local_react').count(),0);
  assert.equal(await entry(a,'local_html').count(),0);
  assert.equal(await a.locator('#draft').inputValue(),'');
  assert.equal(await a.locator('#messages li').count(),0);
  assert.match(await a.locator('#identity').textContent(),/^Harbor/);
});

test('C3: lose the POST acknowledgment after storage, retry the same message three times, one record and one unread',async t=>{
  const v=await page(t,html);
  const a=await page(t,service+'/inbox');
  const text='Please reserve one fictional pear';
  const attempts=[];
  await v.route(url=>url.origin===service&&url.pathname.endsWith('/message'),async route=>{
    const response=await route.fetch();
    const payload=await response.json();
    attempts.push({status:response.status(),request:route.request().postDataJSON().requestId,message:payload.message?.id});
    if(attempts.length<=3) await route.abort('connectionreset');
    else await route.fulfill({response});
  });
  await launch(v).click();
  await draft(v).fill(text);
  for(let i=1;i<=4;i++) {
    await send(v).click();
    await until(async()=>attempts.length===i&&!await send(v).isDisabled(),'Send/retry did not finish');
    if(i<4) {
      assert.equal(await draft(v).inputValue(),text);
      assert.match(await frame(v).getByRole('status').textContent(),/unconfirmed/);
      assert.equal(await messages(v).getByText('YOU · DISPLAYED TO AGENT',{exact:true}).count(),0);
    }
  }
  assert.deepEqual(attempts.map(a=>a.status),[201,200,200,200]);
  assert.equal(new Set(attempts.map(a=>a.request)).size,1);
  assert.equal(new Set(attempts.map(a=>a.message)).size,1);
  await login(a,'Synthetic sign-in');
  await until(async()=>/Unread 1$/.test((await entry(a,'local_html').last().textContent())??''),'Inbox did not show exactly one unread');
  await selectLatest(a,'local_html');
  await a.getByText('Visitor: '+text,{exact:true}).waitFor();
  assert.deepEqual(await a.locator('#messages li').allTextContents(),['Visitor: '+text]);
  await until(async()=>/Unread 0$/.test(await entry(a,'local_html').last().textContent()),'Unread did not clear once displayed');
  assert.equal(await messages(v).getByText(text,{exact:true}).count(),1);
});
