import {createServer} from 'node:http';
import {embed} from '../../server/inbox/apps.mjs';
const texts={
 en:{title:'Fictional wholesale software',summary:'Browse a sample catalog and see how a shop could organize orders. This page uses invented data only.',
 name:'Sample shop name',save:'Save sample shop',chat:'Use chat mode',old:'Use existing mode',contact:'Existing contact',done:'Sample shop saved.'},
 sw:{title:'Programu ya kubuni ya jumla',summary:'Vinjari katalogi ya mfano na uone jinsi duka linavyoweza kupanga maagizo. Tovuti hii hutumia data ya kubuni pekee.',
 name:'Jina la duka la mfano',save:'Hifadhi duka la mfano',chat:'Tumia hali ya mazungumzo',old:'Tumia hali ya awali',contact:'Njia ya awali ya mawasiliano',done:'Duka la mfano limehifadhiwa.'}
};
for(const [port,app] of [[4195,'orchard_overview'],[4196,'juniper_overview']]){
  const snippet=embed(app).html;
  createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1:'+port);
    const locale=url.searchParams.get('lang')==='sw'?'sw':'en';
    const t=texts[locale],chat=url.searchParams.get('mode')==='chat',q='lang='+locale;
    const respond=(status,html)=>res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html);
    if(url.pathname==='/saved'&&req.method==='POST'){
      req.resume();
      return respond(200,'<h1>'+t.done+'</h1>');
    }
    if(url.pathname==='/contact'&&!chat&&req.method==='GET')return respond(200,'<h1>'+t.contact+'</h1>');
    if(req.method!=='GET'||url.pathname!=='/')return respond(404,'Not found');
    respond(200,`<!doctype html><html lang="${locale}"><meta charset="utf-8"><title>${t.title}</title>
      <h1>${t.title}</h1><p>${t.summary}</p>
      <nav><a href="/?mode=${chat?'chat':'old'}&amp;lang=en">English</a> <a href="/?mode=${chat?'chat':'old'}&amp;lang=sw">Kiswahili</a>
      <a href="/?mode=${chat?'old':'chat'}&amp;${q}">${chat?t.old:t.chat}</a></nav>
      <form action="/saved?${q}" method="post"><label>${t.name} <input name="shop" autocomplete="off" required></label><button>${t.save}</button></form>
      ${chat?snippet:'<p><a href="/contact?'+q+'">'+t.contact+'</a></p>'}</html>`);
  }).listen(port,'127.0.0.1');
}
