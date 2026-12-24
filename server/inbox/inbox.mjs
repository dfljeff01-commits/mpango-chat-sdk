const el = id => document.getElementById(id);
const key='mpango-local-inbox-v1';
const read=()=>{try{return JSON.parse(sessionStorage.getItem(key));}catch{return null;}};
let session=read(), token=session?.token, selected=session?.selected, accepted, busy=false, refreshBusy=false;
function remember() {
  if (token) sessionStorage.setItem(key,JSON.stringify({token,selected}));
  else sessionStorage.removeItem(key);
}
function signedIn(info) {
  el('identity').textContent=info.org+' · '+info.identity;
  el('login').hidden=true;
  el('workspace').hidden=false;
  if (selected) el('current').textContent='Selected '+selected;
}
function signedOut(text) {
  token=undefined;
  selected=undefined;
  accepted=false;
  busy=false;
  drafts.clear();
  retries.clear();
  remember();
  el('draft').value='';
  el('draft').readOnly=false;
  el('reply').querySelector('button').disabled=false;
  el('reply').hidden=true;
  el('accept').disabled=false;
  el('accept').hidden=true;
  el('current').textContent='No conversation selected';
  el('messages').replaceChildren();
  el('conversations').replaceChildren();
  el('identity').textContent='';
  el('workspace').hidden=true;
  el('login').hidden=false;
  el('status').textContent=text;
}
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
  selected=id;
  remember();
  accepted=false;
  el('draft').value=drafts.get(id)??'';
  el('messages').replaceChildren();
  el('reply').hidden=true;
  el('accept').hidden=true;
  el('current').textContent='Selected '+id;
}
async function refresh() {
  if (!token || refreshBusy) return;
  refreshBusy=true;
  const activeToken=token;
  try {
    const {conversations}=await api('inbox');
    if (activeToken!==token) return;
    const list=el('conversations');
    // Keep controls stable while polling so clicks and keyboard focus survive updates.
    for (const c of conversations) {
      let entry=document.getElementById('c-'+c.id);
      if (!entry) {
        entry=document.createElement('li');
        entry.id='c-'+c.id;
        const button=document.createElement('button');
        button.type='button';
        button.addEventListener('click',()=>select(c.id));
        entry.append(button);
        list.append(entry);
      }
      entry.firstChild.textContent=c.app+' · '+c.id+' · Unread '+c.unread+(c.claimed&&!c.assigned?' · Assigned to another agent':'');
    }
    for (const e of [...list.children]) if (!conversations.some(c=>'c-'+c.id===e.id)) e.remove();
    const active=conversations.find(c=>c.id===selected);
    if (!active) {
      if (selected) {
        selected=undefined;
        accepted=false;
        drafts.clear();retries.clear();
        el('draft').value='';
        el('messages').replaceChildren();
        el('current').textContent='No conversation selected';
        el('reply').hidden=true;
        el('accept').hidden=true;
        remember();
      }
      return;
    }
    if (!busy) accepted=active.assigned;
    el('accept').hidden=accepted||active.claimed;
    el('reply').hidden=!accepted;
    if (!accepted) return;
    const id=active.id;
    const {messages}=await api(thread(id));
    if (selected!==id || token!==activeToken) return;
    const listMessages=el('messages');
    const pending=[];
    for (const m of messages) {
      let item=document.getElementById('m-'+m.id);
      if (!item) {
        item=document.createElement('li');
        item.id='m-'+m.id;
        listMessages.append(item);
      }
      const label=(m.role==='agent'?'You: ':'Visitor: ')+m.text+
        (m.role==='agent'?(m.displayed?' · Displayed to visitor':' · Accepted by local service'):'');
      if (item.textContent!==label) item.textContent=label;
      if (m.role==='visitor'&&!m.displayed) pending.push(m.id);
    }
    if (pending.length&&!document.hidden) await api(thread(id,'seen'),{ids:pending});
  } catch (err) {
    if (token!==activeToken) return;
    if (err.status===401) signedOut('Session expired. Sign in again.');
    else if (!busy) el('status').textContent='Local service unavailable. Unconfirmed replies are not marked delivered.';
  } finally {refreshBusy=false;}
}
el('login').addEventListener('submit',async e=>{
  e.preventDefault();
  try {
    const result=await api('login',{passcode:el('code').value});
    token=result.token;
    remember();
    el('code').value='';
    signedIn(result);
    el('status').textContent='';
    await refresh();
  } catch {el('status').textContent='Could not sign in. Check the local service and demo code.';}
});
el('accept').addEventListener('click',async ()=>{
  if (busy||!selected) return;
  busy=true;
  el('accept').disabled=true;
  try {await api(thread(selected,'take'),{}); accepted=true; el('status').textContent='Conversation accepted.';}
  catch {el('status').textContent='Could not accept the conversation.';}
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
  el('status').textContent='Sending…';
  try {
    await api(thread(id,'message'),{text,requestId});
    retries.delete(id);
    draft.value='';
    el('status').textContent='Reply accepted by local service.';
  } catch {el('status').textContent='Reply unconfirmed. Draft kept; not marked delivered.';}
  finally {busy=false; draft.readOnly=false; button.disabled=false; await refresh();}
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
async function restore() {
  if (!token || !el('workspace').hidden) return;
  const prior=token;
  try {
    const info=await api('agent');
    if (prior===token) {signedIn(info);await refresh();}
  } catch (err) {
    if (prior!==token) return;
    if (err.status===401) signedOut('Session expired. Sign in again.');
    else el('status').textContent='Local service unavailable. Waiting to restore your session.';
  }
}
const login=e=>{if(token&&el('workspace').hidden){e.preventDefault();e.stopImmediatePropagation();}};
el('login').addEventListener('submit',login,true);
setInterval(()=>{if (el('workspace').hidden) void restore(); else void refresh();},500);
void restore();
