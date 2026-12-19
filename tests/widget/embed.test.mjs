import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");
const root = fileURLToPath(new URL("../../", import.meta.url));
const host = "http://127.0.0.1:4173";
const widget = "http://127.0.0.1:4174";
const framePath = "mpango-chat-host iframe";
const frameUrl = widget + "/v1/frame.html?";
const snippet = '<script async src="http://127.0.0.1:4174/v1/widget.js" data-app-id="public_demo"></script>';
let scratch, server, browser;

async function verify(check, reason, timeout = 5000) {
  const end = Date.now() + timeout;
  do {
    if (await check()) return;
    await delay(50);
  } while (Date.now() < end);
  assert.fail(reason);
}
async function startup(url) {
  await verify(async () => {
    if (server.exitCode !== null) throw Error("Loopback server could not start. Check example ports.");
    try { return (await fetch(url)).ok; } catch { return false; }
  }, "Loopback server did not start");
}

before(async () => {
  scratch = await mkdtemp(join(tmpdir(), "mpango-chat-test-"));
  for (const name of ["widget", "examples/plain-html"]) {
    await cp(join(root, name), join(scratch, name), { recursive:true });
  }
  server = spawn(process.execPath, ["examples/plain-html/serve.mjs"], { cwd:scratch, stdio:"inherit" });
  await startup(host);
  await startup(widget + "/v1/widget.js");
  const executablePath = process.env.CHROMIUM_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : {});
  console.log("Browser: Chromium " + browser.version());
});
after(async () => {
  try { await browser?.close(); }
  finally {
    if (server && server.exitCode === null && server.signalCode === null) {
      const ended = new Promise(resolve => server.once("exit", resolve));
      server.kill();
      await ended;
    }
    if (scratch) await rm(scratch, { recursive:true, force:true });
  }
});

async function page(t, options = {}) {
  const context = await browser.newContext(options);
  t.after(() => context.close());
  const p = await context.newPage();
  p.setDefaultTimeout(10000);
  return p;
}
const chat = p => p.frameLocator(framePath);
const launch = p => chat(p).getByRole("button", { name:"Chat with us" });
const composer = p => chat(p).getByRole("textbox", { name:"Message" });
const send = p => chat(p).getByRole("button", { name:"Send", exact:true });
const log = p => chat(p).getByRole("log");
const retry = p => p.getByRole("button", { name:"Chat unavailable. Retry chat" });
const focus = l => l.evaluate(el => el === document.activeElement);

async function open(p) {
  await launch(p).click();
  await chat(p).getByRole("dialog").waitFor();
}
async function checkReply(p, text) {
  await log(p).getByText(text, { exact:true }).waitFor();
  await verify(() => chat(p).getByText("SIMULATED REPLY", { exact:true }).count().then(n => n === 2),
    "No explicitly marked simulated reply");
}
async function message(p, text) {
  await composer(p).fill(text);
  await send(p).click();
  await checkReply(p, text);
}
async function hostForm(p) {
  await p.getByLabel("Shop name").fill("Fictional Corner Shop");
  await p.getByRole("button", { name:"Request catalogue" }).click();
  await p.getByRole("heading", { name:"Request received." }).waitFor();
  assert.match(p.url(), /\/request-received\.html\?shop=/);
}

test("desktop, actual cross-origin UI, hostile CSS, keyboard and reopen", async t => {
  const p = await page(t, { viewport:{ width:1366, height:900 } });
  const errors = [], requests = [];
  p.on("pageerror", e => errors.push(String(e)));
  p.on("request", r => requests.push(r.url()));
  await p.goto(host);
  await launch(p).waitFor();
  assert(p.frames().some(f => f.url().startsWith(frameUrl)));
  assert.equal(await p.locator(framePath).getAttribute("sandbox"), "allow-scripts allow-same-origin");
  const color = el => getComputedStyle(el).backgroundColor;
  assert.equal(await p.getByRole("button", { name:"Request catalogue" }).evaluate(color), "rgb(99, 51, 137)");
  assert.equal(await launch(p).evaluate(color), "rgb(10, 80, 74)");
  for (let i = 0; i < 12 && !await focus(launch(p)); i++) await p.keyboard.press("Tab");
  assert(await focus(launch(p)));
  await p.keyboard.press("Enter");
  await verify(() => focus(chat(p).getByRole("heading", { name:"Customer support" })), "Heading did not get focus");
  for (let i = 0; i < 8 && !await focus(composer(p)); i++) await p.keyboard.press("Tab");
  assert(await focus(composer(p)));
  const text = "Can I track a delivery?";
  await p.keyboard.type(text);
  await p.keyboard.press("Enter");
  await checkReply(p, text);
  await p.keyboard.press("Escape");
  await verify(() => focus(launch(p)), "Escape did not return focus");
  await p.keyboard.press("Enter");
  await checkReply(p, text);
  await chat(p).getByRole("button", { name:"Close chat" }).click();
  await hostForm(p);
  assert.deepEqual(errors, []);
  assert(requests.every(url => url.startsWith(host + "/") || url.startsWith(widget + "/")));
});

test("touch viewport 390×844, send and close", async t => {
  const p = await page(t, { viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true });
  await p.goto(host);
  await launch(p).tap();
  await chat(p).getByRole("dialog").waitFor();
  await verify(() => p.locator(framePath).getAttribute("data-state").then(s => s === "open"), "Frame did not expand");
  const box = await p.locator(framePath).boundingBox();
  assert(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844);
  await message(p, "Where is my test order?");
  await chat(p).getByRole("button", { name:"Close chat" }).tap();
  await launch(p).waitFor();
});

