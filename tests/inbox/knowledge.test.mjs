import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { findKnowledge, parseKnowledge } from '../../server/inbox/knowledge.mjs';

const origin='http://127.0.0.1:4184';
const fixture=JSON.parse(await readFile(new URL('../../examples/knowledge/sample.json',import.meta.url),'utf8'));
const contexts=[
  {org:'Cedar',app:'local_html',port:4183},
  {org:'Cedar',app:'local_react',port:4175},
  {org:'Harbor',app:'local_harbor',port:4183}
];
const apps=new Map(contexts.map(c=>[c.app,c]));
const questions={en:'When are you open?',sw:'Mnafungua lini?'};
const answers={
  local_html:{en:'Our demo desk is open from 8 am to 4 pm.',sw:'Dawati letu la majaribio linafunguliwa kuanzia saa mbili asubuhi hadi saa kumi alasiri.'},
  local_react:{en:'Our demo desk is open from 10 am to 6 pm.',sw:'Dawati letu la majaribio linafunguliwa kuanzia saa nne asubuhi hadi saa kumi na mbili jioni.'},
  local_harbor:{en:'Our demo desk is open from noon to 8 pm.',sw:'Dawati letu la majaribio linafunguliwa kuanzia saa sita mchana hadi saa mbili usiku.'}
};

test('offline knowledge logic: 3 scopes by 2 languages, exact evidence and no fallbacks',()=>{
  const entries=parseKnowledge(JSON.stringify(fixture),apps);
  for(const c of contexts)for(const language of ['en','sw']){
    const r=findKnowledge(entries,c,{language,question:' '+questions[language].toUpperCase()+' '});
    assert.equal(r.status,'answer');
    assert.equal(r.entry.answer,answers[c.app][language]);
    assert.equal(r.entry.id,c.app+'-hours-'+language);
    assert.equal(r.entry.version,1);
    assert.equal(r.entry.language,language);
    assert(r.entry.source);
  }
  assert.deepEqual(findKnowledge(entries,contexts[1],{language:'en',question:'Can I return an item?'}),{status:'no_answer'});
  const invalid=structuredClone(fixture);invalid.entries[0].org='Harbor';
  assert.throws(()=>parseKnowledge(JSON.stringify(invalid),apps),/entry/);
});

async function post(path,data,token,expected=200){
  const r=await fetch(origin+'/api/'+path,{method:'POST',headers:{origin,'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});
  assert.equal(r.status,expected);
  return r.json();
}

test('running service: publish, revise, disable, restore and restart under confirmed conversation scope',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'chat-kb-'));
  const kb=join(dir,'knowledge.json'), state=join(dir,'state.json');
  let proc;
  async function stop(){
    if(proc&&proc.exitCode===null&&proc.signalCode===null){
      const done=once(proc,'exit');proc.kill();await done;
    }
  }
  async function start(file){
    let log='';
    proc=spawn(process.execPath,['server/inbox/serve.mjs'],{cwd:new URL('../../',import.meta.url),
      env:{...process.env,CHAT_KNOWLEDGE_FILE:file,CHAT_STATE_FILE:state},
      stdio:['ignore','pipe','inherit']});
    proc.stdout.setEncoding('utf8').on('data',c=>{log+=c;});
    for(let i=0;i<80;i++){
      const code=log.match(/Synthetic sign-in code: ([a-f0-9-]{36})/)?.[1];
      if(code)return code;
      if(proc.exitCode!==null)break;
      await delay(50);
    }
    assert.fail('local service did not start');
  }
  async function replace(doc){
    await writeFile(kb+'.new',typeof doc==='string'?doc:JSON.stringify(doc),{mode:0o600});
    await rename(kb+'.new',kb);
  }
  const chatPath=(session,action)=>'conversation/'+session.id+'/'+action;
  const query=(session,language='en',question=questions[language])=>post(chatPath(session,'knowledge'),{language,question},session.token);
  try {
    await replace(fixture);
    await start(kb);
    const sessions=[];
    for(const {app,port} of contexts)sessions.push(await post('visitor',{app,parent:'http://127.0.0.1:'+port},null,201));
    const [cedar,react,harbor]=sessions;
    for(let i=0;i<sessions.length;i++)for(const language of ['en','sw']){
      const r=await query(sessions[i],language);
      assert.equal(r.status,'answer');
      assert.deepEqual(r.entry,{
        id:contexts[i].app+'-hours-'+language,language,answer:answers[contexts[i].app][language],
        source:fixture.entries.find(x=>x.id===contexts[i].app+'-hours-'+language).source,version:1
      });
    }
    assert.deepEqual(await query(cedar,'sw','Hakuna swali hili'),{status:'no_answer'});
    const a=structuredClone(fixture);
    const english=a.entries.find(x=>x.id==='local_html-hours-en');
    const swIndex=a.entries.findIndex(x=>x.id==='local_html-hours-sw');
    a.entries.splice(swIndex,1);
    const added={...english,id:'local_html-holiday-en',question:'Open on the holiday?',answer:'The fictional shop is closed.',status:'draft'};
    a.entries.push(added);
    english.answer='The fictional counter opens at 9 am.';english.version=2;english.source='Cedar revised hours';
    await replace(a);
    assert.equal((await query(cedar)).entry.version,2);
    assert.equal((await query(cedar)).entry.source,'Cedar revised hours');
    assert.deepEqual(await query(cedar,'sw'),{status:'no_answer'});
    assert.deepEqual(await query(cedar,'en',added.question),{status:'no_answer'});
    added.status='published';await replace(a);
    assert.equal((await query(cedar,'en',added.question)).entry.answer,added.answer);
    const duplicate={...english,id:'local_html-hours-duplicate',answer:'Opposite fictional hours'};
    a.entries.push(duplicate);await replace(a);
    assert.deepEqual(await query(cedar),{status:'no_answer'});
    a.entries.pop();english.status='disabled';await replace(a);
    assert.deepEqual(await query(cedar),{status:'no_answer'});
    assert.equal((await query(react)).entry.answer,answers.local_react.en);
    assert.equal((await query(harbor,'sw')).entry.answer,answers.local_harbor.sw);
    await replace('{bad JSON');
    assert.deepEqual(await query(cedar),{status:'no_answer'});
    await replace(fixture);
    assert.equal((await query(cedar)).entry.version,1);
    await stop(); await start(kb);
    assert.equal((await query(cedar,'sw')).entry.answer,answers.local_html.sw);
    await stop(); const code=await start('');
    assert.deepEqual(await query(cedar),{status:'disabled'});
    const message=(text)=>({text,requestId:randomUUID()});
    await post(chatPath(cedar,'message'),message('A fictional customer question'),cedar.token,201);
    const agent=await post('login',{passcode:code});
    await post(chatPath(cedar,'take'),{},agent.token);
    const {message:reply}=await post(chatPath(cedar,'message'),message('A human reply'),agent.token,201);
    assert.equal(reply.role,'agent');
    const transcript=await fetch(origin+'/api/conversation/'+cedar.id,{headers:{authorization:'Bearer '+cedar.token}}).then(r=>r.json());
    assert.deepEqual(transcript.messages.map(x=>x.text),['A fictional customer question','A human reply']);
  } finally {await stop();await rm(dir,{recursive:true,force:true});}
});
