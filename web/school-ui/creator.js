'use strict';
// Static copy may be reused. Never cache personal suggestions, work or class posts.
window.CardStudio=(()=>{
  let items=[],index=new Map(),loading;
  const params={chapter:0,term:'',filter:'all',idea:0};
  const chapter=n=>'Chapter '+n+' · '+navigation.chapterTitle(n);
  const titles={new:'Unpublished',pending:'In review',published:'Published'};
  const icons=['binary','world','cpu','settings','device-desktop','lock','scale','database','sitemap','stack-2','code','checks'];
  function add(p,tag,cls='',value){
    const n=document.createElement(tag);n.className=cls;
    if(value!=null)n.textContent=value;p.append(n);return n;
  }
  const box=(p,cls)=>add(p,'div',cls);
  const icon=(p,key)=>{const i=add(p,'i','ti ti-'+key);i.setAttribute('aria-hidden','true');return i;};
  function button(p,cls,txt,fn,glyph){
    const b=add(p,'button',cls,txt);b.type='button';b.onclick=fn;
    if(glyph)b.prepend(icon(document.createDocumentFragment(),glyph));return b;
  }
  function remember(rows){
    const en=text=>window.CSEnglish?.text(text)??text;
    const str=v=>typeof v==='string'?v:'';
    // A malformed/empty refresh must not wipe the catalog other surfaces use.
    if(!Array.isArray(rows)||!rows.some(r=>r&&typeof r==='object'&&typeof r.topic==='string'&&r.topic))
      return items;
    items=rows.filter(r=>r&&typeof r==='object'&&typeof r.topic==='string'&&r.topic)
      .map(r=>({topic:r.topic,label:en(str(r.label)||r.topic),
        chapter:Number.isInteger(r.chapter)&&r.chapter>=1&&r.chapter<=12?r.chapter:1,
        prompt:en(str(r.prompt)),
        aliases:Array.isArray(r.aliases)?r.aliases.filter(a=>typeof a==='string'):[]}));
    index=new Map(items.map(t=>[t.topic,t]));
    return items;
  }
  async function catalog(){
    if(items.length)return items;
    if(!loading)loading=api('/v1/card-topics').then(remember).finally(()=>{loading=null;});
    return loading;
  }
  const get=t=>index.get(t);
  function label(t,full=false){
    const row=get(t);
    if(!row)return window.StudyPlan.topicName(t)||'Other cards';
    return (full?'Ch. '+row.chapter+' · ':'')+row.label;
  }
  // Chapter references fold to one form so "chapter 01", "ch1" and
  // "第1章" all find Chapter 1, like the other search surfaces.
  const normalize=q=>String(q??'').normalize('NFKC').toLowerCase().replace(/[\s·、,，_\-]/gu,'')
    .replace(/第0*(\d+)章/g,'chapter$1')
    .replace(/\bch(?:apter)?\.?0*(\d+)/g,'chapter$1');
  function matches(row,term){
    return [row.label,row.topic,chapter(row.chapter),...row.aliases].some(k=>normalize(k).includes(term));
  }
  function chapters(p,cls,n){
    const f=add(p,'select',cls);
    f.setAttribute('aria-label','Choose chapter');
    for(let i=1;i<=12;i++)f.add(new Option(chapter(i),String(i)));
    f.value=String(n);return f;
  }
  function draw(parent,data,write,browse){
    data=data&&typeof data==='object'?data:{};
    const rawTopics=Array.isArray(data.topics)?data.topics:[];
    const topics=remember(rawTopics).map(t=>({...rawTopics.find(r=>r&&r.topic===t.topic),...t}));
    const root=box(parent,'cs-root'),top=box(root,'cs-top');
    const lookup=new Map(topics.map(t=>[t.topic,t]));
    const ideas=(Array.isArray(data.suggestions)?data.suggestions:[])
      .filter(i=>i&&typeof i==='object'&&typeof i.topic==='string');
    const hero=box(top,'cs-hero');
    const art=add(hero,'img','cs-art');art.alt='';art.src='/ui/creator.svg';
    const copy=box(hero,'cs-copy');
    function cycle(){
      const idea=ideas[params.idea%ideas.length];
      copy.replaceChildren();
      const intro=box(copy,'cs-intro');icon(intro,'sparkles');
      add(intro,'span','',idea?'Suggested topic':'Card studio');
      add(copy,'h2','',idea?label(idea.topic):'Teach a classmate');
      add(copy,'p','',idea&&typeof idea.reason==='string'&&idea.reason?idea.reason:'Pick a topic. Write one question and explain the answer.');
      const actions=box(copy,'cs-actions');
      const create=button(actions,'co-dark cs-new','Create card',()=>write(idea?.topic||topics[0]?.topic),'pencil');
      if(!idea&&!topics.length)create.disabled=true;
      if(ideas.length>1)button(actions,'co-link cs-cycle','Another topic',()=>{
        params.idea=(params.idea+1)%ideas.length;cycle();copy.querySelector('.cs-cycle').focus({preventScroll:true});
      },'refresh');
    }
    copy.setAttribute('aria-live','polite');cycle();
    const stats=box(top,'cs-stats'),heading=box(stats,'cs-line');
    add(heading,'strong','','Chapter coverage');
    const num=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
    add(heading,'span','cs-mini',num(data.published)+' topics published');
    const count=box(stats,'cs-count');add(count,'b','',num(data.chapters));add(count,'span','','/ 12 chapters');
    const byChapter=new Map();
    for(const row of topics){
      if(!byChapter.has(row.chapter))byChapter.set(row.chapter,[]);
      byChapter.get(row.chapter).push(row);
    }
    const trail=box(stats,'cs-trail');
    for(const [n,topics] of byChapter){
      const done=topics.some(t=>t.state==='published');
      const seg=add(trail,'span',done?'is-lit':'');seg.title=chapter(n)+(done?' · Covered':'');
    }
    const goal=[3,6,12].find(n=>n>num(data.chapters));
    const names={3:'Across chapters',6:'Connecting ideas',12:'All chapters'};
    const line=box(stats,'cs-goal');icon(line,'award');
    add(line,'span','',goal?'Cover '+(goal-num(data.chapters))+' more to earn “'+names[goal]+'”':'All chapters earned');
    add(stats,'p','cs-mini','Publish a card in each chapter. Topics in review · '+num(data.pending)+'.');
    const head=box(root,'cs-head');
    add(head,'h2','','Choose a topic');
    const search=box(head,'cs-search');icon(search,'search');
    const q=add(search,'input');q.type='search';q.autocomplete='off';q.spellcheck=false;q.autocapitalize='none';q.enterKeyHint='search';
    q.placeholder='Search all chapters, e.g. FIFO or linked list';q.setAttribute('aria-label','Search all topics');q.value=params.term;
    const area=box(root,'cs-catalog'),nav=add(area,'nav','cs-nav');nav.setAttribute('aria-label','Card chapter');
    const main=box(area,'cs-main');
    if(!params.chapter)params.chapter=lookup.get(ideas[0]?.topic)?.chapter||1;
    const select=chapters(main,'cs-select',params.chapter);
    select.onchange=()=>choose(Number(select.value));
    const row=box(main,'cs-filters');
    const filterButtons=[],navButtons=[];
    const result=add(main,'p','cs-result');result.setAttribute('role','status');
    const grid=box(main,'cs-grid');
    function choose(n){
      params.chapter=n;params.term=q.value='';params.filter='all';list();
    }
    for(const [n,topics] of byChapter){
      const b=button(nav,'cs-chapter','',()=>choose(n));b.dataset.chapter=n;
      const marker=add(b,'span','cs-number',String(n).padStart(2,'0'));
      const k=topics.filter(t=>t.state==='published').length;
      if(k===topics.length){marker.textContent='';icon(marker,'check');}
      add(b,'span','',navigation.chapterTitle(n));
      add(b,'small','',k+'/'+topics.length);
      navButtons.push(b);
    }
    const filters={all:['All',()=>true],new:['Unpublished',t=>t.state==='new'],published:['Published',t=>t.state==='published'],pending:['In review',t=>t.state==='pending'],shared:['Shared',t=>t.shared>0]};
    for(const [key,[caption]] of Object.entries(filters)){
      const b=button(row,'cs-filter',caption,()=>{params.filter=key;list();});b.dataset.filter=key;
      filterButtons.push(b);
    }
    function list(){
      const term=normalize(params.term);
      for(const b of navButtons)b.setAttribute('aria-pressed',String(!term&&Number(b.dataset.chapter)===params.chapter));
      for(const b of filterButtons)b.setAttribute('aria-pressed',String(b.dataset.filter===params.filter));
      select.value=String(params.chapter);select.hidden=!!term;
      const rows=topics.filter(t=>(term?matches(t,term):t.chapter===params.chapter)&&filters[params.filter][1](t));
      grid.replaceChildren();
      result.textContent=(term?'All chapters':chapter(params.chapter))+' · '+rows.length+' topics';
      if(!rows.length){
        const empty=box(grid,'cs-empty');
        add(empty,'p','',term?'No matches. Try another keyword.':'No matches in this chapter.');
        button(empty,'co-plain','Clear filter',()=>{choose(params.chapter);q.focus();});return;
      }
      for(const item of rows){
        const tile=add(grid,'article','cs-tile');
        tile.dataset.topic=item.topic;tile.dataset.state=item.state;
        const line=box(tile,'cs-line'),tag=box(line,'cs-chip');
        icon(tag,icons[item.chapter-1]);add(tag,'span','','Ch. '+item.chapter);
        add(line,'span','cs-state',Object.hasOwn(titles,item.state)?titles[item.state]:'Unpublished');
        add(tile,'h3','',item.label);
        add(tile,'p','',item.prompt);
        const actions=box(tile,'cs-actions');
        const b=button(actions,'cs-write',item.state==='new'?'Write card':'Write another',()=>write(item.topic),'pencil');
        b.setAttribute('aria-label',b.textContent+' · '+item.label);
        const drill=button(actions,'co-link cs-practice','Practise',()=>window.Community.practiceTopic(item.topic));
        drill.setAttribute('aria-label','Practise · '+item.label);
        if(Number.isFinite(item.shared)&&item.shared>0)button(actions,'co-link cs-browse','Class posts',()=>browse(item.topic),'stack-2');
      }
    }
    // Do not filter on half-composed IME text (pinyin intermediates flash
    // "No matches" and spam the live region); search once composition ends.
    q.addEventListener('input',e=>{if(e.isComposing)return;params.term=q.value;list();});
    q.addEventListener('compositionend',()=>{params.term=q.value;list();});
    list();
  }
  function picker(parent,preferred,onChange){
    const row=box(parent,'cs-pick');
    const start=get(preferred)||items[0];
    if(!start){add(row,'p','co-sub','No topics available yet.');
      const empty=add(row,'select','co-field');empty.disabled=true;return empty;}
    const left=box(row,''),right=box(row,'');
    add(left,'label','','Chapter').htmlFor='cs-chapter';
    const group=chapters(left,'co-field',start.chapter);group.id='cs-chapter';
    add(right,'label','','Topic').htmlFor='co-select';
    const field=add(right,'select','co-field');field.id='co-select';
    const tip=add(parent,'p','co-sub cs-prompt');
    function change(){
      const t=get(field.value);
      if(!t){tip.textContent='No topics in this chapter yet.';field.disabled=true;onChange(null);return;}
      field.disabled=false;tip.textContent='Writing tip · '+t.prompt;onChange(t);
    }
    function choose(){
      field.replaceChildren();
      for(const t of items)if(t.chapter===Number(group.value))field.add(new Option(t.label,t.topic));
      if(!field.children.length)field.value='';
      else if(Number(group.value)===start.chapter)field.value=start.topic;
      change();
    }
    group.onchange=choose;field.onchange=change;choose();
    return field;
  }
  function preview(form,title,body){
    const aside=add(form,'aside','cs-preview');
    const line=box(aside,'cs-line');add(line,'strong','','Class preview');add(line,'small','cs-mini','Test yourself');
    let back=false,topic;
    const flip=button(aside,'cs-flip','',()=>{back=!back;paint();});
    const tag=add(flip,'span','cs-face');
    const text=add(flip,'span','cs-text');
    const action=add(flip,'span','cs-turn');
    function paint(){
      tag.textContent=(back?'Back':'Front')+' · '+(topic?.label||'Flashcard');
      text.textContent=(back?body:title).value.trim()||(back?'Explain the answer and reasoning on the back':'Ask one clear question on the front');
      text.scrollTop=0;
      action.textContent=back?'Show question':'Show answer';icon(action,'refresh');
      flip.setAttribute('aria-pressed',String(back));
    }
    title.addEventListener('input',()=>{back=false;paint();});
    body.addEventListener('input',()=>{back=true;paint();});
    add(aside,'p','cs-mini','Answer the question from memory. Check that the back explains why before submitting for review.');
    return {aside,set(t){topic=t;back=false;paint();}};
  }
  return {catalog,draw,picker,preview,get,label,matches,normalize,all:()=>items};
})();