test("duplicate script, destroy and reinitialize", async t => {
  const p = await page(t);
  await p.goto(host);
  await launch(p).waitFor();
  await p.evaluate(() => Promise.all([0,1].map(() => new Promise((resolve, reject) => {
    const original = document.querySelector("script[data-app-id]");
    const script = document.createElement("script");
    script.src = original.src;
    script.dataset.appId = original.dataset.appId;
    script.onload = resolve;
    script.onerror = reject;
    setTimeout(() => reject(Error("Duplicate script did not load")), 4000);
    document.body.append(script);
  }))));
  await p.evaluate(() => { MpangoChat.init(); MpangoChat.init(); });
  assert.equal(await p.locator(framePath).count(), 1);
  await open(p);
  await p.evaluate(() => { MpangoChat.destroy(); MpangoChat.destroy(); });
  assert.equal(await p.locator("mpango-chat-host").count(), 0);
  await verify(() => !p.frames().some(f => f.url().startsWith(frameUrl)), "Old frame did not detach");
  await p.evaluate(() => MpangoChat.init());
  await open(p);
  await message(p, "How do I contact support?");
});

test("loader failure leaves the host form usable", async t => {
  const p = await page(t);
  await p.route(widget + "/v1/widget.js", r => r.abort("failed"));
  await p.goto(host);
  assert.equal(await p.locator("mpango-chat-host").count(), 0);
  await hostForm(p);
});

test("unreachable iframe leaves the host form usable", async t => {
  const p = await page(t);
  await p.route(url => url.href.startsWith(frameUrl), r => r.abort("failed"));
  await p.goto(host);
  await retry(p).waitFor({ timeout:9000 });
  assert.equal(await p.locator(framePath).count(), 0);
  await hostForm(p);
});

test("unreachable iframe can retry without adding a second entry", async t => {
  const p = await page(t);
  const url = address => address.href.startsWith(frameUrl);
  await p.route(url, r => r.abort("failed"));
  await p.goto(host);
  await retry(p).waitFor({ timeout:9000 });
  await p.unroute(url);
  await retry(p).click();
  await launch(p).waitFor();
  assert.equal(await p.locator(framePath).count(), 1);
});

test("offline interruption retains draft and does not report delivery", async t => {
  const p = await page(t);
  await p.goto(host);
  await open(p);
  const text = "Fictional interrupted message";
  const status = chat(p).getByRole("status");
  await composer(p).fill(text);
  await send(p).click();
  await p.context().setOffline(true);
  await verify(async () => (await status.textContent()).includes("Message not sent"), "Missing offline notice");
  assert.equal(await log(p).getByText(text, { exact:true }).count(), 0);
  assert.equal(await composer(p).inputValue(), text);
  assert(await send(p).isDisabled());
  await p.context().setOffline(false);
  await verify(async () => (await status.textContent()).includes("not sent automatically"), "Missing reconnect notice");
  assert.equal(await log(p).getByText(text, { exact:true }).count(), 0);
  await hostForm(p);
});

test("frame channel loss after handshake leaves the host form usable", async t => {
  const p = await page(t);
  await p.goto(host);
  await open(p);
  await p.route(url => url.href.startsWith(frameUrl), r => r.abort("failed"));
  const frame = p.frames().find(f => f.url().startsWith(frameUrl));
  await frame.evaluate(() => { setTimeout(() => location.reload(), 0); });
  await retry(p).waitFor({ timeout:13000 });
  await hostForm(p);
});

test("unknown messages ignored in both directions", async t => {
  const p = await page(t);
  await p.goto(host);
  await launch(p).waitFor();
  const frame = p.frames().find(f => f.url().startsWith(frameUrl));
  await frame.evaluate(origin => parent.postMessage({ protocol:"mpango-chat/v1", type:"unsupported" }, origin), host);
  await p.locator(framePath).evaluate((el, origin) => el.contentWindow.postMessage(
    { protocol:"mpango-chat/v1", type:"unsupported" }, origin
  ), widget);
  await launch(p).waitFor();
  assert.equal(await p.locator(framePath).getAttribute("data-state"), "closed");
});

test("message renders as literal text", async t => {
  const p = await page(t);
  await p.goto(host);
  await open(p);
  await message(p, "<b>fictional order</b>");
  assert.equal(await log(p).locator("li b").count(), 0);
});

test("remove script on same URL, reload with no widget requests", async t => {
  const p = await page(t);
  await p.goto(host);
  await launch(p).waitFor();
  const requests = [];
  p.on("request", r => requests.push(r.url()));
  const file = join(scratch, "examples/plain-html/index.html");
  const html = await readFile(file, "utf8");
  assert.equal(html.split(snippet).length, 2);
  t.after(() => writeFile(file, html, "utf8"));
  await writeFile(file, html.replace(snippet, ""), "utf8");
  await p.reload({ waitUntil:"networkidle" });
  await p.getByRole("heading", { name:"Good stock. Better starts." }).waitFor();
  assert.equal(await p.locator("mpango-chat-host").count(), 0);
  assert(!requests.some(url => url.startsWith(widget)));
  await hostForm(p);
});

test("new plain HTML page integrates with just one script", async t => {
  const p = await page(t);
  const file = join(scratch, "examples/plain-html/fresh-review.html");
  t.after(() => rm(file, { force:true }));
  const t0 = performance.now();
  await writeFile(file, '<!doctype html><html lang="en"><meta charset="utf-8"><title>Fresh host</title><h1>Fresh host</h1>' + snippet + '</html>');
  await p.goto(host + "/fresh-review.html");
  assert.equal(await p.locator("script").count(), 1);
  await open(p);
  await message(p, "I am trying the clean page.");
  console.log("Fresh HTML: " + ((performance.now()-t0)/1000).toFixed(2) + "s (write file to first simulated reply)");
});
