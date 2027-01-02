'use strict';
window.CardTrail=(()=>{
  const params={chapter:1,term:''};
  let redraw;
  const chapter=n=>{const title=navigation.chapterTitle(n);
    return 'Chapter '+n+(title?' · '+title:'');};
  const label=t=>window.CardStudio.label(t);
  function add(p,tag,c='',text){
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    el.className=c;p.append(el);return el;
  }
  const box=(p,c)=>add(p,'div',c);
  function icon(p,k){add(p,'i','ti ti-'+k).setAttribute('aria-hidden','true');}
  function button(p,c,handler){
    const el=add(p,'button',c);el.type='button';el.onclick=handler;return el;
  }
  function hero(p,g,start){
    if(!g||typeof g!=='object')g={};
    const wrap=box(p,'co-hero cp-hero');
    redraw=()=>{
    wrap.replaceChildren();
    const raw=g.tracks?.[params.chapter]||g.next;
    const base=(raw&&typeof raw==='object'?raw:null)||{kind:'done',count:0,reason:''};
    const count=Number.isFinite(base.count)&&base.count>0?Math.trunc(base.count):0;
    // Unknown/prototype kinds fall back instead of reading Object.prototype.
    const kind=['learn','review','resume','shared','done'].includes(base.kind)?base.kind:'next';
    const n={kind,count,
      topic:typeof base.topic==='string'&&base.topic?base.topic:null,
      reason:typeof base.reason==='string'?base.reason:''};
    const copy=box(wrap,'co-copy');
    const tags={learn:'Next set',review:n.count+' due',resume:'Continue',shared:'Class cards',done:'Done for today'};
    const verbs={learn:'Start',resume:'Continue',review:'Review',shared:'Study class cards'};
    add(copy,'span','co-label',(params.chapter>12?'A2':'AS')+'  /  '+(tags[n.kind]||'Next set')+' · Ch. '+params.chapter);
    add(copy,'h2','',n.topic?label(n.topic):n.count?'Mixed review':'All done for today!');
    add(copy,'p','',window.CSEnglish?.text(n.reason)??n.reason);
    if(g.deferred&&window.DueQueue)add(copy,'p','co-sub',window.DueQueue.deferralCopy(
      g.deferred,g.deferred_from?Date.parse(g.deferred_from)/86400000:null));
    if(n.count){
      const b=button(copy,'co-dark',()=>start('next',null,null,null,params.chapter));
      icon(b,'bolt');b.append((verbs[n.kind]||'Start')+' · '+n.count+(n.count===1?' card':' cards'));
    }
    const img=add(wrap,'img');img.src='/ui/trek.svg';img.alt='';img.width=354;img.height=263;
    };redraw();
  }
  function shared(p,g,start){
    if(!g.shared.length)return;
    const cap=box(p,'co-line');
    add(cap,'h2','','Class cards');
    add(cap,'span','co-sub','Approved · up to 8 per set');
    const row=box(p,'co-topics cp-shared');
    for(const t of g.shared){
      const b=button(row,'co-topic',()=>start('shared',t.topic));b.dataset.topic=t.topic;
      icon(b,'stack-2');
      const copy=box(b,'co-topic-copy');
      add(copy,'strong','',window.CardStudio.label(t.topic,true));
      add(copy,'span',t.due?'co-due':'co-sub',t.due?t.due+' due':t.total+(t.total===1?' card':' cards')+' · reviewed '+t.seen);
      icon(b,'chevron-right');
    }
  }
  function draw(p,g,start){
    if(!p||!g||typeof g!=='object')return;
    // Malformed catalogue payloads must not take down the flashcards home.
    const count=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
    const clean=t=>({...t,chapter:count(t.chapter),seen:count(t.seen),total:count(t.total),
      due:count(t.due),known:count(t.known),retained:count(t.retained)});
    g={...g,topics:Array.isArray(g.topics)?g.topics.filter(t=>t&&typeof t==='object').map(clean).filter(t=>t.chapter>0):[],
       shared:Array.isArray(g.shared)?g.shared.filter(t=>t&&typeof t==='object').map(clean):[],
       summary:Object.fromEntries(['total','known','retained'].map(k=>[k,
         Number.isFinite(g.summary?.[k])&&g.summary[k]>0?Math.trunc(g.summary[k]):0]))};
    shared(p,g,start);
    const s=g.summary;
    const bar=box(p,'co-line cp-bar'),intro=box(bar,'');
    const chapters=[...new Set(g.topics.map(t=>t.chapter))].sort((a,b)=>a-b);
    // A remembered chapter that no longer exists would trap the student
    // on an empty list whose Back button returns to the same chapter.
    if(chapters.length&&!chapters.includes(params.chapter)){
      params.chapter=chapters[0];redraw?.();
    }
    add(intro,'h2','',chapters.some(n=>n>12)?'AS and A2 flashcards':'AS flashcards');
    add(intro,'span','co-sub',g.topics.length+' topics · '+s.total+' cards · '+s.known+' recalled · '+s.retained+' retained');
    // Confusable pairs entry, beside the flashcards it complements.
    window.Confusable?.entry(p,{onOpen:()=>{location.hash='#confusable';}});
    const search=add(bar,'label','cp-search');icon(search,'search');
    const input=add(search,'input');input.type='search';input.maxLength=60;input.value=params.term;input.autocomplete='off';input.spellcheck=false;input.autocapitalize='none';input.enterKeyHint='search';
    input.placeholder='Search topics, e.g. FIFO or SQL';input.setAttribute('aria-label','Search cards in all chapters');
    const layout=box(p,'cp-layout');
    const nav=add(layout,'nav','cp-nav');nav.setAttribute('aria-label','Flashcard chapters');
    const select=add(layout,'select','cp-select');select.setAttribute('aria-label','Choose a chapter');
    const lane=box(layout,'cp-lane');
    const counter=add(lane,'div','cp-counter');counter.setAttribute('aria-live','polite');
    const strip=box(lane,'cp-strip');
    const list=box(lane,'cp-list');
    const footer=add(lane,'small','cp-help','“Recalled later” means you chose “Got it” again when a card was due. Self-reviews do not affect exam marks.');
    function go(n){
      params.chapter=n;params.term=input.value='';redraw?.();render();
      if(counter.getBoundingClientRect().top<0)counter.scrollIntoView({block:'start'});
    }
    for(const i of chapters){
      const rows=g.topics.filter(t=>t.chapter===i);
      const completed=rows.filter(r=>r.total>0&&r.known>=r.total).length;
      const due=rows.reduce((n,r)=>n+r.due,0);
      const b=button(nav,'cp-chapter',()=>go(i));b.dataset.chapter=i;
      add(b,'b','',String(i).padStart(2,'0'));
      add(b,'span','',navigation.chapterTitle(i));
      const mark=add(b,'small',due?'cp-badge':'',due?due+' due':completed+'/'+rows.length);
      if(!due)mark.title='Topics where you recalled every card';
      select.add(new Option(chapter(i)+(due?' · '+due+' due':''),String(i)));
    }
    function render(){
      const term=window.CardStudio.normalize(params.term);
      const rows=g.topics.filter(t=>{
        const meta=window.CardStudio.get(t.topic);
        return !term?t.chapter===params.chapter:meta?window.CardStudio.matches(meta,term):
          window.CardStudio.normalize(label(t.topic)+t.topic).includes(term);
      });
      if(term&&!select.querySelector('option[value=""]')){
        const option=new Option('Searching all chapters','');option.disabled=true;select.add(option,0);
      }
      if(!term)select.querySelector('option[value=""]')?.remove();
      select.value=term?'':String(params.chapter);
      for(const b of nav.children)b.setAttribute('aria-pressed',!term&&Number(b.dataset.chapter)===params.chapter);
      const seen=rows.reduce((n,t)=>n+t.seen,0),total=rows.reduce((n,t)=>n+t.total,0);
      counter.replaceChildren();
      add(counter,'h3','',term?'All chapters · '+rows.length+' results':chapter(params.chapter));
      if(rows.length)add(counter,'span','','Reviewed '+seen+' / '+total);
      strip.replaceChildren();list.replaceChildren();
      footer.hidden=strip.hidden=!rows.length;
      if(!rows.length){
        add(list,'p','cp-empty','No matches. Try an abbreviation or another keyword.');
        const b=button(list,'co-link',()=>go(params.chapter));b.append('Back to chapter');return;
      }
      const progress=add(strip,'progress','co-meter');progress.max=Math.max(1,total);progress.value=Math.min(Math.max(0,seen),progress.max);
      progress.setAttribute('aria-label','Reviewed '+seen+' / '+total);
      rows.forEach((r,i)=>{
        const row=box(list,'cp-row');
        const preferredRaw=g.tracks?.[params.chapter]||g.next;
        const preferred=preferredRaw&&typeof preferredRaw==='object'?preferredRaw:null;
        const next=!!preferred&&r.topic===preferred.topic&&preferred.kind==='learn';
        const b=button(row,'co-topic cp-node',()=>start('topic',r.topic,null,null,r.chapter));
        b.dataset.topic=r.topic;
        b.dataset.state=r.due?'due':r.total>0&&r.retained>=r.total?'gold':r.total>0&&r.known>=r.total?'ok':next?'next':r.seen?'partial':'new';
        const coin=add(b,'span','cp-coin');
        if(['new','partial'].includes(b.dataset.state))coin.textContent=String(i+1);
        else icon(coin,{due:'refresh',gold:'sparkles',ok:'check',next:'bolt'}[b.dataset.state]);
        const copy=box(b,'cp-body');
        const line=box(copy,'cp-title');add(line,'strong','',(term?'Ch. '+r.chapter+' · ':'')+label(r.topic));
        if(r.due)add(line,'span','co-due',r.due+' due');
        else if(next)add(line,'span','cp-pick','Next');
        const meta=box(copy,'cp-meta');
        if(r.total<=10){
          const ticks=add(meta,'span','cp-ticks');ticks.setAttribute('aria-hidden','true');
          for(let j=0;j<r.total;j++)add(ticks,'span',j<r.retained?'gold':j<r.known?'ok':j<r.seen?'miss':'');
        }
        add(meta,'span','',r.retained===r.total?'Recalled later '+r.total:r.seen?'Recalled '+r.known+' / '+r.total:r.total+' cards · New');
        icon(b,'chevron-right');
      });
    }
    input.oninput=e=>{if(e.isComposing)return;params.term=input.value;render();};
    input.addEventListener('compositionend',()=>{params.term=input.value;render();});
    select.onchange=()=>go(Number(select.value));
    render();
  }
  return {hero,draw};
})();
