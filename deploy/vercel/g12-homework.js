'use strict';
window.G12Homework=(()=>{
  const week=window.G12Week,items=week.items;
  const deadline=Date.parse('2026-12-28T00:00:00+08:00');
  const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const due='Due 27 Dec · 23:59 Shanghai';
  const received=v=>'V'+v.version+' received · '+date.format(new Date(v.received))+' Shanghai'+(Date.parse(v.received)>=deadline?' · Late':'');
  const score=f=>Object.values(f.marks).reduce((a,v)=>a+v,0)+' / '+week.total;
  const blank=()=>Object.fromEntries(items.map(q=>[q.id,q.starter||'']));
  const count=a=>items.filter(q=>!week.validate(q.id,a[q.id])).length;
  let dispose=null,guard=null;
  function stop(){dispose?.();dispose=guard=null;}
  async function tile(app,{add,button,open}){
    const card=add(app,'section','week-entry library-tile'),info=add(card,'div','week-info');
    const line=add(info,'div','week-label');
    add(line,'strong','','G12 homework · Week 1');
    const status=add(line,'span','week-ok','30 marks');
    add(info,'h2','',week.title);
    const description=add(info,'p','',due);
    const go=button(card,'small-btn','Open homework →',open);
    try{
      const {versions,draft}=await window.ClassCloud.g12Work().load();
      if(!card.isConnected)return;
      const v=versions.at(-1);
      if(draft){
        status.textContent=count(draft.answers)+' / '+items.length+' answered';
        go.textContent='Continue →';
        if(v)description.textContent='Editing V'+draft.version+' · V'+v.version+' submitted';
      }else if(v){
        status.textContent=v.feedback?score(v.feedback):'Submitted';
        description.textContent=received(v);
        go.textContent=v.feedback?'View feedback →':'View submission →';
      }
    }catch{description.textContent='Open homework to check your latest version.';}
  }
  function mount(app,{add,button,back}){
    const root=add(app,'section','library');
    const top=add(root,'div','library-bar');
    const leave=button(top,'hw-link','← Today',async()=>{
      if(await guard()&&live())back();
    });
    const status=add(top,'span','','G12 · Week 1');
    status.setAttribute('role','status');
    const panel=add(root,'section','library-panel');
    const live=()=>root.isConnected;
    const title=t=>{
      const h=add(panel,'h1','',t);
      h.tabIndex=-1;h.focus({preventScroll:true});window.scrollTo(0,0);
    };
    const head=t=>add(panel,'div','library-overline',t);
    const desc=t=>add(panel,'p','library-note',t);
    const action=(p,t,fn)=>button(p,'primary',t,fn);
    let api,versions=[],answers,stamp,dirty=false,busy=false,writing=null,timer,controller,conflict=false;
    const latest=()=>versions.at(-1);
    const same=()=>latest()&&items.every(q=>latest().answers[q.id]===answers[q.id]);
    const warn=e=>{if(dirty||busy){e.preventDefault();e.returnValue=true;}};
    function cancel(){controller?.abort();controller=null;}
    function onHide(){if(document.hidden&&dirty)flush();}
    window.addEventListener('beforeunload',warn);
    document.addEventListener('visibilitychange',onHide);
    guard=async()=>!busy&&(!dirty||await flush());
    dispose=()=>{
      clearTimeout(timer);cancel();
      if(dirty&&!conflict)flush();
      window.removeEventListener('beforeunload',warn);
      document.removeEventListener('visibilitychange',onHide);
    };
    const notify=(message,error=false)=>{
      status.textContent=message;status.classList.toggle('library-error',error);
      if(error&&!conflict)button(status,'hw-link','Retry',flush);
    };
    function failed(e){
      conflict=e?.code==='conflict';
      notify(conflict?'Another copy is newer. Copy your edits, then reload.':
        'Draft not confirmed. Keep this tab open. ',true);
    }
    async function flush(){
      clearTimeout(timer);
      if(conflict)return false;
      if(writing)return writing;
      if(!dirty)return true;
      writing=(async()=>{
        try{
          while(dirty){
            const copy={...answers};
            notify('Saving draft…');
            stamp=await api.save(versions.length+1,copy,stamp);
            dirty=items.some(q=>answers[q.id]!==copy[q.id]);
          }
          notify('Draft saved to your account');
          return true;
        }catch(e){failed(e);return false;}
        finally{writing=null;}
      })();
      return writing;
    }
    function page(){
      panel.replaceChildren();cancel();
    }
    function copyOf(v){
      const details=add(panel,'details','library-copy');
      add(details,'summary','',received(v)+(v.feedback?' · '+score(v.feedback):''));
      if(v.feedback)add(details,'p','library-prompt',v.feedback.comment);
      for(const [i,q] of items.entries()){
        add(details,'strong','',(i+1)+'. '+q.title+(v.feedback?' · '+v.feedback.marks[q.id]+' / '+q.marks:''));
        add(details,'pre','',v.answers[q.id]);
      }
    }
    function summary(editing=false){
      page();
      const v=latest(),draft=editing||stamp||dirty;
      const locked=!!v&&!draft;
      head('G12  /  Week 1   ·   '+week.total+' marks');
      title(week.title);
      desc(week.minutes+' min · '+due);
      if(v){
        const receipt=add(panel,'div','library-received');
        add(receipt,'strong','',received(v));
        if(v.feedback){
          add(receipt,'p','library-prompt','Teacher feedback · '+score(v.feedback)+'\n'+v.feedback.comment);
        }else add(receipt,'div','','Waiting for teacher feedback');
        if(!locked)add(receipt,'p','','Your edits will become V'+(v.version+1)+' only after you submit again.');
      }else desc('Use your account only. Leave names and contact details out of your answers.');
      const ready=count(answers),first=items.findIndex(q=>week.validate(q.id,answers[q.id]));
      const bar=add(panel,'div','library-actions');
      if(locked){
        if(v.version<10)button(bar,'small-btn','Edit and resubmit',()=>summary(true));
        else desc('All ten versions have been submitted.');
      }else if(first>=0){
        action(bar,draft?'Continue →':'Start homework →',()=>question(first));
        add(bar,'span','',ready+' / '+items.length+' answered');
      }else if(!same()){
        action(bar,v?'Submit V'+(v.version+1):'Submit homework',submit);
        add(bar,'span','','6 / 6 answered · Review below');
      }else add(bar,'span','','Change an answer before submitting another version.');
      let topic;
      for(const [i,q] of items.entries()){
        if(topic!==q.topic)add(panel,'h2','',topic=q.topic);
        const done=!week.validate(q.id,answers[q.id]);
        const row=button(panel,'library-row','',()=>question(i,locked));
        add(row,'span','',(i+1)+'. '+q.title);
        add(row,'small','',locked&&v.feedback?v.feedback.marks[q.id]+' / '+q.marks:
          (done?'Answered':'5 marks')+'  ›');
        if(done)row.classList.add('answered');
      }
      if(v){
        add(panel,'h2','','Submission history');
        for(const saved of versions.slice().reverse())copyOf(saved);
      }
      if(!locked&&ready===items.length&&!same())desc('Only your teacher receives your submitted work. You can edit it and submit a new version.');
    }
    async function submit(){
      if(busy||conflict||same()||count(answers)!==items.length)return;
      busy=true;panel.inert=true;leave.disabled=true;
      try{
        if(!await flush()||!live())return;
        notify('Submitting…');
        const saved=await api.submit(versions.length+1,{...answers},stamp);
        versions.push(saved);stamp=null;
        notify('Submitted');
        if(live())summary();
      }catch(e){
        if(e.code==='conflict')failed(e);
        else notify('No receipt yet. Try Submit again to check your version.');
      }finally{busy=false;panel.inert=false;leave.disabled=false;}
    }
    function question(i,locked=false){
      page();
      const q=items[i],v=latest();
      head('Question '+(i+1)+' of 6   /   '+q.topic+'   ·   '+q.marks+' marks');
      title(q.title);
      const grid=add(panel,'div','library-grid'),left=add(grid,'div'),right=add(grid,'div');
      add(left,'p','library-prompt',q.prompt);
      if(q.code)add(left,'pre','',q.code);
      const label=add(right,'label','',locked?'Submitted answer · V'+v.version:q.task?'Your Python class':'Your answer');
      if(locked){
        add(right,'pre','',answers[q.id]);
        if(v.feedback)add(right,'strong','',v.feedback.marks[q.id]+' / '+q.marks);
      }else{
        const input=add(right,'textarea');
        input.id='library-answer';label.htmlFor=input.id;
        input.autocapitalize='off';input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocorrect','off');
        input.rows=q.task?18:10;input.maxLength=week.limit;
        input.placeholder=q.placeholder||'';input.value=answers[q.id];
        if(q.task)input.wrap='off';
        const controls=add(right,'div','library-actions');
        const result=add(right,'div','library-result');
        result.setAttribute('role','status');
        function update(){
          answers[q.id]=input.value;dirty=true;
          result.replaceChildren();clearTimeout(timer);
          if(!conflict){notify('Saving…');timer=setTimeout(flush,700);}
        }
        input.oninput=update;
        if(q.task){
          const insert=text=>{
            if(input.value.length+text.length-(input.selectionEnd-input.selectionStart)>week.limit)return;
            input.setRangeText(text,input.selectionStart,input.selectionEnd,'end');input.focus();update();
          };
          input.onkeydown=e=>{
            if(e.key==='Enter'&&!e.isComposing){
              const line=input.value.slice(0,input.selectionStart).split('\n').at(-1);
              const indent=line.match(/^ */)[0]+(line.trimEnd().endsWith(':')?'    ':'');
              if(indent){e.preventDefault();insert('\n'+indent);}
            }
          };
          const task=window.OOPTasks.find(t=>t.id===q.task);
          const run=button(controls,'small-btn','Check code',async()=>{
            if(controller){controller.abort();return;}
            const control=controller=new AbortController();
            input.readOnly=true;indent.disabled=true;run.textContent='Stop';
            const show=text=>{result.textContent=text;};
            try{
              const r=await window.PythonPractice.run(input.value,task.tests.map(t=>t.code),control.signal,show);
              if(controller!==control||!live())return;
              if(r.message)show((r.line?'Line '+r.line+' · ':'')+r.message);
              else if(r.rows?.length===task.tests.length){
                const fail=r.rows.findIndex(t=>!t.ok);
                show(r.rows.filter(t=>t.ok).length+' / '+r.rows.length+' checks passed'+
                  (fail<0?' · Your teacher awards the marks.':'\n'+task.tests[fail].name+' · '+task.tests[fail].hint));
              }else show('Checks incomplete. Try again.');
            }catch(e){show(control.signal.aborted?'Stopped':e.message);}
            finally{
              if(controller===control)controller=null;
              input.readOnly=false;run.textContent='Check code';indent.disabled=false;
            }
          });
          const indent=button(controls,'hw-link','Indent',()=>insert('    '));
        }
      }
      const nav=add(panel,'div','library-nav');
      button(nav,'hw-link','All questions',()=>{flush();summary(!locked);});
      if(i)button(nav,'hw-link','Previous',()=>{flush();question(i-1,locked);});
      action(nav,i===items.length-1?(locked?'Done':'Review answers'):'Next →',()=>{
        flush();if(i===items.length-1)summary(!locked);else question(i+1,locked);
      });
    }
    if(!window.ClassCloud.g12){
      head('G12   /   Week 1');
      title(week.title);
      desc('Python OOP · Declarative programming · Assembly language');
      desc(week.minutes+' min · '+week.total+' marks · '+due);
      if(window.ClassCloud.code)desc('This homework is for G12. Sign out and use the G12 code from your teacher.');
      else action(panel,'Sign in to start',()=>document.getElementById('profile').click());
      return;
    }
    async function load(){
      page();desc('Opening homework…');
      try{
        api=window.ClassCloud.g12Work();
        const data=await api.load();
        if(!live())return;
        versions=data.versions;
        answers={...(data.draft?.answers||latest()?.answers||blank())};
        stamp=data.draft?.stamp||null;
        if(stamp)notify('Draft saved to your account');
        summary();
      }catch{
        page();desc('Could not check your latest work. Check your connection or sign in again.');
        button(panel,'small-btn','Try again',load);
      }
    }
    load();
  }
  return {mount,tile,stop,get active(){return !!guard;},prepareLeave:()=>guard?.()??true};
})();
