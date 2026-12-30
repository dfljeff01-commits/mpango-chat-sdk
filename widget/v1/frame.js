(() => {
  "use strict";
  const protocol = "mpango-chat/v1";
  const config = new URLSearchParams(location.search);
  let origin;
  try {
    const parentUrl = new URL(config.get("parentOrigin"));
    if (!["http:", "https:"].includes(parentUrl.protocol) ||
        parentUrl.origin !== config.get("parentOrigin") ||
        parentUrl.origin === location.origin) return;
    origin = parentUrl.origin;
    if (document.referrer && new URL(document.referrer).origin !== origin) return;
  } catch { return; }
  const app = config.get("appId");
  let registration;
  const meta=document.querySelector('meta[name="mpango-app"]');
  if(meta){
    try{registration=JSON.parse(decodeURIComponent(meta.content));}catch{return;}
    if(registration?.id!==app)return;
  }
  const brand=registration?.brand;
  if(brand){
    document.documentElement.classList.add("managed-brand");
    document.documentElement.style.setProperty("--mpango-brand",brand.color);
    document.documentElement.style.setProperty("--mpango-brand-ink",brand.ink);
  }
  const human = Boolean(registration) || app === "local_html" || app === "local_react" || app === "local_harbor" || app === "local_handoff";
  if (window.parent === window || (!human && app !== "public_demo") ||
      !document.querySelector('link[rel="stylesheet"]')?.sheet) return;

  const get = (name) => document.getElementById(name);
  const launch = get("launcher");
  const dialog = get("chat");
  const input = get("message");
  const sendButton = get("send");
  const list = get("transcript");
  const status = get("status");
  const humanRequest=get("human-request");
  const sw = {
    "Ask about a trial":"Uliza kuhusu jaribio", "Trial topic":"Mada ya jaribio",
    "Product overview":"Muhtasari wa bidhaa", "Catalog":"Katalogi", "Orders":"Maagizo",
    "Review request":"Kagua ombi", "Confirm request":"Thibitisha ombi", "Cancel request":"Ghairi ombi",
    "Retry request":"Jaribu kutuma ombi tena",
    "Topic":"Mada", "Source page":"Ukurasa chanzo", "This page and conversation go to the local support team so they can respond. Do not enter real details.":"Ukurasa huu na mazungumzo haya yataenda kwa timu ya usaidizi ya ndani ili ijibu. Usiweke taarifa halisi.",
    "Replies stay in this chat on this site. Keep this visitor session to check back. We cannot contact you outside this chat.":"Majibu yanabaki kwenye mazungumzo haya katika tovuti hii. Hifadhi kipindi hiki cha mgeni ili uangalie tena. Hatuwezi kuwasiliana nawe nje ya mazungumzo haya.",
    "Submitting trial inquiry…":"Ombi la jaribio linatumwa…",
    "Trial inquiry not confirmed. Retry the same request.":"Ombi la jaribio halijathibitishwa. Jaribu kutuma ombi lilelile tena.",
    "Trial inquiry received. Waiting for a human agent.":"Ombi la jaribio limepokelewa. Unasubiri mhudumu.",
    "Trial inquiry received and accepted by an agent.":"Ombi la jaribio limepokelewa na mhudumu.",
    "Trial inquiry received. Conversation ended.":"Ombi la jaribio limepokelewa. Mazungumzo yamefungwa.",
    "Local self-help · Use fictional data only":"Msaada wa kujihudumia wa ndani · Tumia taarifa za kubuni tu",
    "Language":"Lugha", "Chat with us":"Zungumza nasi", "Customer support":"Huduma kwa wateja",
    "Close chat":"Funga mazungumzo", "Conversation":"Mazungumzo", "Message":"Ujumbe",
    "Compose message":"Andika ujumbe", "Write a message…":"Andika ujumbe…", "Send":"Tuma",
    "Chat is unavailable for this application.":"Mazungumzo hayapatikani kwa programu hii.",
    "Loading local chat…":"Inapakia mazungumzo ya ndani…",
    "Local human support · Use fictional data only":"Huduma ya moja kwa moja ya ndani · Tumia data ya kubuni tu",
    "End visitor session":"Ondoka kwenye kipindi", "Start a new conversation":"Anzisha mazungumzo mapya",
    "Conversation ended.":"Mazungumzo yamefungwa.", "Conversation transferred to another agent.":"Mazungumzo yamehamishiwa mhudumu mwingine.",
    "Visitor session ended.":"Kipindi cha mgeni kimeisha.", "Visitor session ended. Start a new conversation.":"Kipindi kimeisha. Anzisha mazungumzo mapya.",
    "Visitor session cleared here. Service could not confirm revocation.":"Kipindi kimeondolewa hapa. Huduma haikuweza kuthibitisha kuwa kimebatilishwa.",
    "Sending to local service…":"Inatuma kwa huduma ya ndani…", "Accepted by local service.":"Huduma ya ndani imepokea ujumbe.",
    "Message unconfirmed. Draft kept; not marked delivered.":"Ujumbe haujathibitishwa. Rasimu imehifadhiwa; haujawekwa alama ya kufikishwa.",
    "Local service unavailable. No new delivery confirmed.":"Huduma ya ndani haipatikani. Hakuna ujumbe mpya uliothibitishwa kufikishwa.",
    "AUTOMATED ASSISTANT":"MSAIDIZI OTOMATIKI", "Source":"Chanzo",
    "Ask a human agent":"Omba msaada wa mhudumu",
    "Waiting for a human agent.":"Unasubiri mhudumu.",
    "A human agent has accepted this conversation.":"Mhudumu amepokea mazungumzo haya.",
    "Human support requested.":"Ombi la msaada wa mhudumu limepokelewa.",
    "Human support request not confirmed. Try again.":"Ombi la msaada halijathibitishwa. Jaribu tena.",
    "HUMAN SUPPORT":"MHUDUMU", "YOU · DISPLAYED TO AGENT":"WEWE · UMEONYESHWA KWA MHUDUMU",
    "YOU · ACCEPTED BY LOCAL SERVICE":"WEWE · UMEPOKELEWA NA HUDUMA YA NDANI"
  };
  let lang=(registration?.locale??config.get("locale"))==="sw"?"sw":"en", statusKey="", closed=false, transfers=0, reception="";
  let paused=registration?.enabled===false,checkingApp=false;
  const pausedKey="Chat is unavailable for this application.";
  function availability(enabled){
    if(paused===!enabled)return;
    paused=!enabled;
    if(paused){
      if(member)forget();
      say(pausedKey);
    }else if(statusKey===pausedKey)say("");
    presentation();
    if(initialized)post("availability");
  }
  const trialTopics={overview:"Product overview",catalog:"Catalog",orders:"Orders"};
  let trialData, trialReceived=false, trialBusy=false, trialReview=false, trialOpen=false;
  const member=registration?.member===true;
  const scopedGuest=registration?.scopedGuest===true;
  const checkedHost=member||scopedGuest;
  const lifetime=new AbortController();
  let ticket, freshMember=false;
  const trialEnabled=registration?.trial===true;
  let callbackEnabled=false, callbackOpen=false, callbackBusy=false, callbackDraft, callbackStatus='', callbackReceipts=[];
  const callbackWords={
    open:['Request a callback','Omba ufuatiliaji'], purpose:['Your summary and contact detail will be saved for local support. Use fictional details only. Nothing is sent or dialed here.','Muhtasari na maelezo ya mawasiliano yatahifadhiwa kwa usaidizi wa ndani. Tumia maelezo ya kubuni pekee. Hakuna ujumbe au simu itakayotumwa hapa.'],
    summary:['Issue summary','Muhtasari wa tatizo'], method:['Follow-up method','Njia ya ufuatiliaji'], phone:['Phone','Simu'], in_person:['In person','Ana kwa ana'],
    number:['Fictional phone number','Nambari ya simu ya kubuni'], place:['Fictional meeting place','Mahali pa kukutana pa kubuni'],
    consent:['I agree to save these details for follow-up.','Ninakubali kuhifadhi maelezo haya kwa ufuatiliaji.'],
    confirm:['Confirm callback','Thibitisha ufuatiliaji'], cancel:['Cancel','Ghairi'],
    retry:['Retry same request','Jaribu tena ombi lilelile'], saving:['Saving request…','Inahifadhi ombi…'],
    saved:['Callback receipt','Nambari ya ufuatiliaji'], failed:['Request not confirmed. Retry the same request or reopen to check receipts.','Ombi halijathibitishwa. Jaribu tena ombi lilelile au fungua upya kuangalia nambari za ufuatiliaji.'],
    invalid:['Check the summary and contact detail. Nothing was saved.','Kagua muhtasari na maelezo ya mawasiliano. Hakuna kilichohifadhiwa.']
  };
  const cbWord=k=>callbackWords[k][lang==='sw'?1:0];
  function presentCallback(){
    const show=member&&callbackEnabled&&!paused;
    get('callback-open').hidden=!show||callbackOpen;
    get('callback-form').hidden=!show||!callbackOpen;
    for(const [id,key] of [['open','open'],['purpose','purpose'],['summary-label','summary'],['method-label','method'],['consent-label','consent'],['cancel','cancel']])
      get('callback-'+id).textContent=cbWord(key);
    const select=get('callback-method');
    for(const o of select.options)o.textContent=cbWord(o.value);
    get('callback-contact-label').textContent=cbWord(select.value==='phone'?'number':'place');
    get('callback-contact').inputMode=select.value==='phone'?'tel':'text';
    for(const id of ['summary','method','contact','consent'])get('callback-'+id).disabled=Boolean(callbackDraft);
    get('callback-confirm').disabled=callbackBusy;
    get('callback-cancel').disabled=callbackBusy;
    get('callback-confirm').textContent=cbWord(callbackDraft?'retry':'confirm');
    const status=get('callback-status');
    status.hidden=!show||(!callbackStatus&&!callbackReceipts.length);
    status.textContent=callbackStatus?cbWord(callbackStatus):'';
    for(const item of callbackReceipts){
      const line=document.createElement('span');line.textContent=cbWord('saved')+': '+item.receipt;
      status.append(line);
    }
  }
  function clearCallback(){
    get('callback-form').reset();callbackOpen=false;callbackDraft=undefined;callbackStatus='';
  }
  if(member){
    get('callback-open').addEventListener('click',async()=>{
      const current=session;
      if(!current)return;
      callbackOpen=true;presentCallback();get('callback-summary').focus();
      try{
        const r=await api(thread('callback'));
        if(current===session&&callbackEnabled){
          for(const receipt of r.receipts)if(!callbackReceipts.some(x=>x.receipt===receipt.receipt))callbackReceipts.push(receipt);
          presentCallback();
        }
      }catch{}
    });
    get('callback-method').addEventListener('change',presentCallback);
    get('callback-cancel').addEventListener('click',()=>{
      if(!callbackBusy){clearCallback();presentCallback();get('callback-open').focus();}
    });
    get('callback-form').addEventListener('submit',e=>e.preventDefault());
    get('callback-confirm').addEventListener('click',async()=>{
      const current=session;
      if(!current||callbackBusy||!callbackEnabled||paused)return;
      if(!callbackDraft){
        if(!get('callback-form').reportValidity()||!get('callback-consent').checked)return;
        callbackDraft={requestId:crypto.randomUUID(),method:get('callback-method').value,
          summary:get('callback-summary').value,contact:get('callback-contact').value,consent:true};
      }
      callbackBusy=true;callbackStatus='saving';presentCallback();
      try{
        const r=await api(thread('callback'),callbackDraft);
        if(current!==session)return;
        if(!callbackReceipts.some(x=>x.receipt===r.receipt))callbackReceipts.push(r);
        clearCallback();
      }catch(err){
        if(current!==session)return;
        callbackStatus=err.status===400?'invalid':'failed';
        if(err.status===400)callbackDraft=undefined;
      }finally{
        if(current===session){
          callbackBusy=false;presentCallback();
          if(!callbackOpen)get('callback-open').focus();
        }
      }
    });
  }
  function presentTrial(){
    if(!trialEnabled)return;
    get("trial-open").textContent=translate("Ask about a trial");
    get("trial-label").textContent=translate("Trial topic");
    get("trial-review").textContent=translate("Review request");
    get("trial-cancel").textContent=translate("Cancel request");
    get("trial-confirm").textContent=translate(trialData?"Retry request":"Confirm request");
    for(const option of get("trial-topic").options)option.textContent=translate(trialTopics[option.value]);
    get("trial-open").hidden=paused||closed||trialOpen||trialReceived||Boolean(trialData);
    get("trial-form").hidden=paused||closed||trialReceived||(!trialOpen&&!trialData);
    get("trial-topic").disabled=Boolean(trialData)||trialReview;
    get("trial-review").hidden=trialReview||Boolean(trialData);
    get("trial-cancel").hidden=Boolean(trialData);
    get("trial-confirm").hidden=!trialReview&&!trialData;
    get("trial-confirm").disabled=trialBusy;
    const preview=get("trial-review-text");
    preview.hidden=!trialReview&&!trialData;
    preview.textContent=translate("Topic")+": "+translate(trialTopics[trialData?.topic??get("trial-topic").value]??"Product overview")+". "+translate("Source page")+": "+origin+". "+
      translate("This page and conversation go to the local support team so they can respond. Do not enter real details.");
    const channel=get("trial-channel");
    channel.textContent=translate("Replies stay in this chat on this site. Keep this visitor session to check back. We cannot contact you outside this chat.");
    channel.hidden=!trialOpen&&!trialData&&!trialReceived;
    const trail=get("trial-status");
    const key=trialBusy?"Submitting trial inquiry…":trialReceived?
      (closed?"Trial inquiry received. Conversation ended.":reception==="received"?"Trial inquiry received and accepted by an agent.":"Trial inquiry received. Waiting for a human agent."):
      trialData?"Trial inquiry not confirmed. Retry the same request.":"";
    trail.textContent=translate(key);trail.hidden=!key;
  }
  const translate=key=>lang==="sw"?(sw[key]??key):key;
  function say(key) {statusKey=key;status.textContent=translate(key);}
  function presentation() {
    if (!human) return;
    document.documentElement.lang=lang;
    get("locale-label").textContent=translate("Language");
    get("language").value=lang;
    if (launch.lastChild?.nodeType===Node.TEXT_NODE) launch.lastChild.nodeValue=" "+translate("Chat with us");
    get("title").textContent=brand?.title??registration?.title??translate("Customer support");
    const welcome=get("brand-welcome");
    if(brand){welcome.textContent=brand[lang];welcome.hidden=false;}
    get("close").setAttribute("aria-label",translate("Close chat"));
    list.setAttribute("aria-label",translate("Conversation"));
    get("compose").setAttribute("aria-label",translate("Compose message"));
    input.labels[0].textContent=translate("Message");
    input.placeholder=translate("Write a message…");
    if(sendButton.lastChild?.nodeType===Node.TEXT_NODE) sendButton.lastChild.nodeValue=" "+translate("Send");
    document.querySelector(".disclaimer").textContent=translate(member&&reception==="assistant"?"Local self-help · Use fictional data only":"Local human support · Use fictional data only");
    get("leave").textContent=translate("End visitor session");
    get("new").textContent=translate("Start a new conversation");
    get("new").hidden=paused||!closed;
    get("compose").hidden=paused||closed;
    get("lifecycle").hidden=!closed&&!transfers;
    get("lifecycle").textContent=closed?translate("Conversation ended."):transfers?translate("Conversation transferred to another agent."):"";
    humanRequest.textContent=translate("Ask a human agent");
    humanRequest.hidden=paused||closed||reception==="waiting"||reception==="received";
    const receptionLabel=get("reception");
    const receptionText=reception==="waiting"?"Waiting for a human agent.":
      reception==="received"?"A human agent has accepted this conversation.":"";
    const localized=translate(receptionText);
    if(receptionLabel.textContent!==localized)receptionLabel.textContent=localized;
    receptionLabel.hidden=!localized;
    for (const label of rendered.values()) {
      label.textContent=translate(label.dataset.key);
      const prefix=label.parentElement.querySelector('.source-prefix');
      if(prefix)prefix.textContent=translate("Source")+": ";
      const feedback=label.parentElement.querySelector(".answer-feedback");
      if(feedback)updateFeedback(feedback);
    }
    presentTrial();presentCallback();
    say(paused?pausedKey:statusKey);
  }
  let pending;
  let session, opening, sending=false, reading=false, retry, leaving=false, requesting=false;
  const keyBase="mpango-local-visitor-v1:"+app+":"+origin;
  let sessionKey=scopedGuest?undefined:keyBase;
  function restoreSaved(){
    try {
      const saved=JSON.parse(sessionStorage.getItem(sessionKey));
      session=saved?.session;
      retry=saved?.retry;
      if(trialEnabled){trialData=saved?.trialData;trialReceived=saved?.trialReceived===true;}
      if(saved?.lang)lang=saved.lang==="sw"?"sw":"en";
      input.value=saved?.draft??"";
    } catch {}
  }
  function openScopedStore(scope){
    const prefix=keyBase+":guest:";
    sessionKey=prefix+scope;
    // Rotate only this app and host's anonymous state, never host or other app storage.
    try {
      for(const key of Object.keys(sessionStorage))
        if(key===keyBase||(key.startsWith(prefix)&&key!==sessionKey))sessionStorage.removeItem(key);
    }catch{}
    restoreSaved();
    presentation();
  }
  function remember() {
    if(member||!sessionKey||lifetime.signal.aborted)return;
    try {
      if (session || input.value || lang!=="en" || trialData) sessionStorage.setItem(sessionKey,JSON.stringify({session,retry,draft:input.value,lang,trialData,trialReceived}));
      else sessionStorage.removeItem(sessionKey);
    } catch {}
  }
  function forget() {
    session=undefined;
    retry=undefined;
    callbackEnabled=false;callbackBusy=false;callbackReceipts=[];clearCallback();
    closed=false;transfers=0;reception="";
    trialData=undefined;trialReceived=false;trialOpen=false;trialReview=false;
    input.value="";
    list.replaceChildren();
    rendered.clear();
    presentation();
    remember();
  }
  const rendered = new Map();
  if (human) {
    list.replaceChildren();
    if(!checkedHost)restoreSaved();
    input.addEventListener("input",remember);
    const leave=get("leave");
    leave.hidden=member;
    leave.addEventListener("click",async()=>{
      if (member || sending || leaving || requesting || trialBusy) return;
      leaving=true;
      leave.disabled=true;
      const result=session?api("logout",{}):Promise.resolve();
      forget();
      try {await result;say("Visitor session ended.");}
      catch {say("Visitor session cleared here. Service could not confirm revocation.");}
      finally {leave.disabled=false;leaving=false;}
    });
    humanRequest.addEventListener("click",async()=>{
      if(requesting||leaving||closed||reception==="waiting"||reception==="received")return;
      requesting=true;humanRequest.disabled=true;
      try {
        await ensureSession();
        const result=await api(thread("human"),{});
        reception=result.reception;presentation();say("Human support requested.");
      } catch (err) {
        if(err?.status===410)availability(false);
        else say("Human support request not confirmed. Try again.");
      } finally {
        requesting=false;humanRequest.disabled=false;
        void refreshHuman();
      }
    });
    if(trialEnabled){
      const topic=get("trial-topic");
      for(const [value,label] of Object.entries(trialTopics))topic.add(new Option(translate(label),value));
      get("trial-open").addEventListener("click",()=>{trialOpen=true;presentTrial();topic.focus();});
      get("trial-review").addEventListener("click",()=>{trialReview=true;presentTrial();get("trial-confirm").focus();});
      get("trial-cancel").addEventListener("click",()=>{trialReview=false;trialOpen=false;presentTrial();get("trial-open").focus();});
      get("trial-confirm").addEventListener("click",async()=>{
        if(paused||closed||trialBusy||trialReceived||(!trialReview&&!trialData))return;
        trialData??={topic:topic.value,confirmed:true,requestId:crypto.randomUUID()};
        trialBusy=true;
        remember();presentTrial();
        try{
          await ensureSession();
          const receipt=await api(thread("trial"),trialData);
          trialReceived=receipt.received===true;
          if(trialReceived&&reception!=="received")reception=receipt.reception;
          if(trialReceived)say("");
        }catch(err){if(err.status===410)availability(false);}
        finally{trialBusy=false;remember();presentation();void refreshHuman();}
      });
    }
    get("locale").hidden=false;
    get("language").addEventListener("change",e=>{lang=e.target.value;remember();presentation();});
    get("new").addEventListener("click",()=>{
      forget();say("");input.focus();
      if(member){freshMember=true;void refreshHuman();}
    });
    presentation();
  }
  async function api(path, data) {
    const headers = member ? {Authorization:"HostSession "+ticket} : session ? {Authorization:"Bearer "+session.token} : {};
    if(scopedGuest)headers["X-Mpango-Guest"]=ticket;
    if (data) headers["Content-Type"]="application/json";
    const response=await fetch("/api/"+path,{method:data?"POST":"GET",headers,
      body:data&&JSON.stringify(data),...(checkedHost?{credentials:"omit"}:{}),signal:checkedHost?AbortSignal.any([lifetime.signal,AbortSignal.timeout(2500)]):AbortSignal.timeout(2500)});
    if(!response.ok){
      const code=response.status;
      if((member&&(code===401||code===503))||
         (scopedGuest&&(code===503||(code===401&&(await response.json().catch(()=>null))?.error==="Guest context ended"))))
        post("identity-unavailable");
      throw Object.assign(new Error("Request failed"),{status:code});
    }
    return response.json();
  }
  async function ensureSession(){
    if(session)return;
    if(checkedHost && !ticket)throw new Error("Host identity not available");
    if(!opening)opening=api(member?"member":"visitor",{
      app,parent:origin,...(member&&freshMember?{fresh:true}:{})
    }).then(created=>{session=created;freshMember=false;remember();})
      .finally(()=>{opening=undefined;});
    await opening;
  }
  const thread = (action) => "conversation/"+session.id+(action?"/"+action:"");
  const feedbackLabels={resolved:["Resolved","Imetatuliwa"],needs_help:["Still need help","Bado nahitaji msaada"]};
  function renderFeedback(label,m){
    let panel=label.parentElement.querySelector(".answer-feedback");
    if(!panel){
      panel=document.createElement("div");panel.className="answer-feedback";
      const status=document.createElement("small");status.setAttribute("role","status");
      for(const [value,[en,sw]] of Object.entries(feedbackLabels)){
        const button=document.createElement("button");button.type="button";
        button.dataset.feedback=value;button.dataset.key=en;button.dataset.sw=sw;
        button.addEventListener("click",async()=>{
          const current=session;
          if(panel.dataset.busy||closed||paused||!current)return;
          panel.dataset.busy="1";
          try {
            const result=await api(thread("feedback"),{messageId:m.id,value});
            if(current!==session||!panel.isConnected)return;
            panel.dataset.value=result.value;
            status.textContent=lang==="sw"?"Maoni yamehifadhiwa.":"Feedback saved.";
          }catch{
            if(current===session&&panel.isConnected)
              status.textContent=lang==="sw"?"Maoni hayajathibitishwa. Jaribu tena.":"Feedback not confirmed. Please retry.";
          }finally{
            delete panel.dataset.busy;
            updateFeedback(panel);
          }
        });
        panel.append(button);
      }
      panel.append(status);
      label.parentElement.append(panel);
    }
    if(!panel.dataset.busy)panel.dataset.value=m.feedback??"";
    updateFeedback(panel);
  }
  function updateFeedback(panel){
    for(const button of panel.querySelectorAll("button")){
      button.textContent=lang==="sw"?button.dataset.sw:button.dataset.key;
      button.setAttribute("aria-pressed",String(button.dataset.feedback===panel.dataset.value));
      button.disabled=closed||paused;
    }
  }
  function renderMessage(m) {
    const name = m.role==="assistant"?"AUTOMATED ASSISTANT":m.role==="agent"?"HUMAN SUPPORT":m.displayed?"YOU · DISPLAYED TO AGENT":"YOU · ACCEPTED BY LOCAL SERVICE";
    let label = rendered.get(m.id);
    if (!label) {
      label = append(m.role==="visitor"?"visitor":"reply",m.text,name);
      if(m.role==="assistant"){
        label.parentElement.dataset.speaker="assistant";
        label.parentElement.querySelector('p').lang=m.language;
        if(m.source){
          const citation=document.createElement("small"), prefix=document.createElement("span");
          prefix.className="source-prefix";
          prefix.textContent=translate("Source")+": ";
          citation.append(prefix,document.createTextNode(m.source+" (v"+m.version+")"));
          label.parentElement.append(citation);
        }
      }
      rendered.set(m.id,label);
    }
    if(member&&m.role==="assistant"&&m.kind==="answer"&&m.source)renderFeedback(label,m);
    label.dataset.key=name;
    if (label.textContent!==translate(name)) label.textContent=translate(name);
  }
  async function refreshHuman() {
    if (leaving || dialog.hidden || document.hidden) return;
    if(!session){
      if(!registration||checkingApp)return;
      if(member && ticket && !paused) {
        try {await ensureSession();} catch(err) {if(err?.status===410)availability(false);else say("Local service unavailable. No new delivery confirmed.");}
        if(session)void refreshHuman();
        return;
      }
      checkingApp=true;
      try{
        const state=await api("app-state?"+new URLSearchParams({app,parent:origin}));
        availability(state.enabled);
      }catch{}finally{checkingApp=false;}
      return;
    }
    if(reading)return;
    const prior=session;
    reading=true;
    try {
      const snapshot=await api(thread());
      const {messages}=snapshot;
      if (prior!==session || lifetime.signal.aborted || dialog.hidden || document.hidden) return;
      availability(snapshot.appDisabled!==true);
      if(member&&snapshot.appDisabled===true)return;
      if(callbackEnabled!==(snapshot.callbackEnabled===true)){
        callbackEnabled=snapshot.callbackEnabled===true;
        if(!callbackEnabled){clearCallback();callbackReceipts=[];}
        presentCallback();
      }
      if (closed!==snapshot.closed || transfers!==snapshot.transfers || reception!==snapshot.reception){
        closed=snapshot.closed;transfers=snapshot.transfers;
        // Do not replace an acknowledged human state with an older in-flight poll.
        if(reception!=="closed" && !closed){
          const progress={waiting:1,received:2};
          if((progress[snapshot.reception]??0)>=(progress[reception]??0))reception=snapshot.reception;
        }else if(closed)reception="closed";
        presentation();
      }
      if(member){
        const current=new Set(messages.map(m=>m.id));
        for(const [id,label] of rendered){
          if(label.parentElement.dataset.speaker==="assistant"&&!current.has(id)){
            label.parentElement.remove();
            rendered.delete(id);
          }
        }
      }
      const seen=[];
      for (const m of messages) {
        renderMessage(m);
        if ((m.role==="agent"||m.role==="assistant")&&!m.displayed) seen.push(m.id);
      }
      if (seen.length) await api(thread("seen"),{ids:seen});
    } catch (err) {
      if (session!==prior || sending) return;
      if (err.status===410) availability(false);
      else if (err.status===401) {forget();say("Visitor session ended. Start a new conversation.");}
      else say("Local service unavailable. No new delivery confirmed.");
    } finally { reading=false; }
  }
  async function sendHuman() {
    const text=input.value;
    if (paused || sending || leaving || closed || !text.trim() || text.length>500) return;
    sending=true;
    input.readOnly=true;
    sendButton.disabled=true;
    say("Sending to local service…");
    if (retry?.text!==text) retry={text,requestId:crypto.randomUUID(),language:lang};
    try {
      await ensureSession();
      remember();
      await api(thread("message"),{...retry,ackAfterSave:true});
      input.value="";
      retry=undefined;
      remember();
      say("Accepted by local service.");
    } catch (err) {
      if(err.status===410)availability(false);
      else say("Message unconfirmed. Draft kept; not marked delivered.");
    } finally {
      sending=false;
      input.readOnly=false;
      sendButton.disabled=false;
      await refreshHuman();
    }
  }
  let initialized = false, verifyingMember=false, collapseAck=false, collapsing=false;
  const post = (type) => window.parent.postMessage({ protocol, type, ...(type==="ready"&&brand?{dock:brand.dock}:{}), ...((type==="ready"||type==="availability")&&typeof registration?.enabled==="boolean"?{enabled:!paused}:{}) }, origin);
  function append(role, text, name) {
    const item = document.createElement("li");
    item.className = role;
    const label = document.createElement("span");
    label.className = "label";
    label.textContent = name ?? (role === "reply" ? "SIMULATED REPLY" : "YOU · LOCAL ONLY");
    const message = document.createElement("p");
    message.textContent = text;
    item.append(label, message);
    list.append(item);
    list.scrollTop = list.scrollHeight;
    return label;
  }

  function show(open, announce = true) {
    launch.hidden = open;
    launch.setAttribute("aria-expanded", String(open));
    dialog.hidden = !open;
    if (announce) post(open ? "open" : "close");
    if (announce || document.hasFocus()) (open ? get("title") : launch).focus();
    if (open) {
      list.scrollTop = list.scrollHeight;
      if (human) void refreshHuman();
    }
  }

  function requestClose() {
    if (!collapseAck) return show(false);
    if (collapsing || dialog.hidden) return;
    // Do not expose the launcher while the outer frame still owns the open rectangle.
    collapsing = true;
    post("close");
  }

  function reply(text) {
    const topic = text.toLowerCase();
    if (/deliver|ship|track/.test(topic)) return "For a real delivery enquiry, the support team would look up your tracking details. Nothing was sent or looked up in this demo.";
    if (/order|return/.test(topic)) return "For order help, the support team would usually ask for an order reference. Please don’t enter real order details in this demo.";
    if (/contact|support|help/.test(topic)) return "This demo isn’t connected to a team. Please use the website’s existing contact option if you need real help.";
    return "Thanks for trying MPANGO CHAT. This is a simulated reply; no message was sent to a support team.";
  }

  function offline() {
    input.readOnly = false;
    if (pending) {
      clearTimeout(pending.timer);
      if (!input.value) input.value = pending.text;
      pending = undefined;
    }
    sendButton.disabled = true;
    status.textContent = "Offline. Message not sent. Reconnect to try again.";
  }

  function online() {
    sendButton.disabled = Boolean(pending);
    status.textContent = "Connection restored. Drafts are not sent automatically.";
  }

  launch.addEventListener("click", () => show(true));
  get("close").addEventListener("click", requestClose);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.isComposing && !dialog.hidden) {
      event.preventDefault();
      requestClose();
    }
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !sendButton.disabled) {
      event.preventDefault();
      send();
    }
  });

  function send() {
    if (human) return sendHuman();
    if (!navigator.onLine) return offline();
    const text = input.value.trim();
    if (pending || !text || text.length > 500) {
      if (!pending) status.textContent = "Enter a message of 1–500 characters.";
      return;
    }
    input.value = "";
    input.readOnly = true;
    sendButton.disabled = true;
    status.textContent = "Preparing simulated reply…";
    const timer = setTimeout(() => {
      if (!navigator.onLine) return offline();
      pending = undefined;
      input.readOnly = false;
      sendButton.disabled = false;
      append("visitor", text);
      append("reply", reply(text));
      status.textContent = "";
    }, 550);
    pending = { text, timer };
  }
  sendButton.addEventListener("click", send);

  if (human) {
    setInterval(refreshHuman, 500);
  } else {
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
  }
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== origin) return;
    const data = event.data;
    if (data?.protocol !== protocol) return;
    if (data.type === "collapsed" && collapsing) {
      collapsing = false;
      show(false, false);
      return;
    }
    if (data.type === "focus-launcher" && initialized && !launch.hidden) {
      // The host may have received focus again after posting the request.
      if (document.hasFocus()) launch.focus({ preventScroll: true });
      return;
    }
    if(checkedHost && data.type==="dispose"){
      lifetime.abort();
      if(member)forget();
      return;
    }
    if (data.type !== "ping") return;
    if(checkedHost){
      if(!/^[a-f0-9-]{36}$/.test(data.ticket??"") || (ticket&&ticket!==data.ticket))return;
      ticket=data.ticket;
    }
    collapseAck = data.collapseAck === true;
    if (initialized) return post("pong");
    const ready=()=>{
      if(lifetime.signal.aborted)return;
      initialized=true;
      launch.hidden=false;
      post("ready");
    };
    if(!checkedHost)return ready();
    if(verifyingMember)return;
    verifyingMember=true;
    api((scopedGuest?"guest-state?":"member-state?")+new URLSearchParams({app,parent:origin}))
      .then(result=>{
        if(lifetime.signal.aborted)return;
        if(scopedGuest){
          if(!/^[a-f0-9-]{36}$/.test(result.scope??""))return post("identity-unavailable");
          openScopedStore(result.scope);
        }
        ready();
      },err=>{if(err.status!==401&&err.status!==503)post("identity-unavailable");})
      .finally(()=>{verifyingMember=false;});
  });
  if (!human && !navigator.onLine) offline();
})();
