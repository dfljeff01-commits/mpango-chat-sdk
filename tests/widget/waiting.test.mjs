import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { before,after,test } from 'node:test';

const require=createRequire(new URL('../../examples/react/package.json',import.meta.url));
const {chromium}=require('playwright');
const origin='http://127.0.0.1:4184',host='http://127.0.0.1:4186';
let code,browser,dir,file;
const processes=[];
function run(...args){
  const p=spawn(process.execPath,args,{cwd:new URL('../../',import.meta.url),env:{...process.env,CHAT_STATE_FILE:''},stdio:['ignore','pipe','inherit']});
  processes.push(p);
  return p;
}
async function until(fn,limit=8000){
  const end=Date.now()+limit;
  while(Date.now()<end){if(await fn())return;await delay(40);}
  assert.fail('Expected browser state did not appear');
}
before(async()=>{
  dir=await mkdtemp(join(tmpdir(),'chat-wait-'));
  file=join(dir,'index.html');
  let log='';
  run('server/inbox/serve.mjs').stdout.setEncoding('utf8').on('data',c=>{log+=c;});
  run('examples/handoff/host.mjs',file);
  await until(()=>Boolean(code=log.match(/Synthetic sign-in code: ([a-f0-9-]{36})/)?.[1]));
  browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
});
after(async()=>{
  try{await browser?.close();}
  finally{
    await Promise.all(processes.filter(p=>p.exitCode===null&&p.signalCode===null).map(async p=>{const done=once(p,'exit');p.kill();await done;}));
    if(dir) await rm(dir,{recursive:true,force:true});
  }
});
async function page(t,viewport){
  const ctx=await browser.newContext({viewport});
  t.after(()=>ctx.close());
  const p=await ctx.newPage();
  p.setDefaultTimeout(7000);
  return p;
}
const frame=p=>p.frameLocator('mpango-chat-host iframe');
async function hostFile(lang){
  await writeFile(file,`<!doctype html><html lang="${lang}"><title>Blank support host</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>form{position:fixed; right:10px; bottom:10px}input{max-width:45vw}</style>
<form><label>Shop name <input></label><button>Save</button></form><output>0</output>
<script>document.querySelector('form').onsubmit=e=>{e.preventDefault();document.querySelector('output').value++}</script>
<script async src="${origin}/v1/widget.js" data-app-id="local_handoff" data-locale="${lang}"></script></html>`);
}

for(const lang of ['en','sw']) test('visitor direct '+lang+': slow load, localized failure, retry and host focus',async t=>{
  const sw=lang==='sw';
  const p=await page(t,sw?{width:390,height:844}:{width:1280,height:800});
  await hostFile(lang);
  let attempts=0;
  const initial=gate(),retried=gate();
  t.after(()=>{initial.release();retried.release();});
  await p.route(u=>u.origin===origin&&u.pathname.endsWith('/frame.html'),async route=>{
    const n=++attempts,g=n===1?initial:retried;
    g.arrive();await g.held;
    if(n===1)await route.abort();else await route.continue();
  });
  await p.goto(host,{waitUntil:'domcontentloaded'});
  await initial.started;
  const status=p.locator('mpango-chat-host').locator('[role=status]');
  const notice=p.locator('mpango-chat-host').locator('.waiting');
  const waiting=sw?'Inapakia mazungumzo ya ndani…':'Loading local chat…';
  const retry=p.getByRole('button',{name:sw?'Mazungumzo hayapatikani. Jaribu tena.':'Chat unavailable. Retry chat'});
  const input=p.getByRole('textbox',{name:'Shop name'});
  await until(async()=>await notice.isVisible()&&(await notice.boundingBox())?.width>20&&await notice.textContent()===waiting&&await status.textContent()===waiting,3000);
  assert.match(await status.getAttribute('role'),/^status$/);
  await input.fill('Green');
  await p.getByRole('button',{name:'Save'}).click();
  await p.locator('output').getByText('1',{exact:true}).waitFor();
  initial.release();
  await retry.click();
  await retried.started;
  await until(async()=>await notice.isVisible()&&(await notice.boundingBox())?.width>20&&await notice.textContent()===waiting&&await status.textContent()===waiting,3000);
  await p.getByRole('button',{name:'Save'}).click();
  await p.locator('output').getByText('2',{exact:true}).waitFor();
  await input.focus();
  await p.keyboard.press('End');
  await p.keyboard.type(' Grocer');
  retried.release();
  await frame(p).getByRole('button',{name:sw?'Zungumza nasi':'Chat with us'}).waitFor();
  assert.equal(await input.inputValue(),'Green Grocer');
  assert(await input.evaluate(e=>document.activeElement===e));
  assert.equal(await status.textContent(),'');
  assert.equal(await notice.isVisible(),false);
});

