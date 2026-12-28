import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { blank, launch, root, service, start } from './local-browser.mjs';

test('narrow left chat: mouse and Escape announce collapse only after the host Save is usable', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'chat-collapse-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const file = join(dir, 'index.html');
  await writeFile(file, `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<form style="position:fixed;right:12px;bottom:14px"><input aria-label="Shop name">
<button style="width:92px;height:36px">Save</button></form><output>0</output>
<script>document.forms[0].onsubmit=e=>{e.preventDefault();document.querySelector('output').value++}</script>
<script async src="${service}/v1/widget.js?dock=left" data-app-id="local_handoff"></script>`);
  await start(t, root, 'server/inbox/serve.mjs', [], service+'/inbox');
  await start(t, root, 'examples/handoff/host.mjs', [file], blank);
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(7000);
  // Hold the real frame notification, then deliver it to the original listener.
  // This lengthens the ordinary scheduling gap without changing either widget script.
  await page.addInitScript(() => {
    const listen = window.addEventListener.bind(window);
    window.addEventListener = (type, listener, options) => listen(type, type === 'message' ? event => {
      if (event.data?.protocol === 'mpango-chat/v1' && event.data.type === 'close') {
        window.releaseClose = () => {
          delete window.releaseClose;
          listener(event);
        };
      } else listener(event);
    } : listener, options);
  });
  await page.goto(blank);
  const shell = page.locator('mpango-chat-host iframe');
  const frame = page.frameLocator('mpango-chat-host iframe');
  const launcher = frame.getByRole('button', {name:'Chat with us'});
  const save = page.getByRole('button', {name:'Save'});
  const input = page.getByRole('textbox', {name:'Shop name'});
  await input.fill('Juniper Workshop');
  await save.click();
  const {x,y,width,height} = await save.boundingBox();
  const px = x+width/2, py = y+height/2;
  for (const [index, method] of ['mouse','Escape'].entries()) {
    await launcher.click();
    await frame.getByRole('button',{name:'Close chat'}).waitFor();
    await page.waitForFunction(() => document.querySelector('mpango-chat-host').shadowRoot.querySelector('iframe').dataset.state === 'open');
    if (method === 'mouse') await frame.getByRole('button',{name:'Close chat'}).click();
    else await page.keyboard.press('Escape');
    await page.waitForFunction(() => typeof window.releaseClose === 'function');
    assert.equal(await shell.getAttribute('data-state'),'open');
    assert.equal(await launcher.isVisible(),false,'must not show the collapsed launcher while the open iframe can intercept Save');
    await page.evaluate(() => window.releaseClose());
    await launcher.waitFor();
    assert.equal(await page.evaluate(([x,y]) => document.elementFromPoint(x,y)?.textContent, [px,py]),'Save');
    await page.mouse.click(px,py);
    assert.equal(await page.locator('output').textContent(),String(index+2));
    assert.equal(await input.inputValue(),'Juniper Workshop');
  }
  await launcher.click();
  await frame.getByRole('button',{name:'Close chat'}).waitFor();
});
