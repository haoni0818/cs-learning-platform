'use strict';
// Static copy may be reused. Never cache personal suggestions, work or class posts.
window.CardStudio=(()=>{
  let items=[],index=new Map(),loading;
  const params={chapter:0,term:'',filter:'all',idea:0};
  const chapter=n=>'第 '+n+' 章 · '+navigation.chapterTitle(n);
  const titles={new:'未发布',pending:'待审核',published:'已发布'};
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
    items=rows.map(({topic,label,chapter,prompt,aliases})=>({topic,label,chapter,prompt,aliases}));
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
    if(!row)return window.StudyPlan.topicName(t)||'其他闪卡';
    return (full?'第 '+row.chapter+' 章 · ':'')+row.label;
  }
  const normalize=q=>q.normalize('NFKC').toLowerCase().replace(/[\s·、,，_\-]/gu,'');
  function matches(row,term){
    return [row.label,row.topic,chapter(row.chapter),...row.aliases].some(k=>normalize(k).includes(term));
  }
  function chapters(p,cls,n){
    const f=add(p,'select',cls);
    f.setAttribute('aria-label','选择章节');
    for(let i=1;i<=12;i++)f.add(new Option(chapter(i),String(i)));
    f.value=String(n);return f;
  }
  function draw(parent,data,write,browse){
    remember(data.topics);
    const root=box(parent,'cs-root'),top=box(root,'cs-top');
    const lookup=new Map(data.topics.map(t=>[t.topic,t]));
    const ideas=data.suggestions;
    const hero=box(top,'cs-hero');
    const art=add(hero,'img','cs-art');art.alt='';art.src='/ui/creator.svg';
    const copy=box(hero,'cs-copy');
    function cycle(){
      const idea=ideas[params.idea%ideas.length];
      copy.replaceChildren();
      const intro=box(copy,'cs-intro');icon(intro,'sparkles');
      add(intro,'span','',idea?'推荐你讲一讲':'闪卡创作室');
      add(copy,'h2','',idea?label(idea.topic):'把知识讲给同学');
      add(copy,'p','',idea?idea.reason:'选好一个考点，写一个问题和自己的解释。');
      const actions=box(copy,'cs-actions');
      button(actions,'co-dark cs-new','开始写卡',()=>write(idea?.topic||data.topics[0].topic),'pencil');
      if(ideas.length>1)button(actions,'co-link cs-cycle','换一个',()=>{
        params.idea=(params.idea+1)%ideas.length;cycle();copy.querySelector('.cs-cycle').focus({preventScroll:true});
      },'refresh');
    }
    copy.setAttribute('aria-live','polite');cycle();
    const stats=box(top,'cs-stats'),heading=box(stats,'cs-line');
    add(heading,'strong','','跨章创作');
    add(heading,'span','cs-mini',data.published+' 个考点已发布');
    const count=box(stats,'cs-count');add(count,'b','',data.chapters);add(count,'span','','/ 12 章');
    const byChapter=new Map();
    for(const row of data.topics){
      if(!byChapter.has(row.chapter))byChapter.set(row.chapter,[]);
      byChapter.get(row.chapter).push(row);
    }
    const trail=box(stats,'cs-trail');
    for(const [n,topics] of byChapter){
      const done=topics.some(t=>t.state==='published');
      const seg=add(trail,'span',done?'is-lit':'');seg.title=chapter(n)+(done?' · 已覆盖':'');
    }
    const goal=[3,6,12].find(n=>n>data.chapters);
    const names={3:'跨章讲解员',6:'知识串联者',12:'全章创作者'};
    const line=box(stats,'cs-goal');icon(line,'award');
    add(line,'span','',goal?'再覆盖 '+(goal-data.chapters)+' 章，点亮「'+names[goal]+'」':'已点亮「全章创作者」');
    add(stats,'p','cs-mini','每章至少发布一张卡。待审核 '+data.pending+' 个考点。');
    const head=box(root,'cs-head');
    add(head,'h2','','选择考点');
    const search=box(head,'cs-search');icon(search,'search');
    const q=add(search,'input');q.type='search';q.autocomplete='off';
    q.placeholder='搜索全部章节，如 FIFO、链表';q.setAttribute('aria-label','搜索全部考点');q.value=params.term;
    const area=box(root,'cs-catalog'),nav=add(area,'nav','cs-nav');nav.setAttribute('aria-label','创作章节');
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
    const filters={all:['全部',()=>true],new:['未发布',t=>t.state==='new'],published:['已发布',t=>t.state==='published'],pending:['待审核',t=>t.state==='pending'],shared:['有分享',t=>t.shared>0]};
    for(const [key,[caption]] of Object.entries(filters)){
      const b=button(row,'cs-filter',caption,()=>{params.filter=key;list();});b.dataset.filter=key;
      filterButtons.push(b);
    }
    function list(){
      const term=normalize(params.term);
      for(const b of navButtons)b.setAttribute('aria-pressed',String(!term&&Number(b.dataset.chapter)===params.chapter));
      for(const b of filterButtons)b.setAttribute('aria-pressed',String(b.dataset.filter===params.filter));
      select.value=String(params.chapter);select.hidden=!!term;
      const rows=data.topics.filter(t=>(term?matches(t,term):t.chapter===params.chapter)&&filters[params.filter][1](t));
      grid.replaceChildren();
      result.textContent=(term?'搜索全部章节':chapter(params.chapter))+' · '+rows.length+' 个考点';
      if(!rows.length){
        const empty=box(grid,'cs-empty');
        add(empty,'p','',term?'没找到符合条件的考点，换个关键词试试。':'本章暂时没有符合条件的考点。');
        button(empty,'co-plain','清除筛选',()=>{choose(params.chapter);q.focus();});return;
      }
      for(const item of rows){
        const tile=add(grid,'article','cs-tile');
        tile.dataset.topic=item.topic;tile.dataset.state=item.state;
        const line=box(tile,'cs-line'),tag=box(line,'cs-chip');
        icon(tag,icons[item.chapter-1]);add(tag,'span','','第 '+item.chapter+' 章');
        add(line,'span','cs-state',titles[item.state]);
        add(tile,'h3','',item.label);
        add(tile,'p','',item.prompt);
        const actions=box(tile,'cs-actions');
        const b=button(actions,'cs-write',item.state==='new'?'写这张卡':'再写一张',()=>write(item.topic),'pencil');
        b.setAttribute('aria-label',b.textContent+' · '+item.label);
        const drill=button(actions,'co-link cs-practice','先练一组',()=>window.Community.practiceTopic(item.topic));
        drill.setAttribute('aria-label','先练一组 · '+item.label);
        if(item.shared)button(actions,'co-link cs-browse','看分享',()=>browse(item.topic),'stack-2');
      }
    }
    q.addEventListener('input',()=>{params.term=q.value;list();});
    list();
  }
  function picker(parent,preferred,onChange){
    const row=box(parent,'cs-pick');
    const start=get(preferred)||items[0];
    const left=box(row,''),right=box(row,'');
    add(left,'label','','章节').htmlFor='cs-chapter';
    const group=chapters(left,'co-field',start.chapter);group.id='cs-chapter';
    add(right,'label','','考点').htmlFor='co-select';
    const field=add(right,'select','co-field');field.id='co-select';
    const tip=add(parent,'p','co-sub cs-prompt');
    function change(){
      const t=get(field.value);tip.textContent='写作提示　'+t.prompt;onChange(t);
    }
    function choose(){
      field.replaceChildren();
      for(const t of items)if(t.chapter===Number(group.value))field.add(new Option(t.label,t.topic));
      if(Number(group.value)===start.chapter)field.value=start.topic;
      change();
    }
    group.onchange=choose;field.onchange=change;choose();
    return field;
  }
  function preview(form,title,body){
    const aside=add(form,'aside','cs-preview');
    const line=box(aside,'cs-line');add(line,'strong','','同学会看到');add(line,'small','cs-mini','翻面自测');
    let back=false,topic;
    const flip=button(aside,'cs-flip','',()=>{back=!back;paint();});
    const tag=add(flip,'span','cs-face');
    const text=add(flip,'span','cs-text');
    const action=add(flip,'span','cs-turn');
    function paint(){
      tag.textContent=(back?'背面':'正面')+' · '+(topic?.label||'闪卡');
      text.textContent=(back?body:title).value.trim()||(back?'在背面解释答案和理由':'在正面写一个可以回答的问题');
      text.scrollTop=0;
      action.textContent=back?'翻回问题':'翻到背面';icon(action,'refresh');
      flip.setAttribute('aria-pressed',String(back));
    }
    title.addEventListener('input',()=>{back=false;paint();});
    body.addEventListener('input',()=>{back=true;paint();});
    add(aside,'p','cs-mini','试着只看正面回答。检查背面有没有解释“为什么”，再送给老师审核。');
    return {aside,set(t){topic=t;back=false;paint();}};
  }
  return {catalog,draw,picker,preview,get,label,matches,normalize,all:()=>items};
})();
