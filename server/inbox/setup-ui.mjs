const by=id=>document.getElementById(id);
const notice=text=>{by('notice').textContent=text;};
const session=()=>({controller:new AbortController(),token:undefined,routing:new Map(),routingViews:new Map(),cards:new Map(),editorSnapshots:new Map(),refreshTail:Promise.resolve(),handoff:null,availability:new Set()});
let scope=session();
const owns=owner=>owner===scope;
const createForm=by('create'), createSubmit=by('create-submit');
const guideKind=by('guide-kind');
const guideEntry=new URLSearchParams(location.search).get('guide')==='html';
const guideCopy={
  html:'Use the HTML snippet on a plain page. Keep its existing support link and form.',
  react:'Use the React snippet from the preview. Ask your maintainer to add it to the React site.',
  member:'Ask your host developer to verify signed-in accounts on the server before enabling. No anonymous fallback or trial inquiries.'
};
let guided=false, review=null;
function fieldError(field,message=''){
  const hint=by('create-'+field+'-error'), input=createForm.elements[field];
  hint.textContent=message;hint.hidden=!message;
  if(message)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
}
function clearCreateErrors(){for(const field of ['slug','origin','backup'])fieldError(field);}
function updateGuide(){
  const kind=guideKind.value;
  if(guided)createForm.elements.supportMode.value=kind==='member'?'member':'anonymous';
  by('guide-next').textContent=guideCopy[kind];
  by('guide-origin').hidden=kind!=='html';
  showSupportMode();
}
function reviewMode(data=null){
  review=data;
  by('create-fields').hidden=Boolean(data);
  by('guide-review').hidden=!data;
  guideKind.disabled=Boolean(data);
  by('guide-origin').disabled=Boolean(data);
  createSubmit.textContent=!guided?'Create preview':data?'Confirm and create preview':'Review configuration';
  if(!data){by('guide-summary').textContent='';by('guide-review-next').textContent='';return;}
  by('guide-summary').textContent=[data.title,data.slug,data.origin,'Primary: '+data.team,
    'Backup: '+(data.backup||'None'),data.locale==='sw'?'Kiswahili':'English',
    data.trial==='on'?'Trial inquiries enabled':'No trial inquiries'].join(' · ');
  by('guide-review-next').textContent=guideCopy[guideKind.value];
  by('guide-review-title').focus();
}
function setGuide(active,{focus=false}={}){
  if(active&&createForm.elements.supportMode.value==='member')guideKind.value='member';
  guided=active;
  by('guide').hidden=!active;
  by('guide-start').hidden=active;
  by('support-mode-label').hidden=active;
  if(!active)guideKind.value='html';
  reviewMode();
  updateGuide();
  if(focus)by(active?'guide-title':'guide-start').focus();
}
function resetCreate(){
  createForm.reset();
  clearCreateErrors();
  setGuide(false);
}
function validateGuide(values,owner){
  let origin;
  try{origin=new URL(values.origin);}catch{}
  if(!origin||origin.origin!==values.origin||origin.protocol!=='http:'||
      origin.hostname!=='127.0.0.1'||!origin.port||origin.origin===location.origin)
    return ['origin','Use the site address with its port, for example http://127.0.0.1:4198. Remove the path or trailing slash; do not use the setup page address.'];
  if(!/^[a-z][a-z0-9_-]{2,29}$/.test(values.slug))
    return ['slug','Use 3–30 lowercase letters, digits, hyphens or underscores. Start with a letter.'];
  if(owner.appIds?.has(owner.org+'_'+values.slug))
    return ['slug','That app ID is already in use. Enter a different ID.'];
  if(values.backup&&values.backup===values.team)
    return ['backup','Choose a different backup agent or select No backup.'];
  return null;
}
function showCreateError(field,message){
  reviewMode();
  fieldError(field,message);
  createForm.elements[field].focus();
}
by('guide-start').onclick=()=>{clearCreateErrors();setGuide(true,{focus:true});};
by('guide-exit').onclick=()=>{if(!createSubmit.disabled){resetCreate();by('guide-start').focus();}};
by('guide-edit').onclick=()=>{if(!createSubmit.disabled){reviewMode();createForm.elements.title.focus();}};
by('guide-origin').onclick=()=>{
  if(createSubmit.disabled||review)return;
  createForm.elements.origin.value='http://127.0.0.1:4198';fieldError('origin');
};
guideKind.onchange=updateGuide;
createForm.addEventListener('input',event=>{
  const field=event.target.name;
  if(['origin','slug','backup'].includes(field))fieldError(field);
  if(field==='team')fieldError('backup');
});
function showSupportMode(){
  const member=createForm.elements.supportMode.value==='member';
  by('member-note').hidden=!member;
  createForm.elements.trial.disabled=member;
  if(member)createForm.elements.trial.checked=false;
}
createForm.elements.supportMode.onchange=showSupportMode;

