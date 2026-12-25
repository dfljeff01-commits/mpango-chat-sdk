import { mkdir, cp, stat } from 'node:fs/promises';
import { resolve, dirname, join, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const input=process.argv[2];
if(!input) throw new Error('Usage: node examples/handoff/pack.mjs NEW_DIRECTORY');
const root=fileURLToPath(new URL('../../',import.meta.url));
const dest=resolve(input);
const where=relative(root,dest);
if(!where||(!where.startsWith('..')&&!isAbsolute(where))) throw new Error('Output must be outside the repository');
try{await stat(dest);throw new Error('Choose a new output directory');}catch(e){if(e.code!=='ENOENT')throw e;}
await mkdir(dest,{mode:0o700});
const files=[
 'examples/handoff/host.mjs','examples/handoff/check-react-transition.mjs','examples/handoff/pack.mjs','examples/handoff/README.md',
 'examples/inbox/README.md','examples/inbox/serve.mjs',
 'examples/knowledge/README.md','examples/knowledge/sample.json','tests/inbox/knowledge.test.mjs',
 'server/inbox/assistant.mjs','tests/inbox/assistant.test.mjs',
 'examples/plain-html/README.md','examples/plain-html/serve.mjs','examples/plain-html/index.html',
 'examples/plain-html/host.css','examples/plain-html/contact.html','examples/plain-html/request-received.html',
 'examples/react/README.md','examples/react/index.html','examples/react/app.mjs','examples/react/package.json',
 'examples/react/package-lock.json','examples/react/serve.mjs','examples/react/react-bridge.mjs',
 'packages/react/index.mjs','packages/react/package.json','server/inbox/index.html','server/inbox/inbox.mjs',
 'server/inbox/serve.mjs','server/inbox/state.mjs','server/inbox/knowledge.mjs','widget/v1/widget.js','widget/v1/shell.css',
 'widget/v1/frame.html','widget/v1/frame.css','widget/v1/frame.js',
 ...['embed','host-regression','react','inbox','isolation','handoff','waiting','dock','assistant','takeover'].map(s=>'tests/widget/'+s+'.test.mjs')
];
for(const file of files){
  const target=join(dest,file);
  await mkdir(dirname(target),{recursive:true});
  await cp(join(root,file),target,{errorOnExist:true,force:false});
}
console.log('Local support package prepared. No dependencies, tokens, or state copied.');
