const { createElement: h, StrictMode, useEffect, useState } = window.React;
const mode = document.body.dataset.chat;
const hasChat = mode === "enabled" || mode === "human";
const { useMpangoChat } = hasChat ? await import("/react-hook.mjs") : {};
const widgetUrl = mode === "human"
  ? "http://127.0.0.1:4184/v1/widget.js?appId=local_react&dock=left"
  : "http://127.0.0.1:4174/v1/widget.js";

function Chat() {
  const { state, retry } = useMpangoChat(widgetUrl);
  return state === "unavailable"
    ? h("button", { type:"button", onClick:retry }, "Retry chat script")
    : null;
}

function App() {
  const [route, setRoute] = useState(() => location.hash.slice(1) || "catalog");
  const [mounted, setMounted] = useState(true);
  const [saves, setSaves] = useState(0);
  useEffect(() => {
    const read = () => setRoute(location.hash.slice(1) || "catalog");
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return h("main", {},
    h("h1", {}, "Demo shop"),
    h("nav", {}, ...["catalog", "orders", "account"].map(name =>
      h("a", { href:"#"+name, key:name }, name)
    )),
    h("h2", {}, route),
    h("label", {}, "Shop name ", h("input", { form:"shop" })),
    h("form", { id:"shop", onSubmit:event => { event.preventDefault(); setSaves(n => n+1); } },
      h("button", { id:"save", type:"submit" }, "Save")),
    h("output", { id:"saves", "aria-label":"Save count" }, String(saves)),
    hasChat && h("button", { type:"button", onClick:()=>setMounted(v=>!v) }, mounted ? "Disable chat" : "Enable chat"),
    hasChat && mounted && route !== "account" ? h(Chat, { key:route }) : null
  );
}

window.ReactDOM.createRoot(document.querySelector("#app")).render(h(StrictMode, {}, h(App)));
