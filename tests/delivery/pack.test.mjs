import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, mkdtemp, lstat, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, win32, posix } from 'node:path';
import { test } from 'node:test';

const exec=promisify(execFile);
const source=new URL('../../',import.meta.url);
const pack='examples/handoff/pack.mjs';
const bundle=(cwd,out)=>exec(process.execPath,[pack,out],{cwd});
const portable=(pathApi,base,full)=>pathApi.relative(base,full).split(pathApi.sep).join('/');
async function listing(dir){
  const out=[];
  for(const file of await readdir(dir,{recursive:true,withFileTypes:true})){
    if(file.isDirectory())continue;
    assert(file.isFile(),'Package contains a non-regular file');
    out.push(portable(process.platform==='win32'?win32:posix,dir,join(file.parentPath,file.name)));
  }
  return out.sort();
}
test('V2 package is byte-reproducible and excludes private, runtime and browser files',async t=>{
  const d=await mkdtemp(join(tmpdir(),'mpango-package-check-'));
  t.after(()=>rm(d,{recursive:true,force:true}));
  const input=join(d,'input'), output=join(d,'output');
  await bundle(source,input);
  const extras=['.env','examples/handoff/state.json','examples/handoff/operator-knowledge.json','server/inbox/operator.log','examples/react/browser-profile/session.json'];
  for(const file of extras){
    await mkdir(join(input,file,'..'),{recursive:true});
    await writeFile(join(input,file),'FICTIONAL_PRIVATE_SENTINEL');
  }
  await bundle(input,output);
  const paths=await listing(output);
  assert(paths.includes('examples/handoff/V2-QUICKSTART.md'));
  assert(paths.includes('examples/handoff/quickstart-knowledge.json'));
  assert(paths.includes('tests/delivery/react-version.test.mjs'));
  assert.deepEqual((await listing(input)).filter(p=>!extras.includes(p)),paths);
  for(const file of paths){
    assert.deepEqual(await readFile(join(input,file)),await readFile(join(output,file)),file);
  }
  const alias=join(d,'alias');
  const linkDir=async (target,path)=>{
    try{await symlink(target,path,'dir');return 'directory symlink';}
    catch(e){
      if(process.platform!=='win32'||!['EPERM','EACCES'].includes(e.code))throw e;
      await symlink(target,path,'junction');return 'directory junction';
    }
  };
  const directoryMode=await linkDir(input,alias);
  await assert.rejects(bundle(input,join(alias,'nested')),/Output must be outside/);
  await assert.rejects(lstat(join(input,'nested')), {code:'ENOENT'});
  await assert.rejects(bundle(input,output),/EEXIST/);
  const linked=join(d,'linked');
  await cp(input,linked,{recursive:true});
  const allowed=join(linked,'examples/knowledge/sample.json');
  await rm(allowed);
  let sourceMode='file symlink';
  try{await symlink(join(input,'.env'),allowed,'file');}
  catch(e){
    if(process.platform!=='win32'||!['EPERM','EACCES'].includes(e.code))throw e;
    await rm(join(linked,'examples/knowledge'),{recursive:true});
    await symlink(join(input,'examples/knowledge'),join(linked,'examples/knowledge'),'junction');
    sourceMode='source parent junction (file symlink permission unavailable)';
  }
  const blocked=join(d,'blocked');
  await assert.rejects(bundle(linked,blocked),/Refusing non-regular package input/);
  await assert.rejects(lstat(blocked),{code:'ENOENT'});
  const rel='examples/handoff/quickstart-knowledge.json';
  for(const api of [posix,win32]){
    const base=api.resolve('fixture-root');
    assert.equal(portable(api,base,api.join(base,...rel.split('/'))),rel);
  }
  console.log(process.platform+': '+directoryMode+' destination; '+sourceMode+' input.');
  console.log(paths.length+' byte-identical source files; 5 private/runtime exclusions; existing and link-target writes refused.');
});
