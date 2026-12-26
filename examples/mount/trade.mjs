const R=window.React,h=R.createElement;
const url=document.querySelector('meta[name="support-embed"]')?.content;
const {useMpangoChat}=url?await import('/react-hook.mjs'):{};
function Support(){useMpangoChat(url);return null;}
function Shop(){
  const [route,routeTo]=R.useState(location.hash.slice(1)||'catalog');
  const [saves,save]=R.useState(0);
  R.useEffect(()=>{const change=()=>routeTo(location.hash.slice(1)||'catalog');
    window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change);},[]);
  return h('main',null,h('h1',null,'Fictional wholesale trade'),
    h('nav',null,h('a',{href:'#catalog'},'Catalog'),' ',h('a',{href:'#orders'},'Orders'),' ',h('a',{href:'/contact'},'Existing contact')),
    h('h2',null,route),
    h('form',{onSubmit:e=>{e.preventDefault();save(n=>n+1);}},
      h('label',null,'Shop name ',h('input',{required:true})),h('button',null,'Save'),h('output',null,String(saves))),
    url?h(Support):null);
}
window.ReactDOM.createRoot(document.querySelector('#root')).render(h(Shop));
