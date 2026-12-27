import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';

export const root=new URL('../../',import.meta.url);
export const service='http://127.0.0.1:4184';
export const react='http://127.0.0.1:4175';
export const blank='http://127.0.0.1:4186';
const {chromium}=createRequire(new URL('examples/react/package.json',root))('playwright');
export const launch=()=>chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
export async function wait(fn,detail) {
  const end=performance.now()+10000;
  while(performance.now()<end){
    if(await fn())return;
    await delay(45);
  }
  assert.fail(detail);
}
export async function stop(p) {
  if(p.exitCode!==null||p.signalCode!==null)return;
  const closed=once(p,'exit');p.kill();await closed;
}
export async function start(t,cwd,file,args,ready,config={}) {
  const env={...process.env,CHAT_STATE_FILE:'',CHAT_KNOWLEDGE_FILE:'',CHAT_ASSISTANT:'0'};
  delete env.CHAT_ASSISTANT_APPS;
  const p=spawn(process.execPath,[file,...args],{cwd,env:{...env,...config},stdio:['ignore','pipe','inherit']});
  t.after(()=>stop(p));
  let log='';
  p.stdout.setEncoding('utf8').on('data',part=>{log+=part;});
  await wait(async()=>p.exitCode===null&&(await fetch(ready,{signal:AbortSignal.timeout(300)}).catch(()=>null))?.ok,'Local process not ready: '+file);
  if(file==='server/inbox/serve.mjs')await wait(()=>log.includes('cedar-handoff code:'),'Inbox startup did not emit the fixture sign-in label');
  return { p,code:()=>log.match(/Synthetic sign-in code: ([a-f0-9-]{36})/)?.[1] };
}
export async function page(browser,url){
  const p=await browser.newPage({viewport:{width:1280,height:840}});
  p.setDefaultTimeout(8000);
  await p.goto(url);return p;
}
export async function open(p){
  await p.bringToFront();
  const f=p.frameLocator('mpango-chat-host iframe');
  await f.getByRole('button',{name:'Chat with us'}).click();
  return f;
}
export async function ask(p,f,question){
  await p.bringToFront();
  await f.locator('#message').fill(question);
  await f.locator('#send').click();
  await f.locator('#transcript p').getByText(question,{exact:true}).last().waitFor();
}
export function transcript(f){return f.locator('#transcript p').allTextContents();}
export async function signIn(browser,code) {
  assert(code);
  const inbox=await page(browser,service+'/inbox');
  await inbox.locator('#code').fill(code);
  await inbox.getByRole('button',{name:'Sign in',exact:true}).click();
  await inbox.locator('#identity').waitFor();
  return inbox;
}
export async function reply(inbox,app,question,text) {
  await inbox.bringToFront();
  await inbox.getByRole('button',{name:new RegExp('^'+app+' · ')}).first().click();
  await inbox.getByRole('button',{name:'Accept conversation',exact:true}).click();
  await inbox.getByText('Visitor: '+question,{exact:true}).waitFor();
  await inbox.locator('#draft').fill(text);
  await inbox.getByRole('button',{name:'Send reply',exact:true}).click();
}
export async function answer(f,text,source,label='AUTOMATED ASSISTANT') {
  const row=f.locator('#transcript li').filter({has:f.getByText(text,{exact:true})});
  await row.waitFor();
  assert.equal(await row.locator('.label').textContent(),label);
  assert.equal(await row.locator('small').textContent(),source);
}
