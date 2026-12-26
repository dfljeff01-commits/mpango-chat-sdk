import {access,readdir,realpath} from 'node:fs/promises';
import {isAbsolute,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../../',import.meta.url));
const env={...process.env,PLAYWRIGHT_PACKAGE:join(root,'examples/react/node_modules/playwright')};
const dirs=[];
for(const key of ['MPANGO_V3_PACKAGE','MPANGO_V25_PACKAGE','MPANGO_V2_PACKAGE','MPANGO_PRIOR_PACKAGE','CHROMIUM_PATH']){
  if(!env[key]||!isAbsolute(env[key]))throw Error('Set '+key+' to its absolute path.');
  await access(env[key]);
  if(key!=='CHROMIUM_PATH')dirs.push(await realpath(env[key]));
}
if(new Set([await realpath(root),...dirs]).size!==5)throw Error('Use five distinct package directories.');
for(const key of ['CHAT_ONBOARD','CHAT_SETUP','CHAT_ASSISTANT','CHAT_ASSISTANT_APPS','CHAT_KNOWLEDGE_FILE','CHAT_APPS_FILE','CHAT_STATE_FILE','SESSION_CHAT','SESSION_MANAGED_SHOP','SESSION_SECOND_SHOP'])delete env[key];
const files=[];
for(const group of ['inbox','widget','delivery']){
  const dir='tests/'+group;
  for(const file of (await readdir(join(root,dir))).sort())
    if(file.endsWith('.test.mjs'))files.push(dir+'/'+file);
}
const run=spawnSync(process.execPath,['--test','--test-concurrency=1',...files],{cwd:root,env,stdio:'inherit'});
if(run.error)throw run.error;
process.exitCode=run.status??1;
