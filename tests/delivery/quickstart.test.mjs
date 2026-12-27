import assert from 'node:assert/strict';
import { mkdtemp, readFile, copyFile, writeFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { root, service, blank, start, stop, launch, page, open, ask, transcript, signIn, reply, answer } from './local-browser.mjs';

test('V2 guide: timed blank HTML, sourced answer, waiting and real agent reply',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'mpango-guide-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const catalog=join(dir,'knowledge.json'),state=join(dir,'state.json'),html=join(dir,'index.html');
  await copyFile(new URL('examples/handoff/quickstart-knowledge.json',root),catalog);
  const inbox=await start(t,root,'server/inbox/serve.mjs',[],service+'/inbox',{
    CHAT_ASSISTANT:'1',CHAT_ASSISTANT_APPS:'local_handoff,local_react',CHAT_KNOWLEDGE_FILE:catalog,CHAT_STATE_FILE:state
  });
  const from=performance.now();
  const guide=await readFile(new URL('examples/handoff/V2-QUICKSTART.md',root),'utf8');
  const snippet=guide.match(/^[ \t]*(<script async[^\n]+<\/script>)$/m)?.[1];
  assert(snippet,'The one-page guide must contain the embed snippet');
  await writeFile(html,'<!doctype html><title>Blank local shop</title>\n'+snippet+'\n');
  const host=await start(t,root,'examples/handoff/host.mjs',[html],blank);
  const browser=await launch();
  try {
    const visitor=await page(browser,blank),f=await open(visitor);
    const question='When are you open?',approved='Our fictional Cedar desk is open from 9 am to 5 pm.';
    await ask(visitor,f,question);
    await answer(f,approved,'Source: Cedar reception hours (v1)');
    await f.getByRole('button',{name:'Ask a human agent',exact:true}).click();
    await f.getByText('Waiting for a human agent.',{exact:true}).waitFor();
    const agent=await signIn(browser,inbox.code());
    const manual='A person here can help with this visit.';
    await reply(agent,'local_handoff',question,manual);
    await visitor.bringToFront();
    const row=f.locator('#transcript li').filter({has:f.getByText(manual,{exact:true})});
    await row.waitFor();
    assert.equal(await row.locator('.label').textContent(),'HUMAN SUPPORT');
    assert.deepEqual(await transcript(f),[question,approved,manual]);
    const s=(performance.now()-from)/1000;
    console.log('Guide only, scripted browser, no interactive help; inbox ready → blank file, host, sourced answer, transfer and visible human reply: '+s.toFixed(2)+' s');
    assert(s<600);
    await visitor.close();
    const c=JSON.parse(await readFile(catalog,'utf8'));
    const sw=c.entries.find(e=>e.id==='local_handoff-hours-sw');
    sw.answer='Dawati la mfano sasa linafunguliwa saa nne asubuhi.';
    sw.source='Ratiba mpya ya Cedar';
    sw.version=2;
    await writeFile(catalog+'.next',JSON.stringify(c),{mode:0o600});
    await rename(catalog+'.next',catalog);
    const second=await page(browser,blank),next=await open(second);
    await next.locator('#language').selectOption('sw');
    await ask(second,next,'Mnafungua lini?');
    await answer(next,sw.answer,'Chanzo: Ratiba mpya ya Cedar (v2)','MSAIDIZI OTOMATIKI');
  } finally {
    await browser.close();
    await stop(host.p);
    await stop(inbox.p);
    await rm(dir,{recursive:true,force:true});
  }
});
