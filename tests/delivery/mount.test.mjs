import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {root,service,start,stop,launch,page,ask,signIn,reply,answer,wait} from './local-browser.mjs';

test('configured wholesale hosts route two companies, pause/recover, and keep both fallback sites',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'mount-fixture-'));
  const state=join(folder,'state.json'),setting=join(folder,'apps.json');
  const catalog=fileURLToPath(new URL('examples/mount/knowledge.json',root));
  const fixture=JSON.parse(await readFile(new URL('examples/mount/apps.json',root),'utf8'));
  const save=()=>writeFile(setting,JSON.stringify(fixture),{mode:0o600});
  await save();
  const env={CHAT_APPS_FILE:setting,CHAT_KNOWLEDGE_FILE:catalog,CHAT_STATE_FILE:state,CHAT_ASSISTANT:'1'};
  const site=await start(t,root,'examples/mount/serve.mjs',[],'http://127.0.0.1:4191',{CHAT_APPS_FILE:setting});
  let inbox;
  const boot=async()=>{inbox=await start(t,root,'server/inbox/serve.mjs',[],service+'/inbox',env);};
  const browser=await launch();
  const cfg=[
    ['bracken_counter','bracken-counter','Bracken Wholesale Counter',4191,'Chat with us'],
    ['bracken_trade','bracken-trade','Bracken Trade Desk',4192,'Zungumza nasi'],
    ['tilia_catalog','tilia-ops','Tilia Supply Desk',4193,'Chat with us']
  ];
  const question='When are you open?';
  const visits=[];
  const snapshot=async()=>JSON.parse(await readFile(state,'utf8'));
  try{
    await boot();
    for(const [app,seat,title,port,launchText] of cfg){
      const p=await page(browser,'http://127.0.0.1:'+port);
      await p.bringToFront();
      const f=p.frameLocator('mpango-chat-host iframe');
      await f.getByRole('button',{name:launchText,exact:true}).click();
      await f.getByRole('heading',{name:title,exact:true}).waitFor();
      assert.equal(await f.locator('#language').inputValue(),port===4192?'sw':'en');
      const sw=port===4192;
      await ask(p,f,sw?'Mnafungua lini?':question);
      if(port===4193)await answer(f,'The fictional Tilia desk opens at eleven.','Source: Tilia demo operating hours (v1)');
      else {
        const agent=await signIn(browser,(await snapshot()).accounts.find(a=>a.id===seat).code);
        const text=sw?'Tunaweza kukusaidia.':'Our counter agent is here.';
        await reply(agent,app,sw?'Mnafungua lini?':question,text);
        await p.bringToFront();
        await f.getByText(text,{exact:true}).waitFor();
        assert.equal(await f.locator('[data-speaker=assistant]').count(),0);
        visits.push({p,f,agent,app,port,sw});
        await f.getByRole('button',{name:sw?'Funga mazungumzo':'Close chat',exact:true}).click();
        await f.getByRole('button',{name:launchText,exact:true}).click();
        await f.getByText(text,{exact:true}).waitFor();
      }
    }
    for(const v of visits){
      await v.agent.bringToFront();
      await v.agent.getByRole('button',{name:new RegExp('^'+v.app+' · ')}).first().waitFor();
      for(const [other] of cfg.filter(c=>c[0]!==v.app))
        assert.equal(await v.agent.getByRole('button',{name:new RegExp('^'+other+' · ')}).count(),0);
    }
    const v=visits[0], baseline=Object.values((await snapshot()).conversations).find(c=>c.app===v.app);
    await stop(inbox.p);fixture.apps[0].enabled=false;await save();await boot();
    await v.p.bringToFront();
    await v.f.getByText('Chat is unavailable for this application.',{exact:true}).waitFor();
    assert.equal(await v.f.locator('#compose').isVisible(),false);
    const fresh=await page(browser,'http://127.0.0.1:4191');
    const ff=fresh.frameLocator('mpango-chat-host iframe');
    await ff.getByRole('button',{name:'Chat with us',exact:true}).click();
    await ff.getByText('Chat is unavailable for this application.',{exact:true}).waitFor();
    assert.equal(await ff.locator('#compose').isVisible(),false);
    assert.equal(await ff.getByRole('button',{name:'Ask a human agent'}).isVisible(),false);
    assert.deepEqual(Object.values((await snapshot()).conversations).filter(c=>c.app===v.app).map(c=>c.id),[baseline.id]);
    await stop(inbox.p);fixture.apps[0].enabled=true;await save();await boot();
    await v.p.bringToFront();
    await v.f.locator('#compose').waitFor();
    await ask(v.p,v.f,'The application is restored.');
    await wait(async()=>Boolean((await snapshot()).conversations[baseline.id].messages.find(m=>m.text==='The application is restored.')),'Restored app did not store message');

    for(const {port} of visits){
      const p=await browser.newPage(), requests=[];
      p.on('request',r=>{if(r.url().startsWith(service)||r.url().includes('/react-hook.mjs'))requests.push(r.url());});
      await p.goto('http://127.0.0.1:'+port+'/without-chat');
      await p.getByRole('link',{name:'Orders'}).focus();
      await p.keyboard.press('Enter');await p.getByRole('heading',{name:'orders',exact:true}).waitFor();
      const input=p.getByLabel('Shop name');
      await input.fill('Fictional shop');
      await input.focus();
      await p.keyboard.press('Tab');
      assert.equal(await p.locator(':focus').textContent(),'Save');
      await p.keyboard.press('Enter');await p.locator('output').getByText('1',{exact:true}).waitFor();
      await p.getByRole('link',{name:'Existing contact'}).click();
      await p.getByRole('heading',{name:'Existing wholesale contact'}).waitFor();
      assert.deepEqual(requests,[]);
    }
  }finally{
    await browser.close();await Promise.all([site.p,inbox?.p].filter(Boolean).map(stop));
    await rm(folder,{recursive:true,force:true});
  }
});
