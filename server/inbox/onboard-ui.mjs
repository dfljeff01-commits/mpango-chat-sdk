const by=id=>document.getElementById(id);
const form=by('onboard'), codes=by('codes'), result=by('result'), status=by('status');
function clear(){codes.replaceChildren();result.hidden=true;}
by('clear').onclick=clear;
let request;
addEventListener('pagehide',()=>{request?.abort();clear();form.reset();});
form.onsubmit=async e=>{
  e.preventDefault();clear();status.textContent='';
  const button=form.querySelector('button');
  if(button.disabled)return;
  const values=Object.fromEntries(new FormData(form));
  form.elements.passcode.value='';button.disabled=true;
  const attempt=request=new AbortController();
  try{
    const r=await fetch('/api/onboard',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(values),signal:AbortSignal.any([attempt.signal,AbortSignal.timeout(2500)])});
    const data=await r.json();
    if(attempt.signal.aborted)return;
    if(!r.ok)throw Error(data.error);
    for(const [label,value] of [['Administrator code',data.admin],...data.seats.map(x=>[x.id,x.code])]){
      const dt=document.createElement('dt'), dd=document.createElement('dd');
      dt.textContent=label;dd.textContent=value;codes.append(dt,dd);
    }
    form.reset();result.hidden=false;status.textContent='Shop '+data.org+' created.';
  }catch(err){if(!attempt.signal.aborted)status.textContent=err.message;}
  finally{button.disabled=false;}
};
