const el = id => document.getElementById(id);
let token, selected, accepted, busy=false, refreshBusy=false;
const drafts=new Map();
const retries=new Map();
async function api(path,data) {
  const headers=token?{Authorization:'Bearer '+token}:{};
  if (data) headers['Content-Type']='application/json';
  const response=await fetch('/api/'+path,{method:data?'POST':'GET',headers,body:data&&JSON.stringify(data),signal:AbortSignal.timeout(2500)});
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}
const thread=(id,action)=>'conversation/'+id+(action?'/'+action:'');
function select(id) {
  if (busy || id===selected) return;
  if (selected) drafts.set(selected,el('draft').value);
  selected=id;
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
  try {
    const {conversations}=await api('inbox');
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
    if (!active) return;
    if (!busy) accepted=active.assigned;
    el('accept').hidden=accepted||active.claimed;
    el('reply').hidden=!accepted;
    if (!accepted) return;
    const id=active.id;
    const {messages}=await api(thread(id));
    if (selected!==id) return;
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
  } catch {
    if (!busy) el('status').textContent='Local service unavailable. Unconfirmed replies are not marked delivered.';
  } finally {refreshBusy=false;}
}
el('login').addEventListener('submit',async e=>{
  e.preventDefault();
  try {
    ({token}=await api('login',{passcode:el('code').value}));
    el('code').value='';
    el('login').hidden=true;
    el('workspace').hidden=false;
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
setInterval(refresh,500);
