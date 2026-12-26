import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const origin='http://127.0.0.1:4184', question='When are you open?';
const root=new URL('../../',import.meta.url);
const request=(text=question)=>({text,requestId:crypto.randomUUID(),language:'en'});
async function wait(fn){
  for(let i=0;i<180;i++){if(await fn())return;await delay(30);}
  assert.fail('Timed out waiting for the local fixture');
}
async function lab(t){
  const dir=await mkdtemp(join(tmpdir(),'chat-repair-'));
  const state=join(dir,'state.json'),catalog=join(dir,'catalog.json');
  const fixture=JSON.parse(await readFile(new URL('examples/knowledge/sample.json',root),'utf8'));
  let p,log;
  async function publish(f=fixture){
    await writeFile(catalog+'.next',JSON.stringify(f),{mode:0o600});
    await rename(catalog+'.next',catalog);
  }
  async function stop(){if(p?.exitCode===null&&p?.signalCode===null){const done=once(p,'exit');p.kill();await done;}}
  async function boot(){
    log='';
    p=spawn(process.execPath,['--input-type=module','-e',`
      import { createInterface } from 'node:readline';
      import { startInbox } from './server/inbox/serve.mjs';
      let armed=false,release;
      createInterface({input:process.stdin}).on('line',line=>{
        if(line==='arm'){armed=true;console.log('Gate armed');}
        if(line==='release'){release?.();release=undefined;}
      });
      startInbox({assistantTimeoutMs:8000,infer:async({candidates})=>{
        if(armed){armed=false;await new Promise(resolve=>{release=resolve;console.log('Gate held');});}
        return candidates[0]?.id;
      }});
    `],{cwd:root,env:{...process.env,CHAT_ASSISTANT:'1',CHAT_ASSISTANT_APPS:'local_html,local_harbor',
      CHAT_KNOWLEDGE_FILE:catalog,CHAT_STATE_FILE:state},stdio:['pipe','pipe','inherit']});
    p.stdout.setEncoding('utf8').on('data',x=>{log+=x;});
    await wait(()=>log.includes('cedar-handoff code:'));
  }
  async function call(path,body,token){
    const r=await fetch(origin+'/api/'+path,{
      headers:{...(body===undefined?{}:{origin,'content-type':'application/json'}),...(token?{authorization:'Bearer '+token}:{})},
      ...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)
    });
    return {status:r.status,...await r.json()};
  }
  async function visitor(app='local_html'){
    const r=await call('visitor',{app,parent:'http://127.0.0.1:4183'});
    assert.equal(r.status,201);
    const path='conversation/'+r.id;
    return {...r,talk:(data)=>call(path+'/message',data,r.token),
      human:()=>call(path+'/human',{},r.token),read:()=>call(path,undefined,r.token),
      agent:(who,op='',body)=>call(path+(op?'/'+op:''),body,who)};
  }
  async function agent(label='Synthetic sign-in'){
    const passcode=log.match(new RegExp(label+' code: ([a-f0-9-]{36})'))?.[1];
    const r=await call('login',{passcode});
    assert.equal(r.status,200);
    return r.token;
  }
  async function hold(v,data=request()){
    const armed=log.split('Gate armed').length,held=log.split('Gate held').length;
    p.stdin.write('arm\n');
    await wait(()=>log.split('Gate armed').length>armed);
    const pending=v.talk(data).then(value=>({value}),error=>({error}));
    await wait(()=>log.split('Gate held').length>held);
    return async()=>{const r=await pending;if(r.error)throw r.error;return r.value;};
  }
  t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true});});
  await publish();await boot();
  return {visitor,agent,call,hold,release:()=>p.stdin.write('release\n'),publish,fixture,
    disk:async()=>JSON.parse(await readFile(state,'utf8')),restart:async()=>{await stop();await boot();}};
}

for(const outcome of ['reply','close'])test('first question is durable and visible before assistant release: '+outcome,async t=>{
  const h=await lab(t),v=await h.visitor(),a=await h.agent(),data=request();
  const settle=await h.hold(v,data);
  assert.deepEqual((await h.disk()).conversations[v.id].messages.map(m=>m.text),[question]);
  assert.equal((await h.call('inbox',undefined,a)).conversations.find(c=>c.id===v.id).unread,1);
  assert.equal((await v.human()).reception,'waiting');
  assert.equal((await v.agent(a,'take',{})).status,200);
  const before=await v.agent(a);
  assert.equal(before.messages[0].text,question);
  await v.agent(a,'seen',{ids:[before.messages[0].id]});
  assert.equal((await h.call('inbox',undefined,a)).conversations.find(c=>c.id===v.id).unread,0);
  const reply='A person has the full question.';
  if(outcome==='reply')assert.equal((await v.agent(a,'message',request(reply))).status,201);
  else assert.equal((await v.agent(a,'close',{})).status,200);
  h.release();
  assert.equal((await settle()).status,201);
  const expected=outcome==='reply'?[question,reply]:[question];
  assert.deepEqual((await v.read()).messages.map(m=>m.text),expected);
  assert.deepEqual((await v.agent(a)).messages.map(m=>m.text),expected);
  assert.deepEqual((await h.disk()).conversations[v.id].messages.map(m=>m.text),expected);
  for(let i=0;i<3;i++)assert.equal((await v.talk(data)).status,200);
});

