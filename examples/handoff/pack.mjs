import { mkdir, copyFile, lstat, realpath } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve, basename, dirname, join, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const input=process.argv[2];
if(!input) throw new Error('Usage: node examples/handoff/pack.mjs NEW_DIRECTORY');
const root=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
const requested=resolve(input);
const dest=join(await realpath(dirname(requested)),basename(requested));
const outside=relative(root,dest);
if(!isAbsolute(outside)&&outside!=='..'&&!outside.startsWith('..'+sep)) throw new Error('Output must be outside the source directory');
const files=[
 'examples/handoff/host.mjs','examples/handoff/check-react-transition.mjs','examples/handoff/pack.mjs','examples/handoff/README.md',
 'examples/handoff/V2-QUICKSTART.md','examples/handoff/V2-VERIFY.md','examples/handoff/quickstart-knowledge.json',
 'tests/delivery/pack.test.mjs','tests/delivery/authorship.test.mjs','tests/delivery/react-version.test.mjs','tests/delivery/quickstart.test.mjs','tests/delivery/local-browser.mjs',
 'tests/inbox/mount-handoff.test.mjs','tests/delivery/mount.test.mjs','tests/delivery/mount-handoff.test.mjs',
 'tests/delivery/session.test.mjs','examples/session/README.md','examples/session/apps.json','examples/session/serve.mjs','examples/session/support.mjs',
 'tests/delivery/handover.test.mjs','tests/delivery/bridge.test.mjs',
 ...['QUICKSTART.md','CTO-CHECKLIST.md','apps.json','knowledge.json','host.mjs','blank.html','installation-check.js','first-reply.html'].map(f=>'examples/handover/'+f),
 ...['MERCHANT.md','INTEGRATE.md','OPERATOR.md','verify.mjs'].map(f=>'examples/v3/'+f),
 'tests/delivery/v3-final.test.mjs','tests/delivery/v4-final.test.mjs','tests/delivery/v5-rollback.mjs','tests/delivery/start.test.mjs','tests/delivery/collapse.test.mjs','tests/delivery/setup-guide.test.mjs','tests/delivery/integration-card.test.mjs','tests/delivery/installation-check.test.mjs','tests/delivery/first-reply.test.mjs','tests/delivery/batch19-kit.test.mjs',
 ...['MAINTAINER.md','MERCHANT.md','INTEGRATE.md','START-HERE.md','verify.mjs','start.mjs','package-check.mjs','v18-manifest.json','v5-baseline-manifest.json','V5-QUICKSTART.md','V5-MAINTAINER.md'].map(f=>'examples/v4/'+f),
 'tests/delivery/usage.test.mjs','tests/delivery/brand.test.mjs','tests/delivery/setup.test.mjs','examples/setup/README.md','examples/setup/access.mjs','examples/setup/host.mjs',
 'server/inbox/onboard.html','server/inbox/onboard-ui.mjs','server/inbox/usage.mjs','server/inbox/setup.css','server/inbox/setup.html','server/inbox/setup.mjs','server/inbox/setup-ui.mjs',
 'tests/delivery/trial.test.mjs','examples/trial/README.md','examples/trial/apps.json','examples/trial/serve.mjs',
 ...['README.md','apps.json','knowledge.json','counter.html','trade.html','trade.mjs','serve.mjs','access.mjs'].map(f=>'examples/mount/'+f),
 'examples/inbox/README.md','examples/inbox/serve.mjs',
 'examples/knowledge/README.md','examples/knowledge/sample.json','tests/inbox/knowledge.test.mjs','tests/inbox/repair.test.mjs',
 'server/inbox/assistant.mjs','tests/inbox/assistant.test.mjs','tests/inbox/v5-selector.test.mjs',
 'examples/plain-html/README.md','examples/plain-html/serve.mjs','examples/plain-html/index.html',
 'examples/plain-html/host.css','examples/plain-html/contact.html','examples/plain-html/request-received.html',
 'examples/react/README.md','examples/react/index.html','examples/react/app.mjs','examples/react/package.json',
 'examples/react/package-lock.json','examples/react/serve.mjs','examples/react/react-bridge.mjs',
 'packages/react/index.mjs','packages/react/package.json','server/inbox/index.html','server/inbox/inbox.mjs',
 'server/inbox/serve.mjs','server/inbox/apps.mjs','server/inbox/embed.mjs','server/inbox/state.mjs','server/inbox/knowledge.mjs','widget/v1/widget.js','widget/v1/shell.css',
 'widget/v1/frame.html','widget/v1/frame.css','widget/v1/frame.js',
 ...['embed','host-regression','react','inbox','isolation','handoff','waiting','dock','assistant','takeover'].map(s=>'tests/widget/'+s+'.test.mjs')
];
// Package only regular allowlisted files, including when a parent is a symlink.
for(const file of files){
  const source=join(root,file);
  if(!(await lstat(source)).isFile()||await realpath(source)!==source)
    throw new Error('Refusing non-regular package input: '+file);
}
await mkdir(dest,{mode:0o700});
for(const file of files){
  const target=join(dest,file);
  await mkdir(dirname(target),{recursive:true});
  await copyFile(join(root,file),target,constants.COPYFILE_EXCL);
}
console.log('Local support package prepared. No dependencies, tokens, or state copied.');