test('fast visitor frame never publishes a loading notice',async t=>{
  const p=await page(t,{width:1280,height:800});
  await hostFile('en');
  await p.addInitScript(()=>{
    window.waitingObserved=false;
    const observe=()=>{
      const status=document.querySelector('mpango-chat-host')?.shadowRoot?.querySelector('[role=status]');
      if(!status){requestAnimationFrame(observe);return;}
      const check=()=>{if(status.textContent==='Loading local chat…')window.waitingObserved=true;};
      new MutationObserver(check).observe(status,{childList:true,characterData:true,subtree:true});
      check();
    };
    requestAnimationFrame(observe);
  });
  await p.goto(host);
  await frame(p).getByRole('button',{name:'Chat with us'}).waitFor();
  assert.equal(await p.evaluate(()=>window.waitingObserved),false);
});

for(const lang of ['en','sw']) test('agent '+lang+': wait during login and restore, recover from errors',async t=>{
  const sw=lang==='sw',p=await page(t,{width:1280,height:800});
  let logins=0, restoring=0;
  const loginGates=[gate(),gate()],restoreGates=[gate(),gate()];
  t.after(()=>[...loginGates,...restoreGates].forEach(g=>g.release()));
  await p.route(origin+'/api/login',async route=>{
    const g=loginGates[logins++];if(g){g.arrive();await g.held;}
    await route.continue();
  });
  await p.route(origin+'/api/agent',async route=>{
    const n=++restoring,g=restoreGates[n-1];if(g){g.arrive();await g.held;}
    if(n===1)await route.abort();else await route.continue();
  });
  await p.goto(origin+'/inbox');
  await p.locator('#language').selectOption(lang);
  const status=p.locator('#status'), submit=p.getByRole('button',{name:sw?'Ingia':'Sign in',exact:true});
  const waitLogin=sw?'Inaingia…':'Signing in…';
  const waitRestore=sw?'Inarejesha kipindi chako…':'Restoring your session…';
  await p.locator('#code').fill('wrong synthetic code');
  await submit.click();
  await status.getByText(waitLogin,{exact:true}).waitFor({timeout:2500});
  assert(await submit.isDisabled());
  await loginGates[0].started;
  await p.locator('#login').evaluate(form=>form.dispatchEvent(new Event('submit',{cancelable:true})));
  loginGates[0].release();
  await status.getByText(sw?/Imeshindikana kuingia/:/Could not sign in/).waitFor();
  assert.equal(logins,1);
  assert.equal(await submit.isDisabled(),false);
  await p.locator('#code').fill(code);
  await submit.click();
  await status.getByText(waitLogin,{exact:true}).waitFor({timeout:2500});
  await loginGates[1].started;loginGates[1].release();
  await p.locator('#identity').waitFor();
  assert.equal(await status.textContent(),'');
  await hostFile(lang);
  const visitor=await page(t,{width:1280,height:800});
  await visitor.goto(host);
  await frame(visitor).locator('#launcher').click();
  const text=sw?'Nina swali kuhusu chai.':'A question about tea.';
  const entries=p.getByRole('button',{name:/^local_handoff · /});
  if(sw) await entries.first().waitFor();
  const count=await entries.count();
  await frame(visitor).locator('#message').fill(text);
  await frame(visitor).locator('#send').click();
  await until(async()=>await entries.count()>count);
  await entries.last().click();
  await p.getByRole('button',{name:sw?'Pokea mazungumzo':'Accept conversation'}).click();
  await p.locator('#messages li').filter({hasText:text}).waitFor();
  await p.reload();
  await status.getByText(waitRestore,{exact:true}).waitFor({timeout:2500});
  assert.equal(await p.locator('#login').isVisible(),false);
  const retry=p.getByRole('button',{name:sw?'Jaribu kurejesha tena':'Retry session recovery'});
  await restoreGates[0].started;restoreGates[0].release();
  await retry.waitFor();
  assert.equal(restoring,1);
  await retry.click();
  await status.getByText(waitRestore,{exact:true}).waitFor({timeout:2500});
  await restoreGates[1].started;restoreGates[1].release();
  await p.locator('#identity').waitFor();
  assert.equal(await status.textContent(),'');
  assert.equal(restoring,2);
  await p.locator('#messages li').filter({hasText:text}).waitFor();
});

