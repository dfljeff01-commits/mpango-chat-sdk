const by=id=>document.getElementById(id);
const notice=text=>{by('notice').textContent=text;};
let token;
function signedOut(){
  token=undefined;by('workspace').hidden=true;by('login').hidden=false;by('apps').replaceChildren();
}
async function api(path,data){
  const headers=token?{Authorization:'Bearer '+token}:{};
  if(data)headers['Content-Type']='application/json';
  const response=await fetch('/api/setup/'+path,{method:data?'POST':'GET',headers,
    body:data&&JSON.stringify(data),signal:AbortSignal.timeout(2500)});
  const result=await response.json();
  if(!response.ok){
    if(response.status===401&&token)signedOut();
    throw Error(result.error);
  }
  return result;
}
function el(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n;}
async function refresh(){
  const {org,teams,apps}=await api('apps');
  by('shop').textContent='Shop: '+org;
  const select=by('create').elements.team, saved=select.value;
  select.replaceChildren(...teams.map(team=>new Option(team,team)));
  if(teams.includes(saved))select.value=saved;
  by('apps').replaceChildren(...apps.map(row=>{
    const card=el('article');card.append(el('h3',row.title),el('p',row.origin+' · '+row.team+' · '+row.locale),
      el('p',row.enabled?'Enabled':'Preview / disabled'));
    const toggle=el('button',row.enabled?'Disable application':'Enable application');
    toggle.onclick=async()=>{
      toggle.disabled=true;
      try{await api('availability',{id:row.id,enabled:!row.enabled});await refresh();notice('Application '+(row.enabled?'disabled.':'enabled.'));}
      catch(err){notice(err.message);toggle.disabled=false;}
    };
    card.append(toggle);
    for(const [label,code] of [['HTML snippet',row.html],['React snippet','useMpangoChat('+JSON.stringify(row.react)+');']]){
      const wrapper=el('label',label), textarea=el('textarea');
      textarea.readOnly=true;textarea.value=code;wrapper.append(textarea);
      const copy=el('button','Copy '+label);
      copy.onclick=async()=>{try{await navigator.clipboard.writeText(code);notice(label+' copied.');}
        catch{textarea.focus();textarea.select();notice('Code selected. Copy it with your keyboard.');}};
      card.append(wrapper,copy);
    }
    return card;
  }));
}
by('login').onsubmit=async e=>{
  e.preventDefault();
  try{const result=await api('login',Object.fromEntries(new FormData(e.currentTarget)));token=result.token;
    e.target.reset();await refresh();by('workspace').hidden=false;by('login').hidden=true;notice('Signed in.');}
  catch(err){notice(err.message);}
};
by('logout').onclick=async()=>{try{await api('logout',{});}catch{}signedOut();notice('Signed out.');};
by('create').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget,button=form.querySelector('button');button.disabled=true;
  try{await api('apps',Object.fromEntries(new FormData(form)));await refresh();form.reset();notice('Preview created. Review the details before enabling.');}
  catch(err){notice(err.message);}
  finally{button.disabled=false;}
};
