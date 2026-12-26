// Providers choose an ID from the current, already scoped evidence, not
// arbitrary answer text. The service owns the resulting words and citation.
export async function decideReply(evidence, {
  infer=({candidates})=>candidates.length===1?candidates[0].id:null,
  timeoutMs=450
}={}) {
  if(evidence.length!==1)return {kind:'fallback'};
  const controller=new AbortController();
  let timer;
  try {
    const chosen=await Promise.race([
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);}),
      Promise.resolve().then(()=>infer({candidates:structuredClone(evidence),signal:controller.signal}))
    ]);
    const entry=evidence.find(e=>e.id===chosen);
    if(!entry)return {kind:'fallback'};
    return {kind:'answer',text:entry.answer,source:entry.source,version:entry.version,entryId:entry.id};
  } catch {
    return {kind:'fallback'};
  } finally {clearTimeout(timer);controller.abort();}
}