function signedOut(message){
  const previous=scope;
  scope=session();
  previous.controller.abort();
  closeIntegration();
  const form=by('create');
  resetCreate();
  createSubmit.disabled=false;
  form.elements.team.replaceChildren();
  form.elements.backup.replaceChildren();
  by('login').reset();
  by('login').querySelector('button').disabled=false;
  const filter=by('usage-filter');
  const today=new Date().toISOString().slice(0,10);
  filter.elements.app.replaceChildren();
  by('trial-filter').value='all';
  filter.elements.from.value=filter.elements.to.value=today;
  by('usage-data').replaceChildren();by('usage-status').textContent='';
  by('usage').hidden=true;by('usage-open').setAttribute('aria-expanded','false');
  resetInsights();
  by('shop').textContent='';by('apps').replaceChildren();
  by('workspace').hidden=true;by('login').hidden=false;
  notice(message);
}
async function api(owner,path,data){
  if(!owns(owner))throw Error('Setup session changed.');
  const headers=owner.token?{Authorization:'Bearer '+owner.token}:{};
  if(data)headers['Content-Type']='application/json';
  const response=await fetch('/api/setup/'+path,{method:data?'POST':'GET',headers,cache:'no-store',
    body:data&&JSON.stringify(data),signal:AbortSignal.any([owner.controller.signal,AbortSignal.timeout(2500)])});
  if(!owns(owner))throw Error('Setup session changed.');
  if(response.status===401&&owner.token){
    signedOut('Setup session expired. Sign in again.');
    throw Error('Setup session expired.');
  }
  const result=await response.json();
  if(!owns(owner))throw Error('Setup session changed.');
  if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});
  return result;
}
function el(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n;}
// A tracked editor belongs to exactly one app and this setup session. Keep its
// live DOM while dirty (including focus and selection), not a persisted draft.
function editorState(node,kind,version){
  const message=el('p');
  const conflict=el('p','This application changed since you started editing. Copy any edits you want to keep, then load current settings.');
  const discard=el('button','Discard edits and load current settings');discard.type='button';
  conflict.append(' ',discard);conflict.hidden=true;message.hidden=true;
  const wrapper=el('section');wrapper.append(message,conflict,node);
  let latest=version;
  const state={node:wrapper,version,busy:false,dirty:()=>false,blocked:()=>{
    if(conflict.hidden)return false;
    notice('Review the current settings before saving.');return true;
  }};
  state.track=form=>{
    const fields=[...form.querySelectorAll('input,select,textarea')];
    const baseline=fields.map(input=>input.value);
    state.dirty=()=>fields.some((input,i)=>input.value!==baseline[i]);
    const update=()=>{
      message.textContent='Unsaved '+kind+' edits. They are not live.';
      message.hidden=!state.dirty();
    };
    form.addEventListener('input',update);
    form.addEventListener('change',update);
    update();
  };
  state.submitted=()=>{state.dirty=()=>false;message.hidden=true;};
  state.acceptVersion=version=>{
    // A refresh may already have seen this save (or an even newer one).
    latest=Math.max(latest,version);state.version=version;
    conflict.hidden=version===latest;
  };
  state.keep=()=>state.dirty()||state.busy;
  state.check=(version,onDiscard)=>{
    latest=version;conflict.hidden=state.version===latest;
    discard.onclick=()=>{if(!state.busy)onDiscard();};
  };
  return state;
}
const revision=(row,kind)=>row[kind+'Revision']??0;
const editorFields={
  brand:['brandRevision','brandDraft','brandHistory'],
  knowledge:['knowledgeRevision','managedKnowledge','assistant']
};
// A list is one server snapshot, but each editor has its own revision.
// Remember only confirmed editor data, never input, and never replace the
// whole row with a mutation receipt: it may carry older routing or other data.
function confirmedEditors(owner,row,kinds=['brand','knowledge']){
  let known=owner.editorSnapshots.get(row.id);
  if(!known){known={};owner.editorSnapshots.set(row.id,known);}
  const current={...row};
  for(const kind of kinds){
    if(!known[kind]||revision(row,kind)>=revision(known[kind],kind)){
      known[kind]=Object.fromEntries(editorFields[kind].map(key=>[key,row[key]]));
    }
    Object.assign(current,known[kind]);
  }
  return current;
}
const brandLabels={title:'Brand name',en:'English welcome',sw:'Kiswahili welcome',color:'Theme color',dock:'Dock direction'};
function brandEditor(owner,initial,heading){
  let row=initial;
  const section=el('details'), summary=el('summary','Brand settings');
  section.append(summary);
  const editor=editorState(section,'brand',revision(row,'brand'));
  editor.viewing=()=>section.open;
  function render(){
    const current=row.brandHistory.at(-1);
    heading.textContent=current.values.title;
    const hint=el('p','Preview is private. Save draft before publishing. Visitors see published changes when they reload. Restoring a version keeps messages and receiving group unchanged.');
    const form=el('form'), inputs={};
    for(const key of Object.keys(brandLabels)){
      const label=el('label',brandLabels[key]+' ');
      const input=el(key==='dock'?'select':key==='title'||key==='color'?'input':'textarea');
      input.name=key;input.required=true;
      if(key==='dock')input.append(new Option('Right','right'),new Option('Left','left'));
      else if(key==='color')input.type='color';
      else input.maxLength=key==='title'?80:480;
      input.value=(row.brandDraft??current.values)[key];
      label.append(input);form.append(label);inputs[key]=input;
    }
    const button=(text)=>{const node=el('button',text);node.type='button';return node;};
    const save=el('button','Save draft'), publish=button('Publish saved draft');
    const stored=row.brandDraft;
    const getValues=()=>Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.value]));
    const published=el('p','Published version '+current.version);
    const width=el('label','Preview width '), size=el('select');
    size.append(new Option('Phone','phone'),new Option('Desktop','desktop'));width.append(size);
    const language=el('label','Preview in '), lang=el('select');
    lang.append(new Option('English','en'),new Option('Kiswahili','sw'));lang.value=row.locale;language.append(lang);
    const preview=el('div'), bubble=el('div'), title=el('strong'), welcome=el('p'), launcher=el('span');
    preview.className='brand-preview';bubble.className='brand-bubble';launcher.className='brand-launcher';
    bubble.append(title,welcome,launcher);preview.append(bubble);
    function updatePreview(){
      const values=getValues();
      preview.dataset.size=size.value;preview.dataset.dock=values.dock;
      bubble.lang=lang.value;title.textContent=values.title;welcome.textContent=values[lang.value];
      launcher.textContent=lang.value==='en'?'Chat with us':'Zungumza nasi';
      const luminance=[1,3,5].map(i=>parseInt(values.color.slice(i,i+2),16)/255)
        .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
        .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
      preview.style.setProperty('--brand',values.color);
      preview.style.setProperty('--ink',luminance>.179?'#000':'#fff');
      publish.disabled=!stored||Object.keys(inputs).some(key=>values[key]!==stored[key]);
    }
    form.oninput=updatePreview;size.onchange=updatePreview;lang.onchange=updatePreview;
    async function change(action,extra,success){
      if(!owns(owner)||editor.busy||editor.blocked())return;
      editor.busy=true;
      const active=document.activeElement;
      const controls=[...section.querySelectorAll('button,input,select,textarea')];
      controls.forEach(c=>c.disabled=true);
      try{
        const saved=await api(owner,'brand',{id:row.id,revision:row.brandRevision??0,action,...extra});
        if(owns(owner)){
          row=confirmedEditors(owner,saved,['brand']);
          editor.acceptVersion(revision(row,'brand'));render();summary.focus();notice(success);
        }
      }catch(err){
        if(owns(owner)){controls.forEach(c=>c.disabled=false);updatePreview();active?.focus();notice(err.message);}
      }finally{editor.busy=false;}
    }
    form.onsubmit=e=>{e.preventDefault();void change('save',{values:getValues()},'Draft saved. Visitors still see the published version.');};
    publish.onclick=()=>void change('publish',{},'Brand published. Visitors can reload the same website.');
    form.append(save,publish);
    const log=el('ol');log.setAttribute('aria-label','Brand version history');
    for(const record of [...row.brandHistory].reverse()){
      const line=el('li','Version '+record.version+' · '+row.id+' · '+(record.actor??'Initial setup')+
        (record.at?' · '+record.at:'')+' · '+(record.action==='restore'?'Restored from '+record.restoredFrom+' · ':'')+
        (record.changed.map(key=>brandLabels[key]).join(', ')||'Initial settings'));
      if(record!==current){
        const restore=button('Restore version '+record.version);
        restore.onclick=()=>void change('restore',{version:record.version},'Earlier brand restored as a new published version.');
        line.append(' ',restore);
      }
      log.append(line);
    }
    section.replaceChildren(summary,hint,published,form,width,language,preview,el('h4','Version history'),log);
    updatePreview();editor.track(form);
  }
  render();return editor;
}
const metrics={
  newConversations:['New conversations','First visitor message or request; opening the widget alone does not count.'],
  waitingEntries:['New entries into the human queue','First time waiting for a human on this conversation.'],
  trialInquiries:['Confirmed trial inquiries','One visitor-confirmed inquiry per conversation; not the preview.'],
  followUps:['Follow-ups marked','First agent follow-up mark; does not mean a reply was seen.']
};
const insKeys={
  title:['Self-help insights','Takwimu za kujihudumia'], language:['Display in','Lugha ya ripoti'],
  app:['Signed-in application','Programu ya walioingia'], all:['All signed-in apps','Programu zote za walioingia'],
  from:['Insights start (UTC)','Kuanzia tarehe (UTC)'], to:['Insights end (UTC)','Hadi tarehe (UTC)'],
  refresh:['Refresh insights','Sasisha takwimu'], load:['Loading insights…','Inapakia takwimu…'],
  changed:['Filters changed. Choose Refresh insights to apply.','Vichujio vimebadilika. Chagua Sasisha takwimu.'], applied:['Applied range','Kipindi kilichotumika'],
  failed:['Could not load insights. Check dates and application.','Takwimu hazikupatikana. Kagua tarehe na programu.'],
  questions:['Self-help question cohort','Maswali ya kujihudumia'], eligible:['Eligible questions','Maswali yanayohesabiwa'],
  automatic:['Sourced automatic answers','Majibu ya kiotomatiki yenye chanzo'],
  resolved:['Explicitly resolved','Imetatuliwa kwa uthibitisho'], unresolved:['Still need help','Bado wanahitaji msaada'],
  noFeedback:['No feedback','Hakuna maoni'], insufficient:['Insufficient knowledge','Maarifa hayatoshi'],
  coverage:['Answers / eligible questions','Majibu / maswali yanayohesabiwa'], solution:['Explicitly resolved / sourced answers','Yaliyothibitishwa kutatuliwa / majibu yenye chanzo'],
  noData:['No denominator','Hakuna idadi ya kugawanya'], gaps:['Knowledge gaps and other limits','Mapengo ya maarifa na mipaka mingine'],
  no_match:['No published match','Hakuna maarifa yaliyochapishwa yanayolingana'], clarification:['More detail or conflicting guidance','Maelezo zaidi au mwongozo unaokinzana'],
  business_data:['Business-data or action request','Ombi la data ya biashara au kitendo'], unavailable:['Local selector did not answer','Kiteuzi cha ndani hakikujibu'],
  areas:['Fixed knowledge themes','Mada za maarifa zilizowekwa'], balances:['Balances','Salio'], orders:['Orders','Maagizo'], other:['Other or unclear','Nyingine au haijulikani'],
  callbacks:['Callbacks (separate from questions)','Ufuatiliaji (tofauti na maswali)'],
  consented:['Consented requests in period','Maombi yaliyoidhinishwa katika kipindi'],
  actualContact:['Requests actually contacted in period','Maombi yaliyowasiliana katika kipindi'],
  manualResolved:['Manually resolved in period','Yaliyotatuliwa na mhudumu katika kipindi'],
  pendingNow:['Pending now (all dates)','Yanayosubiri sasa (tarehe zote)'],
  notes:['Dates are inclusive UTC. Questions are counted once by accepted date, with feedback up to period end. Only dated telemetry is counted. Contact outcomes are counted once per request by event date, independently of request date. Silence, closing and archiving are not resolution. Use the existing knowledge draft and publish flow to address gaps.',
    'Tarehe zinajumuishwa kwa UTC. Kila swali linahesabiwa mara moja kwa tarehe ya kupokelewa, pamoja na maoni hadi mwisho wa kipindi. Takwimu zenye tarehe pekee ndizo zinazohesabiwa. Matokeo ya mawasiliano yanahesabiwa mara moja kwa kila ombi kwa tarehe ya tukio. Ukimya, kufunga na kuhifadhi si utatuzi. Tumia rasimu na uchapishaji wa maarifa kushughulikia mapengo.']
};
const insTr=key=>insKeys[key][by('ins-language').value==='sw'?1:0];
let insightRun=0;
const insForm=by('insights-filter');
const setInsDates=()=>{const now=new Date().toISOString().slice(0,10);insForm.elements.from.value=insForm.elements.to.value=now;};
setInsDates();
function resetInsights(){
  insightRun++;insForm.reset();insForm.elements.app.replaceChildren();setInsDates();
  by('insights').hidden=true;by('insights-open').setAttribute('aria-expanded','false');
  by('ins-status').textContent='';by('ins-data').replaceChildren();insLabels();
}
function insLabels(){
  for(const [id,key] of [['insights-open','title'],['ins-lang','language'],['ins-app','app'],['ins-from','from'],['ins-to','to'],['ins-refresh','refresh']])
    by(id).textContent=insTr(key);
  if(insForm.elements.app.options.length)insForm.elements.app.options[0].textContent=insTr('all');
}
async function showInsights(){
  const run=++insightRun, owner=scope, out=by('ins-data'), status=by('ins-status');
  const query=new URLSearchParams(new FormData(insForm));
  const stillCurrent=()=>run===insightRun&&owns(owner)&&!by('insights').hidden&&
    String(query)===String(new URLSearchParams(new FormData(insForm)));
  const appLabel=insForm.elements.app.selectedOptions[0]?.textContent??insTr('all');
  out.replaceChildren();status.textContent=insTr('load');
  try{
    const data=await api(owner,'insights?'+query);
    if(!stillCurrent())return;
    out.append(el('p',insTr('applied')+': '+appLabel+' · '+query.get('from')+' – '+query.get('to')+' (UTC)'));
    const section=(title,values)=>{
      const list=el('dl');
      for(const [key,count] of Object.entries(values))list.append(el('dt',insTr(key)),el('dd',String(count)));
      out.append(el('h3',insTr(title)),list);
    };
    const ratio=(x,d)=>d?x+' / '+d+' ('+(100*x/d).toFixed(1)+'%)':insTr('noData');
    section('questions',{...data.questions,coverage:ratio(data.questions.automatic,data.questions.eligible),
      solution:ratio(data.questions.resolved,data.questions.automatic)});
    section('gaps',data.topics);section('areas',data.areas);section('callbacks',data.callbacks);
    out.append(el('p',insTr('notes')));status.textContent='';
  }catch{if(stillCurrent())status.textContent=insTr('failed');}
}
by('insights-open').onclick=()=>{
  const panel=by('insights');panel.hidden=!panel.hidden;
  by('insights-open').setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)void showInsights();
};
by('ins-language').onchange=()=>{insLabels();void showInsights();};
insForm.addEventListener('input',e=>{
  if(!['app','from','to'].includes(e.target.name))return;
  insightRun++;by('ins-data').replaceChildren();by('ins-status').textContent=insTr('changed');
});
insForm.onsubmit=e=>{e.preventDefault();void showInsights();};

