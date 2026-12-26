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
const brandLabels={title:'Brand name',en:'English welcome',sw:'Kiswahili welcome',color:'Theme color',dock:'Dock direction'};
function brandEditor(initial,heading){
  let row=initial;
  const section=el('details'), summary=el('summary','Brand settings');
  section.append(summary);
  function render(){
    const current=row.brandHistory.at(-1);
    heading.textContent=current.values.title;
    const hint=el('p','Preview is private. Save draft before publishing. Visitors see published changes when they reload. Restoring a version keeps messages and receiving group unchanged.');
    const form=el('form'), inputs={};
    for(const key of Object.keys(brandLabels)){
      const label=el('label',brandLabels[key]+' ');
      const input=el(key==='dock'?'select':key==='title'||key==='color'?'input':'textarea');
      input.name=key;input.required=true;
      if(key==='dock')input.append(new Option('Right','right'),new Option('Left','left'));
      else if(key==='color')input.type='color';
      else input.maxLength=key==='title'?80:480;
      input.value=(row.brandDraft??current.values)[key];
      label.append(input);form.append(label);inputs[key]=input;
    }
    const button=(text)=>{const node=el('button',text);node.type='button';return node;};
    const save=el('button','Save draft'), publish=button('Publish saved draft');
    const stored=row.brandDraft;
    const getValues=()=>Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.value]));
    const published=el('p','Published version '+current.version);
    const width=el('label','Preview width '), size=el('select');
    size.append(new Option('Phone','phone'),new Option('Desktop','desktop'));width.append(size);
    const language=el('label','Preview in '), lang=el('select');
    lang.append(new Option('English','en'),new Option('Kiswahili','sw'));lang.value=row.locale;language.append(lang);
    const preview=el('div'), bubble=el('div'), title=el('strong'), welcome=el('p'), launcher=el('span');
    preview.className='brand-preview';bubble.className='brand-bubble';launcher.className='brand-launcher';
    bubble.append(title,welcome,launcher);preview.append(bubble);
    function updatePreview(){
      const values=getValues();
      preview.dataset.size=size.value;preview.dataset.dock=values.dock;
      bubble.lang=lang.value;title.textContent=values.title;welcome.textContent=values[lang.value];
      launcher.textContent=lang.value==='en'?'Chat with us':'Zungumza nasi';
      const luminance=[1,3,5].map(i=>parseInt(values.color.slice(i,i+2),16)/255)
        .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
        .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
      preview.style.setProperty('--brand',values.color);
      preview.style.setProperty('--ink',luminance>.179?'#000':'#fff');
      publish.disabled=!stored||Object.keys(inputs).some(key=>values[key]!==stored[key]);
    }
    form.oninput=updatePreview;size.onchange=updatePreview;lang.onchange=updatePreview;
    async function change(action,extra,success){
      const active=document.activeElement;
      const controls=[...section.querySelectorAll('button,input,select,textarea')];
      controls.forEach(c=>c.disabled=true);
      try{
        row=await api('brand',{id:row.id,revision:row.brandRevision??0,action,...extra});
        render();summary.focus();notice(success);
      }catch(err){
        controls.forEach(c=>c.disabled=false);updatePreview();active?.focus();notice(err.message);
      }
    }
    form.onsubmit=e=>{e.preventDefault();void change('save',{values:getValues()},'Draft saved. Visitors still see the published version.');};
    publish.onclick=()=>void change('publish',{},'Brand published. Visitors can reload the same website.');
    form.append(save,publish);
    const log=el('ol');log.setAttribute('aria-label','Brand version history');
    for(const record of [...row.brandHistory].reverse()){
      const line=el('li','Version '+record.version+' · '+row.id+' · '+(record.actor??'Initial setup')+
        (record.at?' · '+record.at:'')+' · '+(record.action==='restore'?'Restored from '+record.restoredFrom+' · ':'')+
        (record.changed.map(key=>brandLabels[key]).join(', ')||'Initial settings'));
      if(record!==current){
        const restore=button('Restore version '+record.version);
        restore.onclick=()=>void change('restore',{version:record.version},'Earlier brand restored as a new published version.');
        line.append(' ',restore);
      }
      log.append(line);
    }
    section.replaceChildren(summary,hint,published,form,width,language,preview,el('h4','Version history'),log);
    updatePreview();
  }
  render();return section;
}
async function refresh(){
  const {org,teams,apps}=await api('apps');
  by('shop').textContent='Shop: '+org;
  const select=by('create').elements.team, saved=select.value;
  select.replaceChildren(...teams.map(team=>new Option(team,team)));
  if(teams.includes(saved))select.value=saved;
  by('apps').replaceChildren(...apps.map(row=>{
    const card=el('article'), heading=el('h3',row.title);card.append(heading,el('p',row.origin+' · '+row.team+' · '+row.locale),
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
    card.append(brandEditor(row,heading));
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
