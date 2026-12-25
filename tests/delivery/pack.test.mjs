import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, mkdtemp, lstat, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const exec=promisify(execFile);
const source=new URL('../../',import.meta.url);
const pack='examples/handoff/pack.mjs';
const bundle=(cwd,out)=>exec(process.execPath,[pack,out],{cwd});
async function listing(dir){
  const out=[];
  for(const file of await readdir(dir,{recursive:true,withFileTypes:true})){
    if(file.isDirectory())continue;
    assert(file.isFile(),'Package contains a non-regular file');
    out.push(join(file.parentPath,file.name).slice(dir.length+1));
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
  await symlink(input,alias,'dir');
  await assert.rejects(bundle(input,join(alias,'nested')),/Output must be outside/);
  await assert.rejects(lstat(join(input,'nested')), {code:'ENOENT'});
  await assert.rejects(bundle(input,output),/EEXIST/);
  const linked=join(d,'linked');
  await cp(input,linked,{recursive:true});
  const allowed=join(linked,'examples/handoff/quickstart-knowledge.json');
  await rm(allowed);
  await symlink(join(input,'.env'),allowed);
  const blocked=join(d,'blocked');
  await assert.rejects(bundle(linked,blocked),/Refusing non-regular package input/);
  await assert.rejects(lstat(blocked),{code:'ENOENT'});
  console.log(paths.length+' byte-identical source files; 5 private/runtime exclusions; existing and link-target writes refused.');
});
