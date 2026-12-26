import {readFile} from 'node:fs/promises';
const [, ,file,role,id]=process.argv;
if(!file||!['admin','seat'].includes(role)||!id)throw Error('Pass PRIVATE_STATE_FILE admin SHOP or PRIVATE_STATE_FILE seat SEAT.');
const s=JSON.parse(await readFile(file,'utf8'));
const code=role==='admin'&&Object.hasOwn(s.setupAdmins??{},id)?s.setupAdmins[id]:
  role==='seat'?s.accounts.find(a=>a.id===id)?.code:undefined;
if(!code)throw Error('No prepared identity. Start the local demo first.');
console.log(code);
