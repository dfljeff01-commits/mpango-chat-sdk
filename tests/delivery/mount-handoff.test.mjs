import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {test} from 'node:test';
import {root,service,start,stop,launch,page,open,ask,signIn,transcript,wait} from './local-browser.mjs';

test('real visitor proves waiting and assigned follow-ups clear while selector is held',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'mount-followup-ui-'));
  const path=join(dir,'state.json');
  const host=await start(t,root,'examples/inbox/serve.mjs',[],'http://127.0.0.1:4183');
  let log='';
  const p=spawn(process.execPath,['--input-type=module','-e',`
    import {createInterface} from 'node:readline';
    import {startInbox} from './server/inbox/serve.mjs';
    let release;
    createInterface({input:process.stdin}).on('line',()=>{release?.();console.log('RELEASED');});
    startInbox({assistantTimeoutMs:30000,infer:({candidates})=>new Promise(resolve=>{
      release=()=>resolve(candidates[0].id);console.log('HELD');
    })});
  `],{cwd:root,env:{...process.env,CHAT_ASSISTANT:'1',CHAT_ASSISTANT_APPS:'local_html',CHAT_STATE_FILE:path,
    CHAT_KNOWLEDGE_FILE:'examples/knowledge/sample.json'},stdio:['pipe','pipe','inherit']});
  p.stdout.setEncoding('utf8').on('data',x=>log+=x);
  const browser=await launch();
  try{
    await wait(()=>log.includes('cedar-handoff code:'),'Inbox was not ready');
    const code=log.match(/Synthetic sign-in code: ([a-f0-9-]+)/)[1];
    const agent=await signIn(browser,code);
    const disk=async()=>JSON.parse(await readFile(path,'utf8')).conversations;
    for(const [i,mode] of ['waiting','received'].entries()){
      const visitor=await page(browser,'http://127.0.0.1:4183'),f=await open(visitor);
      const first='When are you open?', second='Another fictional question while '+mode+'.';
      const existing=new Set(Object.keys(await disk()));
      await ask(visitor,f,first);
      await wait(()=>log.split('HELD').length===i+2,'First selection did not reach gate');
      const id=Object.keys(await disk()).find(c=>!existing.has(c));
      const row=agent.locator('#c-'+id+' button');
      const accept=async()=>{await agent.bringToFront();await row.click();await agent.getByRole('button',{name:'Accept conversation'}).click();await agent.getByText('Visitor: '+first,{exact:true}).waitFor();};
      await f.getByRole('button',{name:'Ask a human agent'}).click();
      await f.getByText('Waiting for a human agent.',{exact:true}).waitFor();
      if(mode==='received'){
        await accept();
        await visitor.bringToFront();
        await f.getByText('A human agent has accepted this conversation.',{exact:true}).waitFor();
      }
      const receipt=visitor.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/message'),{timeout:2500});
      await ask(visitor,f,second);
      assert.equal((await receipt).status(),201);
      await wait(async()=>await f.locator('#message').inputValue()==='','Confirmed draft did not clear');
      assert.equal(await f.getByText(/Message unconfirmed/).count(),0);
      const expected=[first,second];
      assert.deepEqual((await disk())[id].messages.map(x=>x.text),expected);
      if(mode==='waiting')await accept();
      await agent.getByText('Visitor: '+second,{exact:true}).waitFor();
      assert.equal(log.split('RELEASED').length,i+1);
      p.stdin.write('release\n');
      await wait(()=>log.split('RELEASED').length===i+2,'Missing release');
      await agent.locator('#draft').fill('An agent has the full conversation.');
      await agent.getByRole('button',{name:'Send reply',exact:true}).click();
      await visitor.bringToFront();
      await f.getByText('An agent has the full conversation.',{exact:true}).waitFor();
      assert.deepEqual(await transcript(f),[...expected,'An agent has the full conversation.']);
      assert.deepEqual((await disk())[id].messages.map(x=>x.role),['visitor','visitor','agent']);
      await visitor.close();
    }
  }finally{
    await browser.close();await Promise.all([host.p,p].map(stop));await rm(dir,{recursive:true,force:true});
  }
});
