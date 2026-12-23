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
  const gaps=marks=>marks?items.filter(q=>marks[q.id]<q.marks):[];
  const questionNumber=q=>'Q'+(items.indexOf(q)+1);
  function tile(app,{add,button,open}){
    const card=add(app,'section','week-entry library-tile'),info=add(card,'div','week-info');
    const line=add(info,'div','week-label');
    add(line,'strong','','G12 homework · Week 1');
    const status=add(line,'span','week-ok','30 marks');
    add(info,'h2','',week.title);
    const description=add(info,'p','',due);
    let target=null;
    const go=button(card,'small-btn','Open homework →',()=>open(target));
    async function refresh(){
      try{
        const result=await window.ClassCloud.g12Work().overview();
        if(!card.isConnected)return;
        const {version,editing,graded,marks}=result,missed=gaps(marks);
        target=null;
        if(version&&version===graded&&missed.length){
          status.textContent=score(result);
          description.textContent='V'+version+' · '+missed.length+' to review'+(editing?' · Draft saved':'');
          go.textContent=editing?'Continue →':'Review feedback →';
          target={version,resume:true};
        }else if(editing){
          status.textContent='Draft saved';
          description.textContent=version?'Editing V'+(version+1)+' · V'+version+' submitted':due;
          go.textContent='Continue →';
        }else if(version){
          status.textContent=graded===version?score(result):'Submitted';
          description.textContent=received(result);
          go.textContent=graded===version?'View feedback →':'View submission →';
        }else{
          status.textContent='30 marks';description.textContent=due;go.textContent='Open homework →';
        }
      }catch{
        target=null;status.textContent='30 marks';go.textContent='Open homework →';
        description.textContent='Open homework to check your latest version.';
      }
    }
    refresh();
    return refresh;
  }
  function mistakes(host,{add,button,open,total,other,practice}){
    const group=add(host,'details','book-group library-misses');
    group.open=true;
    add(group,'summary','','Checking G12 feedback…');
    let last='';
    async function refresh(){
      try{
        const data=await window.ClassCloud.g12Work().overview();
        if(!group.isConnected||last===JSON.stringify(data))return;
        last=JSON.stringify(data);
        const {version,graded,marks}=data,missed=gaps(marks),pending=graded!==version;
        const empty=host.querySelector('.empty-book');
        if(empty)empty.hidden=!!missed.length;
        total.textContent=(other+(pending?0:missed.length))+' to revisit';
        group.replaceChildren();group.hidden=!missed.length;
        if(!missed.length)return;
        add(group,'summary','','G12 homework · '+(pending?'V'+version+' awaiting marks':missed.length+' to review'));
        for(const q of missed){
          const row=add(group,'article','mistake');
          const line=add(row,'div','book-line'),copy=add(line,'div');
          add(copy,'strong','',questionNumber(q)+' · '+q.title);
          add(copy,'span','book-date',q.topic+' · V'+graded+' · '+marks[q.id]+'\u00a0/\u00a0'+q.marks);
          const btn=button(line,'small-btn',pending?'View V'+graded:'Review',()=>open({id:q.id,version:graded,book:true}));
          btn.setAttribute('aria-label',btn.textContent+' · '+questionNumber(q)+' · '+q.title);
          if(!pending)practice?.(row,data,q);
        }
      }catch{
        if(!group.isConnected)return;
        last='';group.hidden=false;group.replaceChildren();total.textContent=other+' to revisit';
        const empty=host.querySelector('.empty-book');
        if(empty)empty.hidden=true;
        add(group,'summary','','G12 feedback unavailable');
        button(group,'small-btn','Try again',refresh);
      }
    }
    refresh();
    return refresh;
  }
  function mount(app,{add,button,back,focus}){
    const root=add(app,'section','library');
    const top=add(root,'div','library-bar');
    const leave=button(top,'hw-link',focus?.book?'← Mistakes':'← Today',async()=>{
      if(await guard()&&live())back();
    });
    const status=add(top,'span','','G12 · Week 1');
    status.setAttribute('role','status');
    const panel=add(root,'section','library-panel');
    const live=()=>root.isConnected;
    const title=(t,announce=true)=>{
      const h=add(panel,'h1','',t);
      h.tabIndex=-1;
      if(announce){h.focus({preventScroll:true});window.scrollTo(0,0);}
    };
    const head=t=>add(panel,'div','library-overline',t);
    const desc=t=>add(panel,'p','library-note',t);
    const action=(p,t,fn)=>button(p,'primary',t,fn);
    let api,versions=[],answers,stamp,dirty=false,busy=false,writing=null,timer,controller,conflict=false;
    const latest=()=>versions.at(-1);
    const comparable=(q,text)=>q.task?text.trimEnd():text.trim();
    const changed=q=>!!latest()&&comparable(q,latest().answers[q.id])!==comparable(q,answers[q.id]);
    const same=()=>latest()&&!items.some(changed);
    const missed=()=>gaps(latest()?.feedback?.marks);
    const remaining=()=>missed().filter(q=>!changed(q)||week.validate(q.id,answers[q.id]));
    const previousReturn=v=>versions.slice(0,v.version-1).reverse().find(r=>r.feedback);
    function guide(q){
      question(items.indexOf(q),latest().version>=10);
    }
    const warn=e=>{if(dirty||busy){e.preventDefault();e.returnValue=true;}};
    function cancel(){controller?.abort();controller=null;}
    // Poll only the outstanding return, never answers or drafts. Don't
    // replace a question, a history comparison or a keyboard interaction.
    let watch=null;
    function stopWatching(){clearTimeout(watch?.timer);watch=null;}
    function watchReceipt(v){
      const job=watch={timer:null,checking:false,until:Date.now()+15*60000};
      const idle=()=>!document.hidden&&navigator.onLine!==false&&!dirty&&!busy&&
        !panel.querySelector('details[open]')&&!panel.contains(document.activeElement?.closest('button,summary'))&&
        !document.querySelector('dialog[open]')&&window.getSelection()?.isCollapsed!==false;
      job.check=async()=>{
        if(watch!==job||job.checking)return;
        clearTimeout(job.timer);
        job.checking=true;
        try{
          if(!idle()||!live())return;
          const feedback=await api.feedback(v.version);
          if(!feedback||watch!==job||!idle()||!live())return;
          v.feedback=feedback;
          summary(false,true);
          notify('Teacher feedback received');
        }catch{/* A missed check never invalidates an existing receipt. */}
        finally{
          job.checking=false;
          if(watch===job&&!document.hidden&&Date.now()<job.until)job.timer=setTimeout(job.check,60000);
        }
      };
      job.timer=setTimeout(job.check,60000);
    }
    function onHide(){
      if(document.hidden&&dirty)flush();
      if(document.hidden)clearTimeout(watch?.timer);
      else if(watch){watch.until=Date.now()+15*60000;watch.check();}
    }
    window.addEventListener('beforeunload',warn);
    document.addEventListener('visibilitychange',onHide);
    guard=async()=>!busy&&(!dirty||await flush());
    dispose=()=>{
      clearTimeout(timer);stopWatching();cancel();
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
      stopWatching();panel.replaceChildren();cancel();
    }
    function copyOf(v){
      const details=add(panel,'details','library-copy');
      add(details,'summary','',received(v)+(v.feedback?' · '+score(v.feedback):''));
      if(v.feedback)add(details,'p','library-prompt',v.feedback.comment);
      for(const [i,q] of items.entries()){
        add(details,'strong','',(i+1)+'. '+q.title+(v.feedback?' · '+v.feedback.marks[q.id]+' / '+q.marks:''));
        if(v.feedback?.notes?.[q.id])add(details,'p','library-prompt',v.feedback.notes[q.id]);
        add(details,'pre','',v.answers[q.id]);
      }
    }
    function summary(editing=false,background=false){
      page();
      const v=latest(),draft=editing||stamp||dirty;
      const locked=!!v&&!draft;
      head('G12  /  Week 1   ·   '+week.total+' marks');
      title(week.title,!background);
      desc(week.minutes+' min · '+due);
      if(v){
        const receipt=add(panel,'div','library-received');
        add(receipt,'strong','',received(v));
        if(v.feedback){
          add(receipt,'p','library-prompt','Teacher feedback · '+score(v.feedback)+'\n'+v.feedback.comment);
          const previous=previousReturn(v);
          if(previous){
            const gains=gaps(previous.feedback.marks).filter(q=>v.feedback.marks[q.id]===q.marks);
            if(gains.length)add(receipt,'strong','library-gain','Now at full marks · '+gains.map(questionNumber).join(', '));
          }
        }else{
          add(receipt,'div','','Waiting for teacher feedback');
          if(locked)watchReceipt(v);
        }
        if(!locked)add(receipt,'p','','Your edits will become V'+(v.version+1)+' only after you submit again.');
      }else desc('Use your account only. Leave names and contact details out of your answers.');
      const ready=count(answers),first=items.findIndex(q=>week.validate(q.id,answers[q.id]));
      const left=remaining(),fixes=missed(),next=left[0],canRevise=v&&v.version<10;
      const bar=add(panel,'div','library-actions');
      if(locked){
        if(canRevise&&next){
          action(bar,'Revise '+questionNumber(next)+' →',()=>guide(next));
          add(bar,'span','',left.length+' to review');
        }else if(canRevise&&v.feedback)bar.remove();
        else if(canRevise)button(bar,'small-btn','Edit and resubmit',()=>summary(true));
        else desc('All ten versions have been submitted.');
      }else if(first>=0){
        const message=week.validate(items[first].id,answers[items[first].id]);
        action(bar,draft?(v?'Continue · Q'+(first+1):'Continue →'):'Start homework →',()=>question(first));
        add(bar,'span','',ready+' / '+items.length+' answered');
        if(draft&&items[first].starter&&answers[items[first].id].trim())desc('Q'+(first+1)+' · '+message);
      }else if(canRevise&&next){
        action(bar,'Continue · '+questionNumber(next),()=>guide(next));
        add(bar,'span','',(fixes.length-left.length)+' / '+fixes.length+' revised');
        if(!same())button(bar,'small-btn','Submit V'+(v.version+1),submit);
      }else if(!same()){
        action(bar,v?'Submit V'+(v.version+1):'Submit homework',submit);
        add(bar,'span','',v?items.filter(changed).length+' changed · Review below':'6 / 6 answered · Review below');
      }else add(bar,'span','','Change an answer before submitting another version.');
      let topic;
      for(const [i,q] of items.entries()){
        if(topic!==q.topic)add(panel,'h2','',topic=q.topic);
        const done=!week.validate(q.id,answers[q.id]);
        const gap=fixes.includes(q);
        const row=button(panel,'library-row'+(gap?' library-gap':''),'',()=>question(i,locked&&(!canRevise||!gap)));
        add(row,'span','',(i+1)+'. '+q.title);
        const progress=!done&&v?'Incomplete':changed(q)?'Edited':v?.feedback?v.feedback.marks[q.id]+' / '+q.marks:
          done?'Answered':q.marks+' marks';
        add(row,'small','',progress+'  ›');
        if(done)row.classList.add('answered');
      }
      if(locked&&canRevise&&v.feedback)button(panel,'hw-link',next?'Edit any answer':'Edit and resubmit',()=>summary(true));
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
    function guidance(q,v,locked,historical){
      const box=add(panel,'div','library-guidance');
      const mark=v.feedback.marks[q.id],note=v.feedback.notes?.[q.id];
      const line=add(box,'div','library-guide-line');
      add(line,'strong','','V'+v.version+' feedback · '+mark+' / '+q.marks);
      if(historical)add(line,'span','','Earlier submission · Read only');
      else if(!locked)add(line,'span','','Editing V'+(v.version+1));
      if(note)add(box,'p','library-prompt',note);
      if(!note&&mark<q.marks){
        const cue={
          book:'Do two Book objects keep their own values? Run Check code after changing the constructor.',
          log:'Check the first page, the final page and a rejected update after a successful one.',
          clauses:'Count whole clauses first. Separate the predicate name from its arguments.',
          rules:'Trace one possible match through every condition in your rule.',
          trace:'For each load, write the index and the address before updating the accumulator.',
          program:'Trace both zero and positive stock. Try both possible values of the previous result.'
        };
        add(box,'p','library-prompt','Self-check · '+cue[q.id]);
      }
      if(v.feedback.comment){
        const target=add(box,'details');
        add(target,'summary','','Overall feedback');
        if(!note)target.open=true;
        add(target,'p','library-prompt',v.feedback.comment);
      }
      if(!locked){
        const details=add(box,'details');
        add(details,'summary','','View V'+v.version+' answer');
        add(details,'pre','',v.answers[q.id]);
      }
    }
    function question(i,locked=false,prior=null){
      page();
      const q=items[i],v=prior||latest(),guided=!locked&&missed().includes(q);
      head('Question '+(i+1)+' of 6   /   '+q.topic+'   ·   '+q.marks+' marks');
      title(q.title);
      if(v?.feedback)guidance(q,v,locked,!!prior);
      const grid=add(panel,'div','library-grid'),left=add(grid,'div'),right=add(grid,'div');
      add(left,'p','library-prompt',q.prompt);
      if(q.code)add(left,'pre','',q.code);
      const label=add(right,'label','',locked?'Submitted answer · V'+v.version:v?'Your revised answer':q.task?'Your Python class':'Your answer');
      if(locked){
        add(right,'pre','',v.answers[q.id]);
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
      if(prior){
        action(nav,'View latest submission',()=>summary());
        return;
      }
      button(nav,'hw-link','All questions',()=>{flush();summary(!locked);});
      if(guided){
        const next=remaining().find(t=>items.indexOf(t)>i);
        action(nav,next?'Next · '+questionNumber(next)+' →':'Review changes',()=>{
          flush();if(next)guide(next);else summary(true);
        });
        return;
      }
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
        if(focus?.version){
          const record=versions.find(v=>v.version===focus.version);
          const q=focus.resume?remaining()[0]:items.find(t=>t.id===focus.id);
          if(record&&q&&gaps(record.feedback?.marks).includes(q)){
            if(record!==latest())return question(items.indexOf(q),true,record);
            return guide(q);
          }
        }
        summary();
      }catch{
        page();desc('Could not check your latest work. Check your connection or sign in again.');
        button(panel,'small-btn','Try again',load);
      }
    }
    load();
  }
  return {mount,tile,mistakes,stop,get active(){return !!guard;},prepareLeave:()=>guard?.()??true};
})();
