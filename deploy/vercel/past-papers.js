'use strict';

// The catalogue contains metadata only. Original pages and mark schemes
// are fetched for the current question. Only an explicit AI submission
// sends the draft to the marking service. Self-marking never sends it.
window.PastPapers=(()=>{
  const size=10;
  const natural=(a,b)=>a.localeCompare(b,'en',{numeric:true});
  const words=value=>value.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g,' ')
    .replace(/\bch(?:apter)? +(\d+)/g,'ch$1').replace(/\b(p|q|ch)0+(\d+)\b/g,'$1$2').trim();
  const points=n=>n+(n===1?' mark':' marks');
  const add=(host,tag,cls,text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=text;
    host.append(n);
    return n;
  };
  function button(host,cls,label,fn){
    const b=add(host,'button',cls,label);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  const chapterReviews=/*PAPER_CHAPTERS*/{};
  // The 15 sections from the student Paper 3 filter (PR #24). Its old snapshot
  // covers only eight series. Read the current reviewed catalogue after sign-in
  // instead, matching exact tags and chapters, never question text or answers.
  const sections={
    '13.1':['User-defined data types','User-defined data types'],
    '13.2':['File organisation and access','File organisation and access'],
    '13.3':['Floating-point numbers','Floating-point numbers, representation and manipulation'],
    '14.1':['Network protocols','Protocols'],
    '14.2':['Circuit and packet switching','Circuit switching, packet switching'],
    '15.1':['Processors, parallelism and virtual machines','Processors, Parallel Processing and Virtual Machines'],
    '15.2':['Boolean algebra and logic circuits','Boolean Algebra and Logic Circuits'],
    '16.1':['Operating systems','Purposes of an Operating System (OS)'],
    '16.2':['Translation software','Translation Software'],
    '17.1':['Encryption and digital certificates','Encryption, Encryption Protocols and Digital certificates'],
    '18.1':['Artificial intelligence','Artificial Intelligence'],
    '19.1':['Algorithms','Algorithms'],
    '19.2':['Recursion','Recursion'],
    '20.1':['Programming paradigms','Programming Paradigms'],
    '20.2':['File processing and exception handling','File Processing and Exception Handling']
  };
  function topicFrequency(host,all,filters,change){
    const papers=all.filter(q=>q.sections.length);
    if(!papers.length)return ()=>{};
    const series=new Set(),groups=new Map();
    for(const q of papers){
      series.add(q.series);
      for(const code of q.sections){
        if(!groups.has(code))groups.set(code,new Set());
        groups.get(code).add(q.series);
      }
    }
    const panel=add(host,'details','past-frequency');
    const summary=add(panel,'summary');
    const label=add(summary,'span');
    const years=[...new Set(papers.map(q=>q.season.slice(-4)))].sort();
    add(summary,'small','',series.size+' exam series · '+(years.length===1?years[0]:years[0]+'–'+years.at(-1)));
    add(panel,'p','past-sub','Based on '+papers.length+' Paper 3 questions. Each topic counts once per series across all variants. '+
      'Select a topic to filter the list. The chart keeps the full history.');
    const options=add(panel,'div','past-topics');
    const buttons=[];
    for(const [code,seen] of [...groups].sort(([a,x],[b,y])=>y.size-x.size||natural(a,b))){
      const name=code+' · '+sections[code][0];
      const b=button(options,'past-topic','',()=>{
        filters.section=filters.section===code?'':code;
        panel.open=false;
        change();
        summary.focus({preventScroll:true});
        summary.scrollIntoView({block:'nearest'});
      });
      b.setAttribute('aria-label',name+' in '+seen.size+' of '+series.size+' exam series');
      add(b,'span','',name);
      const bar=add(b,'progress');
      bar.max=series.size;bar.value=seen.size;
      bar.setAttribute('aria-hidden','true');
      add(b,'small','',seen.size+' / '+series.size);
      buttons.push([code,b]);
    }
    return ()=>{
      const matches=code=>!filters.chapter||code.startsWith(filters.chapter+'.');
      panel.hidden=!!(filters.paper&&!filters.paper.startsWith('3'))||!buttons.some(([code])=>matches(code));
      if(panel.hidden||filters.section&&!matches(filters.section))filters.section='';
      label.textContent=filters.section?'Paper 3 · '+filters.section+' · '+sections[filters.section][0]:'Paper 3 topic frequency';
      for(const [code,b] of buttons){
        b.hidden=!matches(code);
        b.setAttribute('aria-pressed',String(filters.section===code));
      }
    };
  }
  function reviewedPaper(row){
    // Ignore revised source records and all homework, even in the teacher view.
    if(!Object.hasOwn(chapterReviews,row.id)||row.locked!==false||
        Object.hasOwn(window.ClassCloud.paperMaxima||{},row.id))return row;
    const {marks,fromChapters,chapters,topic,removeTags,addTags}=chapterReviews[row.id];
    if(row.marks!==marks||!row.topic.startsWith('Chapter '+fromChapters[0]+' · ')||
        row.chapters.length!==fromChapters.length||!fromChapters.every((c,i)=>row.chapters[i]===c)||
        !removeTags.every(tag=>row.tags.includes(tag)))return row;
    const tags=row.tags.filter(tag=>!removeTags.includes(tag));
    for(const tag of addTags)if(!tags.includes(tag))tags.push(tag);
    return {...row,topic,chapters:[...chapters],tags};
  }
  function item(row,teacher,course){
    row=reviewedPaper(row);
    const {id,marks,topic,chapters,tags}=row;
    if(!/^9618_[sw]\d\d_[1-4][1-3]_q[1-9]\d?$/.test(id)||!Number.isInteger(marks)||marks<1||marks>100||
        typeof topic!=='string'||!Array.isArray(chapters)||!Array.isArray(tags))throw Error();
    const [,series,paper,q]=id.split('_'),year='20'+series.slice(1),summer=series[0]==='s';
    const season=(summer?'May/June ':'Oct/Nov ')+year;
    const source='9618/'+paper+' · '+season+' · '+q.toUpperCase();
    const locked=!teacher&&(row.locked===true||Object.hasOwn(window.ClassCloud.paperMaxima||{},id));
    const local=(Number(paper)<30)===(course!=='g12');
    const codes=paper.startsWith('3')&&row.locked===false&&!Object.hasOwn(window.ClassCloud.paperMaxima||{},id)?
      Object.keys(sections).filter(code=>chapters.includes(Number(code.split('.')[0]))&&tags.includes(sections[code][1])):[];
    const index=words([source,id,topic,...tags,...codes.map(code=>sections[code][0]),...chapters.map(c=>'Chapter '+c),'P'+paper[0],
      'Paper '+paper[0],summer?'Jun':'October November'].join(' '));
    return {id,topic,marks,series,paper,source,season,index,chapters,locked,sections:codes,meta:row,
      order:(local?'0':'1')+(9999-Number(year))+(summer?'1':'0')+paper+q.slice(1).padStart(2,'0')};
  }
  function download(host,files){
    if(!Array.isArray(files)||files.length>7)throw Error();
    if(!files.length)return;
    const row=add(host,'div','past-files');
    add(row,'strong','','Source files');
    for(const {name,base64} of files){
      if(typeof name!=='string'||name.length>80||!/^[-A-Za-z0-9_ ]+\.txt$/i.test(name)||
          typeof base64!=='string'||base64.length>12000)throw Error();
      let raw;try{raw=atob(base64);}catch{throw Error();}
      if(btoa(raw)!==base64||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(raw))throw Error();
      button(row,'past-link',name,()=>{
        const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
        const url=URL.createObjectURL(new Blob([bytes],{type:'text/plain'}));
        const a=document.createElement('a');
        a.href=url;a.download=name;
        try{a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
      });
    }
  }
  function pages(host,images,title,failed,questionId){
    if(!Array.isArray(images)||!images.length)throw Error();
    const sizes=images.map(url=>{
      if(typeof url!=='string'||url.length>760000||!url.startsWith('data:image/webp;base64,'))throw Error();
      const {width,height,blob}=window.ClassCloud.losslessImage(url,760000);
      if(blob.type!=='image/webp')throw Error();
      return {width,height};
    });
    const frame=add(host,'div','past-pages');
    frame.tabIndex=0;
    frame.setAttribute('role','region');
    frame.setAttribute('aria-label',title);
    for(const [i,url] of images.entries()){
      // Two reviewed scans append an unrelated question below the table.
      // Keep the original dimensions for saved pins and text coordinates.
      const trim=(questionId==='9618_s21_11_q8'||questionId==='9618_s21_13_q8')&&
        images.length===1&&sizes[i].width===1327&&sizes[i].height===2845;
      const image=add(trim?add(frame,'div','past-trim'):frame,'img');
      image.alt=title+' · Page '+(i+1)+' of '+images.length;
      image.width=sizes[i].width;image.height=sizes[i].height;
      if(i)image.loading='lazy';
      image.decoding='async';
      image.onerror=()=>{if(frame.isConnected)failed();};
      image.src=url;
    }
    return frame;
  }

  // One editable text draft, with optional page-relative anchors. Coordinates
  // and controls never become part of the answer or the marking request.
  function writing(frame,tools,q,answer,draft,active,saveDraft){
    if(!frame.querySelectorAll||!answer.setRangeText)return;
    const pages=[...frame.querySelectorAll('img')];
    const work=frame.closest('.past-work');
    const bar=add(frame.parentNode,'div','past-writing');
    frame.before(bar);
    const note=add(bar,'span');
    note.setAttribute('role','status');
    const mode=button(bar,'past-link','',()=>{
      if(locked())return;
      if(moving){moving=null;refresh();return;}
      draft.plain=!draft.plain;
      saveDraft();
      moving=null;
      refresh();
      if(draft.plain)answer.focus();
    });
    const marks=draft.positions??=[];
    mode.onkeydown=e=>{if(moving&&e.key==='Escape'){moving=null;refresh();}};
    const nodes=new Map(),sheets=[],layers=[];
    let value=answer.value,moving=null;
    const extra=add(frame.parentNode,'div','past-unplaced');
    add(extra,'strong','','Also in your answer');
    const other=add(extra,'pre');
    function unplaced(){
      let from=0,copy='';
      for(const m of marks.filter(m=>m.start!=null).sort((a,b)=>a.start-b.start)){
        copy+=value.slice(from,m.start);from=m.end;
      }
      other.textContent=copy+value.slice(from);
      extra.hidden=!other.textContent.trim();
    }
    const locked=()=>!active()||answer.readOnly||answer.disabled||frame.hidden||!!answer.closest('[hidden]');
    function refresh(){
      const off=locked();
      bar.hidden=off;
      work.classList.toggle('past-on-page',!off&&!draft.plain);
      frame.classList.toggle('past-write',!off&&!draft.plain);
      if(off)moving=null;
      for(const [m,el] of nodes){
        el.hidden=off||!!draft.plain;
        el.classList.toggle('past-moving',moving===m);
      }
      mode.textContent=moving?'Cancel move':draft.plain?'Write on paper':'Plain text';
      note.textContent=draft.plain?'Type in Your answer.':moving?'Tap the new position on the paper.':
        'Tap a blank space to write. Add a part label if needed.';
      unplaced();
    }
    function place(m){
      const el=nodes.get(m);
      if(el.parentNode!==sheets[m.page])sheets[m.page].append(el);
      el.style.left='clamp(0px, '+m.x*100+'%, 100% - min(218px, 94%))';
      el.style.setProperty('--pin-y',m.y*100+'%');
    }
    function remove(m){
      if(moving===m)moving=null;
      nodes.get(m).remove();nodes.delete(m);
      marks.splice(marks.indexOf(m),1);
    }
    // Manual edits stay authoritative. Shift unaffected anchors and detach
    // only intersected ones rather than rebuilding text from stale fields.
    answer.addEventListener('input',()=>{
      const text=answer.value;
      if(text===value)return;
      const delta=text.length-value.length;
      let left=0,end=value.length;
      while(left<Math.min(text.length,end)&&value[left]===text[left])left++;
      while(end>left&&end+delta>left&&value[end-1]===text[end+delta-1])end--;
      let detached=false;
      for(const m of [...marks]){
        if(m.start==null)continue;
        if(m.end<=left)continue;
        if(m.start>=end){m.start+=delta;m.end+=delta;continue;}
        remove(m);detached=true;
      }
      value=text;
      refresh();
      if(detached)note.textContent='Edited lines are now in Your answer only.';
    });
    function write(m,part,body){
      if(locked()||draft.plain||value!==answer.value||!nodes.has(m))return false;
      const start=m.start??value.length,end=m.end??start;
      const prefix=m.prefix??(start&&!value.endsWith('\n')?'\n':'');
      const text=body.trim()?prefix+(part.trim()?part.trim()+' ':'')+body:'';
      const delta=text.length-(end-start);
      if(value.length+delta>answer.maxLength){
        note.textContent='Answer limit reached. Shorten your text first.';
        return false;
      }
      m.part=part;m.body=body;
      nodes.get(m).dataset.part=part.trim();
      if(!text&&m.start==null)return true;
      answer.setRangeText(text,start,end,'preserve');
      for(const other of marks)if(other!==m&&other.start!=null&&other.start>=end){
        other.start+=delta;other.end+=delta;
      }
      m.start=text?start:null;m.end=text?start+text.length:null;m.prefix=text?prefix:null;
      value=answer.value;
      answer.dispatchEvent(new Event('input',{bubbles:true}));
      unplaced();
      return true;
    }
    function mount(m){
      const el=add(sheets[m.page],'div','past-pin');
      nodes.set(m,el);
      el.dataset.part=m.part.trim();
      const head=add(el,'div','past-pin-tools');
      head.onpointerdown=e=>{if(e.target.tagName==='BUTTON')e.preventDefault();};
      const part=add(head,'input');
      part.placeholder='(a)';part.maxLength=20;part.autocomplete='off';part.spellcheck=false;part.autocapitalize='off';part.setAttribute('autocorrect','off');part.value=m.part;
      part.setAttribute('aria-label','Part label (optional)');
      const move=button(head,'past-link','Move',()=>{
        if(locked())return;
        moving=moving===m?null:m;
        refresh();
        if(moving)mode.focus({preventScroll:true});
      });
      move.setAttribute('aria-label','Move answer to another spot');
      button(head,'past-link','Delete',()=>{
        if(write(m,'','')){remove(m);refresh();}
      });
      const body=add(el,'textarea');
      body.rows=1;body.autocomplete='off';body.spellcheck=false;body.autocapitalize='off';body.setAttribute('autocorrect','off');body.value=m.body;body.placeholder='Type here';
      body.setAttribute('aria-label','Answer on paper');
      body.oninput=part.oninput=()=>{
        if(!write(m,part.value,body.value)){part.value=m.part;body.value=m.body;}
      };
      body.onkeydown=e=>{if(e.key==='Escape')body.blur();};
      place(m);
      return body;
    }
    for(const [page,image] of pages.entries()){
      const sheet=add(image.parentNode,'div','past-sheet');
      sheets.push(sheet);sheet.append(image);
      layers.push(add(sheet,'div','past-ink'));
      image.draggable=false;
      image.onclick=e=>{
        if(locked()||draft.plain)return;
        const rect=image.getBoundingClientRect();
        const position={page,x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height};
        if(moving){
          Object.assign(moving,position);
          place(moving);
          nodes.get(moving).scrollIntoView({block:'nearest',inline:'nearest'});
          moving=null;refresh();saveDraft();return;
        }
        for(const m of [...marks])if(!m.body.trim())remove(m);
        const m={...position,body:'',part:''};
        marks.push(m);
        const field=mount(m);
        field.focus({preventScroll:true});
        nodes.get(m).scrollIntoView({block:'nearest',inline:'nearest'});
      };
    }
    for(const m of marks)mount(m);
    const observer=new MutationObserver(refresh);
    for(const target of [frame,answer,answer.closest('.past-compose')])if(target)
      observer.observe(target,{attributes:true,attributeFilter:['hidden','readonly','disabled']});
    refresh();
    window.ConceptBook?.paper({frame,host:tools,item:{id:q.id},layers});
    return ()=>{
      for(const m of [...marks])remove(m);
      value='';
      refresh();
    };
  }

  // Keep just the learner's text and anchors. A restored draft grants no
  // receipt, feedback, hint, score or access to a mark scheme.
  function snapshot(draft,marks){
    if(!draft.answer.trim())return null;
    const pins=(draft.positions||[]).filter(m=>m.start!=null).slice(0,120)
      .map(m=>[m.page,m.x,m.y,m.start,m.end,m.part,m.prefix]);
    return JSON.stringify({answer:draft.answer,plain:!!draft.plain,marks,pins});
  }
  function restore(raw,marks,pages){
    if(typeof raw!=='string'||raw.length>96000)return;
    let data;
    try{data=JSON.parse(raw);}catch{return;}
    if(data?.marks!==marks||typeof data.answer!=='string'||data.answer.length>12000||
        !data.answer.trim()||data.answer.includes('\r'))return;
    const {answer,pins}=data,positions=[];
    // Reconstruct each pin from the canonical answer range. A stale or
    // damaged layout falls back to the complete plain text.
    let plain=data.plain===true;
    if(Array.isArray(pins)&&pins.length<=120)for(const pin of pins){
      if(!Array.isArray(pin)||pin.length!==7){plain=true;continue;}
      const [page,x,y,start,end,part,prefix]=pin;
      if(!Number.isSafeInteger(page)||page<0||page>=pages||
          ![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||
          !Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=end||end>answer.length||
          typeof part!=='string'||part.length>20||/[\r\n]/.test(part)||(prefix!==''&&prefix!=='\n')||
          positions.some(m=>m.start<end&&m.end>start)){plain=true;continue;}
      const label=prefix+(part.trim()?part.trim()+' ':'');
      const text=answer.slice(start,end);
      if(!text.startsWith(label)||!text.slice(label.length).trim()){plain=true;continue;}
      positions.push({page,x,y,start,end,part,prefix,body:text.slice(label.length)});
    }
    return {answer,plain:plain||!positions.length,positions,checked:false};
  }

  const markingErrors=Object.freeze({
    privacy:'Remove names, contact details and account codes before submitting.',
    offline:'The school marking service is unavailable. You can self-mark now or try again later.',
    limit:'Today’s AI allowance has been used. You can still self-mark.',
    busy:'An answer is already being marked. Try again in a moment.',
    timeout:'Marking is taking longer than expected. Check Last AI feedback later.',
    invalid:'A reliable score was not available. Check your work against the mark scheme.'
  });
  function checkedMark(mark,q){
    const text=value=>typeof value==='string'&&value.trim().length>0;
    const valid=p=>p&&Number.isInteger(p.max)&&p.max>0&&Number.isInteger(p.score)&&p.score>=0&&p.score<=p.max;
    const invalid=()=>Object.assign(Error(),{code:'invalid'});
    if(!valid(mark)||mark.max!==q.marks||!text(mark.advice)||
        !Array.isArray(mark.parts)||!mark.parts.length||mark.parts.length>mark.max)throw invalid();
    const labels=new Set();
    let score=0,total=0;
    for(const p of mark.parts){
      if(!valid(p)||!text(p.part)||labels.has(p.part)||p.score&&!text(p.credit)||
          p.score<p.max&&(!text(p.loss)||!text(p.fix)))throw invalid();
      labels.add(p.part);
      score+=p.score;
      total+=p.max;
    }
    if(score!==mark.score||total!==mark.max)throw invalid();
    return mark;
  }

  // Feedback in three stages: locate what to fix, take a next step, and
  // only then reveal the score (stage 3 is built by review()).
  function breakdown(host,mark){
    const where=add(host,'section','past-stage past-stage-where');
    add(where,'h3','',mark.score<mark.max?'1 · Where marks were lost':'1 · What earned credit');
    const parts=add(where,'div','past-breakdown');
    let firstLoss=true;
    for(const p of mark.parts){
      const lost=p.max-p.score;
      const detail=add(parts,'details',lost?'past-lost':'');
      detail.open=!!lost&&firstLoss;
      if(lost)firstLoss=false;
      const line=add(detail,'summary');
      add(line,'span','',p.part);
      add(line,'small','',lost?'Marks lost':'Full marks');
      if(p.score){
        add(detail,'strong','','Credit');
        add(detail,'p','',p.credit);
      }
      if(lost){
        add(detail,'strong','','Why marks were lost');
        add(detail,'p','',p.loss);
        add(detail,'strong','','How to write it');
        const code=/^(?:[ \t]*(?:def |class |with open\(|for .+ in |while .+:|from \w+ import |if .+:|DECLARE |PROCEDURE |FUNCTION |\w+\s*(?:=|←)\s*[^=]))/m.exec(p.fix);
        if(code&&p.fix.includes('\n')){
          const intro=p.fix.slice(0,code.index).trim();
          if(intro)add(detail,'p','past-fix',intro);
          add(detail,'pre','past-code',p.fix.slice(code.index));
        }else add(detail,'p','past-fix',p.fix);
      }
    }
    const next=add(host,'section','past-stage past-stage-next');
    add(next,'h3','','2 · Next step');
    const tips=add(next,'div','past-advice');
    add(tips,'p','',mark.advice);
  }

  let current;
  function stop(){
    current?.drafts.clear();
    current?.root.remove();
    current=null;
  }
  window.addEventListener('pagehide',stop);
  window.addEventListener('cs-session-ended',e=>{
    if(current&&e.detail?.role===(current.teacher?'teacher':'student'))stop();
  });
  function mount(host,{teacher=false,back,homework,course='g11',history={},save,retryOnly=false,focusId,onQuestion}={}){
    if(current?.host===host&&current.teacher===teacher&&current.course===course&&current.root.isConnected)return;
    stop();
    const root=add(host,'section','past-bank');
    const drafts=new Map(),scores=new Map(),unrevealed=new Set();
    const view=current={host,root,teacher,course,drafts};
    let api,workspace,all=[],filtered=[],page=0,generation=0;
    const live=ticket=>current===view&&root.isConnected&&ticket===generation;
    const filters={search:'',paper:'',chapter:'',section:'',series:'',status:!teacher&&retryOnly?'retry':''};
    function fail(host,text,retry){
      host.replaceChildren();
      add(host,'p','past-error',text).setAttribute('role','alert');
      button(host,'past-link','Retry',retry);
    }
    function browse(focus){
      const ticket=++generation;
      if(focus)onQuestion?.(null);
      root.replaceChildren();
      if(back)button(root,'past-link','‹ Back',()=>{stop();back();});
      const title=add(root,teacher?'h2':'h1','past-title','Past papers');
      title.tabIndex=-1;
      const form=add(root,'div','past-filters');
      const search=add(form,'input','past-search');
      search.type='search';search.autocomplete='off';search.spellcheck=false;search.autocapitalize='off';search.enterKeyHint='search';search.maxLength=100;
      search.placeholder='Search topics or 9618/12';
      search.setAttribute('aria-label','Search by topic, paper or question number');
      search.value=filters.search;
      search.oninput=()=>{filters.search=search.value;page=0;draw();};
      function select(key,label,values){
        const field=add(form,'select','past-'+key);
        field.setAttribute('aria-label',label);
        add(field,'option','',label).value='';
        for(const [value,text] of values)add(field,'option','',text).value=value;
        field.value=filters[key];
        field.onchange=()=>{filters[key]=field.value;page=0;draw();};
      }
      const papers=[...new Set(all.map(q=>q.paper))].sort();
      const choices=[];
      for(const p of new Set(papers.map(x=>x[0]))){
        choices.push([p,'Paper '+p]);
        for(const code of papers.filter(x=>x.startsWith(p)))choices.push([code,'9618/'+code]);
      }
      select('paper','All papers',choices);
      const series=new Map(all.map(q=>[q.series,q.season]));
      const seasons=[['s','May/June · All years'],['w','Oct/Nov · All years']]
        .filter(([s])=>[...series.keys()].filter(k=>k.startsWith(s)).length>1);
      select('series','All series',[...seasons,...[...series].sort(([a],[b])=>natural(b.slice(1)+b[0],a.slice(1)+a[0]))]);
      const chapters=[...new Set(all.flatMap(q=>q.chapters))].sort((a,b)=>a-b);
      select('chapter','All chapters',chapters.map(c=>[String(c),'Chapter '+c]));
      const written=workspace?.ids()||new Set();
      if(!teacher){
        const choices=[['retry','To review'],['new','Unmarked'],['full','Full marks']];
        if(written.size)choices.unshift(['written','My answers in this tab ('+written.size+')']);
        else if(filters.status==='written')filters.status='';
        select('status','All progress',choices);
      }
      const frequency=topicFrequency(root,all,filters,()=>{page=0;draw();});
      const line=add(root,'div','past-toolbar');
      const count=add(line,'span','past-count');
      count.setAttribute('role','status');
      const clear=button(line,'past-link','Clear filters',()=>{
        for(const key in filters)filters[key]='';
        page=0;browse();root.querySelector('.past-search').focus({preventScroll:true});
      });
      const rows=add(root,'div','past-list'),nav=add(root,'div','past-pager');
      function draw(){
        if(!live(ticket))return;
        frequency();
        const codes=[];
        // Recognise fullwidth section numbers before words() strips punctuation.
        const searchText=filters.search.normalize('NFKC');
        const tokens=words(searchText.replace(/\b(?:1[3-9]|20)\.\d+\b/g,code=>{codes.push(code.split('.').map(Number).join('.'));return ' ';})).split(' ');
        if(filters.section)codes.push(filters.section);
        filtered=all.filter(q=>{
          if(!q.paper.startsWith(filters.paper)||!q.series.startsWith(filters.series)||
              filters.chapter&&!q.chapters.includes(Number(filters.chapter))||codes.some(code=>!q.sections.includes(code)))return false;
          const score=scores.get(q.id);
          if(filters.status&&(q.locked||(filters.status==='written'?!written.has(q.id):filters.status==='new'?score!=null:
              filters.status==='retry'?!(score<q.marks):score!==q.marks)))return false;
          return tokens.every(t=>/^(?:p|q|ch)?\d+$/.test(t)?(' '+q.index+' ').includes(' '+t+' '):q.index.includes(t));
        });
        const total=Math.ceil(filtered.length/size);
        page=Math.min(page,Math.max(0,total-1));
        clear.hidden=!Object.values(filters).some(Boolean);
        count.textContent=filtered.length+' question'+(filtered.length===1?'':'s');
        rows.replaceChildren();nav.replaceChildren();
        if(!filtered.length)add(rows,'p','past-empty',filters.status==='retry'&&!filters.search&&!filters.paper&&!filters.chapter&&!filters.series&&!filters.section?
          'No questions to review.':'No questions match. Try another filter.');
        for(const q of filtered.slice(page*size,(page+1)*size)){
          const b=button(rows,'past-row','',()=>open(q));
          const desc=add(b,'span','past-info');
          add(desc,'strong','',q.source);
          if(!q.locked&&written.has(q.id))add(desc,'span','past-saved-tag','Continue answer');
          add(desc,'small','',q.sections.length?q.sections.map(code=>code+' '+sections[code][0]).join(' · '):q.topic);
          const score=scores.get(q.id);
          const pending=unrevealed.has(q.id);
          add(b,'span','past-score'+(!pending&&score<q.marks?' past-review':''),q.locked?'Homework':
            pending?'Feedback ready':score!=null?score+' / '+q.marks:points(q.marks));
          if(q.id===focus)b.focus({preventScroll:true});
        }
        if(total>1){
          const move=delta=>{page+=delta;draw();rows.firstElementChild?.focus();};
          button(nav,'past-link','‹ Previous',()=>move(-1)).disabled=!page;
          add(nav,'span','',page+1+' / '+total);
          button(nav,'past-link','Next ›',()=>move(1)).disabled=page>=total-1;
        }
      }
      draw();
      if(focus){
        const target=rows.querySelector(':focus')||title;
        target.scrollIntoView({block:'nearest'});
      }
    }
    async function open(q){
      if(current!==view||!root.isConnected)return;
      const ticket=++generation;
      const active=()=>live(ticket);
      const index=filtered.indexOf(q);
      if(index>=0)page=Math.floor(index/size);
      onQuestion?.(q.id);
      root.replaceChildren();
      button(root,'past-link','‹ All questions',()=>browse(q.id));
      const title=add(root,'h2','past-title',q.source);
      title.tabIndex=-1;
      add(root,'p','past-sub',q.topic+' · '+points(q.marks).replace(' ','\u00a0'));
      title.focus({preventScroll:true});
      if(root.getBoundingClientRect().top<0)root.scrollIntoView({block:'start'});
      const content=add(root,'div','past-work');
      add(content,'p','past-sub','Loading question…').setAttribute('role','status');
      const unavailable=()=>{if(active())fail(content,'Could not display this question.',()=>open(q));};
      try{
        const {images,files=[]}=await api.question(q.id);
        if(!active())return;
        content.replaceChildren();
        const reader=add(content,'div','past-reader');
        const tools=add(reader,'div','past-toolbar');
        const tabs=add(tools,'div','past-tabs');
        const original=button(tabs,'past-link','Question',()=>show(false));
        let reference,scheme;
        const zoom=button(tools,'past-link','Enlarge',()=>{
          const frame=question.hidden?reference:question;
          zoom.textContent=frame.classList.toggle('past-wide')?'Fit width':'Enlarge';
        });
        const question=pages(reader,images,'Original question',unavailable,q.id);
        function show(marking){
          original.setAttribute('aria-pressed',String(!marking));
          scheme?.setAttribute('aria-pressed',String(marking));
          question.hidden=marking;
          if(reference)reference.hidden=!marking;
          zoom.textContent=(marking?reference:question).classList.contains('past-wide')?'Fit width':'Enlarge';
        }
        show(false);
        download(reader,files);
        const response=add(content,'div','past-response');
        if(q.locked||api.reserved?.(q.id)){
          q.locked=true;
          // Homework locks protect the answer key and submission route.
          // Students can still read and select the original question text.
          if(!teacher&&window.ConceptBook?.paper&&question.querySelectorAll){
            const layers=[...question.querySelectorAll('img')].map(image=>{
              const sheet=add(image.parentNode,'div','past-sheet');
              sheet.append(image);
              return add(sheet,'div','past-ink');
            });
            window.ConceptBook.paper({frame:question,host:tools,item:{id:q.id},layers});
          }
          add(response,'strong','','G11 homework');
          add(response,'p','past-sub',homework?'Open Homework to submit this question and review returned marks.':
            'This mark scheme is reserved for returned G11 homework.');
          if(homework)button(response,'past-action','Open homework',()=>homework(q.id));
          return;
        }
        const draft=drafts.get(q.id)||restore(workspace?.read(q.id),q.marks,images.length)||{answer:'',checked:false};
        drafts.set(q.id,draft);
        const assisted=!teacher&&typeof api.mark==='function';
        const hints=!teacher&&typeof api.hint==='function';
        const compose=add(response,'div','past-compose');
        let answer,manual,last,hint,hintText,resetDraft,waiting=false;
        if(!teacher){
          const label=add(compose,hints?'div':'label','past-answer',hints?'':'Your answer');
          if(hints){
            const head=add(label,'div','past-hint-head');
            add(head,'label','','Your answer').setAttribute('for','past-answer-text');
            hint=button(head,'past-link','Get a hint',requestHint);
            hint.setAttribute('aria-controls','past-hint');
          }
          answer=add(label,'textarea');
          answer.rows=8;answer.autocomplete='off';answer.spellcheck=false;answer.autocapitalize='off';answer.setAttribute('autocorrect','off');
          answer.maxLength=12000;answer.value=draft.answer;
          const resetPins=writing(question,tools,q,answer,draft,active,saveDraft);
          let storageNote,storageRow;
          if(workspace){
            storageRow=add(compose,'div','past-saved');
            storageNote=add(storageRow,'small');
            resetDraft=button(storageRow,'past-link','Clear answer',()=>{
              if(!active()||waiting||compose.hidden||!draft.answer.trim()||
                  !window.confirm('Clear this answer and its positions? Your saved marks will stay.'))return;
              answer.value=draft.answer='';
              resetPins?.();
              saveDraft();controls();
              if(draft.plain)answer.focus();
            });
            storageRow.hidden=!draft.answer.trim();
            storageNote.textContent='Answer restored';
          }
          function saveDraft(){
            if(!workspace||!active())return;
            const saved=workspace.write(q.id,snapshot(draft,q.marks));
            storageRow.hidden=!draft.answer.trim();
            storageNote.textContent=saved?'Saved in this tab':'Keep this page open · refresh may lose edits';
          }
          answer.placeholder=q.paper[0]==='4'?'Label each part and paste your code with indentation.':
            'Label each part, e.g. (a)(i), and show your working.';
          answer.oninput=()=>{if(active()){draft.answer=answer.value;saveDraft();controls();}};
          if(hints){
            answer.id='past-answer-text';
            hintText=add(label,'p','past-hint');
            hintText.id='past-hint';hintText.hidden=true;
            hintText.setAttribute('role','status');
          }
          const uses=assisted&&hints?'a hint or AI marking':hints?'a hint':'AI marking';
          add(compose,'p','past-sub',assisted||hints?
            'Omit personal details. When you ask for '+uses+', the school service screens your draft before sending it to OpenAI.'+
            (hints?' One hint per question per day.':' Self-marking keeps the text here.'):
            'Your answer stays in this tab. Only your practice check and mark go to your account.');
        }
        const check=button(compose,'past-action',teacher?'View mark scheme':assisted?'Submit for AI marking':'Check against mark scheme',assisted?submit:reveal);
        const status=add(compose,'p','past-sub');
        status.setAttribute('role','status');
        if(assisted){
          const more=add(compose,'div','past-options');
          manual=button(more,'past-link','Self-mark instead',reveal);
          if(typeof api.lastMark==='function')last=button(more,'past-link','Last AI feedback',previous);
        }
        const grading=add(response,'div','past-grading');
        const next=index>=0&&filtered[index+1];
        const addNext=()=>{if(next)button(grading,'past-link','Next question ›',()=>open(next));};
        // Follow the same Shanghai school day as the daily practice calendar.
        const today=()=>Math.floor((Date.now()+8*3600000)/86400000);
        function controls(){
          const empty=!teacher&&!draft.answer.trim();
          check.disabled=empty||waiting;
          if(answer)answer.readOnly=waiting;
          if(resetDraft)resetDraft.disabled=waiting;
          if(manual)manual.disabled=empty||waiting&&!draft.job;
          if(last)last.disabled=waiting;
          if(hint){
            const cached=draft.hint?.day===today();
            hint.hidden=empty&&!cached&&!draft.asking;
            hint.disabled=waiting||!!draft.asking;
            hint.textContent=draft.asking?'Getting hint…':cached?(hintText.hidden?'Show hint':'Hide hint'):'Get a hint';
            hint.setAttribute('aria-expanded',String(!hintText.hidden));
          }
        }
        controls();
        async function requestHint(){
          if(!active()||waiting||compose.hidden||hint.disabled||hint.hidden)return;
          if(draft.hint?.day===today()){
            hintText.textContent=draft.hint.text;
            hintText.hidden=!hintText.hidden;
            controls();return;
          }
          if(!draft.answer.trim())return;
          const text=draft.answer;
          const task=draft.asking={day:today(),work:(async()=>api.hint(q.id,text))()};
          return followHint(task);
        }
        async function followHint(task){
          hintText.hidden=true;controls();
          try{
            const text=await task.work;
            if(!active()||draft.asking!==task)return;
            if(typeof text!=='string'||!text.trim())throw Error();
            draft.hint={day:task.day,text};
            hintText.textContent=text;
          }catch(error){
            if(!active()||draft.asking!==task)return;
            hintText.textContent=error?.code==='privacy'?'Remove personal details before requesting a hint.':
              error?.code==='limit'?'Today’s hint allowance has been used.':
              'A hint is unavailable. You can keep working or try again later.';
          }finally{
            if(active()&&draft.asking===task){
              draft.asking=null;hintText.hidden=false;controls();
            }
          }
        }
        if(hints&&draft.asking)followHint(draft.asking);
        // Share one receipt across AI and self-marking, including a switch while
        // the first request is in flight. Only the explicit AI path gets text.
        async function receipt(){
          if(teacher||draft.checked)return;
          if(!draft.receipt)draft.receipt=api.attempt(q.id);
          try{await draft.receipt;draft.checked=true;}
          finally{draft.receipt=null;}
        }
        async function showScheme(failed){
          if(!reference){
            const data=await api.scheme(q.id);
            if(!active())return;
            reference=pages(reader,data.images,'Mark scheme',()=>{
              if(!active())return;
              show(false);scheme?.remove();scheme=null;
              reference?.remove();reference=null;
              failed();
            });
            scheme=button(tabs,'past-link','Mark scheme',()=>show(true));
          }
          show(true);
          scheme.focus({preventScroll:true});
          tools.scrollIntoView({block:'nearest'});
        }
        function schemeError(){
          if(!active())return;
          grading.replaceChildren();
          waiting=false;controls();check.hidden=false;
          if(manual)manual.hidden=false;
          if(last)last.hidden=false;
          if(!assisted)check.textContent='Retry';
          status.textContent='Could not open the mark scheme. Please try again.';
        }
        async function reveal(){
          if(!active()||(manual||check).disabled||check.hidden||!teacher&&!draft.answer.trim())return;
          draft.job=null;
          waiting=true;controls();
          status.textContent='Opening mark scheme…';
          try{
            await receipt();
            if(!active())return;
            await showScheme(schemeError);
            if(!active())return;
            check.hidden=true;
            if(manual)manual.hidden=true;
            if(last)last.hidden=true;
            status.textContent='';
            if(!teacher)grade(grading,q,active);
            addNext();
          }catch{schemeError();}
        }
        function errorText(error){
          if(error?.code==='timeout'&&!last)return 'Marking timed out. You can self-mark now or try again later.';
          return Object.hasOwn(markingErrors,error?.code)?markingErrors[error.code]:
            'AI feedback is unavailable. You can self-mark or try again later.';
        }
        function submit(){
          if(!active()||waiting||compose.hidden||!draft.answer.trim())return;
          if(draft.result&&draft.result.answer===draft.answer)return review(draft.result.mark,true);
          const job=draft.job={answer:draft.answer,message:'Submitting your answer…'};
          job.work=(async()=>{
            await receipt();
            if(current!==view||!root.isConnected||draft.job!==job)return;
            job.message='Checking your work against the mark scheme…';
            job.update?.();
            return api.mark(q.id,job.answer,message=>{
              if(draft.job!==job||typeof message!=='string')return;
              job.message=message;
              job.update?.();
            });
          })();
          return follow(job);
        }
        async function follow(job){
          waiting=true;controls();
          check.textContent='Marking…';
          const relevant=()=>active()&&draft.job===job;
          job.update=()=>{if(relevant())status.textContent=job.message;};
          job.update();
          try{
            const mark=await job.work;
            if(!relevant())return;
            draft.result={answer:job.answer,mark:checkedMark(mark,q)};
            review(mark,false);
          }catch(error){
            if(relevant())status.textContent=errorText(error);
          }finally{
            if(relevant()){
              draft.job=null;waiting=false;controls();
              check.textContent='Submit for AI marking';
            }
          }
        }
        async function previous(){
          if(!active()||waiting||compose.hidden)return;
          waiting=true;controls();
          status.textContent='Finding your last feedback…';
          try{
            const mark=await api.lastMark(q.id);
            if(!active())return;
            if(mark)review(checkedMark(mark,q),true);
            else status.textContent='No AI feedback yet for this question.';
          }catch(error){
            if(active())status.textContent=errorText(error);
          }finally{
            if(active()){waiting=false;controls();}
          }
        }
        function review(mark,historical){
          compose.hidden=true;
          status.textContent='';
          grading.replaceChildren();
          const top=add(grading,'div','past-result');
          top.tabIndex=-1;
          add(top,'strong','',historical?'Last AI feedback':'AI feedback');
          add(grading,'p','past-sub','Read the feedback first — your score is at the end.');
          if(q.paper[0]==='4')add(grading,'p','past-sub','Text and code reviewed only. Programs are not run. Check any screenshot marks against the scheme.');
          const message=add(grading,'p','past-sub');
          message.setAttribute('role','status');
          breakdown(grading,mark);
          const links=add(grading,'div','past-options');
          const viewScheme=button(links,'past-link','View mark scheme',async()=>{
            if(!active()||viewScheme.disabled)return;
            viewScheme.disabled=true;
            const failed=()=>{viewScheme.textContent='Retry mark scheme';};
            try{await showScheme(failed);}catch{failed();}
            finally{viewScheme.disabled=false;}
          });
          button(links,'past-link',historical?'Back to answer':'Revise answer',()=>{
            grading.replaceChildren();compose.hidden=false;
            show(false);answer.focus();
          });
          // Saving must stay recoverable without revealing the score first.
          let commit;
          const retry=button(links,'past-link','Retry saving',()=>commit?.onclick());
          retry.hidden=true;
          const scoreStage=add(grading,'section','past-stage past-stage-score');
          add(scoreStage,'h3','','3 · Score');
          const reveal=button(scoreStage,'past-action fb-show-score','Show score',()=>{
            scoreBox.hidden=false;
            retry.hidden=true;
            if(scores.get(q.id)===mark.score)unrevealed.delete(q.id);
            reveal.hidden=true;
            reveal.setAttribute('aria-expanded','true');
            total.focus();
          });
          reveal.setAttribute('aria-expanded','false');
          const scoreBox=add(scoreStage,'div','past-score-box');
          scoreBox.hidden=true;
          const total=add(scoreBox,'div','past-result');
          total.tabIndex=-1;
          add(total,'strong','','AI practice mark');
          add(total,'b','',mark.score+' / '+mark.max);
          for(const p of mark.parts)
            add(scoreBox,'p','past-part-score',p.part+' · '+p.score+'/'+p.max);
          const prior=scores.get(q.id);
          commit=button(scoreBox,'past-action',prior!=null?'Replace saved '+prior+'/'+q.marks+' with this mark':'Save this mark',()=>{
            if(!active()||!commit.isConnected||commit.hidden)return;
            try{
              const skill=save(q.id,mark.score,q.marks,mark,q.meta);
              if(!skill)throw Error();
              scores.set(q.id,mark.score);
              // Autosave is independent of revealing the mark. Returning
              // to the catalogue must not reveal it before the student asks.
              if(scoreBox.hidden)unrevealed.add(q.id);
              else unrevealed.delete(q.id);
              commit.hidden=true;
              retry.hidden=true;
              message.textContent='Saved.';
              if(typeof skill==='string')add(message,'span','past-daily','Added to your Daily three review pool · '+skill);
            }catch{
              message.textContent='Mark not saved. Your feedback is still available here.';
              commit.textContent='Retry saving';
              retry.hidden=!scoreBox.hidden;
            }
          });
          if(!historical)commit.onclick();
          else if(prior===mark.score)commit.hidden=true;
          else message.textContent='Reviewing earlier feedback. Your current mark is unchanged.';
          addNext();
          top.focus({preventScroll:true});
          top.scrollIntoView({block:'nearest'});
        }
        if(assisted&&draft.job)follow(draft.job);
      }catch{unavailable();}
    }
    function grade(host,q,active){
      const label=add(host,'label','past-self','Self-mark out of '+q.marks);
      const field=add(label,'select');
      add(field,'option','','Choose a mark').value='';
      for(let i=0;i<=q.marks;i++)add(field,'option','',String(i)).value=String(i);
      field.value=String(scores.get(q.id)??'');
      const message=add(host,'p','past-sub');
      message.setAttribute('role','status');
      const commit=button(host,'past-action','Save mark',()=>{
        const score=Number(field.value);
        if(!active()||!commit.isConnected||commit.disabled||!field.value||!Number.isInteger(score)||score<0||score>q.marks)return;
        try{
          if(!save(q.id,score,q.marks))throw Error();
          scores.set(q.id,score);unrevealed.delete(q.id);commit.disabled=true;
          message.textContent=score<q.marks?'Saved for review.':'Full marks saved.';
        }catch{message.textContent='Mark not saved. Try again.';}
      });
      commit.disabled=true;
      field.onchange=()=>{
        commit.disabled=field.value===''||Number(field.value)===scores.get(q.id);
        message.textContent='';
      };
    }
    async function load(){
      if(current!==view||!root.isConnected)return;
      const ticket=++generation;
      root.replaceChildren();
      if(back)button(root,'past-link','‹ Back',()=>{stop();back();});
      const area=add(root,'div','past-empty');
      add(area,'p','','Loading past papers…').setAttribute('role','status');
      try{
        api=window.ClassCloud.pastPapers();
        const data=await api.list();
        if(!live(ticket))return;
        workspace=teacher?null:api.workspace;
        all=data.map(r=>item(r,teacher,course)).sort((a,b)=>a.order.localeCompare(b.order));
        for(const q of all){
          const entry=history?.[q.id];
          if(!teacher&&!q.locked&&entry?.[1]===q.marks&&Number.isInteger(entry[0])&&entry[0]>=0&&entry[0]<=q.marks)
            scores.set(q.id,entry[0]);
        }
        browse();
        const target=all.find(q=>q.id===focusId);
        if(target)open(target);
      }catch{
        if(live(ticket))fail(area,'Could not load the past papers. Check your connection.',load);
      }
    }
    return load();
  }
  return Object.freeze({mount,stop});
})();
