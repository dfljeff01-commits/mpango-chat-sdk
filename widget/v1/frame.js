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
  if (window.parent === window || config.get("appId") !== "public_demo" ||
      !document.querySelector('link[rel="stylesheet"]')?.sheet) return;

  const get = (name) => document.getElementById(name);
  const launch = get("launcher");
  const dialog = get("chat");
  const input = get("message");
  const sendButton = get("send");
  const list = get("transcript");
  const status = get("status");
  let pending;
  let initialized = false;
  const post = (type) => window.parent.postMessage({ protocol, type }, origin);
  function append(role, text) {
    const item = document.createElement("li");
    item.className = role;
    const label = document.createElement("span");
    label.className = "label";
    label.textContent = role === "reply" ? "SIMULATED REPLY" : "YOU · LOCAL ONLY";
    const message = document.createElement("p");
    message.textContent = text;
    item.append(label, message);
    list.append(item);
    list.scrollTop = list.scrollHeight;
  }

  function show(open) {
    launch.hidden = open;
    launch.setAttribute("aria-expanded", String(open));
    dialog.hidden = !open;
    post(open ? "open" : "close");
    (open ? get("title") : launch).focus();
    if (open) list.scrollTop = list.scrollHeight;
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

  window.addEventListener("offline", offline);
  window.addEventListener("online", online);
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
  if (!navigator.onLine) offline();
})();
