const R=window.React,h=R.createElement;
const root=document.querySelector('#support-root');
const scriptUrl=root.dataset.script;
const {useMpangoChat}=scriptUrl?await import('/react-hook.mjs'):{};

function Widget({url}){
  useMpangoChat(url);
  return null;
}
function Support(){
  const [mode,setMode]=R.useState('enabled');
  R.useEffect(()=>{
    const suspend=()=>setMode('removed');
    window.addEventListener('mpango:identity-changing',suspend);
    return ()=>window.removeEventListener('mpango:identity-changing',suspend);
  },[]);
  if(!scriptUrl)return h('p',null,'React host ready without account chat.');
  return h('section',null,
    h('button',{type:'button',onClick:()=>setMode('disabled')},'Disable account widget'),
    h('button',{type:'button',onClick:()=>setMode('enabled')},'Enable account widget'),
    h('button',{type:'button',onClick:()=>setMode('removed')},'Remove account widget'),
    h('p',null,mode==='enabled'?'React account help enabled':'Existing support only'),
    mode!=='removed'?h(Widget,{url:mode==='enabled'?scriptUrl:null}):null);
}
window.ReactDOM.createRoot(root).render(h(R.StrictMode,null,h(Support)));
