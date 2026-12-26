import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { root, service, react, blank, start, stop, launch, page, open, ask, transcript, signIn, reply, answer } from './local-browser.mjs';

test('React prior → V2 on → V2 manual → prior backup; host works with chat removed',async t=>{
  assert(process.env.MPANGO_PRIOR_PACKAGE,'Pass the previous read-only package root as MPANGO_PRIOR_PACKAGE');
  const old=resolve(process.env.MPANGO_PRIOR_PACKAGE);
  const dir=await mkdtemp(join(tmpdir(),'mpango-react-release-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const active=join(dir,'current.json'),backup=join(dir,'prior-backup.json'),restored=join(dir,'restored-copy.json');
  const catalog=join(dir,'knowledge.json');
  await copyFile(new URL('examples/handoff/quickstart-knowledge.json',root),catalog);
  const browser=await launch();
  t.after(()=>browser.close());
  let inbox,host;
  const stopPair=async()=>Promise.all([inbox?.p,host?.p].filter(Boolean).map(stop));
  const boot=async (cwd,state,mode,catalogPath='',apps='')=>{
    inbox=await start(t,cwd,'server/inbox/serve.mjs',[],service+'/inbox',{
      CHAT_ASSISTANT:mode,CHAT_ASSISTANT_APPS:apps,CHAT_KNOWLEDGE_FILE:catalogPath,CHAT_STATE_FILE:state
    });
    host=await start(t,cwd,'examples/react/serve.mjs',[],react+'/react.js');
  };
  const show=async(p)=>{await p.reload();return open(p);};
  const known='When are you open?';
  const first='Fictional question before the upgrade.';
  const priorReply='Manual reply from the previous version.';
  const v2Answer='Our demo desk is open from 10 am to 6 pm.';
  try{
    await boot(old,active,'0');
    const retained=await page(browser,react+'/human#catalog'),initial=await open(retained);
    await ask(retained,initial,first);
    const agent=await signIn(browser,inbox.code());
    await reply(agent,'local_react',first,priorReply);
    await retained.bringToFront();
    await initial.getByText(priorReply,{exact:true}).waitFor();
    assert.deepEqual(await transcript(initial),[first,priorReply]);
    await agent.close();
    await stopPair();
    await copyFile(active,backup);
    const snapshot=await readFile(backup);

    await boot(root,active,'1',catalog,'local_react');
    const upgraded=await show(retained);
    await upgraded.getByText(priorReply,{exact:true}).waitFor();
    assert.deepEqual(await transcript(upgraded),[first,priorReply]);
    const newlyOpened=await page(browser,react+'/human#catalog'),f=await open(newlyOpened);
    await ask(newlyOpened,f,known);
    await answer(f,v2Answer,'Source: Cedar online desk hours (v1)');
    // A different, configured app on the same service stays purely manual.
    const guide=await readFile(new URL('examples/handoff/V2-QUICKSTART.md',root),'utf8');
    const html=join(dir,'index.html');
    await writeFile(html,guide.match(/^[ \t]*(<script async[^\n]+<\/script>)$/m)[1]);
    const htmlHost=await start(t,root,'examples/handoff/host.mjs',[html],blank);
    const other=await page(browser,blank),otherChat=await open(other);
    await ask(other,otherChat,known);
    const scopeState=JSON.parse(await readFile(active,'utf8'));
    const otherRow=Object.values(scopeState.conversations).find(c=>c.app==='local_handoff');
    assert.deepEqual(otherRow.messages.map(x=>x.role),['visitor']);
    const otherAgent=await signIn(browser,inbox.code());
    await reply(otherAgent,'local_handoff',known,'A person at the separate desk can help.');
    await other.bringToFront();
    await otherChat.getByText('A person at the separate desk can help.',{exact:true}).waitFor();
    assert.deepEqual(await transcript(otherChat),[known,'A person at the separate desk can help.']);
    await stop(htmlHost.p);
    await stopPair();

    await boot(root,active,'0',catalog);
    const same=await show(newlyOpened);
    await same.getByText(v2Answer,{exact:true}).waitFor();
    const manual=await page(browser,react+'/human#catalog'),m=await open(manual);
    const offQuestion='What are your hours?';
    await ask(manual,m,offQuestion);
    const offState=JSON.parse(await readFile(active,'utf8'));
    const row=Object.values(offState.conversations).find(c=>c.messages.some(x=>x.text===offQuestion));
    assert.deepEqual(row.messages.map(x=>x.role),['visitor']);
    const receiver=await signIn(browser,inbox.code());
    await receiver.getByRole('button',{name:new RegExp(row.id.slice(0,8))}).click();
    await receiver.getByRole('button',{name:'Accept conversation',exact:true}).click();
    await receiver.getByText('Visitor: '+offQuestion,{exact:true}).waitFor();
    const offReply='An agent-only reply with the assistant turned off.';
    await receiver.locator('#draft').fill(offReply);
    await receiver.getByRole('button',{name:'Send reply',exact:true}).click();
    await manual.bringToFront();
    await m.getByText(offReply,{exact:true}).waitFor();
    assert.deepEqual(await transcript(m),[offQuestion,offReply]);

    const removed=await browser.newPage();
    const chatRequests=[];
    removed.on('request',r=>{
      if(r.url().startsWith(service+'/')||new URL(r.url()).pathname==='/react-hook.mjs')chatRequests.push(r.url());
    });
    await removed.goto(react+'/without-chat#catalog');
    await removed.reload();
    await removed.getByRole('link',{name:'orders',exact:true}).focus();
    await removed.keyboard.press('Enter');
    await removed.getByRole('heading',{name:'orders',exact:true}).waitFor();
    await removed.getByLabel('Shop name').fill('Fictional shop');
    await removed.keyboard.press('Tab');
    assert.equal(await removed.locator(':focus').getAttribute('id'),'save');
    await removed.keyboard.press('Enter');
    await removed.locator('#saves').getByText('1',{exact:true}).waitFor();
    assert.equal(await removed.locator('mpango-chat-host').count(),0);
    assert.deepEqual(chatRequests,[]);
    await stopPair();

    await copyFile(backup,restored);
    await boot(old,restored,'0');
    const rolledBack=await show(retained);
    await rolledBack.getByText(priorReply,{exact:true}).waitFor();
    assert.deepEqual(await transcript(rolledBack),[first,priorReply]);
    const backState=JSON.parse(await readFile(restored,'utf8'));
    assert.equal(Object.keys(backState.conversations).length,1);
    assert.deepEqual(await readFile(backup),snapshot);
    const newState=JSON.parse(await readFile(active,'utf8'));
    assert(Object.values(newState.conversations).some(c=>c.messages.some(x=>x.text===offReply)));
    assert(Object.values(newState.conversations).some(c=>c.messages.some(x=>x.text===v2Answer)));
    console.log('React real browser: prior manual → V2 sourced → V2 off and human reply → prior manual backup; newer state preserved; keyboard route and Save with zero chat requests.');
  }finally{
    await stopPair();
    await browser.close();
  }
});
