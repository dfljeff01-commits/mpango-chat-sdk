const el = id => document.getElementById(id);
const sw={
  "MPANGO CHAT agent inbox":"Kikasha cha wahudumu cha MPANGO CHAT",
  "Local demo · Fake data only":"Onyesho la ndani · Data ya kubuni tu",
  "Trial inquiry":"Ombi la jaribio", "Trial source":"Chanzo cha ombi", "Trial topic":"Mada ya jaribio",
  "Product overview":"Muhtasari wa bidhaa", "Catalog":"Katalogi", "Orders":"Maagizo",
  "Mark followed up":"Weka alama kuwa limefuatiliwa", "Followed up":"Limefuatiliwa",
  "Automatic conversations (not in the human queue)":"Mazungumzo otomatiki (hayapo kwenye foleni ya mhudumu)",
  "Original seat":"Mhudumu wa awali",
  "Take trial review":"Pokea ukaguzi wa ombi",
  "Transfer inquiry":"Hamisha ombi",
  "Archive reason":"Sababu ya kuhifadhi",
  "Choose a reason":"Chagua sababu",
  "Archive inquiry":"Hifadhi ombi",
  "Closed chat; no reply channel":"Mazungumzo yamefungwa; hakuna njia ya kujibu",
  "Duplicate inquiry":"Ombi limerudiwa",
  "No further local action needed":"Hakuna hatua nyingine inayohitajika hapa",
  "Archived inquiry":"Ombi limehifadhiwa",
  "Owner":"Mhusika", "Last handled (UTC)":"Mara ya mwisho kushughulikiwa (UTC)",
  "Not recorded":"Haijarekodiwa",
  "Ending the conversation keeps this inquiry pending. It does not mark it followed up.":"Kufunga mazungumzo kunaacha ombi likisubiri. Hakuliweki kuwa limefuatiliwa.",
  "Chat is closed. Review the prior reply, transfer this inquiry, or archive with a reason. No outside contact.":"Mazungumzo yamefungwa. Kagua jibu la awali, hamisha ombi au lihifadhi kwa sababu. Hakuna mawasiliano ya nje.",
  "Chat is closed. Transfer this inquiry or archive with a reason. No outside contact.":"Mazungumzo yamefungwa. Hamisha ombi au lihifadhi kwa sababu. Hakuna mawasiliano ya nje.",
  "Replies are only in this chat. No outside contact.":"Majibu ni hapa tu. Hakuna mawasiliano ya nje.",
  "Archive not confirmed. Try again.":"Uhifadhi haujathibitishwa. Jaribu tena.",
  "Conversation not available under this sign-in.":"Mazungumzo hayapatikani kwa akaunti hii.",
  "Previous site: internal handling only. Replies are unavailable.":"Tovuti ya awali: shughulikia ombi ndani tu. Huwezi kutuma majibu.",
  "Follow-up not confirmed. Try again.":"Ufuatiliaji haujathibitishwa. Jaribu tena.",
  "Language":"Lugha", "Demo sign-in code":"Msimbo wa kuingia wa onyesho", "Sign in":"Ingia",
  "Sign out":"Ondoka", "Conversations":"Mazungumzo", "No conversation selected":"Hakuna mazungumzo yaliyochaguliwa",
  "Automated assistant: ":"Msaidizi otomatiki: ", "Source":"Chanzo", "Human support requested.":"Mgeni ameomba msaada wa mhudumu.",
  "Agent took over.":"Mhudumu amechukua mazungumzo.",
  "Selected":"Yaliyochaguliwa", "Accept conversation":"Pokea mazungumzo", "Conversation messages":"Ujumbe wa mazungumzo",
  "Reply":"Jibu", "Send reply":"Tuma jibu", "You: ":"Wewe: ", "Other agent: ":"Mhudumu mwingine: ", "Agent: ":"Mhudumu: ", "Visitor: ":"Mgeni: ",
  "Unread":"Hazijasomwa", "Assigned to another agent":"Yamekabidhiwa mhudumu mwingine",
  "Displayed to visitor":"Umeonyeshwa kwa mgeni", "Accepted by local service":"Umepokelewa na huduma ya ndani",
  "Transfer to":"Hamishia kwa", "Transfer conversation":"Hamisha mazungumzo",
  "End conversation":"Funga mazungumzo", "Choose an agent":"Chagua mhudumu",
  "Transferring. Wait for confirmation before selecting another conversation.":"Inahamisha. Subiri uthibitisho kabla ya kuchagua mazungumzo mengine.",
  "Closing. Wait for confirmation before selecting another conversation.":"Inafunga. Subiri uthibitisho kabla ya kuchagua mazungumzo mengine.",
  "Conversation transferred.":"Mazungumzo yamehamishwa.", "Conversation ended.":"Mazungumzo yamefungwa.",
  "Could not update the conversation.":"Imeshindikana kusasisha mazungumzo.",
  "Local service unavailable. Unconfirmed replies are not marked delivered.":"Huduma ya ndani haipatikani. Majibu yasiyothibitishwa hayajawekwa alama ya kufikishwa.",
  "Local service unavailable. Waiting to restore your session.":"Huduma ya ndani haipatikani. Inasubiri kurejesha kipindi chako.",
  "Could not sign in. Check the local service and demo code.":"Imeshindikana kuingia. Kagua huduma ya ndani na msimbo.",
  "Conversation accepted.":"Mazungumzo yamepokelewa.", "Could not accept the conversation.":"Imeshindikana kupokea mazungumzo.",
  "Signing in…":"Inaingia…", "Restoring your session…":"Inarejesha kipindi chako…",
  "Could not restore this session. Retry or sign in again.":"Kipindi hakijarejeshwa. Jaribu tena au ingia upya.",
  "Retry session recovery":"Jaribu kurejesha tena", "Use a different sign-in":"Ingia kwa akaunti tofauti",
  "Sending…":"Inatuma…", "Reply accepted by local service.":"Huduma ya ndani imepokea jibu.",
  "Reply unconfirmed. Draft kept; not marked delivered.":"Jibu halijathibitishwa. Rasimu imehifadhiwa; halijawekwa alama ya kufikishwa.",
  "Session expired. Sign in again.":"Kipindi kimeisha. Ingia tena.", "Signed out.":"Umeondoka.",
  "Signed out here. The offline service could not confirm revocation.":"Umeondoka hapa. Huduma haikuweza kuthibitisha ubatilishaji."
};
let lang=sessionStorage.getItem('mpango-agent-language')==='sw'?'sw':'en';
let statusKey='', threadKey='';
const tr=k=>lang==='sw'?(sw[k]??k):k;
function say(k) {statusKey=k;el('status').textContent=tr(k);}
let reasonKey='';
function showReason(key){
  reasonKey=key;
  const node=el('takeover-reason');
  node.hidden=!key;
  const text=tr(key);
  if(node.textContent!==text)node.textContent=text;
}
function threadStatus(k) {threadKey=k;el('thread-status').textContent=tr(k);}
function localize() {
  localizeCallbacks();
  document.documentElement.lang=lang;
  el('language').value=lang;
  document.querySelector('h1').textContent=tr('MPANGO CHAT agent inbox');
  document.querySelector('body > p').textContent=tr('Local demo · Fake data only');
  for (const [sel,label] of Object.entries({
    '#automatic-heading':'Automatic conversations (not in the human queue)',
    '#locale-label':'Language','#login button':'Sign in','#logout':'Sign out','#workspace h2':'Conversations',
    '#accept':'Accept conversation','#reply button':'Send reply','#recipient-label':'Transfer to',
    '#transfer':'Transfer conversation','#end':'End conversation',
    '#restore-retry':'Retry session recovery','#restore-exit':'Use a different sign-in'
  })) document.querySelector(sel).textContent=tr(label);
  el('code').labels[0].firstChild.nodeValue=tr('Demo sign-in code')+' ';
  el('draft').labels[0].firstChild.nodeValue=tr('Reply')+' ';
  el('messages').setAttribute('aria-label',tr('Conversation messages'));
  el('current').textContent=selected?tr('Selected')+' '+selected:tr('No conversation selected');
  if(el('recipient').firstChild) el('recipient').firstChild.textContent=tr('Choose an agent');
  say(statusKey);threadStatus(threadKey);showReason(reasonKey);
}
const key='mpango-local-inbox-v1';
const read=()=>{try{return JSON.parse(sessionStorage.getItem(key));}catch{return null;}};
let session=read(), token=session?.token, selected=session?.selected, accepted, busy=false, refreshBusy=false;
let lifecyclePending=false, selectionRevision=0;
function lockConversationChoices(locked){
  for(const button of document.querySelectorAll('#conversations button, #auto-conversations button'))button.disabled=locked;
}
function remember() {
  if (token) sessionStorage.setItem(key,JSON.stringify({token,selected}));
  else sessionStorage.removeItem(key);
}
function signedIn(info) {
  el('recovery-actions').hidden=true;
  el('identity').textContent=info.org+' · '+info.identity;
  el('login').hidden=true;
  el('workspace').hidden=false;
  if (selected) el('current').textContent=tr('Selected')+' '+selected;
}
function signedOut(text) {
  el('recovery-actions').hidden=true;
  resetCallbacks();
  token=undefined;
  selected=undefined;
  accepted=false;
  busy=false;lifecyclePending=false;selectionRevision++;
  drafts.clear();
  retries.clear();
  remember();
  el('draft').value='';
  el('draft').readOnly=false;
  el('reply').querySelector('button').disabled=false;
  el('reply').hidden=true;
  el('trial-case').hidden=true;
  el('accept').disabled=false;
  el('accept').hidden=true;
  el('current').textContent=tr('No conversation selected');
  el('messages').replaceChildren();
  el('conversations').replaceChildren();
  el('auto-conversations').replaceChildren();el('automatic').hidden=true;
  el('identity').textContent='';
  el('workspace').hidden=true;
  el('login').hidden=false;
  el('actions').hidden=true;el('trial-case').hidden=true;threadStatus('');showReason('');say(text);
}
const link=new URL(location.href);
let requested=link.searchParams.get('conversation');
if(!/^[a-f0-9-]{36}$/.test(requested??''))requested=null;
const archiveReasons={no_reply_channel:'Closed chat; no reply channel',duplicate:'Duplicate inquiry',no_action:'No further local action needed'};
const drafts=new Map();
const retries=new Map();
async function api(path,data) {
  const headers=token?{Authorization:'Bearer '+token}:{};
  if (data) headers['Content-Type']='application/json';
  const response=await fetch('/api/'+path,{method:data?'POST':'GET',headers,body:data&&JSON.stringify(data),signal:AbortSignal.timeout(2500)});
  if (!response.ok) throw Object.assign(new Error('Request failed'),{status:response.status});
  return response.json();
}
const thread=(id,action)=>'conversation/'+id+(action?'/'+action:'');
function select(id) {
  if (busy || id===selected) return;
  if (selected) drafts.set(selected,el('draft').value);
  selected=id;selectionRevision++;
  remember();
  accepted=false;
  el('draft').value=drafts.get(id)??'';
  el('archive-reason').value='';
  el('recipient').value='';
  el('messages').replaceChildren();
  el('actions').hidden=true;el('trial-case').hidden=true;threadStatus('');showReason('');
  el('reply').hidden=true;
  el('accept').hidden=true;
  el('current').textContent=tr('Selected')+' '+id;
}
async function refresh() {
  if(token&&!el('callbacks').hidden)void refreshCallbacks();
  if (!token || refreshBusy || lifecyclePending) return;
  refreshBusy=true;
  const activeToken=token;
  const atStart=selectionRevision;
  try {
    const {conversations}=await api('inbox');
    if (activeToken!==token || lifecyclePending || atStart!==selectionRevision) return;
    const list=el('conversations'), automatic=el('auto-conversations');
    // Keep controls stable while polling so clicks and keyboard focus survive updates.
    for (const c of conversations) {
      let entry=document.getElementById('c-'+c.id);
      if (!entry) {
        entry=document.createElement('li');
        entry.id='c-'+c.id;
        const button=document.createElement('button');
        button.type='button';
        button.disabled=lifecyclePending;
        button.addEventListener('click',()=>select(c.id));
        entry.append(button);
        (c.autoOnly?automatic:list).append(entry);
      }
      const destination=c.autoOnly?automatic:list;
      if(entry.parentNode!==destination)destination.append(entry);
      entry.firstChild.textContent=c.app+' · '+c.id+' · '+tr('Unread')+' '+c.unread+(c.hasTrial?' · '+tr('Trial inquiry'):'')+(c.closed?' · '+tr('Conversation ended.'):c.claimed&&!c.assigned?' · '+tr('Assigned to another agent'):c.humanRequested?' · '+tr('Human support requested.'):'');
    }
    for (const e of [...list.children,...automatic.children]) if (!conversations.some(c=>'c-'+c.id===e.id)) e.remove();
    el('automatic').hidden=!automatic.children.length;
    if(requested){
      const id=requested;requested=null;
      link.searchParams.delete('conversation');history.replaceState(null,'',link);
      if(conversations.some(c=>c.id===id))select(id);
      else say('Conversation not available under this sign-in.');
    }
    const active=conversations.find(c=>c.id===selected);
    if (!active) {
      if (selected) {
        selected=undefined;
        accepted=false;
        drafts.clear();retries.clear();
        el('draft').value='';
        el('messages').replaceChildren();
        el('current').textContent=tr('No conversation selected');
        el('reply').hidden=true;
        el('trial-case').hidden=true;
        el('accept').hidden=true;
        remember();
      }
      return;
    }
    if (!busy) accepted=active.assigned;
    el('accept').hidden=accepted||active.claimed||(active.closed&&!active.trialPending);
    el('accept').textContent=tr(active.closed?'Take trial review':'Accept conversation');
    el('reply').hidden=!accepted||active.closed||active.formerSite===true;
    if(!accepted||!active.assigned)el('actions').hidden=true;
    if (!active.assigned) {
      el('trial-case').hidden=true;
      el('messages').replaceChildren();
      if(active.claimed||active.closed){
        drafts.delete(active.id);retries.delete(active.id);el('draft').value='';
      }
      showReason('');
      threadStatus(active.closed?'Conversation ended.':active.claimed?'Assigned to another agent':'');
      return;
    }
    const id=active.id, detailRevision=selectionRevision;
    const {messages,recipients,closed,transfers,takeoverReason,trial,appDisabled,formerSite}=await api(thread(id));
    if (selected!==id || token!==activeToken || lifecyclePending || detailRevision!==selectionRevision) return;
    threadStatus(closed?'Conversation ended.':formerSite?'Previous site: internal handling only. Replies are unavailable.':transfers?'Conversation transferred.':'');
    if(formerSite)el('reply').hidden=true;
    showReason(takeoverReason==='visitor_request'?'Human support requested.':takeoverReason==='agent_takeover'?'Agent took over.':'');
    el('trial-case').hidden=!trial;
    el('actions').hidden=appDisabled||(closed&&!(trial?.pending&&recipients.length));
    el('end').hidden=closed;
    el('transfer').textContent=tr(closed?'Transfer inquiry':'Transfer conversation');
    el('trial-close-warning').hidden=closed||!trial?.pending;
    el('trial-close-warning').textContent=tr('Ending the conversation keeps this inquiry pending. It does not mark it followed up.');
    if(trial){
      const topic={overview:'Product overview',catalog:'Catalog',orders:'Orders'}[trial.topic];
      el('trial-details').textContent=tr('Trial source')+': '+trial.source+' · '+tr('Trial topic')+': '+tr(topic);
      el('trial-followed').hidden=!trial.followedUp;
      el('trial-followed').textContent=tr('Followed up');
      el('trial-follow').hidden=appDisabled||formerSite||!trial.pending||!trial.canFollow;
      el('trial-owner').textContent=tr('Owner')+': '+trial.owner+' · '+tr('Last handled (UTC)')+': '+(trial.handledAt??tr('Not recorded'));
      el('trial-next').textContent=tr(closed&&trial.pending?
        (trial.canFollow&&!formerSite?'Chat is closed. Review the prior reply, transfer this inquiry, or archive with a reason. No outside contact.':'Chat is closed. Transfer this inquiry or archive with a reason. No outside contact.'):
        formerSite?'Previous site: internal handling only. Replies are unavailable.':'Replies are only in this chat. No outside contact.');
      const archived=el('trial-archived');
      archived.hidden=!trial.archived;
      if(trial.archived)archived.textContent=tr('Archived inquiry')+' · '+trial.archived.agentId+' · '+trial.archived.at+' · '+tr(archiveReasons[trial.archived.reason]);
      el('trial-archive-form').hidden=appDisabled||!closed||!trial.pending;
      el('archive-label').textContent=tr('Archive reason');
      el('archive-button').textContent=tr('Archive inquiry');
      for(const option of el('archive-reason').options)option.textContent=tr(archiveReasons[option.value]??'Choose a reason');
      el('trial-follow').textContent=tr('Mark followed up');
    }
    const picker=el('recipient');
    if(JSON.stringify([...picker.options].slice(1).map(o=>o.value))!==JSON.stringify(recipients)||!picker.options.length){
      const prior=picker.value;
      picker.replaceChildren(new Option(tr('Choose an agent'),''),
        ...recipients.map(id=>new Option(id,id)));
      if(recipients.includes(prior)) picker.value=prior;
    }
    const listMessages=el('messages');
    const pending=[];
    for (const m of messages) {
      let item=document.getElementById('m-'+m.id);
      if (!item) {
        item=document.createElement('li');
        item.id='m-'+m.id;
        listMessages.append(item);
      }
      const label=tr(m.role==='assistant'?'Automated assistant: ':m.role==='agent'?(m.author==='self'?'You: ':m.author==='other'?'Other agent: ':'Agent: '):'Visitor: ')+m.text+
        (m.role==='agent'?(' · '+tr(m.displayed?'Displayed to visitor':'Accepted by local service')+(m.author==='other'&&m.originalSeat?' · '+tr('Original seat')+': '+m.originalSeat:'')):m.role==='assistant'&&m.source?' · '+tr('Source')+': '+m.source+' (v'+m.version+')':'');
      if (item.textContent!==label) item.textContent=label;
      if (m.role==='visitor'&&!m.displayed) pending.push(m.id);
    }
    if (pending.length&&!document.hidden) await api(thread(id,'seen'),{ids:pending});
  } catch (err) {
    if (token!==activeToken) return;
    if (err.status===401) signedOut('Session expired. Sign in again.');
    else if (!busy) say('Local service unavailable. Unconfirmed replies are not marked delivered.');
  } finally {refreshBusy=false;}
}
let loggingIn=false, restoring=false;
el('login').addEventListener('submit',async e=>{
  e.preventDefault();
  if(loggingIn||restoring||token) return;
  loggingIn=true;
  const button=el('login').querySelector('button');
  button.disabled=true;
  el('code').readOnly=true;
  say('Signing in…');
  try {
    const result=await api('login',{passcode:el('code').value});
    token=result.token;
    remember();
    el('code').value='';
    signedIn(result);
    say('');
    await refresh();
  } catch {say('Could not sign in. Check the local service and demo code.');}
  finally{loggingIn=false;button.disabled=false;el('code').readOnly=false;}
});
el('accept').addEventListener('click',async ()=>{
  if (busy||!selected) return;
  busy=true;
  el('accept').disabled=true;
  try {await api(thread(selected,'take'),{}); accepted=true; say('Conversation accepted.');}
  catch {say('Could not accept the conversation.');}
  finally {busy=false; el('accept').disabled=false; await refresh();}
});
el('reply').addEventListener('submit',async e=>{
  e.preventDefault();
  if (busy||!accepted||!selected) return;
  const id=selected,draft=el('draft'),text=draft.value;
  if (!text.trim()) return;
  const requestId=retries.get(id)?.text===text?retries.get(id).requestId:crypto.randomUUID();
  retries.set(id,{text,requestId});
  busy=true;
  draft.readOnly=true;
  const button=el('reply').querySelector('button');
  button.disabled=true;
  say('Sending…');
  try {
    await api(thread(id,'message'),{text,requestId});
    retries.delete(id);
    draft.value='';
    say('Reply accepted by local service.');
  } catch {say('Reply unconfirmed. Draft kept; not marked delivered.');}
  finally {busy=false; draft.readOnly=false; button.disabled=false; await refresh();}
});
async function lifecycle(action) {
  if(busy||!selected||!accepted) return;
  const data=action==='transfer'?{recipient:el('recipient').value}:{};
  if(action==='transfer'&&!data.recipient) return;
  const id=selected, actor=token;
  busy=true;lifecyclePending=true;selectionRevision++;
  lockConversationChoices(true);
  el('transfer').disabled=el('end').disabled=true;
  el('recipient').disabled=true;
  say(action==='transfer'?'Transferring. Wait for confirmation before selecting another conversation.':'Closing. Wait for confirmation before selecting another conversation.');
  try{
    await api(thread(id,action),data);
    if(token!==actor||selected!==id)return;
    el('reply').hidden=true;
    el('actions').hidden=true;
    drafts.delete(id);retries.delete(id);el('draft').value='';
    if(action==='transfer'){accepted=false;el('messages').replaceChildren();}
    say(action==='transfer'?'Conversation transferred.':'Conversation ended.');
  }catch{if(token===actor&&selected===id)say('Could not update the conversation.');}
  finally{
    busy=false;lifecyclePending=false;selectionRevision++;
    el('transfer').disabled=el('end').disabled=false;
    el('recipient').disabled=false;
    lockConversationChoices(false);
    await refresh();
  }
}
el('transfer').addEventListener('click',()=>void lifecycle('transfer'));
el('end').addEventListener('click',()=>void lifecycle('close'));
el('language').addEventListener('change',e=>{
  lang=e.target.value;sessionStorage.setItem('mpango-agent-language',lang);localize();void refresh();
});
el('logout').addEventListener('click',async()=>{
  if (!token||busy) return;
  busy=true;
  el('logout').disabled=true;
  try { await api('logout',{}); signedOut('Signed out.'); }
  catch (err) {
    signedOut(err.status===401?'Signed out.':'Signed out here. The offline service could not confirm revocation.');
  } finally {el('logout').disabled=false;}
});
const cbWords={
  list:['Callback work list','Orodha ya ufuatiliaji'], shop:['Shop','Duka'],app:['Application','Programu'],
  state:['Status','Hali'],owner:['Owner','Mhudumu'],all:['All','Zote'],unassigned:['Unassigned','Haijapangiwa'],
  pending:['Pending','Inasubiri'],not_reached:['Not reached','Hakupatikana'],contacted:['Contacted','Amewasiliana'],
  resolved:['Resolved','Imetatuliwa'],archived:['Archived','Imehifadhiwa'],phone:['Phone','Simu'],in_person:['In person','Ana kwa ana'],
  reveal:['Show contact details','Onyesha mawasiliano'],hide:['Hide contact details','Ficha mawasiliano'],
  action:['Action','Kitendo'],choose:['Choose an action','Chagua kitendo'],save:['Save callback action','Hifadhi kitendo'],
  claim:['Take ownership','Chukua jukumu'],transfer:['Transfer to','Hamishia kwa'],archive:['Archive','Hifadhi'],
  duplicate:['Duplicate','Nakala'],withdrawn:['Withdrawn','Imeondolewa'],no_further_action:['No further action','Hakuna hatua nyingine'],
  saved:['Saved.','Imehifadhiwa.'], stale:['Request changed. Review the current details.','Ombi limebadilika. Kagua maelezo ya sasa.'],
  failed:['Save not confirmed. Retry the same action.','Hifadhi haijathibitishwa. Jaribu tena kitendo kilekile.'],
  empty:['No callback requests match.','Hakuna maombi yanayolingana.']
};
const cbTr=k=>cbWords[k]?.[lang==='sw'?1:0]??k;
const filters=['shop','app','state','owner'];
let cbRows=[],cbDetail,cbRead=false,cbWrite=false,cbReveal=false,cbRetry,cbSelected,cbContact,cbSelectionVersion=0;
function localizeCallbacks(){
  for(const [id,key] of [['callbacks-toggle','list'],['cb-shop-label','shop'],['cb-app-label','app'],['cb-state-label','state'],['cb-owner-label','owner'],['cb-action-text','action'],['cb-save','save']])
    el(id).textContent=cbTr(key);
  if(!el('callbacks').hidden){renderCallbackList();renderCallbackDetail();}
}
function clearCallbackSelection(){
  cbSelectionVersion++;
  cbDetail=cbSelected=cbRetry=cbContact=undefined;
  cbReveal=false;renderCallbackDetail();
}
function resetCallbacks(){
  cbSelectionVersion++;
  cbRows=[];cbDetail=cbSelected=cbRetry=undefined;cbReveal=false;cbContact=undefined;
  el('callbacks').hidden=true;el('callbacks-toggle').setAttribute('aria-expanded','false');
  for(const key of filters)el('cb-'+key).replaceChildren();
  el('cb-status').textContent='';el('cb-results').replaceChildren();renderCallbackDetail();
}
function option(value,label){
  const item=document.createElement('option');item.value=value;item.textContent=label;return item;
}
function renderCallbackList(){
  for(const key of filters){
    const select=el('cb-'+key), old=select.value;
    const values=[...new Set([...cbRows.map(r=>(key==='state'?r.status:r[key])??'unassigned'),
      ...(key==='owner'?['unassigned']:[]),...(old?[old]:[])])].sort();
    select.replaceChildren(option('',cbTr('all')),...values.map(x=>option(x,cbTr(x))));
    if(values.includes(old))select.value=old;
  }
  const values=Object.fromEntries(filters.map(k=>[k,el('cb-'+k).value]));
  const matches=cbRows.filter(r=>filters.every(k=>!values[k]||values[k]===((k==='state'?r.status:r[k])??'unassigned')));
  if(cbSelected&&!matches.some(row=>row.receipt===cbSelected))clearCallbackSelection();
  el('cb-results').replaceChildren();
  for(const row of matches){
    const li=document.createElement('li'), button=document.createElement('button');button.type='button';
    button.dataset.receipt=row.receipt;button.textContent=row.receipt+' · '+row.app+' · '+cbTr(row.status);
    button.disabled=cbWrite;button.setAttribute('aria-pressed',String(cbSelected===row.receipt));
    button.addEventListener('click',()=>{
      cbSelectionVersion++;cbSelected=row.receipt;cbReveal=false;cbContact=undefined;cbDetail=cbRetry=undefined;
      el('cb-status').textContent='';renderCallbackDetail();void refreshCallbacks();
    });
    li.append(button);el('cb-results').append(li);
  }
  if(!matches.length){const li=document.createElement('li');li.textContent=cbTr('empty');el('cb-results').append(li);}
}
function renderCallbackDetail(){
  const d=cbDetail;
  el('cb-details').hidden=!d;
  el('cb-info').textContent=d?[d.shop,d.app,cbTr(d.method),d.at,cbTr(d.status),d.owner??cbTr('unassigned')].join(' · '):'';
  el('cb-selected').textContent=d?.receipt??'';
  el('cb-private').textContent=d?.summary??'';
  el('cb-contact').textContent=cbReveal&&d?.mine?cbContact??'':'';
  el('cb-contact').hidden=!cbReveal||!d?.mine;
  el('cb-view-contact').hidden=!d?.mine;
  el('cb-view-contact').textContent=cbTr(cbReveal?'hide':'reveal');
  const history=el('cb-history');history.replaceChildren();
  for(const row of d?.history??[]){
    const li=document.createElement('li');li.textContent=[row.at,row.by,cbTr(row.action),row.value&&cbTr(row.value)].filter(Boolean).join(' · ');history.append(li);
  }
  const actions=el('cb-action'), old=actions.value;
  const options=[option('',cbTr('choose'))];
  if(d&&d.status!=='archived'){
    if(!d.owner)options.push(option('claim',cbTr('claim')));
    if(d.mine){
      for(const seat of d.seats.filter(x=>x!==d.owner))options.push(option('transfer:'+seat,cbTr('transfer')+' '+seat));
      const next={pending:['not_reached','contacted'],not_reached:['not_reached','contacted'],contacted:['resolved']};
      for(const val of next[d.status]??[])options.push(option('result:'+val,cbTr(val)));
      for(const why of ['duplicate','withdrawn','no_further_action'])options.push(option('archive:'+why,cbTr('archive')+' · '+cbTr(why)));
    }
  }
  actions.replaceChildren(...options);
  if(options.some(x=>x.value===old))actions.value=old;
  el('cb-action-label').hidden=options.length===1;el('cb-save').hidden=options.length===1;
  el('cb-save').disabled=cbWrite;actions.disabled=cbWrite;
}
async function refreshCallbacks(){
  if(cbRead||cbWrite||!token||el('callbacks').hidden)return;
  cbRead=true;
  const who=token;
  try{
    const {items}=await api('callbacks');
    if(who!==token||el('callbacks').hidden)return;
    if(JSON.stringify(items)!==JSON.stringify(cbRows)){cbRows=items;renderCallbackList();}
    const selected=cbSelected;
    if(!selected)return;
    const latest=items.find(x=>x.receipt===selected);
    if(!latest){cbSelected=cbDetail=undefined;cbReveal=false;cbContact=undefined;renderCallbackDetail();return;}
    if(cbDetail?.revision===latest.revision&&cbDetail?.owner===latest.owner)return;
    const prior=cbDetail;
    cbDetail=undefined;cbReveal=false;cbContact=undefined;renderCallbackDetail();
    const selectionVersion=cbSelectionVersion;
    const d=await api('callbacks/'+selected);
    if(who===token&&selected===cbSelected&&selectionVersion===cbSelectionVersion&&!el('callbacks').hidden){
      if(prior&&prior.revision!==d.revision)el('cb-status').textContent=cbTr('stale');
      cbDetail=d;renderCallbackDetail();
    }
  }catch{
    if(cbDetail){cbDetail=undefined;cbReveal=false;cbContact=undefined;renderCallbackDetail();}
  }finally{cbRead=false;}
}
el('callbacks-toggle').addEventListener('click',()=>{
  if(!el('callbacks').hidden){resetCallbacks();return;}
  el('callbacks').hidden=false;el('callbacks-toggle').setAttribute('aria-expanded','true');
  localizeCallbacks();void refreshCallbacks();
});
for(const id of filters)el('cb-'+id).addEventListener('change',renderCallbackList);
el('cb-view-contact').addEventListener('click',async()=>{
  const who=token,d=cbDetail;
  if(cbReveal){cbReveal=false;cbContact=undefined;renderCallbackDetail();return;}
  if(!d?.mine)return;
  try{
    const value=await api('callbacks/'+d.receipt+'/contact');
    if(who===token&&d===cbDetail){cbContact=value.contact;cbReveal=true;renderCallbackDetail();}
  }catch{if(who===token){cbReveal=false;cbContact=undefined;el('cb-status').textContent=cbTr('stale');void refreshCallbacks();}}
});
el('cb-save').addEventListener('click',async()=>{
  const d=cbDetail, who=token, choice=el('cb-action').value;
  if(!d||!choice||cbWrite)return;
  const [action,value]=choice.split(':');
  if(!cbRetry||cbRetry.id!==d.receipt||cbRetry.revision!==d.revision||cbRetry.action!==action||cbRetry.value!==(value??null))
    cbRetry={id:d.receipt,revision:d.revision,action,value:value??null,requestId:crypto.randomUUID()};
  cbWrite=true;renderCallbackDetail();
  try{
    await api('callbacks/'+d.receipt,cbRetry);
    if(token===who&&cbSelected===d.receipt){cbRetry=undefined;cbDetail=undefined;cbReveal=false;cbContact=undefined;renderCallbackDetail();el('cb-status').textContent=cbTr('saved');}
  }catch(error){
    if(token===who&&cbSelected===d.receipt){
      if(error.status===409||error.status===403){cbRetry=cbDetail=undefined;cbReveal=false;cbContact=undefined;renderCallbackDetail();el('cb-status').textContent=cbTr('stale');}
      else el('cb-status').textContent=cbTr('failed');
    }
  }finally{cbWrite=false;if(token===who){renderCallbackDetail();void refreshCallbacks();}}
});

