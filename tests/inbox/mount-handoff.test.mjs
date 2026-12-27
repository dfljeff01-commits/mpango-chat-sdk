import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const origin='http://127.0.0.1:4184';
for(const mode of ['waiting','received'])test('post-handoff question is confirmed before releasing first selection: '+mode,async t=>{
  const folder=await mkdtemp(join(tmpdir(),'mount-handoff-')), state=join(folder,'state.json');
  const p=spawn(process.execPath,['--input-type=module','-e',`
    import {createInterface} from 'node:readline';
    import {startInbox} from './server/inbox/serve.mjs';
    let release;
    createInterface({input:process.stdin}).on('line',()=>release?.());
    startInbox({assistantTimeoutMs:15000,infer:({candidates})=>new Promise(resolve=>{
      release=()=>resolve(candidates[0].id);console.log('GATE CLOSED');
    })});
  `],{cwd:new URL('../../',import.meta.url),env:{...process.env,CHAT_ASSISTANT:'1',CHAT_ASSISTANT_APPS:'local_html',CHAT_STATE_FILE:state,CHAT_KNOWLEDGE_FILE:'examples/knowledge/sample.json'},stdio:['pipe','pipe','inherit']});
  let log='';p.stdout.setEncoding('utf8').on('data',s=>log+=s);
  t.after(async()=>{if(p.exitCode===null&&p.signalCode===null){const ended=once(p,'exit');p.kill();await ended;}await rm(folder,{recursive:true,force:true});});
  const wait=async fn=>{for(let i=0;i<150;i++){if(fn())return;await delay(20);}assert.fail('Missing fixture signal');};
  const call=async(path,token,body,ms=2500)=>{
    const r=await fetch(origin+'/api/'+path,{signal:AbortSignal.timeout(ms),method:body?'POST':'GET',
      headers:{...(body?{'content-type':'application/json',origin}:{}),...(token?{authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body)});
    return {status:r.status,...await r.json()};
  };
  const question=text=>({text,requestId:crypto.randomUUID(),ackAfterSave:true});
  await wait(()=>log.includes('cedar-handoff code:'));
  const a=await call('login',null,{passcode:log.match(/Synthetic sign-in code: ([a-f0-9-]+)/)[1]});
  const g=await call('visitor',null,{app:'local_html',parent:'http://127.0.0.1:4183'}), path='conversation/'+g.id;
  const first=question('When are you open?'), second=question('Also, please check a fictional order.');
  assert.equal((await call(path+'/message',g.token,first)).status,201);
  await wait(()=>log.includes('GATE CLOSED'));
  assert.equal((await call(path+'/human',g.token,{})).reception,'waiting');
  if(mode==='received')assert.equal((await call(path+'/take',a.token,{})).status,200);
  assert.equal((await call(path+'/message',g.token,second)).status,201);
  assert.equal((await call(path+'/message',g.token,second)).status,200);
  if(mode==='waiting')assert.equal((await call(path+'/take',a.token,{})).status,200);
  const expected=[first.text,second.text];
  assert.deepEqual((await call(path,a.token)).messages.map(x=>x.text),expected);
  assert.deepEqual(JSON.parse(await readFile(state,'utf8')).conversations[g.id].messages.map(x=>x.text),expected);
  p.stdin.write('release\n');
  // A final duplicate and subsequent human reply do not create an automatic row.
  assert.equal((await call(path+'/message',g.token,first)).status,200);
  assert.equal((await call(path+'/message',a.token,question('I can help.'))).status,201);
  await delay(80);
  assert.deepEqual((await call(path,g.token)).messages.map(x=>x.text),[...expected,'I can help.']);
});