for(const mode of ['withdraw','revise','conflict'])test('latest approved snapshot wins after provider release: '+mode,async t=>{
  const h=await lab(t),v=await h.visitor(),control=await h.visitor('local_harbor');
  const first=await v.talk(request());
  assert.equal(first.status,201);
  const historical=(await v.read()).messages[1];
  const pending=await h.hold(v), f=structuredClone(h.fixture);
  const e=f.entries.find(x=>x.id==='local_html-hours-en');
  if(mode==='withdraw')e.status='disabled';
  if(mode==='revise'){e.version++;e.source='New fictional hours';e.answer='The fictional counter opens at nine.';}
  if(mode==='conflict')f.entries.push({...e,id:'conflicting-hours',answer:'A conflicting answer.'});
  await h.publish(f);
  h.release();
  assert.equal((await pending()).status,201);
  const rows=(await v.read()).messages;
  assert.deepEqual(rows[1],historical);
  assert.equal(rows[3].kind,'fallback');
  assert.equal(rows[3].source,undefined);
  assert.equal(rows[3].version,undefined);
  await control.talk(request());
  assert.equal((await control.read()).messages[1].source,'Harbor counter hours');
  await v.talk(request());
  const newer=(await v.read()).messages.at(-1);
  assert.equal(newer.kind,mode==='revise'?'answer':'fallback');
  if(mode==='revise')assert.deepEqual([newer.text,newer.source,newer.version],[e.answer,e.source,e.version]);
});

test('pending question survives waiting restart, retries and active takeover without a second answer',async t=>{
  const h=await lab(t),v=await h.visitor(),first=request();
  const pending=await h.hold(v,first);
  const interrupted=pending().catch(()=>null);
  assert.equal((await v.human()).reception,'waiting');
  await h.restart();
  await interrupted;
  assert.equal((await v.read()).reception,'waiting');
  const a=await h.agent();
  assert.equal((await h.call('inbox',undefined,a)).conversations[0].unread,1);
  for(let i=0;i<3;i++)assert.equal((await v.talk(first)).status,200);
  const second=request('Second question while waiting.');
  assert.equal((await v.talk(second)).status,201);
  assert.equal((await v.agent(a,'take',{})).status,200);
  assert.equal((await v.agent(a,'message',request('Human reply after restart.'))).status,201);
  assert.deepEqual((await v.read()).messages.map(m=>m.text),[first.text,second.text,'Human reply after restart.']);
  const control=await h.visitor();
  const prompt=request(),next=request('What are your hours?');
  const held=await h.hold(control,prompt);
  const subsequent=control.talk(next);
  assert.deepEqual((await control.read()).messages.map(m=>m.text),[prompt.text]);
  h.release();
  assert.equal((await held()).status,201);
  assert.equal((await subsequent).status,201);
  const m=(await control.read()).messages;
  assert.deepEqual(m.map(row=>row.role),['visitor','assistant','visitor','assistant']);
  assert.equal(m[1].replyTo,m[0].id);
  assert.equal(m[3].replyTo,m[2].id);
});

test('direct agent takeover suppresses even the fallback after the selected source changes',async t=>{
  const h=await lab(t),v=await h.visitor(),a=await h.agent();
  const held=await h.hold(v);
  const f=structuredClone(h.fixture);
  f.entries.find(x=>x.id==='local_html-hours-en').status='disabled';
  await h.publish(f);
  assert.equal((await v.agent(a,'take',{})).status,200);
  assert.equal((await v.agent(a,'message',request('I can help directly.'))).status,201);
  h.release();
  assert.equal((await held()).status,201);
  assert.deepEqual((await v.read()).messages.map(m=>m.text),[question,'I can help directly.']);
});

test('widget acknowledgment and retries are immediate even while assistant selection is held',async t=>{
  const h=await lab(t),v=await h.visitor(),data={...request(),ackAfterSave:true};
  const result=await h.hold(v,data);
  // The gate is still closed; observing these responses cannot depend on it.
  assert.equal((await Promise.race([result(),delay(800).then(()=>null)]))?.status,201);
  for(let i=0;i<3;i++)assert.equal((await Promise.race([v.talk(data),delay(800).then(()=>null)]))?.status,200);
  assert.deepEqual((await v.read()).messages.map(m=>m.role),['visitor']);
  h.release();
  await wait(async()=> (await v.read()).messages.length===2);
  const m=(await v.read()).messages;
  assert.deepEqual(m.map(x=>x.role),['visitor','assistant']);
  assert.equal(m[1].replyTo,m[0].id);
});
