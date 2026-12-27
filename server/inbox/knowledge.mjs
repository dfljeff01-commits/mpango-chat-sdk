import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';

const languages=new Set(['en','sw']);
const statuses=new Set(['draft','published','disabled']);
const maxBytes=128*1024;
const short=(s,max)=>typeof s==='string'&&s.length<=max&&Boolean(s.trim());
const normalize=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ').replace(/[?.!]+$/u,'').trim();

// Validate the whole snapshot before making any of it visible.
export function parseKnowledge(text, apps) {
  const doc=JSON.parse(text);
  if(doc?.schema!==1||!Array.isArray(doc.entries)||doc.entries.length>500)
    throw new Error('Invalid knowledge document');
  const ids=new Set();
  for(const row of doc.entries){
    if(!row||!short(row.id,80)||ids.has(row.id)||!short(row.org,80)||
        !short(row.app,80)||apps.get(row.app)?.org!==row.org||
        !languages.has(row.language)||!statuses.has(row.status)||
        !short(row.question,500)||!normalize(row.question)||!short(row.answer,1500)||
        !short(row.source,250)||
        (row.aliases!==undefined&&(!Array.isArray(row.aliases)||row.aliases.length>20||
          !row.aliases.every(a=>short(a,500)&&normalize(a))))||!Number.isSafeInteger(row.version)||row.version<1)
      throw new Error('Invalid knowledge entry');
    ids.add(row.id);
  }
  return doc.entries;
}

export function evidence(entries, chat, {language,question}, aliases=false) {
  if(!languages.has(language)||!short(question,500))return [];
  const key=normalize(question);
  if(!key)return [];
  return entries.filter(row=>row.org===chat.org&&row.app===chat.app&&
    row.language===language&&row.status==='published'&&
    (normalize(row.question)===key||(aliases&&row.aliases?.some(alias=>normalize(alias)===key))))
    .map(({id,language:lang,answer,source,version})=>({id,language:lang,answer,source,version}));
}

export function findKnowledge(entries, chat, data) {
  const matches=evidence(entries,chat,data);
  return matches.length===1?{status:'answer',entry:matches[0]}:{status:'no_answer'};
}

export function assistantEvidence(file, apps, chat, data) {
  try {return evidence(scoped(file,apps,chat),chat,data,true);}
  catch {return [];}
}

function scoped(file,apps,chat) {
  const rows=parseKnowledge(readSnapshot(file),apps), scope=apps.get(chat.app)?.knowledgeScope;
  return scope?rows.filter(row=>row.id.startsWith(scope+':')):rows;
}

function readSnapshot(path) {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NONBLOCK);
  try {
    if(!fstatSync(fd).isFile())throw new Error('Knowledge config must be a file');
    const buf=Buffer.alloc(maxBytes+1);
    let n=0;
    while(n<buf.length){
      const read=readSync(fd,buf,n,buf.length-n,null);
      if(!read)break;
      n+=read;
    }
    if(n>maxBytes)throw new Error('Knowledge file too large');
    return new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,n));
  } finally {closeSync(fd);}
}

// Only used after the service resolves the caller's exact conversation.
// One fresh snapshot per lookup; unreadable/invalid changes fail closed.
export function queryKnowledge(file, apps, chat, data) {
  if(!file)return {status:'disabled'};
  if(!languages.has(data?.language)||!short(data?.question,500)||!normalize(data.question))
    return {status:'invalid'};
  try {
    return findKnowledge(scoped(file,apps,chat),chat,data);
  } catch {return {status:'no_answer'};}
}


export function managedSources(row){
  if(!row?.managed||row.assistant!==true)return [];
  return (row.managedKnowledge??[]).flatMap(entry=>{
    const version=entry.versions.at(-1);
    if(!version?.values)return [];
    return ['en','sw'].map(language=>({...version.values[language],language,status:'published',
      org:row.org,app:row.id,id:row.id+':'+entry.id+':'+language,version:version.number}));
  });
}

export function knowledgePair(raw){
  const values={};
  for(const lang of languages){
    const x=raw?.[lang];
    if(!x||!short(x.question,160)||!normalize(x.question)||!short(x.answer,360)||!short(x.source,100)||
      !Array.isArray(x.aliases)||x.aliases.length>5||!x.aliases.every(a=>short(a,100)&&normalize(a)))return;
    values[lang]={question:x.question.trim(),answer:x.answer.trim(),source:x.source.trim(),aliases:x.aliases.map(a=>a.trim())};
  }
  return values;
}
