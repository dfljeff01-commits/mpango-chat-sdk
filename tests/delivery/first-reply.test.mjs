import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {ask,launch,open,page,reply,root,service,signIn,start} from './local-browser.mjs';

const host='http://127.0.0.1:4198';
test('first-reply instructions lead to a real reply visible to the correct visitor only',{timeout:60000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'first-reply-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file=join(dir,'shop.html'),state=join(dir,'state.json');
  const blank=await readFile(new URL('examples/handover/blank.html',root),'utf8');
  await writeFile(file,blank);
  await start(t,root,'examples/handover/host.mjs',[file],host);
  await start(t,root,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_SETUP:'1',CHAT_STATE_FILE:state});
  const browser=await launch();
  t.after(()=>browser.close());
  const disk=async()=>JSON.parse(await readFile(state,'utf8'));
  const merchant=await page(browser,service+'/setup');
  await merchant.getByLabel('Administrator code').fill((await disk()).setupAdmins.alder);
  await merchant.getByRole('button',{name:'Sign in to setup',exact:true}).click();
  await merchant.getByRole('heading',{name:'Shop: alder'}).waitFor();
  let snippets='';
  for(const slug of ['rehearsal-reply','different-app']){
    await merchant.getByLabel('Application name').fill(slug);
    await merchant.getByLabel('App ID').fill(slug);
    await merchant.getByLabel('Site origin').fill(host);
    await merchant.getByRole('button',{name:'Create preview',exact:true}).click();
    const app=merchant.locator('article').filter({has:merchant.getByRole('heading',{name:slug,exact:true})});
    if(slug==='rehearsal-reply')snippets=await app.getByLabel('HTML snippet').inputValue();
    await app.getByRole('button',{name:'Enable application',exact:true}).click();
    await app.getByRole('button',{name:'Disable application',exact:true}).waitFor();
  }
  await writeFile(file,blank.replace('<!-- Insert the generated support script here. -->',snippets));
  const visitor=await page(browser,host);
  const stateBefore=await readFile(state,'utf8');
  const [check]=await Promise.all([visitor.waitForEvent('popup'),visitor.getByRole('link',{name:/First human reply rehearsal/}).click()]);
  await check.getByRole('heading',{name:'First human reply rehearsal'}).waitFor();
  for(const label of ['Visitor sent.','Agent replied.','Visitor saw the human reply.','Zoezi la jibu la kwanza la mhudumu']){
    await check.getByText(label,{exact:true}).waitFor();
  }
  assert.equal(await check.getByRole('button').count(),0);
  assert.equal(await readFile(state,'utf8'),stateBefore);
  const account=(await disk()).accounts.find(x=>x.id==='alder-care');
  const inbox=await signIn(browser,account.code);
  await check.close();
  const thread=await open(visitor);
  const question='Practice P14: is the sample basket available?';
  const answer='Practice P14: yes, the sample basket is available.';
  await ask(visitor,thread,question);
  assert.equal(await thread.getByText('HUMAN SUPPORT',{exact:true}).count(),0);
  const otherVisitor=await page(browser,host);
  const otherThread=await open(otherVisitor);
  await visitor.context().setOffline(true);
  await reply(inbox,'alder_rehearsal-reply',question,answer);
  assert.equal(await thread.getByText(answer,{exact:true}).count(),0);
  assert.equal(await otherThread.getByText(answer,{exact:true}).count(),0);
  await visitor.context().setOffline(false);
  await visitor.bringToFront();
  const row=thread.locator('#transcript li').filter({hasText:answer});
  await row.getByText('HUMAN SUPPORT',{exact:true}).waitFor();
  assert.equal(await row.count(),1);
  assert.equal(await otherThread.getByText(answer,{exact:true}).count(),0);
});
