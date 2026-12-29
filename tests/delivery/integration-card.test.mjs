import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {ask,launch,page,reply,root,service,signIn,start} from './local-browser.mjs';

const button=(p,name)=>p.getByRole('button',{name,exact:true});
const panel=p=>p.locator('#integration-card');
const feedback=(p,text)=>p.locator('#integration-status').filter({hasText:text}).waitFor();
const card=(p,title)=>p.locator('article').filter({has:p.getByRole('heading',{name:title,exact:true})});
const requestPath='/api/setup/apps';
const assertClipboard=(actual,expected)=>assert.equal(actual.replace(/\r\n/g,'\n'),expected);
test('clipboard only permits platform CRLF line endings',()=>{
  const text='App: acacia_public\nURL: https://example.test/help\n';
  assertClipboard(text,text);
  assertClipboard(text.replace(/\n/g,'\r\n'),text);
  for(const bad of [text+' ',text.replace('\n','\r'),text.split('\n')[0]+'\n',text.replace('acacia','alder'),text.replace('/help','/support')]){
    assert.throws(()=>assertClipboard(bad,text),{code:'ERR_ASSERTION'});
  }
});
async function rehearsal(t){
  const dir=await mkdtemp(join(tmpdir(),'card-test-')),file=join(dir,'state.json');
  await start(t,root,'server/inbox/serve.mjs',[],service+'/setup',{CHAT_STATE_FILE:file,CHAT_SETUP:'1'});
  const browser=await launch();
  t.after(async()=>{await browser.close();await rm(dir,{recursive:true,force:true});});
  const disk=async()=>JSON.parse(await readFile(file,'utf8'));
  async function sign(p,org){
    await p.getByLabel('Administrator code').fill((await disk()).setupAdmins[org]);
    await button(p,'Sign in to setup').click();
    await p.getByRole('heading',{name:'Shop: '+org}).waitFor();
  }
  async function create(p,title,slug,origin,{locale='en',member=false}={}){
    await p.getByLabel('Application name').fill(title);
    await p.getByLabel('App ID').fill(slug);
    await p.getByLabel('Site origin').fill(origin);
    await p.getByLabel('Language').selectOption(locale);
    if(member)await p.getByLabel('Support type').selectOption('member');
    await button(p,'Create preview').click();
    const result=card(p,title);
    await button(result,'Generate HTML instructions').waitFor();
    return result;
  }
  return {browser,disk,sign,create};
}
async function host(t,react){
  let code='';
  const assets=new Map([
    ['/react.js','examples/react/node_modules/react/umd/react.development.js'],
    ['/react-dom.js','examples/react/node_modules/react-dom/umd/react-dom.development.js'],
    ['/react-bridge.mjs','examples/react/react-bridge.mjs'],
    ['/mpango.mjs','packages/react/index.mjs']
  ]);
  const listener=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    if(assets.has(req.url)){
      res.setHeader('Content-Type','text/javascript');
      res.end(await readFile(new URL(assets.get(req.url),root)));return;
    }
    if(req.url==='/maintainer.mjs'){res.setHeader('Content-Type','text/javascript');res.end(code);return;}
    res.setHeader('Content-Type','text/html');
    if(req.url==='/help'){res.end('<h1>Original help</h1>');return;}
    if(req.url==='/saved'&&req.method==='POST'){req.resume();res.end('<h1>Host form saved</h1><a href="/help">Existing help</a>');return;}
    const mount=react&&code?`<div id="root"></div><script src="/react.js"></script><script src="/react-dom.js"></script>
<script type="importmap">{"imports":{"react":"/react-bridge.mjs","@mpango/chat-react":"/mpango.mjs"}}</script>
<script type="module">import {ShopHelp} from '/maintainer.mjs';ReactDOM.createRoot(document.querySelector('#root')).render(React.createElement(ShopHelp));</script>`:
      react?'':code;
    res.end('<!doctype html><title>Separate practice host</title><h1>Separate practice host</h1><a href="/help">Existing help</a>'+
      '<form method="post" action="/saved"><label>Sample <input name="sample" required></label><button>Save sample</button></form>'+mount);
  });
  listener.listen(0,'127.0.0.1');
  await once(listener,'listening');
  t.after(()=>new Promise(done=>{listener.close(done);listener.closeAllConnections();}));
  return {origin:'http://127.0.0.1:'+listener.address().port,set value(value){assert.equal(typeof value,'string');code=value;}};
}
async function handoff(p,c,kind){
  await button(c,'Generate '+kind+' instructions').click();
  await feedback(p,'Settings are checked again');
  const text=await panel(p).getByLabel('Integration instructions').inputValue();
  const [download]=await Promise.all([p.waitForEvent('download',{timeout:8000}),button(panel(p),'Download instructions').click()]);
  assert.match(download.suggestedFilename(),/-snapshot\.txt$/);
  assert.equal(await readFile(await download.path(),'utf8'),text);
  return text;
}

