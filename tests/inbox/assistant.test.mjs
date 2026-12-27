import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decideReply } from '../../server/inbox/assistant.mjs';

const entry={id:'hours',answer:'The fictional store opens at 9.',source:'Hours policy',version:2};
test('selector accepts only a unique verified ID, never free-form output',async()=>{
  assert.deepEqual(await decideReply([entry]),{kind:'answer',text:entry.answer,source:entry.source,version:2,entryId:'hours'});
  for(const infer of [()=>null,()=>({answer:'Invented hours'}),()=> 'unknown-id',()=>{throw Error('Unavailable');}])
    assert.deepEqual(await decideReply([entry],{infer}),{kind:'fallback'});
  assert.deepEqual(await decideReply([]),{kind:'fallback'});
  assert.deepEqual(await decideReply([entry,{...entry,id:'other'}]),{kind:'fallback'});
});

test('timeout falls back and cancels the provider without blocking on it',async()=>{
  let signal;
  const result=await decideReply([entry],{infer:ctx=>{signal=ctx.signal;return new Promise(()=>{});},timeoutMs:25});
  assert.deepEqual(result,{kind:'fallback'});
  assert(signal.aborted);
});

test('live local service degrades promptly for timed out, empty, unavailable or ungrounded providers',async()=>{
  const { spawn }=await import('node:child_process');
  const { once }=await import('node:events');
  const { randomUUID }=await import('node:crypto');
  const { setTimeout:delay }=await import('node:timers/promises');
  const origin='http://127.0.0.1:4184';
  const server=spawn(process.execPath,['--input-type=module','-e',`
    import {startInbox} from './server/inbox/serve.mjs';
    const modes=[()=>new Promise(()=>{}),()=>null,()=>{throw Error('Offline test provider');},()=>({answer:'Unverified claim'})];
    startInbox({infer:()=>modes.shift()()});
  `],{
    cwd:new URL('../../',import.meta.url),
    env:{...process.env,CHAT_ASSISTANT:'1',CHAT_STATE_FILE:'',CHAT_KNOWLEDGE_FILE:'examples/knowledge/sample.json'},
    stdio:['ignore','pipe','inherit']
  });
  async function post(path,body,token){
    const r=await fetch(origin+'/api/'+path,{method:'POST',signal:AbortSignal.timeout(2000),
      headers:{origin,'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
    assert.equal(r.status,201);
    return r.json();
  }
  try{
    let log='';
    server.stdout.setEncoding('utf8').on('data',c=>{log+=c;});
    for(let i=0;i<80&&!log.includes('Synthetic sign-in code:');i++)await delay(50);
    assert.match(log,/Synthetic sign-in code:/);
    for(let i=0;i<4;i++){
      const {id,token}=await post('visitor',{app:'local_html',parent:'http://127.0.0.1:4183'});
      const path='conversation/'+id, question='What are your hours?';
      await post(path+'/message',{text:question,requestId:randomUUID(),language:'en'},token);
      const r=await fetch(origin+'/api/'+path,{headers:{authorization:'Bearer '+token}});
      assert.equal(r.status,200);
      const {messages}=await r.json();
      assert.deepEqual(messages.map(m=>m.role),['visitor','assistant']);
      assert.equal(messages[0].text,question);
      assert.equal(messages[1].kind,'fallback');
      assert.equal(messages[1].source,undefined);
      assert.match(messages[1].text,/human agent/);
    }
  } finally {
    if(server.exitCode===null&&server.signalCode===null){const done=once(server,'exit');server.kill();await done;}
  }
});
