'use strict';

// The catalogue contains metadata only. Original pages and mark schemes
// are fetched for the current question. Answers stay in this view's memory.
window.PastPapers=(()=>{
  const size=10;
  const natural=(a,b)=>a.localeCompare(b,'en',{numeric:true});
  const words=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\bch(?:apter)? +(\d+)/g,'ch$1').trim();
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
  function item(row,teacher,course){
    const {id,marks,topic,chapters,tags}=row;
    if(!/^9618_[sw]\d\d_[1-4][1-3]_q[1-9]\d?$/.test(id)||!Number.isInteger(marks)||marks<1||marks>100||
        typeof topic!=='string'||!Array.isArray(chapters)||!Array.isArray(tags))throw Error();
    const [,series,paper,q]=id.split('_'),year='20'+series.slice(1),summer=series[0]==='s';
    const season=(summer?'May/June ':'Oct/Nov ')+year;
    const source='9618/'+paper+' · '+season+' · '+q.toUpperCase();
    const locked=!teacher&&(row.locked===true||Object.hasOwn(window.ClassCloud.paperMaxima||{},id));
    const local=(Number(paper)<30)===(course!=='g12');
    const index=words([source,id,topic,...tags,...chapters.map(c=>'Chapter '+c),'P'+paper[0],
      'Paper '+paper[0],summer?'Jun':'October November'].join(' '));
    return {id,topic,marks,series,paper,source,season,index,chapters,locked,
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
      const raw=atob(base64);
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
  function pages(host,images,title,failed){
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
      const image=add(frame,'img');
      image.alt=title+' · Page '+(i+1)+' of '+images.length;
      image.width=sizes[i].width;image.height=sizes[i].height;
      if(i)image.loading='lazy';
      image.decoding='async';
      image.onerror=()=>{if(frame.isConnected)failed();};
      image.src=url;
    }
    return frame;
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
    const drafts=new Map(),scores=new Map();
    const view=current={host,root,teacher,course,drafts};
    let api,all=[],filtered=[],page=0,generation=0;
    const live=ticket=>current===view&&root.isConnected&&ticket===generation;
    const filters={search:'',paper:'',chapter:'',series:'',status:!teacher&&retryOnly?'retry':''};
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
      search.type='search';search.autocomplete='off';search.maxLength=100;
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
      select('series','All series',[...series].sort(([a],[b])=>natural(b.slice(1)+b[0],a.slice(1)+a[0])));
      const chapters=[...new Set(all.flatMap(q=>q.chapters))].sort((a,b)=>a-b);
      select('chapter','All chapters',chapters.map(c=>[String(c),'Chapter '+c]));
      if(!teacher)select('status','All progress',[['retry','To review'],['new','Unmarked'],['full','Full marks']]);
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
        const tokens=words(filters.search).split(' ');
        filtered=all.filter(q=>{
          if(!q.paper.startsWith(filters.paper)||filters.series&&q.series!==filters.series||
              filters.chapter&&!q.chapters.includes(Number(filters.chapter)))return false;
          const score=scores.get(q.id);
          if(filters.status&&(q.locked||(filters.status==='new'?score!=null:
              filters.status==='retry'?!(score<q.marks):score!==q.marks)))return false;
          return tokens.every(t=>/^(?:p|q|ch)?\d+$/.test(t)?(' '+q.index+' ').includes(' '+t+' '):q.index.includes(t));
        });
        const total=Math.ceil(filtered.length/size);
        page=Math.min(page,Math.max(0,total-1));
        clear.hidden=!Object.values(filters).some(Boolean);
        count.textContent=filtered.length+' question'+(filtered.length===1?'':'s');
        rows.replaceChildren();nav.replaceChildren();
        if(!filtered.length)add(rows,'p','past-empty',filters.status==='retry'&&!filters.search&&!filters.paper&&!filters.chapter&&!filters.series?
          'No questions to review.':'No questions match. Try another filter.');
        for(const q of filtered.slice(page*size,(page+1)*size)){
          const b=button(rows,'past-row','',()=>open(q));
          const desc=add(b,'span','past-info');
          add(desc,'strong','',q.source);
          add(desc,'small','',q.topic);
          const score=scores.get(q.id);
          add(b,'span','past-score'+(score<q.marks?' past-review':''),q.locked?'Homework':
            score!=null?score+' / '+q.marks:points(q.marks));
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
        const question=pages(reader,images,'Original question',unavailable);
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
        if(q.locked){
          add(response,'strong','','G11 homework');
          add(response,'p','past-sub',homework?'Open Homework to submit this question and review returned marks.':
            'This mark scheme is reserved for returned G11 homework.');
          if(homework)button(response,'past-action','Open homework',()=>homework(q.id));
          return;
        }
        const draft=drafts.get(q.id)||{answer:'',checked:false};
        drafts.set(q.id,draft);
        let answer;
        if(!teacher){
          const label=add(response,'label','past-answer','Your answer');
          answer=add(label,'textarea');
          answer.rows=8;answer.autocomplete='off';answer.spellcheck=false;
          answer.maxLength=12000;answer.value=draft.answer;
          answer.placeholder='Include part labels and working.';
          answer.oninput=()=>{draft.answer=answer.value;check.disabled=!draft.answer.trim();};
          add(response,'p','past-sub','Your answer stays on this page. Only your practice check and self-mark are saved.');
        }
        const check=button(response,'past-action',teacher?'View mark scheme':'Check against mark scheme',reveal);
        check.disabled=!teacher&&!draft.answer.trim();
        const status=add(response,'p','past-sub');
        status.setAttribute('role','status');
        const grading=add(response,'div','past-grading');
        function schemeError(){
          if(!active())return;
          show(false);scheme?.remove();scheme=null;
          reference?.remove();reference=null;
          grading.replaceChildren();
          if(answer)answer.readOnly=false;
          check.hidden=false;check.disabled=false;
          check.textContent='Retry';
          status.textContent='Could not open the mark scheme. Please try again.';
        }
        async function reveal(){
          if(!active()||check.disabled||check.hidden||!teacher&&!draft.answer.trim())return;
          check.disabled=true;
          if(answer)answer.readOnly=true;
          status.textContent='Opening mark scheme…';
          try{
            if(!teacher&&!draft.checked){
              await api.attempt(q.id);
              if(!active())return;
              draft.checked=true;
            }
            const data=await api.scheme(q.id);
            if(!active())return;
            reference=pages(reader,data.images,'Mark scheme',schemeError);
            scheme=button(tabs,'past-link','Mark scheme',()=>show(true));
            check.hidden=true;
            status.textContent='';
            show(true);
            if(!teacher)grade(grading,q,active);
            const next=index>=0&&filtered[index+1];
            if(next)button(grading,'past-link','Next question ›',()=>open(next));
            scheme.focus({preventScroll:true});
            tools.scrollIntoView({block:'nearest'});
          }catch{schemeError();}
        }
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
          scores.set(q.id,score);commit.disabled=true;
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
