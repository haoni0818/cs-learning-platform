'use strict';
// The API ranks exact skills. Preserve a teacher's selection across updates,
// never a roster, example or question in browser storage.
window.DailyBrief=(()=>{
  const states={unresolved:'Unresolved',replacement:'Replacement passed',corrected:'Corrected',first:'First try'};
  const en=s=>window.CSEnglish.text(s);
  const day=s=>{const d=typeof s==='string'?new Date(s+'T00:00:00Z'):new Date(NaN);
    return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==s?'—':d.toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});};
  const count=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
  const key=s=>JSON.stringify([s.topic,s.skill]);
  const topic=s=>window.StudyPlan.topicName(s.topic);
  const label=s=>s.label===s.topic?topic(s):en(s.label);
  const add=(host,tag,cls='',text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=text;
    host.append(n);return n;
  };
  const box=(p,c)=>add(p,'div',c);
  function icon(parent,name){
    const i=add(parent,'i','ti ti-'+name);i.setAttribute('aria-hidden','true');return i;
  }
  function button(p,c,text,run){
    const b=add(p,'button',c,text);b.type='button';b.onclick=run;return b;
  }
  let root,choice='',openNotes=false,openPeople=false,choosing=false,focusKey='';
  let library,pending,query='';
  // A background render recreates the search input; while an IME
  // composition is active that would drop the half-composed text, so
  // the latest render is deferred until compositionend.
  let composing=false,pendingRender=null;
  function removeView(){
    root?.querySelector('.dbf-names')?.replaceChildren();
    root?.replaceChildren();root?.remove();root=null;
  }
  function reset(){
    removeView();
    choice=focusKey=query='';openNotes=openPeople=choosing=false;
    library=pending=null;
  }
  // Share an in-flight catalogue request across soft refreshes. Neither the
  // class report nor any student details are included in this cache.
  function catalogue(load){
    if(!pending){
      const task=Promise.resolve().then(load).then(items=>{
        if(pending!==task)return;
        if(!Array.isArray(items)||!items.length||items.some(i=>!i.lesson?.prompt))throw new Error();
        library=items.map(({topic,skill,label,lesson})=>({topic,skill,label,lesson}));
      }).finally(()=>{if(pending===task)pending=null;});
      pending=task;
    }
    return pending;
  }
  function words(value){
    return String(value).normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/\b(?:ch|chapter)\.?\s*0*1\b/g,'chapter1')
      .replace(/[^a-z0-9]+/g,' ').trim().split(' ').map(w=>w.length>3?w.replace(/s$/,''):w);
  }
  function matches(s,terms){
    const aliases=[];
    if(s.skill<4)aliases.push('chapter1 information representation data representation');
    if(['Stack','Circular queue','Linked list'].includes(s.topic))aliases.push('adt abstract data type');
    if(s.topic==='Stack')aliases.push('lifo');
    if(s.topic==='Circular queue')aliases.push('fifo');
    if(s.label==='BCD')aliases.push('binary coded decimal');
    if(s.label==='Run-length encoding')aliases.push('rle');
    if(s.label==='Binary to hex')aliases.push('hexadecimal');
    const search=words([topic(s),label(s),...aliases].join(' ')).join(' ');
    return terms.every(t=>search.includes(t));
  }
  function breakdown(host,s){
    const replacements=count(s.replacement);
    const total=count(s.unresolved)+replacements+count(s.corrected)+count(s.first);
    const section=box(host,'dbf-results');
    add(section,'strong','',total+(total===1?' student':' students')+' tried this skill');
    const band=box(section,'dbf-band');band.setAttribute('aria-hidden','true');
    const totals=box(section,replacements?'dbf-counts dbf-four':'dbf-counts');
    for(const [state,name] of Object.entries(states)){
      if(state==='replacement'&&!replacements)continue;
      if(count(s[state]))add(band,'span','dbf-'+state).style.flex=String(count(s[state]));
      const item=box(totals,'dbf-'+state);
      add(item,'b','',count(s[state]));add(item,'span','',name);
    }
  }
  function fold(card,key,caption,symbol){
    const d=add(card,'details','dbf-fold');
    const summary=add(d,'summary');
    summary.dataset.focus=key;
    icon(summary,symbol);add(summary,'strong','',caption);icon(summary,'chevron-down');
    return d;
  }
  function notes(card,s,observed){
    const d=fold(card,'notes','Teaching notes','bulb');
    d.open=openNotes;
    d.ontoggle=()=>{if(root?.contains(d))openNotes=d.open;};
    const content=box(d,'dbf-notes');
    if(s.lesson?.solution){
      add(content,'strong','','Worked solution');
      add(content,'p','dbf-solution',en(s.lesson.solution));
    }
    if(s.example){
      const e=s.example;
      add(content,'strong','',en(e.title));
      add(content,'p','',e.count+(e.count===1?' student matched':' students matched')+' this pattern.');
      if(e.prompt)add(content,'p','dbf-example',en(e.prompt));
      if(e.why)add(content,'p','',en(e.why));
    }
    if(observed){
      add(content,'strong','','How to read the counts');
      add(content,'p','','Use each student’s most recent day on this skill. First try means the first answer to a step was right. '+
        (s.replacement==null?'This report groups retries and replacements under Corrected. ':
          'Corrected means the student fixed the original question. Replacement passed means they solved a different question after seeing the solution. ')+
        'Earlier mistakes on a different skill stay unresolved.');
    }
  }
  function students(card,s,members,scroll){
    const view=root,host=view.parentElement;
    const d=fold(card,'people','Student results · Private','lock');
    const panel=box(d,'dbf-names');
    let request=0,retryFocus=false;
    const active=id=>id===request&&root===view&&view.parentElement===host&&view.contains(d)&&panel.isConnected&&
      d.open&&!view.closest('[hidden]');
    function clear(){
      request++;
      panel.replaceChildren();
    }
    async function draw(){
      const id=++request;
      if(!active(id))return;
      panel.replaceChildren();
      let rows=members;
      if(typeof members==='function'){
        add(panel,'p','dbf-loading','Loading students…').setAttribute('role','status');
        try{
          rows=await members();
          if(!Array.isArray(rows))throw new Error();
        }catch{
          if(!active(id))return;
          panel.replaceChildren();
          const error=box(panel,'dbf-retry');
          add(error,'span','','Could not load student names.').setAttribute('role','alert');
          const retry=button(error,'ix-link','Try again',()=>{
            if(!active(id))return;
            retryFocus=true;
            d.firstElementChild.focus({preventScroll:true});draw();
          });
          if(retryFocus){retryFocus=false;retry.focus({preventScroll:true});}
          retry.dataset.focus='people-retry';
          return;
        }
        if(!active(id))return;
        panel.replaceChildren();
      }
      retryFocus=false;
      // A malformed member row must not blank the whole panel.
      const names=new Map(rows.filter(m=>m&&typeof m==='object').map(m=>[m.view,m.name]));
      const caption=box(panel,'dbf-line dbf-caption');
      for(const text of ['Student','Latest day','Result'])add(caption,'span','',text);
      for(const [state,title] of Object.entries(states)){
        for(const row of (Array.isArray(s.rows)?s.rows:[]).filter(r=>r&&typeof r==='object')){
          if(row.state!==state)continue;
          const line=box(panel,'dbf-line');
          add(line,'strong','',names.get(row.view)||'Student');
          add(line,'span','',day(row.day));
          add(line,'span','dbf-result dbf-'+state,title);
        }
      }
      panel.scrollTop=scroll;scroll=0;
    }
    // Invalidate even when a rapid close and reopen is merged into one toggle
    // event. Returned names live only inside the expanded panel.
    new MutationObserver(()=>{
      if(root!==view||!view.contains(d))return;
      clear();openPeople=d.open;
      if(openPeople)draw();
    }).observe(d,{attributes:true,attributeFilter:['open']});
    d.open=openPeople;
    return ()=>{
      clear();openPeople=false;d.open=false;
    };
  }
  function loadStatus(host,load,ready){
    const view=root;
    const active=()=>root===view&&view.contains(host);
    async function attempt(){
      if(!active())return;
      const hadFocus=host.contains(document.activeElement);
      host.replaceChildren();
      add(host,'p','dbf-loading','Loading warm-ups…').setAttribute('role','status');
      try{await catalogue(load);}
      catch{
        if(!active())return;
        host.replaceChildren();
        const error=box(host,'dbf-retry');
        add(error,'span','','Could not load the warm-ups.').setAttribute('role','alert');
        const retry=button(error,'ix-link','Try again',attempt);
        retry.dataset.focus='library-retry';
        if(hadFocus&&document.activeElement===document.body)retry.focus({preventScroll:true});
        return;
      }
      if(active()){
        host.replaceChildren();ready();
        if(hadFocus&&document.activeElement===document.body)
          root?.querySelector('[data-focus="choose"],[data-focus="title"],button')?.focus({preventScroll:true});
      }
    }
    attempt();
  }
  function picker(view,top,skills,selected,load,select,scroll){
    const tried=new Set(skills.map(key));
    const toggle=button(top,'dbf-choose','Choose skill',()=>{
      if(view!==root)return;
      choosing=!choosing;
      if(!choosing)query=input.value='';
      sync();
      if(choosing)input.focus({preventScroll:true});
    });
    toggle.dataset.focus='choose';icon(toggle,'chevron-down');
    const panel=box(view,'dbf-picker');
    panel.id='dbf-picker';toggle.setAttribute('aria-controls',panel.id);
    const line=add(panel,'label','dbf-search');
    icon(line,'search');
    const input=add(line,'input');
    input.type='search';input.autocomplete='off';input.spellcheck=false;input.autocapitalize='none';input.enterKeyHint='search';
    input.placeholder='Search a skill or topic';input.setAttribute('aria-label',input.placeholder);
    input.value=query;input.dataset.focus='search';
    const count=add(line,'span');count.setAttribute('role','status');
    const list=box(panel,'dbf-list');
    const status=box(panel,'dbf-library-status');
    function rows(items,heading,observed){
      if(!items.length)return;
      add(list,'p','dbf-section',heading);
      for(const s of items){
        const row=button(list,'dbf-option','',()=>select(s));
        row.dataset.focus='option-'+key(s);
        const active=key(selected)===key(s);
        row.setAttribute('aria-pressed',String(active));
        const name=add(row,'span','dbf-option-name');
        add(name,'strong','',label(s));
        if(label(s)!==topic(s))add(name,'small','',topic(s));
        if(observed){
          const counts=[];
          for(const [state,title] of Object.entries(states)){
            if(s[state])counts.push(s[state]+' '+(state==='first'?'on first try':title.toLowerCase()));
          }
          add(row,'span','dbf-option-count',counts.join(' · '));
        }
        icon(row,active?'check':'chevron-right');
      }
    }
    function filter(){
      const focus=list.contains(document.activeElement)?document.activeElement.dataset.focus:'';
      const top=list.scrollTop;
      const terms=words(query);
      const recent=skills.filter(s=>matches(s,terms));
      const other=(library||[]).filter(s=>!tried.has(key(s))&&matches(s,terms));
      list.replaceChildren();
      rows(recent,'Practised in the last 7 days',true);
      rows(other,skills.length?'Other warm-ups':'Warm-up library',false);
      const total=recent.length+other.length;
      count.textContent=library||!load?total+(total===1?' skill':' skills'):'';
      if(!total&&(library||!load))add(list,'p','dbf-no-match','No matches. Try “ADT” or “Chapter 1”.');
      if(focus)Array.from(list.children).find(n=>n.dataset.focus===focus)?.focus({preventScroll:true});
      list.scrollTop=top;
    }
    function sync(){
      toggle.setAttribute('aria-expanded',String(choosing));
      panel.hidden=!choosing;
      if(!choosing)return;
      filter();list.scrollTop=scroll;scroll=0;
      if(load&&!library&&!status.childElementCount)loadStatus(status,load,filter);
    }
    input.oninput=e=>{if(e?.isComposing)return;query=input.value;filter();list.scrollTop=0;};
    input.addEventListener('compositionstart',()=>{composing=true;});
    input.addEventListener('compositionend',()=>{composing=false;query=input.value;filter();list.scrollTop=0;
      if(pendingRender){const run=pendingRender;pendingRender=null;run();}});
    panel.onkeydown=e=>{
      if(e.isComposing||e.keyCode===229)return;
      if(e.key==='Escape'){
        e.preventDefault();choosing=false;query=input.value='';sync();toggle.focus();
      }else if(e.target===input&&['ArrowDown','Enter'].includes(e.key)){
        e.preventDefault();
        const first=list.querySelector('button');
        if(e.key==='Enter')first?.click();else first?.focus();
      }
    };
    sync();
  }
  function render(host,data,members,present,loadLibrary){
    if(composing&&root?.contains(document.activeElement)){
      pendingRender=()=>render(host,data,members,present,loadLibrary);return;
    }
    data=data&&typeof data==='object'?{...data,skills:Array.isArray(data.skills)?
      data.skills.filter(s=>s&&typeof s==='object'):[]}:{skills:[]};
    const oldFocus=root?.contains(document.activeElement)?document.activeElement.dataset.focus:
      document.activeElement===document.body&&!root?.isConnected?focusKey:'';
    const caret=oldFocus==='search'?document.activeElement.selectionStart:null;
    const oldScroll=root?.querySelector('.dbf-names')?.scrollTop||0;
    const oldChoices=root?.querySelector('.dbf-list')?.scrollTop||0;
    removeView();focusKey='';
    const view=root=add(host,'section','dbf');
    view.addEventListener('focusin',e=>{focusKey=e.target.dataset.focus||'';});
    view.addEventListener('focusout',e=>{if(e.relatedTarget&&!view.contains(e.relatedTarget))focusKey='';});
    const top=box(view,'dbf-top');
    const period=box(top,'dbf-period');
    icon(period,'calendar-event');
    if(data.libraryOnly)add(period,'strong','',data.libraryOnly);
    else add(period,'strong','',day(data.from_day)+' – '+day(data.today));
    if(data.skills.length){
      add(period,'span','',count(data.started)+' of '+count(data.total)+' started');
      add(period,'span','',count(data.completed)+' finished a set');
    }
    const redraw=()=>render(host,data,members,present,loadLibrary);
    const chosen=data.skills.find(s=>key(s)===choice)||library?.find(s=>key(s)===choice);
    const s=chosen||data.skills[0]||library?.[0];
    if(!s){
      openNotes=openPeople=false;
      const empty=box(view,'dbf-empty');
      if(loadLibrary)return loadStatus(empty,loadLibrary,redraw);
      add(empty,'h3','','No Daily three answers in the last 7 days');
      add(empty,'p','','Ask students to open Daily three on Today. A warm-up will appear here after the first answer.');
      return;
    }
    const observed=data.skills.includes(s);
    if(!chosen&&(choice||observed))openNotes=openPeople=false;
    if(!observed)openPeople=false;
    choice=(chosen||observed)?key(s):'';
    if(loadLibrary||data.skills.length>1){
      picker(view,top,data.skills,s,loadLibrary,other=>{
        if(view!==root)return;
        if(key(other)!==key(s))openNotes=openPeople=false;
        choice=key(other);choosing=false;query='';
        redraw();
        root.querySelector('h3').focus();
      },oldChoices);
    }
    const card=add(view,'section','dbf-card');
    const hero=box(card,'dbf-hero');
    const copy=box(hero,'dbf-copy');
    const topicLabel=topic(s),name=label(s);
    const tag=!observed?'Warm-up library':s===data.skills[0]?'Suggested warm-up':'Class warm-up';
    add(copy,'span','dbf-tag',tag+(topicLabel===name?'':' · '+topicLabel));
    const title=add(copy,'h3','',name);
    title.tabIndex=-1;title.dataset.focus='title';
    if(observed)breakdown(hero,s);
    else if(data.libraryOnly){
      const guide=box(hero,'dbf-context');
      add(guide,'strong','','Discuss in pairs');
      add(guide,'p','','Give everyone a moment to think. Ask two students to compare their reasoning before revealing the solution.');
    }else{
      const guide=box(hero,'dbf-context');
      add(guide,'strong','',data.skills.length?'No recent answers for this skill':'Start with a class question');
      add(guide,'p','',data.skills.length?'Choose a practised skill to see results from the last 7 days.':
        'Present this question or choose another skill. Class results appear when students answer Daily three.');
    }
    const lesson=s.lesson;
    if(lesson?.prompt){
      const preview=box(hero,'dbf-preview');
      add(preview,'p','dbf-prompt',en(lesson.prompt));
      if(Array.isArray(lesson.options)&&lesson.options.length){
        const options=add(preview,'ol','dbf-options');
        for(const option of lesson.options)add(options,'li','',en(String(option??'')));
      }
    }else{
      add(hero,'p','dbf-preview',s.example?.prompt?en(s.example.prompt):
        'Ask students to explain their first step, then compare methods in pairs.');
    }
    notes(card,s,observed);
    const conceal=observed?students(card,s,members,oldScroll):null;
    if(lesson?.prompt&&lesson.solution){
      const go=button(hero,'ix-main dbf-present','Present question',()=>{
        if(view!==root||!view.isConnected)return;
        conceal?.();
        const {prompt,solution,unit,options}=lesson;
        present({topic:s.topic,skill:s.skill,label:s.label,lesson:{prompt,solution,unit,options}});
      });
      go.prepend(icon(go,'presentation-analytics'));go.dataset.focus='present';
    }
    if(oldFocus){
      const focus=oldFocus==='people-retry'?'people':oldFocus;
      const target=Array.from(view.querySelectorAll('[data-focus]')).find(n=>n.dataset.focus===focus);
      target?.focus({preventScroll:true});
      if(focus==='search'&&caret!=null)target?.setSelectionRange(caret,caret);
    }
  }
  return {render,reset};
})();
