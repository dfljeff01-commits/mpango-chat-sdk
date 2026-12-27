import {readFile} from 'node:fs/promises';
const [, , file, id]=process.argv;
if(!file||!id)throw Error('Use: node examples/mount/access.mjs PRIVATE_STATE_PATH SYNTHETIC_SEAT');
const state=JSON.parse(await readFile(file,'utf8'));
const a=state.accounts.find(a=>a.id===id);
if(!a)throw Error('Synthetic seat not found; start inbox with the app file and state path first');
console.log(a.code);
