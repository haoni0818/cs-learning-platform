'use strict';
// One in-memory editor. A navigation only commits after the server accepts its revision.
window.TimedPaper=(()=>{
  const base='/v1/timed';
  let current;
  function add(host,tag,cls='',text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    host.append(node);return node;
  }
  const box=(host,cls)=>add(host,'div',cls);
  const icon=(host,name)=>add(host,'i','ti ti-'+name).setAttribute('aria-hidden','true');
  function button(host,cls,label,fn,glyph){
    const b=add(host,'button',cls);b.type='button';b.onclick=fn;
    if(glyph)icon(b,glyph);
    if(label)b.append(label);
    return b;
  }
  function tool(host,label,glyph,fn){
    const b=button(host,'tp-tool','',fn,glyph);
    b.setAttribute('aria-label',label);b.title=label;return b;
  }
  const marks=n=>n+' mark'+(n===1?'':'s');
  const state=t=>t==='expired'?'Time expired':'Submitted';
  const group=p=>/^9618_[a-z]\d{2}_([12])\d$/i.exec(p.paper_id)?.[1]||'sample';
  const format=n=>[Math.floor(n/3600),Math.floor(n/60)%60,n%60]
    .slice(n>=3600?0:1).map(x=>String(x).padStart(2,'0')).join(':');

  function open(){
    if(current||leaving||role!=='student')return;
    const origin=document.activeElement;
    const el=add(document.body,'dialog','tp-root');
    el.setAttribute('aria-label','Timed practice');
    const viewport=window.visualViewport;
    let model,index=0,field,flagged=false,flagButton,saveLabel,warning,timer,pop,scan,scanURL;
    let delay,clock,writing,locked=false,verify=false,checking=null,deadline=0,changedAt=0;
    let page=0,waiting=false,retry=null;
    const live=()=>current===reset&&el.open&&!leaving;
    const active=()=>model?.status==='active';
    const path=()=>base+'/'+encodeURIComponent(model.id);
    const dirty=()=>active()&&field&&(field.value!==model.items[index].answer||flagged!==model.items[index].flagged);
    const beforeUnload=e=>{if(dirty()||pop?.dataset.draft){e.preventDefault();e.returnValue='';}};
    const visibility=()=>{if(document.hidden)autosave();else tick();};
    function fit(){
      const keyboard=viewport&&viewport.scale===1&&innerHeight-viewport.height>95;
      el.classList.toggle('tp-typing',!!keyboard);
      el.style.setProperty('--tp-y',keyboard?viewport.offsetTop+'px':'0px');
      el.style.setProperty('--tp-h',keyboard?viewport.height+'px':'100dvh');
    }
    function closePop(){
      if(!pop)return;
      pop.close();pop.remove();pop=null;
    }
    function release(){
      page++;closePop();clearInterval(clock);clearTimeout(delay);
      scan?.abort();scan=null;
      if(scanURL)URL.revokeObjectURL(scanURL);
      scanURL=field=timer=warning=saveLabel=null;
      el.classList.remove('tp-expanded');
    }
    function reset(notify=false){
      if(current!==reset)return;
      current=null;release();model=null;
      viewport?.removeEventListener('resize',fit);
      viewport?.removeEventListener('scroll',fit);
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('beforeunload',beforeUnload);
      el.close();el.remove();
      if(notify&&!leaving){
        if(origin?.isConnected)origin.focus({preventScroll:true});
        document.dispatchEvent(new Event('timed-closed'));
      }
    }
    function exit(){
      if(waiting||locked)return;
      if(el.classList.contains('tp-expanded')){el.querySelector('.tp-zoom [aria-pressed=true]').click();return;}
      if(active())navigate(()=>reset(true));
      else reset(true);
    }
    current=reset;
    el.oncancel=e=>{e.preventDefault();exit();};
    el.onclose=()=>reset(true);
    viewport?.addEventListener('resize',fit);
    viewport?.addEventListener('scroll',fit);
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('beforeunload',beforeUnload);
    el.showModal();fit();home();

    // The selector always requires an explicit start, including the sample.
    async function home(id){
      release();model=null;el.replaceChildren();el.dataset.view='home';
      const run=page;
      const top=box(el,'tp-head');
      button(top,'tp-quiet','Back',exit,'arrow-left');
      add(top,'strong','','Timed practice');
      const body=box(el,'tp-home'),wrap=box(body,'tp-setup');
      add(wrap,'p','tp-muted','Loading papers…');
      try{
        const data=await api(id?base+'/'+encodeURIComponent(id):base);
        if(!live()||run!==page)return;
        if(id||data.active)return show(id?data:data.active);
        wrap.replaceChildren();
        picker(wrap,data);
      }catch{
        if(!live()||run!==page)return;
        wrap.replaceChildren();
        add(wrap,'p','tp-muted','Papers are unavailable. Check your connection.');
        button(wrap,'tp-primary','Retry',()=>home(id),'refresh');
      }
    }
    function picker(wrap,data){
      const papers=(Array.isArray(data?.papers)?data.papers:[])
        .filter(x=>x&&typeof x==='object'&&typeof x.paper_id==='string');
      const recent=(Array.isArray(data?.recent)?data.recent:[])
        .filter(x=>x&&typeof x==='object');
      const card=box(wrap,'tp-card'),hero=box(card,'tp-hero');
      const copy=box(hero,'');
      add(copy,'span','tp-caption','Computer Science · 9618');
      add(copy,'h2','','Choose a paper');
      icon(box(hero,'tp-watch'),'clock');
      const form=box(card,'tp-options');
      if(!papers.length)add(form,'p','tp-muted','No complete papers are available yet.');
      else{
        const groups=['1','2','sample'].filter(k=>papers.some(p=>group(p)===k));
        const segment=box(form,'tp-groups');segment.hidden=groups.length<2;
        const select=add(form,'select','tp-select');
        select.setAttribute('aria-label','Exam series and variant');
        const summary=box(form,'tp-facts');
        add(form,'p','tp-muted','Your answers save automatically. The timer keeps running if you leave. Return here to resume.');
        const error=add(form,'p','tp-error');error.setAttribute('role','alert');
        let choices,request;
        const start=button(form,'tp-primary','Start paper',async()=>{
          if(waiting)return;
          waiting=true;start.disabled=select.disabled=true;
          for(const b of segment.children)b.disabled=true;
          start.textContent='Starting…';error.textContent='';
          try{
            request??={paper_id:select.value,request_id:crypto.randomUUID()};
            const data=await api(base+'/start','POST',request);
            if(live())show(data);
          }catch(e){
            if(!live())return;
            if(e.status===409)return home();
            error.textContent='Could not confirm the start. Retry to reconnect to this paper.';
          }finally{
            waiting=false;start.disabled=select.disabled=false;
            for(const b of segment.children)b.disabled=false;
            start.textContent='Start paper';
            if(start.isConnected&&document.activeElement===document.body)
              start.focus({preventScroll:true});
          }
        });
        select.onchange=()=>{
          request=null;error.textContent='';summary.replaceChildren();
          const p=choices[select.selectedIndex];
          const num=v=>Number.isFinite(v)&&v>0?Math.trunc(v):null;
          for(const [name,fact] of [['clock',num(p.minutes)?num(p.minutes)+' min':'— min'],['file-text',num(p.count)?num(p.count)+' questions':'— questions'],['circle-check',marks(p.marks)]]){
            const tag=add(summary,'span');icon(tag,name);tag.append(fact);
          }
        };
        for(const key of groups){
          const b=button(segment,'',key==='sample'?'Sample':'Paper '+key,()=>{
            for(const peer of segment.children)peer.setAttribute('aria-pressed',String(b===peer));
            choices=papers.filter(p=>group(p)===key);
            select.replaceChildren(...choices.map(p=>new Option(p.title,p.paper_id)));
            select.onchange();
          });
        }
        segment.firstChild.click();
      }
      if(!recent.length)return;
      add(wrap,'h3','tp-recent','Recent papers');
      for(const r of recent){
        const b=button(wrap,'tp-history','',()=>{if(!waiting)home(r.id);});
        const row=box(b,'');add(row,'strong','',r.title);
        const total=Number.isFinite(r.count)&&r.count>0?Math.trunc(r.count):0;
        const answered=Number.isFinite(r.answered)?Math.min(total,Math.max(0,Math.trunc(r.answered))):0;
        add(row,'span','tp-muted',state(r.status)+' · '+answered+' of '+total+' answered');
        icon(b,'chevron-right');
      }
    }
    function accept(data){
      const raw=Array.isArray(data?.items)?data.items:[];
      // A malformed entry would shift every later position; refuse the
      // paper instead of silently renumbering questions.
      const items=raw.some(x=>!x||typeof x!=='object')?[]:
        raw.map(x=>({...x,answer:typeof x.answer==='string'?x.answer:'',flagged:!!x.flagged}));
      model={...data,items};
      deadline=Date.now()+Math.max(0,Number.isFinite(data?.remaining_seconds)?data.remaining_seconds:0)*1000;
    }
    function show(data,pos=data?.position){
      release();accept(data);el.replaceChildren();el.dataset.view='paper';
      data=model;
      if(!data.items.length){
        model=null;
        const head=box(el,'tp-head');
        button(head,'tp-quiet tp-control','Back',()=>reset(true),'arrow-left');
        add(head,'span','tp-name','Timed practice');
        add(box(el,'tp-home'),'p','tp-muted','This paper has no questions. Choose another paper.');
        return;
      }
      index=Math.min(data.items.length-1,Math.max(0,Number.isFinite(pos)?Math.trunc(pos):0));
      const item=data.items[index],viewing=!active();
      flagged=item.flagged;verify=false;changedAt=0;
      const head=box(el,'tp-head');
      button(head,'tp-quiet tp-control',viewing?'Back':'Save & exit',viewing?()=>home():exit,'arrow-left');
      add(head,'span','tp-name',data.title);
      if(viewing)add(head,'span','tp-state',state(data.status));
      else{
        const badge=box(head,'tp-time');icon(badge,'clock');
        timer=add(badge,'span');timer.setAttribute('role','timer');
        timer.setAttribute('aria-label','Time remaining');
      }
      button(head,'tp-quiet tp-review tp-control',viewing?'Questions':'Review',()=>navigate(review),'checklist');
      const stage=box(el,'tp-stage');
      const paper=box(stage,'tp-paper'),tools=box(paper,'tp-tools');
      const h=add(tools,'h2','','Question '+item.number);
      h.tabIndex=-1;
      add(tools,'span','tp-score',marks(item.max_marks));
      const viewport=box(paper,'tp-sheet');
      viewport.tabIndex=0;viewport.setAttribute('aria-label','Question paper');
      question(item,viewport,tools);
      const side=box(stage,'tp-side');
      const bar=box(side,'tp-bar');
      const label=add(bar,'label','','Your answer');label.htmlFor='tp-answer';
      if(viewing){
        if(item.flagged)icon(add(bar,'span','tp-marked','Flagged '),'flag');
      }else{
        saveLabel=add(bar,'span','tp-saved');saveLabel.setAttribute('role','status');
        flagButton=button(bar,'tp-flag tp-control','Flag',()=>{
          if(locked||verify)return;
          flagged=!flagged;updateFlag();edit();
        },'flag');
        updateFlag();
      }
      field=add(side,'textarea','tp-answer');field.id='tp-answer';
      field.spellcheck=false;field.autocomplete='off';field.maxLength=12000;
      field.setAttribute('autocorrect','off');field.setAttribute('autocapitalize','off');
      field.value=item.answer;field.readOnly=viewing;
      field.placeholder=viewing?'No answer saved.':'Start each part on a new line, e.g. (a), (b)(i)…';
      if(viewing){
        side.classList.add('tp-read');
        const feedback=box(side,'tp-feedback');
        window.TimedFeedback?.mount?.(feedback,data,item);
      }else{
        warning=box(side,'tp-warning');warning.setAttribute('role','alert');
        field.oninput=edit;
      }
      const foot=box(el,'tp-foot');
      const prev=button(foot,'tp-quiet tp-control','Previous',()=>go(index-1),'chevron-left');
      if(!index)prev.hidden=true;
      const progress=box(foot,'tp-progress');
      add(progress,'span','',(index+1)+' / '+data.items.length);
      const line=add(progress,'progress');line.max=data.items.length;line.value=index+1;
      line.setAttribute('aria-label','Question position');
      const last=index===data.items.length-1;
      button(foot,'tp-primary tp-control',last?(viewing?'Done':'Review paper'):'Next',
        last?(viewing?()=>home():()=>navigate(review)):()=>go(index+1),last?'checklist':'chevron-right');
      if(active()){
        clock=setInterval(tick,500);tick();saved();
      }
      h.focus({preventScroll:true});
    }
    async function question(item,host,tools){
      if(typeof item?.question_id!=='string'||!item.question_id){
        host.replaceChildren();add(host,'p','tp-reading','This question is unavailable.');return;
      }
      const run=page,id=encodeURIComponent(item.question_id);
      const sample=item.question_id.startsWith('demo-');
      add(host,'p','tp-reading','Loading question…');
      try{
        if(sample){
          const data=await api('/v1/questions/'+id);
          if(!live()||run!==page)return;
          host.replaceChildren();add(host,'p','tp-sample',data.prompt);return;
        }
        scan=new AbortController();
        const signal=AbortSignal.any?AbortSignal.any([scan.signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000);
        const res=await fetch('/v1/questions/'+id+'/image',{
          headers:{...authHeaders(),Accept:'image/webp, image/png'},cache:'no-store',
          mode:'same-origin',redirect:'error',signal
        });
        if(!live()||run!==page)return;
        if(res.status===401){reset();closeAccountPage('expired');return;}
        if(!res.ok)throw Error();
        const blob=await res.blob();
        if(!live()||run!==page)return;
        if(!['image/png','image/webp'].includes(blob.type))throw Error();
        const img=new Image();img.alt='Original question '+item.number;
        img.src=scanURL=URL.createObjectURL(blob);
        await img.decode();
        if(!live()||run!==page)return;
        host.replaceChildren(img);
        const zoom=box(tools,'tp-zoom');
        let scale=1;
        function resize(next){
          const x=(host.scrollLeft+host.clientWidth/2)/img.offsetWidth;
          const y=(host.scrollTop+host.clientHeight/2)/img.offsetHeight;
          scale=Math.max(1,Math.min(4,next));img.style.width=(100*scale)+'%';
          host.scrollTo(img.offsetWidth*x-host.clientWidth/2,img.offsetHeight*y-host.clientHeight/2);
          down.disabled=scale===1;up.disabled=scale===4;fit.textContent=Math.round(scale*100)+'%';
          if(document.activeElement===document.body&&(down.disabled||up.disabled))fit.focus({preventScroll:true});
        }
        const down=tool(zoom,'Zoom out','minus',()=>resize(scale-.5));down.disabled=true;
        const fit=button(zoom,'tp-fit','100%',()=>resize(1));fit.title='Fit width';
        const up=tool(zoom,'Zoom in','plus',()=>resize(scale+.5));
        const expand=tool(zoom,'Expand question','maximize',()=>{
          const on=el.classList.toggle('tp-expanded');
          expand.setAttribute('aria-pressed',String(on));
          expand.firstChild.className='ti ti-'+(on?'minimize':'maximize');
        });
        expand.setAttribute('aria-pressed','false');
      }catch{
        if(!live()||run!==page)return;
        if(scanURL)URL.revokeObjectURL(scanURL);scanURL=null;
        host.replaceChildren();
        const fail=box(host,'tp-reading');
        add(fail,'p','',sample?'The sample could not load.':'The original scan could not load.');
        button(fail,'tp-quiet','Retry',()=>{host.replaceChildren();question(item,host,tools);},'refresh');
      }
    }
    function updateFlag(){
      flagButton.setAttribute('aria-pressed',String(flagged));
      flagButton.lastChild.textContent=flagged?'Flagged':'Flag';
    }
    function saved(){
      if(!saveLabel)return;
      const pending=dirty()||writing||verify||warning.childElementCount;
      saveLabel.classList.toggle('tp-unsaved',!!pending);
      const text=warning.childElementCount?'Check save':verify?'Checking…':writing?'Saving…':pending?'Unsaved':'Saved';
      if(saveLabel.textContent!==text)saveLabel.textContent=text;
    }
    function controls(){
      if(!live())return;
      for(const b of el.querySelectorAll('.tp-control'))b.disabled=locked;
      if(field)field.readOnly=locked||verify||!active()||Date.now()>=deadline;
    }
    function edit(){
      clearTimeout(delay);saved();
      if(!dirty()){changedAt=0;return;}
      if(locked||verify||writing||warning.childElementCount)return;
      changedAt ||= Date.now();
      // Save during long passages too, without waiting for a pause in typing.
      delay=setTimeout(autosave,Math.min(800,Math.max(0,4500-(Date.now()-changedAt))));
    }
    function autosave(){
      if(live()&&!locked&&!verify&&!writing&&dirty()&&!warning.childElementCount)persist(index);
    }
    function tick(){
      if(!live()||!active())return;
      const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
      const text=format(remaining);
      if(timer.textContent!==text)timer.textContent=text;
      timer.parentNode.classList.toggle('tp-urgent',remaining<=Math.min(300,model.minutes*6));
      const mirror=pop?.querySelector('.tp-countdown');
      if(mirror)mirror.textContent=text;
      if(!remaining&&!locked&&!verify&&!writing&&!pop?.dataset.draft){
        closePop();verify=true;screenCheck();
      }
    }
    function fail(message,repeat){
      warning.replaceChildren();
      add(warning,'span','',message);
      button(warning,'tp-quiet tp-control','Retry',repeat||(()=>navigate(()=>{})),'refresh');
      saved();
    }
    function screenCheck(){
      // Join an in-flight expiry check instead of running a second one:
      // two concurrent checks could close the conflict comparison and
      // discard the student's unsaved text.
      if(checking)return checking;
      checking=screenCheckRun();
      return checking.finally(()=>{checking=null;});
    }
    async function screenCheckRun(){
      // The server decides when time is up. A local countdown never submits a paper.
      verify=true;clearTimeout(delay);controls();saved();
      let latest;
      try{latest=await api(path());}
      catch{
        if(live())fail('Could not check the saved version. Your text is still here.');
        return;
      }
      if(!live())return;
      const draft={answer:field.value,flagged};
      const remote=Array.isArray(latest?.items)?latest.items[index]:undefined;
      if(!remote||typeof remote!=='object'){
        // Keep verify set so the countdown cannot loop, but always offer
        // a way back instead of leaving the paper read-only forever.
        fail('Could not check the saved version. Your text is still here.',()=>screenCheck());
        return;
      }
      const conflict=dirty()&&((typeof remote.answer==='string'?remote.answer:'')!==draft.answer||!!remote.flagged!==draft.flagged);
      if(latest.status==='active'&&model.revision===latest.revision){
        accept(latest);verify=false;warning.replaceChildren();
        controls();edit();return;
      }
      show(latest,index);
      if(conflict)compare(remote,draft);
    }
    async function persist(position){
      if(writing&&!(await writing))return false;
      if(!live()||!active())return false;
      if(verify||Date.now()>=deadline){await screenCheck();return false;}
      clearTimeout(delay);changedAt=0;warning.replaceChildren();
      if(!dirty()&&position===model.position){saved();return true;}
      const body={question_id:model.items[index].question_id,revision:model.revision,
        answer:field.value,flagged,position};
      writing=(async()=>{
        let reply;
        try{reply=await api(path()+'/save?compact=true','POST',body);}
        catch(e){
          if(live()){
            if(e.status===409)await screenCheck();
            else fail('Save failed. Your text is still here.',retry);
          }
          return false;
        }
        if(!live())return false;
        if(!reply||typeof reply!=='object'||Array.isArray(reply)){
          // Malformed success: surface the existing save failure and stop
          // the dirty-driven autosave loop instead of throwing per retry.
          fail('Save failed. Your text is still here.',retry);return false;
        }
        if(reply.status!=='active'){await screenCheck();return false;}
        // A shallow {status:'active'} reply would poison the model via
        // accept() (items emptied, deadline zeroed) and trap the student;
        // treat it as the existing save failure and keep their text.
        if(reply.id!==model.id||!Number.isInteger(reply.revision)||
           !Number.isFinite(reply.remaining_seconds)||
           (reply.item!=null&&reply.item?.question_id!==body.question_id)){
          fail('Save failed. Your text is still here.',retry);return false;
        }
        if(reply.item){
          const {item,...session}=reply;
          const items=model.items.slice();items[index]=item;
          reply={...model,...session,items};
        }
        accept(reply);return true;
      })();
      saved();
      try{return await writing;}
      finally{
        writing=null;
        if(live()&&active()){saved();if(!locked&&dirty())edit();}
      }
    }
    async function navigate(action,position=index){
      if(locked||!live())return;
      locked=true;retry=()=>navigate(action,position);controls();clearTimeout(delay);
      try{
        if(active()&&!await persist(position))return;
        if(live())await action();
      }finally{
        locked=false;retry=null;controls();
        if(live()&&dirty())edit();
      }
    }
    function go(position){
      closePop();
      if(position!==index)navigate(()=>show(model,position),position);
    }
    function panel(title,preventCancel=false){
      closePop();
      pop=add(el,'dialog','tp-pop');pop.setAttribute('aria-label',title);
      const head=box(pop,'tp-row');add(head,'h2','',title);
      if(!preventCancel)tool(head,'Back to paper','x',closePop);
      pop.oncancel=e=>{e.preventDefault();if(!preventCancel)closePop();};
      return pop;
    }
    function compare(remote,draft){
      const retry=active();
      const pane=panel(retry?'Two versions of this answer':'Your last edit was not saved',true);
      pane.dataset.draft='true';
      add(pane,'p','tp-muted',retry?'Another session changed this paper. Choose which answer to keep.':
        'This attempt is closed. Copy any text you need before viewing the saved paper.');
      for(const [name,value] of [['Your draft',draft],['Saved on the server',remote]]){
        const label=add(pane,'label','tp-version',name+(value.flagged?' · Flagged':''));
        const area=add(label,'textarea');area.readOnly=true;area.value=typeof value.answer==='string'?value.answer:'';area.placeholder='No answer';
      }
      const actions=box(pane,'tp-row');
      if(retry)button(actions,'tp-quiet','Save my version',()=>{
        closePop();field.value=draft.answer;flagged=draft.flagged;updateFlag();
        navigate(()=>{});
      });
      button(actions,'tp-primary',retry?'Use saved version':'View saved paper',closePop);
      pane.showModal();
    }
    function review(){
      const pane=panel(active()?'Review before submitting':'Questions');
      const blank=model.items.filter(item=>!item.answer.trim()).length;
      const flags=model.items.filter(item=>item.flagged).length;
      const meta=box(pane,'tp-facts');
      add(meta,'span','',(model.items.length-blank)+' answered');
      add(meta,'span','',blank+' blank');
      add(meta,'span','tp-marked',flags+' flagged');
      const grid=box(pane,'tp-grid');
      model.items.forEach((item,i)=>{
        const done=!!item.answer.trim();
        const b=button(grid,done?'tp-done':'',String(item.number),()=>go(i));
        b.setAttribute('aria-label','Question '+item.number+', '+(done?'answered':'blank')+(item.flagged?', flagged':''));
        if(i===index)b.setAttribute('aria-current','step');
        if(item.flagged)icon(b,'flag');
      });
      if(active()){
        add(pane,'p','tp-muted','Select a question to check your work. Submitting ends the attempt and locks your answers.');
        const row=box(pane,'tp-row');
        add(row,'span','tp-countdown',timer.textContent);
        button(row,'tp-primary','Submit paper',()=>{
          closePop();
          navigate(async()=>{
            saveLabel.textContent='Submitting…';
            try{
              const result=await api(path()+'/finish','POST',{revision:model.revision});
              if(live())show(result,0);
            }catch{if(live())await screenCheck();}
          });
        },'check');
      }
      pane.showModal();
    }
  }
  return {open,reset:()=>current?.()};
})();