test('downloaded handoff installs and removes real HTML and React embeds on separate local hosts',{timeout:45000},async t=>{
  const {browser,disk,sign,create}=await rehearsal(t);
  const p=await page(browser,service+'/setup');
  await sign(p,'alder');
  const html=await host(t,false), react=await host(t,true);
  const cHtml=await create(p,'Fern HTML','fern-html',html.origin,{locale:'sw'});
  const cReact=await create(p,'Fern React','fern-react',react.origin);
  const seat=await signIn(browser,(await disk()).accounts.find(x=>x.id==='alder-care').code);
  for(const [kind,c,site,id] of [['HTML',cHtml,html,'alder_fern-html'],['React',cReact,react,'alder_fern-react']]){
    const text=await handoff(p,c,kind);
    assert(text.includes('Application ID: '+id));
    assert(text.includes('Website origin: '+site.origin));
    assert(text.includes('Status at export: Preview / disabled'));
    assert(text.includes('Snapshot only'));
    assert(text.includes('original form, navigation and help'));
    assert(!text.includes('alder-care'));
    assert(!text.includes((await disk()).setupAdmins.alder));
    if(kind==='HTML'){
      assert.match(text,/Visitor language: Kiswahili/);
      site.value=text.match(/<script async[^\n]+<\/script>/)?.[0];
    }else{
      assert.match(text,/import \{ useMpangoChat \} from "@mpango\/chat-react"/);
      site.value=text.match(/import \{ useMpangoChat \}[\s\S]+?\/\/ Import and render[^\n]+/)?.[0];
    }
    const visit=await browser.newPage();
    const widget=visit.waitForRequest(u=>u.url().startsWith(service+'/v1/widget.js'),{timeout:8000});
    await visit.goto(site.origin);
    assert.equal(new URL((await widget).url()).searchParams.get('appId'),id);
    const frame=visit.frameLocator('mpango-chat-host iframe');
    await button(frame,kind==='HTML'?'Zungumza nasi':'Chat with us').click();
    await frame.getByText(kind==='HTML'?'Mazungumzo hayapatikani kwa programu hii.':'Chat is unavailable for this application.',{exact:true}).waitFor();
    assert.equal(await frame.locator('#compose').isVisible(),false);
    await button(c,'Enable application').click();
    await button(c,'Disable application').waitFor();
    const enabled=await handoff(p,c,kind);
    assert(enabled.includes('Status at export: Enabled'));
    await ask(visit,frame,'Please verify '+kind+' support.');
    await reply(seat,id,'Please verify '+kind+' support.',kind+' reply reached the visitor.');
    await visit.bringToFront();
    await frame.getByText(kind+' reply reached the visitor.',{exact:true}).waitFor();
    await button(c,'Disable application').click();
    await button(c,'Enable application').waitFor();
    site.value='';
    const after=[];
    visit.on('request',r=>{if(r.url().startsWith(service+'/'))after.push(r.url());});
    await visit.reload();
    assert.equal(await visit.locator('mpango-chat-host').count(),0);
    await visit.getByLabel('Sample',{exact:true}).fill('Original form');
    await button(visit,'Save sample').click();
    await visit.getByRole('heading',{name:'Host form saved'}).waitFor();
    await visit.getByRole('link',{name:'Existing help'}).click();
    await visit.getByRole('heading',{name:'Original help'}).waitFor();
    assert.deepEqual(after,[]);
    await visit.close();
  }
});

