import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const before=process.argv[2];
if(!before) throw new Error('Pass the previous local package root with its React dependencies installed.');
const root=fileURLToPath(new URL('../../',import.meta.url));
const require=createRequire(new URL('../react/package.json',import.meta.url));
const {chromium}=require('playwright');
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
const old=resolve(before);
const p=await browser.newPage();
const host='http://127.0.0.1:4175',service='http://127.0.0.1:4184';
p.setDefaultTimeout(8000);
async function wait(url){
  for(let i=0;i<80;i++){
    try{if((await fetch(url)).ok)return;}catch{}
    await delay(100);
  }
  throw new Error('Local demo not ready');
}
async function boot(dir,stage,fn) {
  const procs=['server/inbox/serve.mjs','examples/react/serve.mjs'].map(file=>
    spawn(process.execPath,[file],{cwd:dir,env:{...process.env,CHAT_STATE_FILE:''},stdio:'ignore'}));
  try{
    await Promise.all([wait(service+'/inbox'),wait(host+'/react.js')]);
    for(const proc of procs) assert.equal(proc.exitCode,null);
    await p.goto("about:blank");
    await p.goto(host+'/human#catalog');
    const frame=p.frameLocator('mpango-chat-host iframe');
    await frame.getByRole('button',{name:'Chat with us'}).click();
    assert.match(await frame.locator('.disclaimer').textContent(),/human support/i);
    assert.equal(await frame.locator('#language').count(),stage==='upgrade'?1:0);
    await fn?.();
    console.log(stage+': React host and expected chat version opened');
  }finally{
    await Promise.all(procs.filter(x=>x.exitCode===null&&x.signalCode===null).map(async x=>{
      const done=once(x,'exit');x.kill();await done;
    }));
  }
}
try{
  await boot(old,'prior');
  await boot(root,'upgrade',async()=>{
    const requests=[];
    const track=r=>{if(r.url().startsWith(service)||r.url().includes('/react-hook.mjs'))requests.push(r.url());};
    p.on('request',track);
    await p.goto(host+'/without-chat');
    await p.reload();
    await p.getByRole('link',{name:'orders'}).click();
    await p.getByRole('heading',{name:'orders'}).waitFor();
    await p.getByLabel('Shop name').fill('Fixture Shop');
    await p.getByRole('button',{name:'Save',exact:true}).click();
    assert.equal(await p.locator('#saves').textContent(),'1');
    assert.equal(await p.locator('mpango-chat-host iframe').count(),0);
    assert.deepEqual(requests,[]);
    p.off('request',track);
    console.log('removal: React route and Save worked, no chat requests');
  });
  await boot(old,'rollback');
}finally{await browser.close();}
