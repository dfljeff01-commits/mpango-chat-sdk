// Local synthetic rehearsal launcher. Manual service entry points remain available.
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {copyFile,lstat,mkdtemp,open,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {isAbsolute,join,relative,resolve,sep} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(import.meta.url);
const template=new URL('../handover/blank.html',import.meta.url);
const marker='.mpango-v4-rehearsal';
const markerText='MPANGO CHAT V4 rehearsal directory\n';
const hostAddress='http://127.0.0.1:4198';
const chatAddress='http://127.0.0.1:4184';

function assertOutside(root,target){
  const path=relative(root,target);
  if(!isAbsolute(path)&&path!=='..'&&!path.startsWith('..'+sep))
    throw Error('Choose a private rehearsal directory outside the package.');
}
async function regular(file,optional=false){
  const stat=await lstat(file).catch(error=>{
    if(optional&&error.code==='ENOENT')return;
    throw error;
  });
  if(stat&&!stat.isFile())throw Error('Rehearsal files must be regular files, not links.');
}
async function checkPort(port){
  const server=createServer();
  try{
    server.listen(port,'127.0.0.1');
    await once(server,'listening');
  }catch(error){
    if(error.code==='EADDRINUSE')throw Error(`Port ${port} is already in use. Stop the other rehearsal from its own terminal, then retry.`);
    throw Error(`Could not open local port ${port} (${error.code??'unknown error'}).`);
  }finally{
    if(server.listening)await new Promise(done=>server.close(done));
  }
}
async function prepare(root,reuse){
  if(reuse){
    if(!isAbsolute(reuse))throw Error('--reuse needs the absolute directory printed by an earlier launch.');
    const requested=resolve(reuse);
    if(!(await lstat(requested)).isDirectory())throw Error('Choose the original rehearsal directory, not a link.');
    const dir=await realpath(requested);
    assertOutside(root,dir);
    const flag=join(dir,marker);
    await regular(flag);
    if(await readFile(flag,'utf8')!==markerText)throw Error('This is not a directory created by the V4 launcher.');
    await regular(join(dir,'merchant.html'));
    await regular(join(dir,'state.json'),true);
    return dir;
  }
  const temp=await realpath(tmpdir());
  assertOutside(root,temp);
  const dir=await mkdtemp(join(temp,'mpango-v4-'));
  await copyFile(template,join(dir,'merchant.html'),constants.COPYFILE_EXCL);
  await writeFile(join(dir,marker),markerText,{flag:'wx',mode:0o600});
  return dir;
}
function child(name,argv,env,prefix,port,signal){
  const worker=fork(script,['--worker',name,...argv],{env,execArgv:[],silent:true});
  const exited=new Promise(done=>{worker.once('exit',done);worker.once('error',done);});
  const ready=new Promise((yes,no)=>{
    let out='', err='';
    const finish=(error)=>{clearTimeout(timer);signal.removeEventListener('abort',onAbort);error?no(error):yes();};
    const failure=()=>Error(err.includes('EADDRINUSE')
      ?`Port ${port} is already in use. Stop the other rehearsal from its own terminal, then retry.`
      :`${name} could not start. Check access to this private directory and available loopback ports.`);
    const onAbort=()=>finish(Error('Stopped.'));
    const timer=setTimeout(()=>finish(Error(`${name} did not become ready on port ${port} within 10 seconds.`)),10000);
    signal.addEventListener('abort',onAbort,{once:true});
    if(signal.aborted)onAbort();
    worker.once('error',()=>finish(failure()));
    worker.once('exit',()=>finish(failure()));
    worker.stderr.on('data',chunk=>{err=(err+chunk).slice(-4096);});
    worker.stdout.on('data',chunk=>{
      out=(out+chunk).slice(-4096);
      // Do not echo either service's output: the original inbox prints demo codes.
      if(out.includes(prefix))finish();
    });
  });
  return {worker,ready,exited};
}
async function launch(args){
  if(args[0]==='--help'&&args.length===1){
    console.log('Usage: node examples/v4/start.mjs [--reuse ABSOLUTE_REHEARSAL_DIRECTORY]');
    return;
  }
  if(args.length&&!(args.length===2&&args[0]==='--reuse'))throw Error('Use --help for the rehearsal command.');
  if(Number(process.versions.node.split('.')[0])<24)throw Error('Use Node.js 24 or later for this rehearsal.');
  const stop=new AbortController();
  const interrupt=()=>stop.abort();
  process.on('SIGINT',interrupt);process.on('SIGTERM',interrupt);
  const children=[];
  let lock,dir,consoleInput;
  try{
    await checkPort(4184);await checkPort(4198);
    const root=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
    dir=await prepare(root,args[1]);
    const lockFile=join(dir,'.running');
    lock=await open(lockFile,'wx',0o600).catch(err=>{
      if(err.code==='EEXIST')throw Error('This rehearsal directory is marked in use. Stop its owning launcher before reusing it.');
      throw err;
    });
    const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^CHAT_/i.test(key)));
    env.CHAT_SETUP='1';env.CHAT_ONBOARD='1';env.CHAT_STATE_FILE=join(dir,'state.json');
    const host=child('Host',[join(dir,'merchant.html')],env,'Blank HTML: '+hostAddress,4198,stop.signal);
    children.push(host);await host.ready;
    const inbox=child('Chat',[],env,'Agent inbox: '+chatAddress+'/inbox',4184,stop.signal);
    children.push(inbox);await inbox.ready;
    if(stop.signal.aborted)return;
    console.log('Rehearsal ready. See examples/v4/START-HERE.md.');
    console.log('Website maintainer: '+hostAddress+' · editable copy: '+join(dir,'merchant.html'));
    console.log('Operator: '+chatAddress+'/onboard · Merchant: '+chatAddress+'/setup · Agent: '+chatAddress+'/inbox');
    console.log('Private rehearsal directory: '+dir);
    console.log('Get rehearsal codes separately with examples/setup/access.mjs (see examples/v4/MAINTAINER.md).');
    console.log('Type stop and press Enter, or press Ctrl+C. To resume use --reuse with the directory above.');
    consoleInput=createInterface({input:process.stdin});
    consoleInput.on('line',value=>{if(value.trim()==='stop')interrupt();});
    await Promise.race([
      ...children.map(({exited},i)=>exited.then(()=>{if(!stop.signal.aborted)throw Error(`${i===0?'Host':'Chat'} stopped unexpectedly.`);})),
      once(stop.signal,'abort')
    ]);
  }catch(error){
    if(!stop.signal.aborted)throw error;
  }finally{
    consoleInput?.close();
    for(const {worker} of children)if(worker.connected)worker.disconnect();
    const escalation=setTimeout(()=>{
      for(const {worker} of children)if(worker.exitCode===null&&worker.signalCode===null)worker.kill();
    },1500);
    await Promise.all(children.map(({exited})=>exited));
    clearTimeout(escalation);
    if(lock){await lock.close();await rm(join(dir,'.running'));}
    process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt);
  }
}
try{
  if(process.argv[2]==='--worker'&&process.connected){
    process.on('disconnect',()=>process.exit(0));
    if(process.argv[3]==='Chat'){
      const {startInbox}=await import('../../server/inbox/serve.mjs');startInbox();
    }else if(process.argv[3]==='Host'){
      process.argv[2]=process.argv[4];await import('../handover/host.mjs');
    }else throw Error('Unknown rehearsal worker.');
  }else await launch(process.argv.slice(2));
}catch(error){
  if(process.connected){
    process.removeAllListeners('disconnect');
    process.disconnect();
  }
  console.error('Rehearsal not started or stopped: '+error.message);
  process.exitCode=1;
}
