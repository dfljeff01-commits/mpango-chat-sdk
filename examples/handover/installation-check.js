(() => {
  'use strict';
  // This check observes only the current rehearsal page. It never initializes
  // the widget, reads an iframe, or submits an operator form. The only optional read
  // is the rehearsal host’s fixed loopback service status.
  const panel=document.querySelector('#installation-check');
  const service='http://127.0.0.1:4184';
  if(!panel||location.origin!=='http://127.0.0.1:4198')return;
  const result=panel.querySelector('[role=status]');
  const field=key=>panel.querySelector('[data-field="'+key+'"]');
  const messages={
    unchecked:'',
    pending:'Checking this page… / Ukaguzi unaendelea…',
    unknown:'Needs confirmation. Verify the application ID, website address and status in Merchant Setup. If they match, sign in if required or reload the practice page and check again. / Inahitaji uthibitisho. Hakiki kitambulisho, anwani na hali katika Mipangilio ya Duka. Ikihitajika ingia au pakia upya kisha ukague tena.',
    'wrong-origin':'Website address does not match. Ask the shop owner to confirm the address in Merchant Setup, then generate new instructions. / Anwani ya tovuti hailingani. Thibitisha anwani katika Mipangilio ya Duka kisha toa maagizo mapya.',
    disabled:'Application is not enabled. The shop owner can review and enable it in Merchant Setup when ready. / Programu haijawashwa. Mmiliki anaweza kuikagua na kuiwasha katika Mipangilio ya Duka.',
    missing:'Not installed on this page. Ask the maintainer to apply the current instructions and reopen this page. / Haijasakinishwa kwenye ukurasa huu. Tumia maagizo ya sasa kisha fungua tena ukurasa huu.',
    wrong:'The installation does not match this application or service. Compare the installed snippet with the current instructions. / Usakinishaji haulingani na programu au huduma hii. Linganisha msimbo na maagizo ya sasa.',
    unavailable:'Chat is not responding here. Check that the local chat service is running, verify the installed address, then reload and check again. Existing support still works. / Gumzo halijibu hapa. Hakikisha huduma ya ndani inaendeshwa, hakiki anwani kisha pakia upya. Usaidizi wa awali bado unafanya kazi.',
    ready:'Chat entry is ready on this page. No conversation or agent reply was tested. / Kitufe cha gumzo kiko tayari. Hakuna mazungumzo au jibu la mhudumu lililojaribiwa.'
  };
  function show(state){result.dataset.state=state;result.textContent=messages[state];}
  const read=()=>['app','origin','enabled'].map(key=>field(key).value.trim());
  let timer,run=0;
  function cancel(){clearTimeout(timer);run++;}
  panel.addEventListener('input',()=>{cancel();show('unchecked');});
  addEventListener('pagehide',()=>{cancel();show('unchecked');});
  panel.querySelector('button').addEventListener('click',()=>{
    cancel();
    const [id,origin,enabled]=read(),current=run,until=performance.now()+6200;
    if(!/^[a-z][a-z0-9_-]{0,47}$/.test(id)||!/^https?:\/\/[^/?#]+$/.test(origin))return show('unknown');
    if(origin!==location.origin)return show('wrong-origin');
    if(enabled==='no')return show('disabled');
    if(enabled!=='yes')return show('unknown');
    show('pending');
    const check=async()=>{
      if(current!==run)return;
      const scripts=[...document.scripts].flatMap(script=>{
        if(!script.src)return [];
        const url=new URL(script.src);
        if(url.pathname!=='/v1/widget.js')return [];
        return [{url,id:script.dataset.appId??url.searchParams.get('appId')}];
      });
      const hosts=[...document.querySelectorAll('mpango-chat-host')];
      if(scripts.length>1||hosts.length>1)return show('unknown');
      if(scripts.length===1&&(scripts[0].id!==id||scripts[0].url.origin!==service))return show('wrong');
      const frame=hosts[0]?.shadowRoot?.querySelector('iframe.frame');
      const fallback=hosts[0]?.shadowRoot?.querySelector('button.retry');
      if(frame&&scripts.length===1){
        const url=new URL(frame.src);
        if(url.origin!==service||url.searchParams.get('appId')!==id||url.searchParams.get('parentOrigin')!==origin)return show('wrong');
        if(frame.dataset.appAvailability==='disabled')return show('disabled');
        if(frame.dataset.appAvailability==='enabled'&&['closed','open'].includes(frame.dataset.state)&&frame.getClientRects().length>0){
          let status;
          try{
            const response=await fetch('/installation-state?'+new URLSearchParams({app:id}),{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(1700)});
            if(response.ok)status=(await response.json()).status;
          }catch{}
          if(current!==run)return;
          if(!frame.isConnected||frame.dataset.appAvailability!=='enabled')return show('unknown');
          return show(status==='enabled'?'ready':status==='unavailable'?'unavailable':'unknown');
        }
      }
      if(fallback&&!fallback.hidden&&fallback.getClientRects().length>0)return show('unavailable');
      if(performance.now()>=until){
        return show(!scripts.length&&!hosts.length?'missing':'unknown');
      }
      timer=setTimeout(check,100);
    };
    check();
  });
})();
