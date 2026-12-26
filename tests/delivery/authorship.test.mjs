import assert from 'node:assert/strict';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { root, service, blank, start, stop, launch, page, open, ask, signIn, reply, wait } from './local-browser.mjs';

test('transferred replies preserve authorship for both languages and keep visitor identity neutral',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'chat-authorship-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const state=join(dir,'state.json'),html=join(dir,'index.html');
  await writeFile(html,'<script async src="http://127.0.0.1:4184/v1/widget.js" data-app-id="local_handoff"></script>');
  let inbox;
  const boot=()=>start(t,root,'server/inbox/serve.mjs',[],service+'/inbox',{CHAT_STATE_FILE:state});
  const host=await start(t,root,'examples/handoff/host.mjs',[html],blank);
  const browser=await launch();
  try {
    inbox=await boot();
    const visitor=await page(browser,blank),f=await open(visitor);
    let visitorView;
    visitor.on('response',async r=>{
      if(r.request().method()==='GET'&&/^\/api\/conversation\/[^/]+$/.test(new URL(r.url()).pathname)&&r.ok()){
        try{visitorView=(await r.json()).messages;}catch{}
      }
    });
    const q='Can someone check this fictional order?';
    await ask(visitor,f,q);
    const a=await signIn(browser,inbox.code());
    await reply(a,'local_handoff',q,'Historical reply from old format.');
    await visitor.bringToFront();
    await f.getByText('Historical reply from old format.',{exact:true}).waitFor();

    // Rehearse a prior snapshot with no attribution for its historical row.
    await stop(inbox.p);
    const snapshot=JSON.parse(await readFile(state,'utf8'));
    const thread=Object.values(snapshot.conversations)[0];
    const historical=thread.messages.find(m=>m.role==='agent');
    delete historical.agentId;
    await writeFile(state+'.old',JSON.stringify(snapshot),{mode:0o600});
    await rename(state+'.old',state);
    inbox=await boot();
    await a.bringToFront();
    await a.locator('#draft').fill('First agent reply.');
    await a.getByRole('button',{name:'Send reply',exact:true}).click();
    await a.locator('#messages li').getByText(/^You: First agent reply\./).waitFor();
    await a.getByLabel('Transfer to',{exact:true}).selectOption('cedar-handoff');
    await a.getByRole('button',{name:'Transfer conversation',exact:true}).click();
    const b=await signIn(browser,snapshot.accounts.find(x=>x.id==='cedar-handoff').code);
    const row=b.locator('#c-'+thread.id+' button');
    await row.click();
    await b.locator('#draft').fill('Second agent reply.');
    await b.getByRole('button',{name:'Send reply',exact:true}).click();
    const messages=b.locator('#messages li');
    await messages.getByText(/^You: Second agent reply\./).waitFor();
    await b.reload();
    await row.click();
    for(const [lang,labels] of [['en',['Agent: ','Other agent: ','You: ']],['sw',['Mhudumu: ','Mhudumu mwingine: ','Wewe: ']]]){
      await b.locator('#language').selectOption(lang);
      for(const [n,line] of ['Historical reply from old format.','First agent reply.','Second agent reply.'].entries()){
        await messages.getByText(new RegExp('^'+labels[n]+line)).waitFor();
      }
    }
    await visitor.bringToFront();
    await f.getByText('Second agent reply.',{exact:true}).waitFor();
    assert.deepEqual(await f.locator('#transcript .label').filter({hasText:'HUMAN SUPPORT'}).allTextContents(),Array(3).fill('HUMAN SUPPORT'));
    await wait(()=>visitorView?.filter(m=>m.role==='agent').length===3,'Visitor transcript response missing');
    const agents=visitorView.filter(m=>m.role==='agent');
    assert.equal(agents.length,3);
    assert(agents.every(m=>!('agentId' in m)&&!('author' in m)));
  } finally {
    await browser.close();
    await Promise.all([inbox?.p,host.p].filter(Boolean).map(stop));
  }
});
