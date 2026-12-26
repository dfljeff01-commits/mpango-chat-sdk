(() => {
  "use strict";
  const script = document.currentScript;
  if (!script || !script.src) return;

  const managed = script.dataset.mpangoManaged === "true";
  const origin = new URL(script.src).origin;
  const current = window.MpangoChat;
  if (current !== undefined) {
    if (!managed && current?.version === "1.1.0" && current?.source === origin) current.init();
    return;
  }

  const url = new URL(script.src);
  const id = script.dataset.appId ?? url.searchParams.get("appId");
  const human = id === "local_html" || id === "local_react" || id === "local_harbor" || id === "local_handoff" ||
    (url.searchParams.get("mode")==="human"&&/^[a-z][a-z0-9_-]{0,47}$/.test(id??""));
  if ((!human && id !== "public_demo") || !["http:", "https:"].includes(location.protocol) ||
      origin === location.origin || !/^https?:\/\//.test(origin) ||
      !Element.prototype.attachShadow) return;

  let instance;
  const protocol = "mpango-chat/v1";
  const src = new URL("/v1/frame.html", origin);
  src.searchParams.set("appId", id);
  src.searchParams.set("parentOrigin", location.origin);
  const startsSw=human && (url.searchParams.get("locale")??script.dataset.locale)==="sw";
  if(startsSw) src.searchParams.set("locale","sw");

  function element(name, className, label) {
    const node = document.createElement(name);
    if (className) node.className = className;
    if (label) node.textContent = label;
    return node;
  }

  function init() {
    if (instance) return;
    const controller = new AbortController();
    instance = { controller, dispose: () => {} };
    const owner = instance;

    const mount = () => {
      if (instance !== owner) return;
      const { signal } = controller;
      const host = element("mpango-chat-host");
      if (url.searchParams.get("dock") === "left") host.setAttribute("data-dock", "left");
      // Keep the container inert even if the shell stylesheet never loads.
      host.style.setProperty("display", "none", "important");
      const root = host.attachShadow({ mode: "open" });
      const css = element("link");
      css.rel = "stylesheet";
      css.href = new URL("/v1/shell.css", origin).href;

      const fallback = element("button", "retry", startsSw?"Mazungumzo hayapatikani · Jaribu tena":"Chat unavailable · Retry");
      fallback.type = "button";
      fallback.hidden = true;
      fallback.setAttribute("aria-label", startsSw?"Mazungumzo hayapatikani. Jaribu tena.":"Chat unavailable. Retry chat");
      if (human) fallback.classList.add("human-retry");
      const status = element("span", "sr-only");
      const notice = element("span", "waiting");
      notice.hidden = true;
      notice.setAttribute("aria-hidden", "true");
      status.setAttribute("role", "status");
      if(startsSw) host.lang="sw";
      root.append(css, fallback, status);
      if (human) root.append(notice);

      let frame, interval, cssTimer, waitingTimer, lastSeen, pendingFocus = false, ready = false;
      function clearWaiting() {
        window.clearTimeout(waitingTimer);
        if (human) {
          notice.hidden = true;
          notice.textContent = "";
          status.textContent = "";
        }
      }

      function clearFrame() {
        clearWaiting();
        window.clearInterval(interval);
        frame?.remove();
        frame = undefined;
        pendingFocus = false;
        ready = false;
      }

      function mayReturnFocus() {
        const focused = document.activeElement;
        return pendingFocus && document.hasFocus() &&
          (focused === host || focused === document.body || focused === document.documentElement);
      }

      function showFallback() {
        const focused = root.activeElement === frame || root.activeElement === fallback || mayReturnFocus();
        clearFrame();
        fallback.hidden = false;
        status.textContent = startsSw?"Mazungumzo hayapatikani. Tovuti bado inafanya kazi.":"Chat unavailable. The rest of the website is still available.";
        if (focused) fallback.focus();
      }

      function post(type) {
        frame?.contentWindow?.postMessage({ protocol, type }, origin);
      }

      function connect(restoreFocus = false) {
        clearFrame();
        pendingFocus = restoreFocus;
        fallback.hidden = true;
        status.textContent = "";
        if (human) waitingTimer = window.setTimeout(() => {
          const label = startsSw ? "Inapakia mazungumzo ya ndani…" : "Loading local chat…";
          notice.textContent = label;
          notice.hidden = false;
          status.textContent = label;
        }, 320);
        frame = element("iframe", "frame");
        frame.title = "MPANGO CHAT support";
        frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
        frame.referrerPolicy = "origin";
        frame.src = src.href;
        // Visibility (not display) lets the initial frame finish loading.
        frame.setAttribute("data-state", "loading");
        frame.addEventListener("load", () => {
          if (!frame) return;
          ready = false;
          frame.dataset.state = "loading";
          lastSeen = Date.now();
          post("ping");
        }, { signal });
        root.append(frame);
        lastSeen = Date.now();
        interval = window.setInterval(() => {
          if (document.hidden) {
            lastSeen = Date.now();
            return;
          }
          if (Date.now() - lastSeen > (ready ? 9000 : 4500)) return showFallback();
          post("ping");
        }, 1000);
      }

      window.addEventListener("message", (event) => {
        if (!frame || event.origin !== origin || event.source !== frame.contentWindow) return;
        const data = event.data;
        if (!data || typeof data !== "object" || data.protocol !== protocol) return;
        if (data.type === "ready" || data.type === "pong") {
          lastSeen = Date.now();
          if (!ready && data.type === "ready") {
            frame.dataset.state = "closed";
            ready = true;
            clearWaiting();
            status.textContent = "";
            const restore = mayReturnFocus();
            pendingFocus = false;
            if (restore) {
              frame.focus({ preventScroll: true });
              post("focus-launcher");
            }
          }
        } else if (ready && (data.type === "open" || data.type === "close")) {
          frame.dataset.state = data.type === "open" ? "open" : "closed";
        }
      }, { signal });
      document.addEventListener("visibilitychange", () => {
        lastSeen = Date.now();
        if (!document.hidden) post("ping");
      }, { signal });
      // A retry can finish after the visitor resumes work on the host page.
      document.addEventListener("pointerdown", (event) => {
        if (event.target !== host) pendingFocus = false;
      }, { capture: true, signal });
      document.addEventListener("focusin", (event) => {
        if (event.target !== host && event.target !== document.body &&
            event.target !== document.documentElement) pendingFocus = false;
      }, { capture: true, signal });
      fallback.addEventListener("click", () => connect(root.activeElement === fallback), { signal });
      css.addEventListener("load", () => {
        window.clearTimeout(cssTimer);
        if (instance !== owner) return;
        host.style.removeProperty("display");
        connect();
      }, { signal, once: true });
      css.addEventListener("error", destroy, { signal, once: true });
      owner.dispose = () => {
        clearFrame();
        window.clearTimeout(cssTimer);
        host.remove();
      };
      document.body.append(host);
      cssTimer = window.setTimeout(destroy, 6000);
    };

    if (document.body) mount();
    else document.addEventListener("DOMContentLoaded", mount, { once: true, signal: controller.signal });
  }

  function destroy() {
    if (!instance) return;
    const old = instance;
    instance = undefined;
    old.controller.abort();
    old.dispose();
  }

  window.MpangoChat = Object.freeze({ version: "1.1.0", source: origin, init, destroy });
  if (!managed) init();
})();