localize();
async function restore() {
  if (!token || restoring || !el('workspace').hidden) return;
  restoring=true;
  const prior=token;
  el('login').hidden=true;
  el('recovery-actions').hidden=true;
  say('Restoring your session…');
  try {
    const info=await api('agent');
    if (prior===token) {
      signedIn(info);
      say('');
      await refresh();
    }
  } catch (err) {
    if (prior!==token) return;
    if (err.status===401) signedOut('Session expired. Sign in again.');
    else {
      say('Could not restore this session. Retry or sign in again.');
      el('recovery-actions').hidden=false;
    }
  } finally {restoring=false;}
}
el('restore-retry').addEventListener('click',()=>void restore());
el('restore-exit').addEventListener('click',async()=>{
  if (!token || restoring) return;
  restoring=true;
  el('recovery-actions').hidden=true;
  try {await api('logout',{});signedOut('Signed out.');}
  catch (err) {signedOut(err.status===401?'Signed out.':'Signed out here. The offline service could not confirm revocation.');}
  finally {restoring=false;}
});
setInterval(()=>{if (!el('workspace').hidden) void refresh();},500);
void restore();

el('trial-follow').addEventListener('click',async()=>{
  const button=el('trial-follow'),id=selected;
  if(!id||!accepted||button.disabled||button.hidden)return;
  button.disabled=true;
  try{await api(thread(id,'follow-up'),{});}
  catch{if(selected===id)say('Follow-up not confirmed. Try again.');}
  finally{button.disabled=false;void refresh();}
});

el('trial-archive-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const id=selected,button=el('archive-button'),form=e.currentTarget;
  if(!id||!accepted||busy||form.hidden)return;
  busy=true;button.disabled=true;
  try{await api(thread(id,'trial-archive'),{reason:el('archive-reason').value});}
  catch{if(selected===id)say('Archive not confirmed. Try again.');}
  finally{busy=false;button.disabled=false;await refresh();}
});