const usageFilter=by('usage-filter');
let usageRun=0;
async function showUsage(){
  const run=++usageRun, owner=scope, output=by('usage-data'), status=by('usage-status');
  output.replaceChildren();status.textContent='Loading usage…';
  try{
    const data=await api(owner,'usage?'+new URLSearchParams(new FormData(usageFilter)));
    if(run!==usageRun||!owns(owner))return;
    status.textContent=data.undated?'Some older conversations lack timestamps and may not appear in date totals.':'';
    output.append(el('h3','Activity in selected UTC dates'));
    const totals=el('dl');
    for(const [key,[title,description]] of Object.entries(metrics)){
      totals.append(el('dt',title),el('dd',String(data.counts[key])),el('dd',description));
    }
    output.append(totals,el('h3','Current work queue'));
    output.append(el('p','Waiting for an agent now: '+data.current.waiting),
      el('p','Open trial inquiries not marked followed up: '+data.current.trialToFollow),
      el('p','Closed chat inquiries still pending: '+data.closedPending),
      el('p','Archived in selected dates: '+data.archivedInRange+' (separate from follow-up or reply).'));
    const queue=el('ul');queue.setAttribute('aria-label','Active conversations');
    const view=by('trial-filter').value, reasons={no_reply_channel:'Closed chat; no reply channel',duplicate:'Duplicate inquiry',no_action:'No further local action needed'};
    const visible=c=>view==='all'||(view==='pending'&&c.pending)||
      (view==='closed'&&c.closed&&c.pending)||(view==='followed'&&c.followedUp)||(view==='archived'&&c.archived);
    for(const c of data.tasks.filter(visible)){
      const row=el('li',c.app+' · '+c.id+' · '+
        (c.waiting?'Waiting for an agent':c.accepted?'Accepted by an agent':'No assigned agent')+' · '+c.unread+' unread visitor messages'+
        (c.closed?' · Chat ended':'')+
        (c.source?' · Website: '+c.source:'')+(c.formerSite?' · Previous site, internal handling only':'')+
        (c.trial?' · Trial submitted · '+(c.archived?'Archived: '+reasons[c.archived.reason]+' by '+c.archived.agentId:
          c.followedUp?'Marked followed up':'Not marked followed up')+' · Last handled (UTC): '+(c.handledAt??'Not recorded'):'')+
        (c.replied?' · Replied in chat · '+(c.displayed?'Latest reply shown in chat':'Latest reply not yet shown'):' · No agent reply yet')+
        ' · '+(c.enabled?'Agent: '+c.team:'Application disabled; enable it before responding')+' · ');
      if(c.enabled&&(!c.closed||c.pending)){
        const link=el('a','Open in agent inbox');link.href='/inbox?conversation='+encodeURIComponent(c.id);row.append(link);
        row.append(' (authorized agent sign-in required)');
      }
      queue.append(row);
    }
    output.append(queue.children.length?queue:el('p','No active conversations for this selection.'));
    const history=el('details'), heading=el('summary','Event details for selected dates ('+data.events.length+')');
    const list=el('ul');list.setAttribute('aria-label','Usage events');
    for(const event of data.events){
      const entry=el('li'), label=el('span',event.at+' · '+event.app+' · '+event.conversation+' · '+
        (event.type==='archives'?'Inquiry archived':metrics[event.type][0]));
      entry.append(label);
      if(event.source)entry.append(' · '+event.source);
      list.append(entry);
    }
    history.append(heading,data.events.length?list:el('p','No recorded activity on these dates.'));
    output.append(history);
  }catch(err){
    if(run===usageRun&&owns(owner))status.textContent=err.message;
  }
}
by('trial-filter').onchange=()=>{if(scope.token&&!by('usage').hidden)void showUsage();};
usageFilter.onsubmit=e=>{e.preventDefault();void showUsage();};
by('usage-open').onclick=()=>{
  const panel=by('usage');
  panel.hidden=!panel.hidden;
  by('usage-open').setAttribute('aria-expanded',String(!panel.hidden));
  if(scope.token&&!panel.hidden)void showUsage();
};
function knowledgeEditor(owner,initial){
  let row=initial;
  const section=el('section'), open=el('button',row.supportMode==='member'?'Manage signed-in self-help':'Manage local knowledge'), panel=el('section');
  open.type='button';open.setAttribute('aria-expanded','false');panel.hidden=true;
  open.onclick=()=>{panel.hidden=!panel.hidden;open.setAttribute('aria-expanded',String(!panel.hidden));};
  section.append(open,panel);
  const makeButton=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
  const editor=editorState(section,'knowledge',revision(row,'knowledge'));
  editor.viewing=()=>!panel.hidden;
  async function change(action,extra,text,id){
    if(editor.busy||!owns(owner)||editor.blocked())return;
    editor.busy=true;
    const controls=[...panel.querySelectorAll('button,input,select,textarea')].filter(c=>!c.disabled);
    controls.forEach(c=>c.disabled=true);
    try{
      const next=await api(owner,'knowledge',{id:row.id,revision:row.knowledgeRevision??0,action,...extra});
      if(owns(owner)){
        row=confirmedEditors(owner,next,['knowledge']);
        editor.acceptVersion(revision(row,'knowledge'));render(id);notice(text);
      }
    }catch(err){if(owns(owner))notice(err.message);}
    finally{editor.busy=false;controls.forEach(c=>c.disabled=false);}
  }
  function render(selected=''){
    const raw=row.managedKnowledge??[];
    const pick=el('select'), label=el('label','Knowledge entry ');
    pick.append(new Option('New question pair',''),...raw.map(x=>new Option(x.id,x.id)));
    pick.value=selected;label.append(pick);
    pick.onchange=()=>render(pick.value);
    const found=raw.find(x=>x.id===selected), active=found?.versions.at(-1);
    const form=el('form'), id=el('input');
    id.maxLength=24;id.required=true;id.readOnly=Boolean(found);id.value=selected;
    const idLabel=el('label','Knowledge ID ');idLabel.append(id);form.append(idLabel);
    const inputs={};
    for(const [lang,name] of [['en','English'],['sw','Kiswahili']]){
      const box=el('fieldset');box.append(el('legend',name));
      inputs[lang]={};
      const base=(found?.draft??active?.values??found?.versions.findLast(v=>v.values)?.values)?.[lang];
      for(const [key,title,max] of [['question','question',160],['answer','answer',360],['source','source',100],['aliases','aliases (one per line)',504]]){
        const entryLabel=el('label',name+' '+title+' ');
        const input=el(key==='question'||key==='source'?'input':'textarea');
        input.maxLength=max;input.required=key!=='aliases';
        input.value=key==='aliases'?(base?.aliases??[]).join('\n'):(base?.[key]??'');
        entryLabel.append(input);box.append(entryLabel);inputs[lang][key]=input;
      }
      form.append(box);
    }
    const preview=el('div');preview.setAttribute('aria-label','Private knowledge preview');
    const readValues=()=>Object.fromEntries(Object.entries(inputs).map(([lang,fields])=>[lang,Object.fromEntries(
      Object.entries(fields).map(([key,input])=>[key,key==='aliases'?input.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean):input.value]))]));
    const paint=()=>{
      const draft=readValues();
      preview.replaceChildren(...['en','sw'].map(lang=>el('p',lang+': '+draft[lang].question+' → '+draft[lang].answer+' · '+draft[lang].source)));
    };
    form.oninput=()=>{paint();publish.disabled=true;};paint();
    const save=el('button','Save knowledge draft');
    form.onsubmit=e=>{e.preventDefault();void change('draft',{entryId:id.value,values:readValues()},'Knowledge draft saved privately.',id.value);};
    const publish=makeButton('Publish knowledge draft',()=>void change('publish',{entryId:selected},'Knowledge published.',selected));
    publish.disabled=!found?.draft;
    form.append(save,publish);
    const withdraw=makeButton('Withdraw knowledge entry',()=>void change('withdraw',{entryId:selected},'Knowledge withdrawn.',selected));
    withdraw.hidden=!active?.values;
    const list=el('ul');list.setAttribute('aria-label','Knowledge version history');
    for(const v of [...(found?.versions??[])].reverse()){
      const li=el('li','Version '+v.number+' · '+v.action+' · '+v.actor+' · '+v.at);
      if(v.values&&v!==active)li.append(' ',makeButton('Restore knowledge version '+v.number,
        ()=>void change('restore',{entryId:selected,version:v.number},'Earlier knowledge published as a new version.',selected)));
      list.append(li);
    }
    const member=row.supportMode==='member';
    const labelText=member?(row.assistant?'Disable signed-in self-help':'Enable signed-in self-help'):
      (row.assistant?'Disable local assistant':'Enable local assistant');
    const toggle=makeButton(labelText,()=>void change('toggle',{enabled:!row.assistant},
      row.assistant?'Local assistant disabled. Human reception remains.':'Local assistant enabled for this app.',selected));
    panel.replaceChildren(el('p',member?'Self-help is off until enabled for this application. Answers use only this application’s published knowledge for signed-in members. Disabling restores manual reception.':
      'Only published answers from this application reach visitors. Preview and drafts stay private.'),
      toggle,label,form,preview,withdraw,el('h4','Knowledge versions'),list);
    editor.track(form);
  }
  render();return editor;
}
function routingEditor(owner,row,teams){
  const section=el('section'), open=el('button','Edit routing and website');
  open.type='button';open.setAttribute('aria-expanded','false');
  const form=el('form');form.hidden=true;
  const editor=editorState(section,'routing',revision(row,'routing'));
  const feedback=el('p');feedback.setAttribute('role','note');
  open.onclick=()=>{
    form.hidden=!form.hidden;open.setAttribute('aria-expanded',String(!form.hidden));
  };
  const add=(label,name,input,value)=>{
    const wrapper=el('label',label+' ');input.name=name;input.value=value;
    wrapper.append(input);form.append(wrapper);
  };
  const origin=el('input');origin.required=true;
  add('Website address','origin',origin,row.origin);
  const pick=optional=>{
    const select=el('select');
    if(optional)select.append(new Option('No relief seat',''));
    for(const id of teams)select.append(new Option(id,id));
    return select;
  };
  add('Primary seat','team',pick(false),row.team);
  add('Relief seat','backup',pick(true),row.backup??'');
  form.append(el('p','The script and application ID stay the same. If the primary seat changes, its open work follows the new primary. Remove a seat from both fields to stop its access to this application.'));
  const save=el('button','Save routing'), reload=el('button','Reload current routing');
  reload.type='button';
  const fields=[...form.querySelectorAll('input,select')];
  function controls(){
    const {phase,message}=owner.routing.get(row.id)??{};
    feedback.textContent=message??'';
    feedback.hidden=!message;
    const locked=phase==='busy'||phase==='unverified';
    save.disabled=locked;
    reload.disabled=phase==='busy';
    for(const field of fields)field.disabled=locked;
    // A different app can refresh this card while its save or read is pending.
    if(locked){form.hidden=false;open.setAttribute('aria-expanded','true');}
  }
  owner.routingViews.set(row.id,controls);
  function show(phase,message){
    owner.routing.set(row.id,{phase,message});
    owner.routingViews.get(row.id)?.();
    notice(message);
  }
  const busy=()=>owner.routing.get(row.id)?.phase==='busy';
  controls();form.append(save,reload);
  const log=el('ul');log.setAttribute('aria-label','Routing and availability history');
  const events=[...(row.routingHistory??[]).map(x=>({at:x.at,text:x.actor+' · '+x.from.origin+' → '+x.to.origin+
    ' · '+x.from.team+' / '+(x.from.backup||'none')+' → '+x.to.team+' / '+(x.to.backup||'none')+
    (x.handoffs.length?' · '+x.handoffs.map(h=>h.id+' '+h.from+' → '+h.to).join('; '):' · No work reassigned')})),
    ...(row.availabilityHistory??[]).map(x=>({at:x.at,text:x.actor+' · '+(x.enabled?'Enabled':'Disabled')}))];
  for(const record of events.sort((a,b)=>b.at.localeCompare(a.at)))log.append(el('li',record.at+' · '+record.text));
  form.append(log);
  const matches=(current,expected)=>current?.origin===expected.origin&&current.team===expected.team&&
    (current.backup??'')===(expected.backup??'');
  const describe=current=>current.origin+' · Primary: '+current.team+' · Relief: '+(current.backup||'none')+
    ' · Routing version '+(current.routingRevision??0);
  async function reread(){
    const rows=await refresh(owner,apps=>{
      // Unlock before rendering freshly read values, but retain the result text.
      const state=owner.routing.get(row.id);
      if(state&&apps.some(app=>app.id===row.id))state.phase='idle';
    });
    const current=rows?.find(app=>app.id===row.id);
    if(owns(owner)&&!current)throw Error('Application no longer available.');
    return current;
  }
  reload.onclick=async()=>{
    if(!owns(owner)||busy())return;
    show('busy','Checking current routing…');
    try{
      const current=await reread();
      if(owns(owner)&&current)show('idle','Current routing: '+describe(current)+'.');
    }catch{
      if(!owns(owner))return;
      show('unverified','Could not check current routing. Reload current routing before saving again.');
    }
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(!owns(owner)||busy()||owner.routing.get(row.id)?.phase==='unverified'||editor.blocked())return;
    const wanted={id:row.id,revision:row.routingRevision??0,...Object.fromEntries(new FormData(form))};
    editor.submitted();
    invalidateIntegration(owner,row.id);
    show('busy','Saving routing…');
    let result, failure;
    try{result=await api(owner,'routing',wanted);}catch(err){failure=err;}
    if(!owns(owner))return;
    const rejected=[400,404,409].includes(failure?.status);
    const expectedRevision=wanted.revision+(matches(row,wanted)?0:1);
    const confirmed=result?.id===row.id&&matches(result,wanted)&&(result.routingRevision??0)===expectedRevision;
    if(!confirmed&&!rejected)show('busy','Save not confirmed. Checking current routing; do not save again yet.');
    let current;
    try{current=await reread();}catch{
      if(!owns(owner))return;
      show('unverified',(confirmed?'Save acknowledged for '+describe(result)+'.':
        rejected?'Routing not saved. '+failure.message:'Save not confirmed.')+
        ' Could not check current routing. Reload current routing before saving again.');
      return;
    }
    if(!owns(owner)||!current)return;
    const active=matches(current,wanted);
    if(confirmed&&active&&(current.routingRevision??0)===expectedRevision){
      show('idle','Routing saved. The application ID and snippet did not change.');
    }else if(confirmed){
      show('idle','Save acknowledged, but current routing has changed. Current: '+describe(current)+'.');
    }else if(rejected){
      show('idle','Routing not saved. '+failure.message+' Current: '+describe(current)+'.');
    }else{
      show('idle','Save not confirmed. '+(active?'Current routing matches your request: ':'Current routing does not match your request: ')+describe(current)+'.');
    }
  };
  section.append(open,feedback,form);editor.track(form);return editor;
}
function refresh(owner,beforeRender){
  // Serialize snapshots, not writes. An older apps read must not replace a newer card.
  const next=owner.refreshTail.then(()=>refreshApps(owner,beforeRender));
  owner.refreshTail=next.catch(()=>{});
  return next;
}
async function refreshApps(owner,beforeRender){
  const {org,teams,apps:received}=await api(owner,'apps');
  if(!owns(owner))return;
  const apps=received.map(row=>confirmedEditors(owner,row));
  const handoff=owner.handoff;
  if(handoff?.snapshot && handoff.snapshot.key!==integrationKey(apps.find(row=>row.id===handoff.id)))
    invalidateIntegration(owner,handoff.id);
  beforeRender?.(apps);
  owner.org=org;owner.appIds=new Set(apps.map(row=>row.id));
  by('shop').textContent='Shop: '+org;
  const select=by('create').elements.team, saved=select.value;
  select.replaceChildren(...teams.map(team=>new Option(team,team)));
  if(teams.includes(saved))select.value=saved;
  const backup=by('create').elements.backup, oldBackup=backup.value;
  backup.replaceChildren(new Option('No backup',''),...teams.map(team=>new Option(team,team)));
  if(teams.includes(oldBackup))backup.value=oldBackup;
  const usageApps=usageFilter.elements.app, oldApp=usageApps.value;
  usageApps.replaceChildren(new Option('All my applications',''),...apps.map(row=>new Option(row.brandHistory.at(-1).values.title+' ('+row.id+')',row.id)));
  if(apps.some(row=>row.id===oldApp))usageApps.value=oldApp;
  const insApps=by('insights-filter').elements.app, previousApp=insApps.value;
  const memberApps=apps.filter(x=>x.supportMode==='member');
  insApps.replaceChildren(new Option(insTr('all'),''),...memberApps.map(x=>new Option(x.title+' ('+x.id+')',x.id)));
  if(memberApps.some(x=>x.id===previousApp))insApps.value=previousApp;
  if(!by('usage').hidden)void showUsage();
  const list=by('apps');
  for(const row of apps){
    const current=owner.cards.get(row.id);
    const keep=(kind,editor)=>editor.keep()||
      (editor.viewing?.()&&editor.version===revision(row,kind));
    const preserve=current&&Object.entries(current.editors).some(([kind,editor])=>keep(kind,editor));
    if(!preserve){
      const next=appCard(owner,row,teams);
      if(current)current.card.replaceWith(next.card);else list.append(next.card);
      owner.cards.set(row.id,next);
      continue;
    }
    const nextOverview=appOverview(owner,row);
    current.overview.replaceWith(nextOverview);current.overview=nextOverview;
    for(const [kind,editor] of Object.entries(current.editors)){
      const replace=()=>{
        if(!owns(owner)||editor.busy||current.editors[kind]!==editor)return;
        const next=makeEditor(kind,owner,row,teams,current.heading);
        editor.node.replaceWith(next.node);current.editors[kind]=next;
      };
      if(keep(kind,editor))editor.check(revision(row,kind),replace);
      else replace();
    }
  }
  const ids=new Set(apps.map(row=>row.id));
  for(const [id,entry] of owner.cards)if(!ids.has(id)){
    entry.card.remove();owner.cards.delete(id);owner.routingViews.delete(id);owner.editorSnapshots.delete(id);
  }
  return apps;
}
function makeEditor(kind,owner,row,teams,heading){
  if(kind==='routing')return routingEditor(owner,row,teams);
  if(kind==='knowledge')return knowledgeEditor(owner,row);
  return brandEditor(owner,row,heading);
}
function appCard(owner,row,teams){
  const card=el('article'),heading=el('h3',row.title),overview=appOverview(owner,row);
  const editors={};
  for(const kind of ['routing','knowledge','brand']){
    editors[kind]=makeEditor(kind,owner,row,teams,heading);
  }
  card.append(heading,overview,...Object.values(editors).map(e=>e.node));
  return {card,heading,overview,editors};
}
function appOverview(owner,row){
  const overview=el('div');overview.append(el('p',row.origin+' · '+row.team+' · '+row.locale),
    el('p',row.enabled?'Enabled':'Preview / disabled'),
    el('p','Primary: '+row.team+' · Relief: '+(row.backup||'none')+' · Routing version '+(row.routingRevision??0)));
  const toggle=el('button',row.enabled?'Disable application':'Enable application');
  toggle.onclick=async()=>{
    if(!owns(owner)||owner.availability.has(row.id))return;
    invalidateIntegration(owner,row.id);
    owner.availability.add(row.id);
    toggle.disabled=true;
    try{
      await api(owner,'availability',{id:row.id,enabled:!row.enabled});await refresh(owner);
      if(owns(owner))notice('Application '+(row.enabled?'disabled.':'enabled.'));
    }catch(err){if(owns(owner))notice(err.message);}
    finally{owner.availability.delete(row.id);if(owns(owner))toggle.disabled=false;}
  };
  overview.append(toggle,el('p','Before disabling, check the current work queue. Outstanding work stays assigned to an authorized seat. Unassigned work goes to the primary seat.'));
  const member=row.supportMode==='member';
  overview.append(el('p',member?(row.assistant?'Signed-in account help · Self-help enabled · Host developer required':'Signed-in account help · Manual only · Host developer required'):'Anonymous website'));
  for(const [label,code] of [['HTML snippet',row.html],['React snippet','useMpangoChat('+JSON.stringify(row.react)+');']]){
    const wrapper=el('label',label), textarea=el('textarea');
    textarea.readOnly=true;textarea.value=code;wrapper.append(textarea);
    const copy=el('button','Copy '+label);
    copy.onclick=async()=>{
      if(!owns(owner))return;
      try{await navigator.clipboard.writeText(code);if(owns(owner))notice(label+' copied.');}
      catch{if(owns(owner)){textarea.focus();textarea.select();notice('Code selected. Copy it with your keyboard.');}}
    };
    overview.append(wrapper,copy);
  }
  for(const kind of ['HTML','React']){
    const handoff=el('button','Generate '+kind+' instructions');
    handoff.type='button';
    handoff.onclick=()=>void openIntegration(owner,row.id,kind);
    overview.append(handoff);
  }
  return overview;
}
// An export is an immutable, dated snapshot, never a live proof of configuration.
function integrationKey(row){
  return row?JSON.stringify([row.id,row.origin,row.locale,row.supportMode??'anonymous',row.assistant===true,row.enabled,
    row.routingRevision??0,row.availabilityHistory?.at(-1)?.at??'',row.html,row.react]):null;
}
function integrationText(row,kind,now){
  const member=row.supportMode==='member';
  const selfHelp=member&&row.assistant===true;
  const status=row.enabled?'Enabled':'Preview / disabled';
  const snippet=kind==='HTML'?row.html:[
    'import { useMpangoChat } from "@mpango/chat-react";',
    '',
    'export function ShopHelp() {',
    '  useMpangoChat('+JSON.stringify(row.react)+');',
    '  return null;',
    '}',
    '// Import and render <ShopHelp /> once in the host root.'
  ].join('\n');
  return [
    'MPANGO CHAT — local '+kind+' handoff',
    'Snapshot only · '+now+' · routing version '+(row.routingRevision??0),
    'Before installing, match the app ID, exact origin and current status in merchant Setup; regenerate if anything has changed.',
    '',
    'Application ID: '+row.id,
    'Website origin: '+row.origin,
    'Support: '+(member?(row.assistant?'Signed-in members · self-help with published knowledge':'Signed-in members · manual support'):'Public visitors · no sign-in'),
    'Visitor language: '+(row.locale==='sw'?'Kiswahili':'English'),
    'Status at export: '+status,
    '',
    '1. Install once on the separate local practice host. Keep its existing help link and form.',
    ...(kind==='HTML'?['Put the following before </body> on the practice page.']:
      ['In your React host, use React and add the bundled packages/react directory as a local @mpango/chat-react dependency.',
       'Place this component in your host source, import it in your app, and render <ShopHelp /> once. Do not also paste the HTML script.']),
    ...(member?[
      'Member setup is not paste-only. Use a server-confirmed host session before mounting.',
      'The host serves same-origin /saas/chat-session with only a short-lived opaque ticket; the separate server-side /chat-verify confirms the app and current member.',
      'Revoke on sign-out or expiry. On same-page switches dispatch mpango:identity-changing before switching and mpango:identity-changed only after confirming the new account; or remove and remount the embed. Never fall back to anonymous chat.',
      'Implement the server contract in examples/session/README.md before enabling. Never add secrets to the page.'
    ]:[]),
    '',
    snippet,
    '',
    '2. Verify. In Setup, find '+row.id+' and compare the exact origin (scheme, host and port; no page path). Review before enabling. Preview or disabled apps cannot accept a new chat.',
    'On the host, open the widget and check that the widget request uses this app ID.',
    selfHelp?'Sign in, ask a question from the published knowledge and confirm a sourced automatic answer without a live seat. Try an unsupported question and check that it does not invent an answer.':
      'After enabling, send one fictional message; confirm a human reply in the visitor window.',
    'Try the original form and help link at narrow and wide widths.',
    '',
    '3. Remove. In Setup, check outstanding work and disable this application. '+(kind==='HTML'?'Remove the script from the host page.':'Unmount ShopHelp and remove its import.')+
      ' Reload and verify there are no new CHAT requests and the original form, navigation and help still work.',
    'This card is for local rehearsal only; it does not authorize a production installation.'
  ].join('\n');
}
const integration=by('integration-card'), integrationContent=by('integration-content');
const integrationStatus=by('integration-status'), integrationValue=by('integration-text');
const integrationActions=['integration-copy','integration-download'].map(by);
function integrationControls(locked){for(const button of integrationActions)button.disabled=locked;}
function clearIntegration(message=''){
  integrationValue.value='';
  integrationContent.hidden=true;
  integrationStatus.textContent=message;
  integrationControls(true);
}
function closeIntegration(){
  scope.handoff=null;
  integration.hidden=true;
  clearIntegration();
}
function invalidateIntegration(owner,id){
  if(owns(owner)&&owner.handoff?.id===id){
    owner.handoff=null;
    clearIntegration('Settings may have changed. Generate a new card for the current application.');
  }
}
function checkingIntegration(owner,id){
  return owner.availability.has(id)||['busy','unverified'].includes(owner.routing.get(id)?.phase);
}
async function confirmedIntegration(owner,card){
  if(checkingIntegration(owner,card.id))throw Error('Settings are being checked. Try again after the result is confirmed.');
  const {apps}=await api(owner,'apps');
  if(!owns(owner)||owner.handoff!==card)return null;
  if(checkingIntegration(owner,card.id))throw Error('Settings are being checked. Try again after the result is confirmed.');
  const row=apps.find(app=>app.id===card.id);
  if(!row)throw Error('This application is no longer available.');
  return row;
}
async function openIntegration(owner,id,kind){
  if(!owns(owner))return;
  const card={id,kind};
  owner.handoff=card;
  integration.hidden=false;
  clearIntegration('Checking confirmed settings…');
  by('integration-title').focus();
  try{
    const row=await confirmedIntegration(owner,card);
    if(!row)return;
    card.snapshot={key:integrationKey(row),text:integrationText(row,kind,new Date().toISOString())};
    integrationValue.value=card.snapshot.text;
    integrationContent.hidden=false;
    integrationStatus.textContent='Dated snapshot for '+id+'. Settings are checked again before copying or downloading.';
    integrationControls(false);
  }catch(err){
    if(owns(owner)&&owner.handoff===card)clearIntegration(err.message+' Generate a new card to retry.');
  }
}
async function exportIntegration(download){
  const owner=scope,card=owner.handoff;
  if(!card?.snapshot||integrationActions.some(button=>button.disabled))return;
  integrationControls(true);
  try{
    const row=await confirmedIntegration(owner,card);
    if(!row)return;
    if(card.snapshot.key!==integrationKey(row)){invalidateIntegration(owner,card.id);return;}
    if(download){
      const url=URL.createObjectURL(new Blob([card.snapshot.text],{type:'text/plain;charset=utf-8'}));
      const link=el('a');
      link.href=url;link.download='mpango-'+card.id+'-'+card.kind.toLowerCase()+'-snapshot.txt';
      link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }else{
      try{await navigator.clipboard.writeText(card.snapshot.text);}
      catch{
        if(owns(owner)&&owner.handoff===card){
          integrationStatus.textContent='Clipboard unavailable. Use Download instructions to share the checked snapshot.';
        }
        return;
      }
    }
    if(owns(owner)&&owner.handoff===card)integrationStatus.textContent=download?'Dated snapshot downloaded.':'Dated snapshot copied.';
  }catch{
    if(owns(owner)&&owner.handoff===card)invalidateIntegration(owner,card.id);
  }finally{
    if(owns(owner)&&owner.handoff===card)integrationControls(false);
  }
}
by('integration-close').onclick=closeIntegration;
by('integration-copy').onclick=()=>void exportIntegration(false);
by('integration-download').onclick=()=>void exportIntegration(true);
signedOut('');
by('login').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget, button=form.querySelector('button');
  if(button.disabled)return;
  const owner=scope, data=Object.fromEntries(new FormData(form));
  form.reset();button.disabled=true;
  try{
    const result=await api(owner,'login',data);
    if(!owns(owner))return;
    owner.token=result.token;
    await refresh(owner);
    if(owns(owner)){by('workspace').hidden=false;form.hidden=true;notice('Signed in.');if(guideEntry)setGuide(true,{focus:true});}
  }catch(err){if(owns(owner))signedOut(err.message);}
  finally{if(owns(owner))button.disabled=false;}
};
by('logout').onclick=()=>{
  const {token}=scope;
  signedOut('Signed out.');
  if(token)void fetch('/api/setup/logout',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:'{}',signal:AbortSignal.timeout(2500)
  }).catch(()=>{});
};
createForm.onsubmit=async e=>{
  e.preventDefault();
  const owner=scope,form=e.currentTarget;
  if(!owner.token||createSubmit.disabled)return;
  const data=Object.fromEntries(new FormData(form));
  clearCreateErrors();
  if(guided){
    const issue=validateGuide(data,owner);
    if(issue){showCreateError(...issue);return;}
    if(!review||JSON.stringify(review)!==JSON.stringify(data)){reviewMode(data);return;}
  }
  const wasGuided=guided, kind=guideKind.value;
  createSubmit.disabled=true;
  try{
    const saved=await api(owner,'apps',data);
    if(!owns(owner))return;
    owner.appIds?.add(saved.id);
    resetCreate();
    try{
      await refresh(owner);
      if(owns(owner))notice(wasGuided?'Preview created. '+guideCopy[kind]+' Keep the preview disabled until reviewed.':
        'Preview created. Review the details before enabling.');
    }catch(err){
      if(owns(owner))notice('Preview created. The application list could not refresh. Sign in again to view the saved preview; do not create it again.');
    }
  }catch(err){
    if(!owns(owner))return;
    const field=!wasGuided?null:err.message.includes('already in use')?'slug':
      err.message.includes('exact site origin')?'origin':err.message.includes('different backup agent')?'backup':null;
    if(field)showCreateError(field,err.message);
    else if(wasGuided&&!err.status){
      reviewMode();
      notice('Creation not confirmed. Sign out and sign in again to check your applications before trying again.');
    }else notice(err.message);
  }finally{if(owns(owner))createSubmit.disabled=false;}
};
