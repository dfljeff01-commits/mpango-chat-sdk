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
let browser,dir,file;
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
  run('examples/react/serve.mjs');
  await until(()=>log.includes('Synthetic sign-in code:'));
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
async function hostFile(lang,dock){
  await writeFile(file,`<!doctype html><html lang="${lang}"><title>Blank support host</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>form{position:fixed; right:10px; bottom:10px}input{max-width:45vw}</style>
<form><label>Shop name <input></label><button>Save</button></form><output>0</output>
<script>document.querySelector('form').onsubmit=e=>{e.preventDefault();document.querySelector('output').value++}</script>
<script async src="${origin}/v1/widget.js?dock=${dock}" data-app-id="local_handoff" data-locale="${lang}"></script></html>`);
}

for(const lang of ['en','sw']) for(const dock of ['left','right']) for(const width of [390,1280]) test(`visitor ${lang} ${dock} ${width}: slow load and retry fit the viewport`,async t=>{
  const sw=lang==='sw';
  const p=await page(t,{width,height:844});
  await hostFile(lang,dock);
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
  assert.equal(await p.locator('mpango-chat-host').getAttribute('data-dock'),dock==='left'?'left':null);
  await inside(notice);
  assert.match(await status.getAttribute('role'),/^status$/);
  await input.fill('Green');
  await p.getByRole('button',{name:'Save'}).click();
  await p.locator('output').getByText('1',{exact:true}).waitFor();
  initial.release();
  await retry.click();
  await retried.started;
  await until(async()=>await notice.isVisible()&&(await notice.boundingBox())?.width>20&&await notice.textContent()===waiting&&await status.textContent()===waiting,3000);
  await inside(notice);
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


async function inside(notice){
  const {boxes,width,height}=await notice.evaluate(e=>{
    const text=document.createRange();
    text.selectNodeContents(e);
    return {boxes:[e.getBoundingClientRect().toJSON(),...Array.from(text.getClientRects(),r=>r.toJSON())],
      width:document.documentElement.clientWidth,height:document.documentElement.clientHeight};
  });
  assert(boxes.length>=2,'must measure both the notice and its text');
  for(const b of boxes) assert(b.width>0&&b.height>0&&b.left>=0&&b.top>=0&&b.right<=width&&b.bottom<=height,JSON.stringify({b,width,height}));
}

test('React human example: Swahili waiting text fits its original left dock',async t=>{
  const p=await page(t,{width:390,height:844});
  const react='http://127.0.0.1:4175';
  await until(async()=>Boolean(await fetch(react+'/human').catch(()=>null)));
  await p.route(react+'/app.mjs',async route=>{
    const r=await route.fetch();
    const source=await r.text();
    assert(source.includes('appId=local_react&dock=left'));
    await route.fulfill({response:r,body:source.replace('appId=local_react&dock=left','appId=local_react&dock=left&locale=sw')});
  });
  const initial=gate();t.after(initial.release);
  await p.route(origin+'/v1/frame.html*',async route=>{initial.arrive();await initial.held;await route.continue();});
  await p.goto(react+'/human',{waitUntil:'domcontentloaded'});
  const notice=p.locator('mpango-chat-host .waiting');
  await notice.waitFor({state:'visible'});
  assert.equal(await p.locator('mpango-chat-host').getAttribute('data-dock'),'left');
  assert.equal(await notice.textContent(),'Inapakia mazungumzo ya ndani…');
  await inside(notice);
  await p.getByRole('button',{name:'Save'}).click();
  await p.locator('#saves').getByText('1',{exact:true}).waitFor();
  initial.release();
  await frame(p).getByRole('button',{name:'Zungumza nasi'}).waitFor();
  await notice.waitFor({state:'hidden'});
});

function gate(){
  let arrive,release;
  const started=new Promise(r=>{arrive=r;});
  const held=new Promise(r=>{release=r;});
  return {started,arrive,held,release};
}
