import {createHash} from 'node:crypto';
import {lstat,readFile,readdir,realpath} from 'node:fs/promises';
import {isAbsolute,join} from 'node:path';
const prior=['MPANGO_V3_PACKAGE','MPANGO_V25_PACKAGE','MPANGO_V2_PACKAGE','MPANGO_PRIOR_PACKAGE'];
const key='MPANGO_V18_PACKAGE';
const manifest=JSON.parse(await readFile(new URL('./v18-manifest.json',import.meta.url),'utf8'));
async function entry(env,name,dir=true){
  const value=env[name];
  if(!value||!isAbsolute(value)) throw Error('Set '+name+' to its absolute path.');
  try{
    const path=await realpath(value), stat=await lstat(path);
    if(dir?stat.isDirectory():stat.isFile()) return path;
  }catch{}
  throw Error(name+' does not point to an existing '+(dir?'package directory.':'browser executable.'));
}
export async function verifyV18(root,env,{full=false}={}){
  const old=await entry(env,key), directories=[await realpath(root),old];
  for(const name of prior) if(full||env[name]) directories.push(await entry(env,name));
  if(new Set(directories).size!==directories.length) throw Error('Use distinct package directories (including '+key+').');
  if(full) await entry(env,'CHROMIUM_PATH',false);
  const pending=new Set(Object.keys(manifest.files));
  const wrong=detail=>Error(key+' is not the frozen package '+manifest.commit+': '+detail);
  async function scan(dir,prefix=''){
    for(const child of await readdir(dir,{withFileTypes:true})){
      const name=prefix+child.name,path=join(dir,child.name);
      if(name==='examples/react/node_modules'&&child.isDirectory()) continue;
      if(child.isDirectory()){
        if(![...pending].some(file=>file.startsWith(name+'/'))) throw wrong('unexpected directory '+name);
        await scan(path,name+'/');
      }else if(child.isFile()&&pending.delete(name)){
        if(createHash('sha256').update(await readFile(path)).digest('hex')!==manifest.files[name]) throw wrong('content differs: '+name);
      }else throw wrong('unexpected or nonregular entry '+name);
    }
  }
  await scan(old);
  if(pending.size) throw wrong('missing '+pending.values().next().value);
  return old;
}
