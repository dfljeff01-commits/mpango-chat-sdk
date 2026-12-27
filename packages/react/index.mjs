import { useEffect, useState } from "react";

let owner;

function attach(url, onState) {
  if (owner && owner.url !== url) throw new Error("Configure one MPANGO CHAT script per page.");
  if (!owner) {
    if (window.MpangoChat !== undefined || [...document.scripts].some(script=>{
      if(!script.src)return false;
      const attached=new URL(script.src);
      return attached.origin===new URL(url).origin&&attached.pathname==="/v1/widget.js"&&script.dataset.mpangoManaged!=="true";
    })) {
      throw new Error("Remove the plain HTML snippet before using React integration.");
    }
    const script = document.createElement("script");
    script.async = true;
    script.src = url;
    script.dataset.appId = new URL(url).searchParams.get("appId") ?? "public_demo";
    script.dataset.mpangoManaged = "true";
    const entry = { url, clients: new Set(), script, state: "loading", api: null };
    script.onload = () => {
      const api = window.MpangoChat;
      if (api?.version !== "1.1.0" || api.source !== new URL(url).origin) return fail(entry);
      entry.api = api;
      if (entry.clients.size) api.init();
      entry.state = "ready";
      for (const fn of entry.clients) fn("ready");
    };
    script.onerror = () => fail(entry);
    owner = entry;
    document.head.append(script);
  }
  const entry = owner;
  entry.clients.add(onState);
  entry.api?.init();
  onState(entry.state);
  return () => {
    entry.clients.delete(onState);
    if (!entry.clients.size) entry.api?.destroy();
  };
}

function fail(entry) {
  entry.state = "unavailable";
  entry.script.remove();
  if (owner === entry) owner = undefined;
  for (const fn of entry.clients) fn("unavailable");
}

/** Mount one shared demo widget per page. Keep the URL stable across routes. */
export function useMpangoChat(scriptUrl) {
  const [state, setState] = useState("idle");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!scriptUrl) {
      setState("idle");
      return;
    }
    try {
      return attach(new URL(scriptUrl, document.baseURI).href, setState);
    } catch {
      setState("unavailable");
    }
  }, [scriptUrl, attempt]);
  return { state, retry: () => setAttempt(n => n + 1) };
}
