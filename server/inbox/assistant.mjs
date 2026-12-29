// Local selector: only chooses an available slot. It cannot compose a
// response, request more data, write state, or perform an external action.
export function offlineSelector({candidates}){
  return candidates.length===1?candidates[0].id:null;
}

// A deterministic test adapter can hold, reject, or select a slot. It is
// injected in a local process, never selected by an HTTP request.
export function controlledSelector(choose){
  return ({candidates,signal})=>choose(candidates.map(candidate=>candidate.id),signal);
}

// Providers choose an ID from the current, already scoped evidence, not
// arbitrary answer text. The service owns the resulting words and citation.
export async function decideReply(evidence, {
  infer=offlineSelector,
  timeoutMs=450,
  minimal=false
}={}) {
  if(evidence.length!==1)return {kind:'fallback'};
  // Member adapter input contains no text, content, tenant ID, or account ID.
  // The request-local slot is resolved to authoritative evidence on this side.
  const candidates=minimal?[{id:'slot-1'}]:structuredClone(evidence);
  const controller=new AbortController();
  let timer;
  try {
    const chosen=await Promise.race([
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);}),
      Promise.resolve().then(()=>infer({candidates,signal:controller.signal}))
    ]);
    const entry=minimal?(chosen==='slot-1'?evidence[0]:null):evidence.find(e=>e.id===chosen);
    if(!entry)return {kind:'fallback'};
    return {kind:'answer',text:entry.answer,source:entry.source,version:entry.version,entryId:entry.id};
  } catch {
    return {kind:'fallback'};
  } finally {clearTimeout(timer);controller.abort();}
}

// Local, conservative hints; these are not a general language classifier.
// Never treat an unmatched question as permission to query or act.
export function memberIntent(text){
  const q=text.normalize('NFKC').toLowerCase()
    .replace(/[?.!]+$/u,'').trim().replace(/\s+/gu,' ');
  if (/^(help|erp help|orders|balances|msaada|maagizo|madeni|salio)$/u.test(q))
    return 'clarify';
  // Date windows are help navigation, not order IDs or requested totals.
  // Full-phrase allowlist; the service still requires one published match.
  const range=/^(?:how (?:do|can) (?:i|we) (?:view|find|see) (?:the )?orders (?:from|for|in) the (?:last|past) ([1-9][0-9]{0,2}) days|how (?:do|can) (?:i|we) (?:view|find|see) the (?:last|past) ([1-9][0-9]{0,2}) days of orders|(?:ninawezaje|nawezaje) (?:kuona|kuangalia) maagizo ya siku ([1-9][0-9]{0,2}) zilizopita)$/u.exec(q);
  if(range&&Number(range[1]??range[2]??range[3])<=365)return 'guide';
  const instruction=/^(?:how (?:do|can|should) (?:i|we) |where (?:do|can) (?:i|we) |ninawezaje |nitaangaliaje |nawezaje |nitaonaje )/u.test(q);
  if (instruction&&!/(?:\p{N}|@)/u.test(q))return 'guide';
  if (/\b(?:how much|what is (?:my|the|our) balance|how many|order status|where is (?:my|our|the) order|has (?:my|our|the) order|look up|check (?:my|our|the) balance|tell me (?:my|our|the) balance|approve|cancel|send|book|pay|create)\b/u.test(q)
       ||/\b(?:kiasi gani|hali ya agizo|agizo langu liko wapi|agizo limefika|angalia salio|futa|idhinisha|tuma|lipia|unda)\b/u.test(q)
       || /(?:\p{N}|@)/u.test(q))
    return 'data';
  return 'guide';
}
