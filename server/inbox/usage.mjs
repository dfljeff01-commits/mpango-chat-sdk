const kinds=['newConversations','waitingEntries','trialInquiries','followUps'];
const date=/^\d{4}-\d{2}-\d{2}$/;
function day(value){
  if(!date.test(value??''))return NaN;
  const n=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?n:NaN;
}
const first=(chat)=>chat.startedAt??chat.trial?.receivedAt;
export const trialPending=c=>Boolean(c.trial&&!c.trial.followedUp&&!c.trial.archived);
export const needsHuman=c=>Boolean(c.queuedAt||c.humanRequested||c.trial||c.assignedTo||(!c.startedAt&&c.messages.length));
export const hasActivity=c=>Boolean(c.messages.length||c.humanRequested||c.trial);
export function usageReport(state,org,query){
  const from=day(query.get('from')), to=day(query.get('to'));
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<from)
    return {error:'Choose a valid start and end date (UTC).'};
  const end=to+86400000, app=query.get('app')||'';
  const own=state.managedApps.filter(row=>row.org===org);
  if(app&&!own.some(row=>row.id===app))return {missing:true};
  const selected=new Map(own.filter(row=>!app||app===row.id).map(row=>[row.id,row]));
  const counts=Object.fromEntries(kinds.map(k=>[k,0]));
  const current={waiting:0,trialToFollow:0};
  let undated=0, archivedInRange=0, closedPending=0;
  const events=[], tasks=[];
  for(const c of Object.values(state.conversations)){
    const row=selected.get(c.app);
    if(c.org!==org||!row||!hasActivity(c))continue;
    const records={newConversations:first(c),waitingEntries:c.queuedAt,
      trialInquiries:c.trial?.receivedAt,followUps:c.trial?.followedUp?.at,archives:c.trial?.archived?.at};
    if(!records.newConversations||(needsHuman(c)&&!records.waitingEntries))undated++;
    for(const [type,at] of Object.entries(records)){
      if(!at)continue;
      const n=Date.parse(at);
      if(n>=from&&n<end){if(type==='archives')archivedInRange++;else counts[type]++;events.push({app:c.app,conversation:c.id,type,at,...(c.parent?{source:c.parent}:{})});}
    }
    const waiting=!c.closed&&!c.assignedTo&&needsHuman(c), trialToFollow=!c.closed&&trialPending(c);
    if(c.closed&&trialPending(c))closedPending++;
    if(waiting)current.waiting++;
    if(trialToFollow)current.trialToFollow++;
    // Keep open trial status visible after follow-up as well, without exposing text.
    if((c.closed&&!c.trial)||(!waiting&&!c.trial&&!c.assignedTo))continue;
    const reply=c.messages.findLast(m=>m.role==='agent');
    tasks.push({id:c.id,app:c.app,...(c.parent?{source:c.parent,formerSite:c.parent!==row.origin}:{}),waiting,trialToFollow,trial:Boolean(c.trial),closed:Boolean(c.closed),
      ...(c.trial?{pending:trialPending(c),archived:c.trial.archived??null,
        handledAt:c.trial.archived?.at??c.trial.followedUp?.at??c.trial.lastAction?.at??null}:{}),
      accepted:Boolean(c.assignedTo),replied:Boolean(reply),followedUp:Boolean(c.trial?.followedUp),
      displayed:Boolean(reply?.displayed),enabled:row.enabled,team:c.assignedTo??row.team,
      unread:c.messages.filter(m=>m.role==='visitor'&&!m.displayed).length});
  }
  tasks.sort((a,b)=>Number(b.waiting||b.trialToFollow)-Number(a.waiting||a.trialToFollow));
  events.sort((a,b)=>a.at.localeCompare(b.at)||a.conversation.localeCompare(b.conversation)||a.type.localeCompare(b.type));
  return {counts,current,events,tasks,undated,archivedInRange,closedPending};
}