function gate(){
  let arrive,release;
  const started=new Promise(r=>{arrive=r;});
  const held=new Promise(r=>{release=r;});
  return {started,arrive,held,release};
}

for(const [lang,width,slow] of [['en',390,false],['en',1280,false],['sw',390,false],['sw',1280,false],['sw',390,true]]){
  test('default dock keeps Save clickable '+lang+' '+width+(slow?' with a longer host edit':''),async t=>{
    const sw=lang==='sw',p=await page(t,{width,height:844});
    const first=gate(),second=gate();
    t.after(()=>{first.release();second.release();});
    await hostFile(lang);
    let count=0;
    await p.route(origin+'/v1/frame.html*',async route=>{
      const n=++count,g=n===1?first:second;
      g.arrive();await g.held;
      if(n===1)await route.abort();else await route.continue();
    });
    await p.goto(host,{waitUntil:'domcontentloaded'});
    const notice=p.locator('mpango-chat-host .waiting'), status=p.locator('mpango-chat-host [role=status]');
    const input=p.getByRole('textbox',{name:'Shop name'}),out=p.locator('output');
    const launcher=frame(p).locator('#launcher');
    const waiting=sw?'Inapakia mazungumzo ya ndani…':'Loading local chat…';
    const retry=p.getByRole('button',{name:sw?'Mazungumzo hayapatikani. Jaribu tena.':'Chat unavailable. Retry chat'});
    const save=async n=>{await p.getByRole('button',{name:'Save',exact:true}).click();await out.getByText(String(n),{exact:true}).waitFor();};
    await first.started;await notice.getByText(waiting,{exact:true}).waitFor();
    assert.equal(await status.textContent(),waiting);
    await input.fill('Green');await save(1);
    first.release();await retry.waitFor();await save(2);
    await retry.click();await second.started;await notice.getByText(waiting,{exact:true}).waitFor();
    assert.equal(await status.textContent(),waiting);
    await save(3);await input.focus();await p.keyboard.press('End');
    await p.keyboard.type(' Grocer');
    if(slow){
      await p.keyboard.type(' Workshop',{delay:75});
      assert.equal(await launcher.isVisible(),false);
      assert.equal(await notice.isVisible(),true);
    }
    second.release();await launcher.waitFor();
    assert.equal(await input.inputValue(),slow?'Green Grocer Workshop':'Green Grocer');
    assert(await input.evaluate(e=>document.activeElement===e));
    assert.equal(await status.textContent(),'');assert.equal(await notice.isVisible(),false);
    await save(4);
    await launcher.click();await frame(p).locator('#chat').waitFor();
    await frame(p).locator('#close').click();await launcher.waitFor();
    await save(5);
    await launcher.click();await frame(p).locator('#chat').waitFor();
    assert.equal(await out.textContent(),'5');assert.equal(count,2);
  });
}
