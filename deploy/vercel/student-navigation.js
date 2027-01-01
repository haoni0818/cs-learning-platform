'use strict';
// Student-only class build. Use normal hash routes so draft guards still run.
window.StudentNavigation=(()=>{
  const data=window.PAPER_FILTER;
  const sections=Object.entries(data.chapters).flatMap(([chapter,c])=>
    c.sections.map(s=>({...s,chapter,name:data.section_names[s.code]||s.name})));
  const links=[['today','Today'],['practice','Practice'],['flashcards','Flashcards'],
    ['mistakes','Mistakes'],['weekly','Homework'],['past-papers','Past papers'],
    ['paper-filter','Classified questions'],['paper-frequency','Exam frequency']];
  let rail,trigger;
  const filters={chapter:'',section:'',year:'',season:'',keyword:''};
  function el(parent,tag,text,cls){
    const n=document.createElement(tag);
    if(text!=null)n.textContent=text;
    if(cls)n.className=cls;
    parent.append(n);return n;
  }
  function link(host,hash,label){
    const a=el(host,'a',label);a.href='#'+hash;return a;
  }
  function collapse(){
    rail.classList.remove('expanded');trigger.setAttribute('aria-expanded','false');
  }
  function update(){
    if(!rail)return;
    collapse();
    const route=location.hash.slice(1).split('/')[0]||'today';
    for(const a of rail.querySelectorAll('a')){
      if(a.hash==='#'+route)a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
  }
  function mount(app,learning){
    if(rail)return;
    rail=document.createElement('aside');rail.className='study-rail';
    rail.setAttribute('aria-label','Study navigation');
    app.before(rail);
    trigger=el(rail,'button','☰   Study menu','sr-toggle');
    trigger.setAttribute('aria-controls','study-links');
    const list=el(rail,'div');list.id='study-links';
    trigger.onclick=()=>trigger.setAttribute('aria-expanded',String(rail.classList.toggle('expanded')));
    rail.onkeydown=e=>{if(e.key==='Escape'){collapse();trigger.focus()}};
    rail.addEventListener('focusout',e=>{if(!rail.contains(e.relatedTarget))collapse()});
    for(const [hash,label] of links){
      if(hash==='today')el(list,'strong','Study');
      if(hash==='past-papers')el(list,'strong','Exam practice');
      const a=link(list,hash,label);
      a.onclick=e=>{
        collapse();
        if(location.hash===a.hash&&!app.querySelector('.session')){
          const dest=['practice','flashcards','mistakes'].includes(hash)?app.querySelector('.head'):app;
          if(dest){e.preventDefault();dest.scrollIntoView({block:'start'})}
        }
      };
    }
    el(list,'strong','Progress');
    const b=el(list,'button','My learning');b.setAttribute('aria-haspopup','dialog');
    b.onclick=()=>{collapse();learning()};
    update();
  }
  function catalogue(app,frequency){
    const page=el(app,'section',null,'p3-index');
    const title=frequency?'Exam frequency':'Classified questions';
    document.title=title+' · CS Learning';
    el(page,'strong','CAMBRIDGE 9618   /   PAPER 3','p3-kicker');
    el(page,'h1',title);
    const tabs=el(page,'div',null,'p3-tabs');
    link(tabs,'paper-filter','Classified questions');
    link(tabs,'paper-frequency','Exam frequency');
    link(tabs,'past-papers','All papers');
    tabs.querySelector('a[href="'+location.hash+'"]').setAttribute('aria-current','page');
    if(frequency){
      const seasons=[...new Set(data.groups.flatMap(g=>g.sources.map(s=>s.year+' '+s.season)))].sort();
      el(page,'p','Season coverage across '+data.total_seasons+' exam seasons. Select a section to see its questions.');
      el(page,'small',seasons.join('  ·  '));
      const rows=el(page,'div',null,'p3-weights');
      for(const s of [...sections].sort((a,b)=>b.seasons-a.seasons||b.groups-a.groups)){
        const a=link(rows,'paper-filter','');
        a.onclick=()=>{Object.assign(filters,{chapter:s.chapter,section:s.code,year:'',season:'',keyword:''})};
        el(a,'b',s.code+'  '+s.name);
        const bar=el(a,'progress');bar.max=data.total_seasons;bar.value=s.seasons;
        bar.setAttribute('aria-label',s.name);
        el(a,'strong',s.seasons+' / '+data.total_seasons+' seasons');
        el(a,'span',s.groups+' groups ›');
      }
      return;
    }
    const fields=el(page,'div',null,'p3-fields');
    const controls={};
    function options(key,items){
      const select=controls[key];select.replaceChildren(new Option('All',''));
      for(const [value,text] of items)select.add(new Option(text,value));
      select.value=filters[key];
    }
    function field(key,name,items){
      const label=el(fields,'label',name);
      const input=controls[key]=el(label,items?'select':'input');
      if(items)options(key,items);
      else{input.type='search';input.placeholder='Topic, code or Q6';input.value=filters[key]}
      input[items?'onchange':'oninput']=()=>{
        filters[key]=input.value;
        if(key==='chapter'){filters.section='';setSections()}
        draw();
      };
    }
    const setSections=()=>options('section',sections.filter(s=>!filters.chapter||s.chapter===filters.chapter)
      .map(s=>[s.code,s.code+' · '+s.name]));
    field('chapter','Chapter',Object.entries(data.chapters).map(([n,c])=>[n,n+' · '+c.name]));
    field('section','Section',[]);setSections();
    field('year','Year',[...new Set(data.groups.flatMap(g=>g.sources.map(s=>s.year)))].sort().reverse().map(y=>[y,y]));
    field('season','Season',[['M/J','M/J Summer'],['O/N','O/N Winter']]);
    field('keyword','Keyword');
    const actions=el(page,'div',null,'p3-actions');
    const count=el(actions,'strong');count.setAttribute('role','status');
    el(actions,'button','Clear filters').onclick=()=>{
      for(const key in filters)filters[key]=controls[key].value='';
      setSections();draw();
    };
    const list=el(page,'div');
    function draw(){
      const {chapter,section,year,season,keyword}=filters;
      const rows=data.groups.filter(g=>{
        if(chapter&&String(g.chapter)!==chapter||section&&g.section!==section)return false;
        if(!g.sources.some(s=>(!year||s.year===year)&&(!season||s.season===season)))return false;
        return [g.gid,g.section,g.secondary,data.section_names[g.section],...(g.fine_codes||[]),...g.sources.map(s=>s.label)]
          .join(' ').toLowerCase().includes(keyword.toLowerCase().trim());
      });
      list.replaceChildren();count.textContent=rows.length+' of '+data.groups.length+' question groups';
      if(!rows.length)el(list,'p','No matching questions. Try clearing a filter.');
      let pos=0;
      function more(){
        for(const g of rows.slice(pos,pos+12)){
          const card=el(list,'article',null,'p3-item');
          el(card,'strong',g.section+' · '+data.section_names[g.section]);
          el(card,'h2',g.secondary);
          el(card,'small',g.sources.map(s=>s.label).join('  ·  '));
          if(window.ClassCloud.paperScan){
            for(const [key,label] of [['qp','Question'],['ms','Mark scheme']]){
              const d=el(card,'details');el(d,'summary',label);
              d.ontoggle=()=>{
                if(!d.open||d.querySelector('img'))return;
                const img=el(d,'img');img.alt=g.gid+' '+label;
                img.src=window.ClassCloud.paperScan(g[key]);
              };
            }
          }else link(card,'past-papers/'+g.gid,'Open question →');
        }
        pos+=12;
        if(pos<rows.length){
          const next=el(list,'button','Show more questions','p3-more');
          next.onclick=()=>{next.remove();more()};
        }
      }
      more();
    }
    draw();
  }
  return {mount,update,catalogue};
})();
