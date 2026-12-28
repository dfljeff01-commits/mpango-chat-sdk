import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {performance} from 'node:perf_hooks';
import {root,launch,page,wait} from './local-browser.mjs';

const host='http://127.0.0.1:4198',chat='http://127.0.0.1:4184';
const entry='examples/v4/start.mjs';
const ready=/Private rehearsal directory: ([^\r\n]+)/;
function run(env,args=[]){
  const p=spawn(process.execPath,[entry,...args],{cwd:root,env,stdio:['pipe','pipe','pipe']});
  const end=once(p,'close');
  let out='',err='';
  p.stdout.on('data',x=>{out+=x;});p.stderr.on('data',x=>{err+=x;});
  return {p,end,out:()=>out,err:()=>err,stop:async()=>{
    if(p.exitCode===null&&p.signalCode===null)p.stdin.end('stop\n');
    return end;
  }};
}
async function down(){
  for(const url of [host,chat+'/inbox']){
    await wait(async()=>!(await fetch(url,{signal:AbortSignal.timeout(500)}).catch(()=>null)),url+' still listening');
  }
}

test('one rehearsal command preserves the host and explicit restart, isolates fresh state and never prints codes', {timeout:45000}, async t=>{
  const temp=await mkdtemp(join(tmpdir(),'mpango-start-测试-'));
  const env={...process.env,TMPDIR:temp,TEMP:temp,TMP:temp,CHAT_APPS_FILE:join(temp,'must-not-load'),CHAT_STATE_FILE:join(temp,'must-not-write')};
  const sessions=[];
  const start=async args=>{
    const since=performance.now(), job=run(env,args);sessions.push(job);
    await wait(()=>ready.test(job.out())||job.p.exitCode!==null,'launcher did not report readiness');
    const dir=job.out().match(ready)?.[1];assert.ok(dir,job.err());
    return {job,dir,elapsed:performance.now()-since};
  };
  const b=await launch();
  t.after(async()=>{
    await b.close();
    for(const {p,end} of sessions){if(p.exitCode===null&&p.signalCode===null)p.kill();await end;}
    await rm(temp,{recursive:true,force:true});
  });
  const started=await start();
  const state=join(started.dir,'state.json');
  const html=join(started.dir,'merchant.html');
  const read=async file=>JSON.parse(await readFile(file,'utf8'));
  const initial=await read(state);
  assert.ok(initial.setupOperator);
  assert(!started.job.out().includes(initial.setupOperator));
  for(const seat of initial.accounts)assert(!started.job.out().includes(seat.code));
  await assert.rejects(readFile(join(temp,'must-not-write')),{code:'ENOENT'});
  const landing=await page(b,host);
  await landing.getByRole('link',{name:'Existing support'}).click();
  await landing.getByRole('heading',{name:'Existing support'}).waitFor();
  await landing.getByRole('link',{name:'Home'}).click();
  await landing.getByLabel('Sample preference').fill('Keep this form.');
  await landing.getByRole('button',{name:'Save preference'}).click();
  await landing.getByRole('heading',{name:'Host form saved.'}).waitFor();
  const operator=await page(b,chat+'/onboard');
  const since=performance.now();
  const tool=spawn(process.execPath,['examples/setup/access.mjs',state,'operator'],{cwd:root,stdio:['ignore','pipe','ignore']});
  let code='';tool.stdout.on('data',part=>{code+=part;});
  assert.deepEqual(await once(tool,'close'),[0,null]);
  assert.equal(code.trim(),initial.setupOperator);
  await operator.locator('input[name=passcode]').fill(code.trim());
  await operator.locator('input[name=org]').fill('juniper');
  await operator.locator('input[name=first]').fill('day');
  await operator.locator('input[name=backup]').fill('relief');
  await operator.getByRole('button',{name:/Create|Open/}).click();
  await wait(async()=>Boolean((await read(state)).setupAdmins.juniper),'operator did not prepare fictional shop');
  const opened=await read(state);
  console.log('Process readiness '+Math.round(started.elapsed)+' ms; fixture role preparation '+Math.round(performance.now()-since)+' ms (scripted; not a human timing).');
  await writeFile(html,(await readFile(html,'utf8')).replace('Sample preference','Saved rehearsal preference'));
  assert.deepEqual(await started.job.stop(),[0,null]);await down();

  const again=await start(['--reuse',started.dir]);
  assert.equal(again.dir,started.dir);
  assert.equal((await read(state)).setupAdmins.juniper,opened.setupAdmins.juniper);
  await landing.goto(host);await landing.getByLabel('Saved rehearsal preference').waitFor();
  assert.deepEqual(await again.job.stop(),[0,null]);await down();

  const fresh=await start();
  assert.notEqual(fresh.dir,started.dir);
  const independent=await read(join(fresh.dir,'state.json'));
  assert(!independent.setupAdmins.juniper);
  assert.notEqual(independent.setupOperator,initial.setupOperator);
  await landing.goto(host);await landing.getByLabel('Sample preference').waitFor();
  assert.deepEqual(await fresh.job.stop(),[0,null]);await down();

  const broken=join(fresh.dir,'state.json');
  await writeFile(broken,'deliberately invalid synthetic rehearsal state');
  const failure=run(env,['--reuse',fresh.dir]);sessions.push(failure);
  assert.deepEqual(await failure.end,[1,null]);
  assert.match(failure.err(),/Chat could not start/);
  assert.equal(await readFile(broken,'utf8'),'deliberately invalid synthetic rehearsal state');
  assert(!(await readdir(fresh.dir)).includes('.running'));
  await down();
});

test('occupied loopback ports do not stop another process or modify a rehearsal directory', {timeout:15000}, async t=>{
  const temp=await mkdtemp(join(tmpdir(),'mpango-start-busy-'));
  t.after(()=>rm(temp,{recursive:true,force:true}));
  const env={...process.env,TMPDIR:temp,TEMP:temp,TMP:temp};
  for(const port of [4184,4198]){
    const other=createServer((_,res)=>res.end('existing service'));
    other.listen(port,'127.0.0.1');await once(other,'listening');
    try{
      const conflict=run(env);
      assert.deepEqual(await conflict.end,[1,null]);
      assert.match(conflict.err(),new RegExp('Port '+port+' is already in use'));
      assert.equal(await (await fetch('http://127.0.0.1:'+port)).text(),'existing service');
      const free=port===4184?host:chat;
      await assert.rejects(fetch(free,{signal:AbortSignal.timeout(500)}));
    }finally{await new Promise(done=>other.close(done));}
  }
  assert.deepEqual(await readdir(temp),[]);
  await down();
});
