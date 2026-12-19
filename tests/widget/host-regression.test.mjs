import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");
const root = fileURLToPath(new URL("../../", import.meta.url));
const host = "http://127.0.0.1:4173";
const widget = "http://127.0.0.1:4174";
const frameUrl = widget + "/v1/frame.html";
const framePath = "mpango-chat-host iframe";
const desktop = { viewport: { width:1280, height:800 } };
const narrow = { viewport: { width:390, height:844 }, isMobile:true, hasTouch:true };
let browser, server;

async function until(check, label, timeout = 5000) {
  const deadline = Date.now() + timeout;
  do {
    if (await check()) return;
    await delay(40);
  } while (Date.now() < deadline);
  assert.fail(label);
}
before(async () => {
  server = spawn(process.execPath, ["examples/plain-html/serve.mjs"], {cwd:root, stdio:"inherit"});
  for (const url of [host, widget + "/v1/widget.js"]) {
    await until(async () => {
      if (server.exitCode !== null) throw Error("Loopback server could not start. Check ports.");
      try { return (await fetch(url)).ok; } catch { return false; }
    }, "Loopback server did not start");
  }
  const executablePath = process.env.CHROMIUM_PATH;
  browser = await chromium.launch(executablePath ? {executablePath} : {});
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
  }
});
async function page(t, settings = desktop) {
  const context = await browser.newContext(settings);
  t.after(() => context.close());
  const p = await context.newPage();
  p.setDefaultTimeout(8000);
  return p;
}
const frame = p => p.frameLocator(framePath);
const launcher = p => frame(p).getByRole("button", {name:"Chat with us"});
const retry = p => p.getByRole("button", {name:"Chat unavailable. Retry chat"});
const dialog = p => frame(p).getByRole("dialog");
const hostInput = p => p.getByLabel("Shop name");
const focused = locator => locator.evaluate(el => el.getRootNode().activeElement === el);

async function gateFrame(p, failFirst) {
  let requests = 0, release;
  const held = new Promise(resolve => { release = resolve; });
  await p.route(url => url.href.startsWith(frameUrl + "?"), async route => {
    if (++requests === 1 && failFirst) return route.abort("failed");
    await held;
    return route.continue();
  });
  return {
    wait: () => until(() => requests >= (failFirst ? 2 : 1), "No delayed iframe request"),
    release
  };
}
async function addFixedSave(p) {
  await p.evaluate(() => {
    const b = document.createElement("button");
    b.type = "button";
    b.id = "fixture-save";
    b.textContent = "Save";
    b.dataset.clicks = "0";
    b.style.cssText = "position:fixed;right:35px;bottom:25px;width:96px;height:42px;z-index:10";
    b.addEventListener("click", () => { b.dataset.clicks = String(Number(b.dataset.clicks) + 1); });
    document.body.append(b);
  });
}
for (const [device, settings] of [["desktop", desktop], ["narrow", narrow]]) {
  for (const phase of ["initial", "retry"]) {
    test(`${device}: Save receives pointer input during ${phase} loading`, async t => {
      const p = await page(t, settings);
      const failFirst = phase === "retry";
      const gate = await gateFrame(p, failFirst);
      try {
        await p.goto(host, {waitUntil:"domcontentloaded"});
        await addFixedSave(p);
        if (failFirst) {
          await retry(p).waitFor({timeout:9000});
          await retry(p).click();
        }
        await gate.wait();
        const loader = p.locator(framePath);
        assert.equal(await loader.getAttribute("data-state"), "loading");
        assert(!await launcher(p).isVisible());
        const x = settings.viewport.width - 80;
        const y = settings.viewport.height - 44;
        if (settings.hasTouch) await p.touchscreen.tap(x, y);
        else await p.mouse.click(x, y);
        assert.equal(await p.locator("#fixture-save").getAttribute("data-clicks"), "1", "Hidden chat intercepted Save");
      } finally {
        gate.release();
      }
      await launcher(p).click();
      await dialog(p).waitFor();
      await frame(p).getByRole("button", {name:"Close chat"}).click();
      await launcher(p).waitFor();
    });
  }
}

test("retry does not steal active host input or lose typed characters", async t => {
  const p = await page(t);
  const gate = await gateFrame(p, true);
  try {
    await p.goto(host, {waitUntil:"domcontentloaded"});
    await retry(p).waitFor({timeout:9000});
    await retry(p).click();
    await gate.wait();
    await hostInput(p).click();
    await p.keyboard.type("Green");
    assert.equal(await hostInput(p).inputValue(), "Green");
  } finally {
    gate.release();
  }
  await launcher(p).waitFor();
  // Protocol events are asynchronous: let the frame process readiness before more typing.
  await delay(150);
  await p.keyboard.type(" Grocer");
  assert.equal(await hostInput(p).inputValue(), "Green Grocer");
  assert(await focused(hostInput(p)));
});

test("keyboard retry restores entry focus when visitor stays in chat", async t => {
  const p = await page(t);
  const gate = await gateFrame(p, true);
  try {
    await p.goto(host, {waitUntil:"domcontentloaded"});
    await retry(p).waitFor({timeout:9000});
    for (let i = 0; i < 12 && !await focused(retry(p)); i++) await p.keyboard.press("Tab");
    assert(await focused(retry(p)));
    await p.keyboard.press("Enter");
    await gate.wait();
  } finally {
    gate.release();
  }
  await launcher(p).waitFor();
  await until(() => focused(launcher(p)), "Retry did not focus the chat entry");
  await p.keyboard.press("Enter");
  await dialog(p).waitFor();
  await p.keyboard.press("Escape");
  await until(() => focused(launcher(p)), "Escape did not return focus");
});

for (const [label, url] of [
  ["different origin", host + "/contact.html"],
  ["widget origin but different source window", frameUrl]
]) {
  test(`ignore a valid lifecycle event from a ${label}`, async t => {
    const p = await page(t);
    await p.goto(host);
    await launcher(p).waitFor();
    // A separate real frame on loopback; this is never the loader's frame.
    await p.evaluate(src => new Promise(resolve => {
      const extra = document.createElement("iframe");
      extra.id = "fixture-message-window";
      extra.hidden = true;
      extra.onload = resolve;
      extra.src = src;
      document.body.append(extra);
    }), url);
    const sender = p.frame({url});
    assert(sender);
    await p.evaluate(() => {
      window.addEventListener("message", event => {
        const extra = document.getElementById("fixture-message-window");
        if (event.source === extra.contentWindow && event.data?.fixture === "separate-window") {
          document.body.dataset.fixtureObservedOrigin = event.origin;
        }
      });
    });
    await sender.evaluate(origin => parent.postMessage({
      protocol:"mpango-chat/v1", type:"open", fixture:"separate-window"
    }, origin), host);
    await until(() => p.locator("body").getAttribute("data-fixture-observed-origin").then(
      value => value === new URL(url).origin), "Parent did not receive the fixture's event");
    assert.equal(await p.locator(framePath).getAttribute("data-state"), "closed");
    assert(!await dialog(p).isVisible());
  });
}
