import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { before, after, test } from "node:test";

const require = createRequire(new URL("../../examples/react/package.json", import.meta.url));
const { chromium } = require("playwright");
const host = "http://127.0.0.1:4175";
const widget = "http://127.0.0.1:4174";
const loaderUrl = widget + "/v1/widget.js";
const frameUrl = widget + "/v1/frame.html";
const frameSelector = "mpango-chat-host iframe";
const desktop = { viewport:{width:1280,height:800} };
const narrow = { viewport:{width:390,height:844}, isMobile:true, hasTouch:true };
const servers = [];
let browser;
async function until(fn, message) {
  const end = Date.now()+8000;
  while (Date.now() < end) {
    if (await fn()) return;
    await delay(35);
  }
  assert.fail(message);
}
before(async () => {
  for (const args of [["examples/plain-html/serve.mjs", "widget"], ["examples/react/serve.mjs"]]) {
    servers.push(spawn(process.execPath,args,{cwd:new URL("../../",import.meta.url),stdio:"inherit"}));
  }
  for (const url of [host+"/react.js", loaderUrl]) {
    await until(async () => {
      assert(servers.every(p => p.exitCode === null), "A demo server stopped");
      try { return (await fetch(url)).ok; } catch { return false; }
    }, "Demo was not ready");
  }
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {});
  console.log("React 18.3.1 StrictMode, Chromium", browser.version());
});
after(async () => {
  try { await browser?.close(); } finally {
    await Promise.all(servers.filter(p => p.exitCode === null && p.signalCode === null).map(p => new Promise(resolve => {
      p.once("exit",resolve);
      p.kill();
    })));
  }
});
async function page(t, settings=desktop) {
  const ctx = await browser.newContext(settings);
  t.after(() => ctx.close());
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  return p;
}
const chat = p => p.frameLocator(frameSelector);
const launcher = p => chat(p).getByRole("button",{name:"Chat with us"});
const send = p => chat(p).getByRole("button",{name:"Send",exact:true});
const composer = p => chat(p).getByRole("textbox",{name:"Message"});
const simulated = p => chat(p).getByText("SIMULATED REPLY",{exact:true}).last();
const input = p => p.getByLabel("Shop name");
const retry = p => p.getByRole("button",{name:"Chat unavailable. Retry chat"});
const save = p => p.getByRole("button",{name:"Save",exact:true});
async function count(p, selector, n) {
  await until(async () => (await p.locator(selector).count())===n, selector+" count differs from "+n);
}
async function saves(p, n) {
  await until(async () => (await p.locator("#saves").textContent())===String(n), "Host Save count differs");
}
async function go(p,path="/") { await p.goto(host+path,{waitUntil:"domcontentloaded"}); }
async function interact(p,text) {
  await launcher(p).click();
  await chat(p).getByRole("dialog").waitFor();
  await composer(p).fill(text);
  await send(p).click();
  const sent = chat(p).getByRole("log").getByText(text,{exact:true});
  await sent.waitFor();
  await simulated(p).waitFor();
  await until(async () => await chat(p).getByText("SIMULATED REPLY",{exact:true}).count() === 2, "No simulated reply to the new message");
  assert.equal(await sent.count(),1);
  await p.keyboard.press("Escape");
  await until(() => launcher(p).evaluate(el => el.getRootNode().activeElement === el),"Esc did not return focus");
}

test("StrictMode: ten route changes, mounts and unmounts with exactly one entry",async t => {
  const p=await page(t);
  let loads=0;
  p.on("request",r=>{ if(r.url()===loaderUrl) loads++; });
  await go(p);
  for(let i=0;i<10;i++){
    await p.getByRole("link",{name:i%2 ? "catalog" : "orders"}).click();
    await launcher(p).waitFor();
    await count(p,"mpango-chat-host",1);
    await count(p,frameSelector,1);
    await launcher(p).click();
    await chat(p).getByRole("dialog").waitFor();
    await chat(p).getByRole("button",{name:"Close chat"}).click();
    await p.getByRole("link",{name:"account"}).click();
    await count(p,"mpango-chat-host",0);
    await count(p,frameSelector,0);
  }
  await p.getByRole("link",{name:"catalog"}).click();
  await interact(p,"One reply please");
  assert.equal(loads,1);
});

test("delayed loader released after last unmount does not appear; remount sends and restores Esc focus",async t=>{
  const p=await page(t);
  let release;
  const gate = new Promise(r=>{release=r;});
  const requested=p.waitForRequest(loaderUrl);
  await p.route(loaderUrl,async route=>{await gate;await route.continue();});
  await go(p);
  await requested;
  await p.getByRole("button",{name:"Disable chat"}).click();
  const arrived=p.waitForResponse(loaderUrl);
  release();
  await arrived;
  await until(()=>p.evaluate(()=>Boolean(window.MpangoChat)),"Delayed script was not evaluated");
  assert.equal(await p.locator("mpango-chat-host").count(),0);
  await p.getByRole("button",{name:"Enable chat"}).click();
  await interact(p,"Remounted chat");
});

for(const [name,settings] of [["desktop",desktop],["390 px",narrow]]) {
  test(name+": response delay, initial failure and retry leave Save and typing intact",async t=>{
    const p=await page(t,settings);
    let first, second, requests=0;
    const initial=new Promise(r=>{first=r;});
    const recovery=new Promise(r=>{second=r;});
    t.after(()=>{first();second();});
    await p.route(url=>url.href.startsWith(frameUrl+"?"),async route=>{
      if(++requests===1){await initial;return route.abort("failed");}
      await recovery;return route.continue();
    });
    await go(p);
    await until(()=>requests===1,"No first request");
    await save(p).click();
    await saves(p,1);
    first();
    await retry(p).click();
    await until(()=>requests===2,"No retry request");
    await save(p).click();
    await saves(p,2);
    await input(p).fill("Green");
    await input(p).press("End");
    second();
    await launcher(p).waitFor();
    await p.keyboard.type(" Grocer");
    assert.equal(await input(p).inputValue(),"Green Grocer");
    assert(await input(p).evaluate(el=>document.activeElement===el));
  });
}

test("removing the React integration and refreshing keeps Save working with no chat requests",async t=>{
  const p=await page(t);
  await go(p);
  await launcher(p).waitFor();
  const urls=[];
  p.on("request",r=>urls.push(r.url()));
  await go(p,"/without-chat");
  await p.reload();
  await save(p).click();
  await saves(p,1);
  assert.equal(await p.locator("mpango-chat-host").count(),0);
  assert.deepEqual(urls.filter(u=>u.startsWith(widget)||u.endsWith("/react-hook.mjs")),[]);
});