test('handoff is public and read-only; move, switch, and sign-out cannot export an old snapshot',{timeout:45000},async t=>{
  const {browser,disk,sign,create}=await rehearsal(t);
  const p=await page(browser,service+'/setup');
  await sign(p,'alder');
  const a=await create(p,'Acacia public','acacia','http://127.0.0.1:4201');
  const m=await create(p,'Acacia member','member','http://127.0.0.1:4197',{member:true});
  const other=await page(browser,service+'/setup');
  await sign(other,'willow');
  await create(other,'Other Shop Label','hidden-app','http://127.0.0.1:4203');
  const brand=a.locator('details').filter({has:p.getByText('Brand settings',{exact:true})});
  await brand.locator('summary').click();
  await brand.getByLabel('Brand name').fill('Unpublished rehearsal label');
  await button(brand,'Save draft').click();
  await p.locator('#notice').filter({hasText:'Draft saved'}).waitFor();
  const member=await handoff(p,m,'HTML');
  assert.match(member,/not paste-only/);
  assert.match(member,/data-mpango-session="\/saas\/chat-session"/);
  assert.match(member,/\/chat-verify/);
  assert.match(member,/Never fall back to anonymous chat/);
  const before=await disk();
  const pub=await handoff(p,a,'HTML');
  await p.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:service});
  await p.bringToFront();
  await button(panel(p),'Copy instructions').click();
  await feedback(p,'Dated snapshot copied');
  assertClipboard(await p.evaluate(()=>navigator.clipboard.readText()),pub);
  for(const secret of ['Unpublished rehearsal label','Other Shop Label','willow_hidden-app','alder-care',
    ...Object.values(before.setupAdmins),...before.accounts.map(account=>account.code)])assert(!pub.includes(secret));
  assert.deepEqual(await disk(),before);
  await button(panel(p),'Close instructions').click();
  assert.equal(await p.locator('#integration-text').inputValue(),'');
  assert.deepEqual(await disk(),before);

  const second=await page(browser,service+'/setup');await sign(second,'alder');
  const moving=card(second,'Acacia public');
  await button(a,'Generate HTML instructions').click();
  await feedback(p,'Settings are checked again');
  await button(moving,'Edit routing and website').click();
  await moving.getByLabel('Website address',{exact:true}).fill('http://127.0.0.1:4204');
  await button(moving,'Save routing').click();
  await second.locator('#notice').filter({hasText:'Routing saved'}).waitFor();
  const oldDownloads=[];
  p.on('download',d=>oldDownloads.push(d.suggestedFilename()));
  await button(panel(p),'Download instructions').click();
  await feedback(p,'Settings may have changed');
  assert.equal(await p.locator('#integration-text').inputValue(),'');
  assert.deepEqual(oldDownloads,[]);
  const current=await handoff(p,a,'React');
  assert.match(current,/Website origin: http:\/\/127\.0\.0\.1:4204/);
  assert(!current.includes('4201'));

  let release,arrive;
  const held=new Promise(resolve=>{release=resolve;}),requested=new Promise(resolve=>{arrive=resolve;});
  t.after(()=>release());
  let hold=true;
  await p.route(service+requestPath,async route=>{
    if(hold&&route.request().method()==='GET'){
      hold=false;
      const response=await route.fetch();
      arrive();await held;
      await route.fulfill({response}).catch(()=>{});
    }else await route.continue();
  });
  await button(a,'Generate HTML instructions').click();
  await requested;
  await button(m,'Generate React instructions').click();
  await feedback(p,'Dated snapshot for alder_member');
  release();
  const currentText=await p.locator('#integration-text').inputValue();
  assert.match(currentText,/Application ID: alder_member/);
  assert(!currentText.includes('alder_acacia'));

  // Signing out discards the preview and its export controls before changing shops.
  await button(p,'Sign out').click();
  assert.equal(await p.locator('#integration-text').inputValue(),'');
  await sign(p,'willow');
  const only=await handoff(p,card(p,'Other Shop Label'),'React');
  assert.match(only,/Application ID: willow_hidden-app/);
  assert(!only.includes('alder_member'));
});
