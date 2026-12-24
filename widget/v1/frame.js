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
  const human = app === "local_html" || app === "local_react" || app === "local_harbor";
  if (window.parent === window || (!human && app !== "public_demo") ||
      !document.querySelector('link[rel="stylesheet"]')?.sheet) return;

  const get = (name) => document.getElementById(name);
  const launch = get("launcher");
  const dialog = get("chat");
  const input = get("message");
  const sendButton = get("send");
  const list = get("transcript");
  const status = get("status");
  let pending;
  let session, sending=false, reading=false, retry, leaving=false;
  const sessionKey="mpango-local-visitor-v1:"+app+":"+origin;
  function remember() {
    try {
      if (session || input.value) sessionStorage.setItem(sessionKey,JSON.stringify({session,retry,draft:input.value}));
      else sessionStorage.removeItem(sessionKey);
    } catch {}
  }
  function forget() {
    session=undefined;
    retry=undefined;
    input.value="";
    list.replaceChildren();
    rendered.clear();
    remember();
  }
  const rendered = new Map();
  if (human) {
    list.replaceChildren();
    try {
      const saved=JSON.parse(sessionStorage.getItem(sessionKey));
      session=saved?.session;
      retry=saved?.retry;
      input.value=saved?.draft??"";
    } catch {}
    input.addEventListener("input",remember);
    const leave=get("leave");
    leave.hidden=false;
    leave.addEventListener("click",async()=>{
      if (sending || leaving) return;
      leaving=true;
      leave.disabled=true;
      const result=session?api("logout",{}):Promise.resolve();
      forget();
      try {await result;status.textContent="Visitor session ended.";}
      catch {status.textContent="Visitor session cleared here. Service could not confirm revocation.";}
      finally {leave.disabled=false;leaving=false;}
    });
    document.querySelector(".disclaimer").textContent = "Local human support · Use fictional data only";
  }
  async function api(path, data) {
    const headers = session ? {Authorization:"Bearer "+session.token} : {};
    if (data) headers["Content-Type"]="application/json";
    const response=await fetch("/api/"+path,{method:data?"POST":"GET",headers,
      body:data&&JSON.stringify(data),signal:AbortSignal.timeout(2500)});
    if (!response.ok) throw Object.assign(new Error("Request failed"),{status:response.status});
    return response.json();
  }
  const thread = (action) => "conversation/"+session.id+(action?"/"+action:"");
  function renderMessage(m) {
    const name = m.role==="agent"?"HUMAN SUPPORT":m.displayed?"YOU · DISPLAYED TO AGENT":"YOU · ACCEPTED BY LOCAL SERVICE";
    let label = rendered.get(m.id);
    if (!label) {
      label = append(m.role==="agent"?"reply":"visitor",m.text,name);
      rendered.set(m.id,label);
    }
    if (label.textContent!==name) label.textContent=name;
  }
  async function refreshHuman() {
    if (!session || reading || leaving || dialog.hidden || document.hidden) return;
    const prior=session;
    reading=true;
    try {
      const {messages}=await api(thread());
      if (prior!==session || dialog.hidden || document.hidden) return;
      const seen=[];
      for (const m of messages) {
        renderMessage(m);
        if (m.role==="agent"&&!m.displayed) seen.push(m.id);
      }
      if (seen.length) await api(thread("seen"),{ids:seen});
    } catch (err) {
      if (session!==prior || sending) return;
      if (err.status===401) {forget();status.textContent="Visitor session ended. Start a new conversation.";}
      else status.textContent="Local service unavailable. No new delivery confirmed.";
    } finally { reading=false; }
  }
  async function sendHuman() {
    const text=input.value;
    if (sending || leaving || !text.trim() || text.length>500) return;
    sending=true;
    input.readOnly=true;
    sendButton.disabled=true;
    status.textContent="Sending to local service…";
    if (retry?.text!==text) retry={text,requestId:crypto.randomUUID()};
    try {
      if (!session) session=await api("visitor",{app,parent:origin});
      remember();
      await api(thread("message"),retry);
      input.value="";
      retry=undefined;
      remember();
      status.textContent="Accepted by local service.";
    } catch {
      status.textContent="Message unconfirmed. Draft kept; not marked delivered.";
    } finally {
      sending=false;
      input.readOnly=false;
      sendButton.disabled=false;
      await refreshHuman();
    }
  }
  let initialized = false;
  const post = (type) => window.parent.postMessage({ protocol, type }, origin);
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

  function show(open) {
    launch.hidden = open;
    launch.setAttribute("aria-expanded", String(open));
    dialog.hidden = !open;
    post(open ? "open" : "close");
    (open ? get("title") : launch).focus();
    if (open) {
      list.scrollTop = list.scrollHeight;
      if (human) void refreshHuman();
    }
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
  get("close").addEventListener("click", () => show(false));
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.isComposing && !dialog.hidden) {
      event.preventDefault();
      show(false);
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
    if (data.type === "focus-launcher" && initialized && !launch.hidden) {
      // The host may have received focus again after posting the request.
      if (document.hasFocus()) launch.focus({ preventScroll: true });
      return;
    }
    if (data.type !== "ping") return;
    if (!initialized) {
      initialized = true;
      launch.hidden = false;
      post("ready");
    } else {
      post("pong");
    }
  });
  if (!human && !navigator.onLine) offline();
})();
