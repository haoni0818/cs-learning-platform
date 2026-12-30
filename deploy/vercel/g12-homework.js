'use strict';
window.G12Homework=(()=>{
  const week=window.G12Week,items=week.items;
  const workspace=window.HomeworkWorkspace;
  const missing=(q,text)=>window.HomeworkParts?.missing(q.id,text)||[];
  const deadline=Date.parse('2026-12-31T00:00:00+08:00');
  const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const weekOne=window.WeekOneStudent;
  const due=weekOne?.due||'Due Wed 30 Dec · 23:59 Shanghai';
  const received=v=>weekOne?'V'+v.version+' · '+weekOne.receipt(v.received):
    'V'+v.version+' received · '+date.format(new Date(v.received))+' Shanghai'+(Date.parse(v.received)>=deadline?' · Late':'');
  const score=f=>Object.values(f.marks).reduce((a,v)=>a+v,0)+' / '+week.total;
  const blank=()=>Object.fromEntries(items.map(q=>[q.id,q.starter||'']));
  const count=a=>items.filter(q=>!week.validate(q.id,a[q.id])).length;
  const checkLabels={review:'Check again',pass:'Checked',limited:'Limited check',
    unavailable:'Unavailable',stopped:'Stopped',unchecked:'Not checked'};
  function pythonStatus(result,task){
    // The worker returns named Python errors for source problems and plain
    // messages for unsupported operations. Missing results are inconclusive.
    if(result.message)return /^[A-Za-z]+Error(?:$|:)/.test(result.message)?'review':'limited';
    const rows=result.rows;
    if(!Array.isArray(rows)||rows.length!==task.tests.length||
        Array.from(rows).some(row=>typeof row?.ok!=='boolean'))return 'unavailable';
    return rows.some(row=>!row.ok)?'review':'pass';
  }
  const pending=window.G12Pending;
  const hasPending=code=>!!pending.read(code);
  const positionKey='cs-g12-continue-v1';
  function forgetPosition(){
    try{sessionStorage.removeItem(positionKey);}catch{}
  }
  let dispose=null,guard=null;
  function warnOutsideHomework(event){
    if(!guard&&hasPending(window.ClassCloud.code)){event.preventDefault();event.returnValue=true;}
  }
  function stop(){dispose?.();dispose=guard=null;}
  const gaps=marks=>marks?items.filter(q=>marks[q.id]<q.marks):[];
  const questionNumber=q=>'Q'+(items.indexOf(q)+1);
  function tile(app,{add,button,open,onOverview}){
    const card=add(app,'section','week-entry library-tile'),info=add(card,'div','week-info');
    const line=add(info,'div','week-label');
    add(line,'strong','','G12 homework · Week 1');
    const status=add(line,'span','week-ok','30 marks');
    add(info,'h2','',week.title);
    const description=add(info,'p','',due);
    let target=null;
    const go=button(card,'small-btn','Open homework →',()=>open(target));
    // Guests can find the assignment while browsing G12. Its details stay
    // behind the same class sign-in prompt as the direct homework link.
    if(!window.ClassCloud?.g12)return;
    const account=window.ClassCloud.code;
    let request=0;
    async function refresh(){
      const current=++request;
      const active=()=>card.isConnected&&request===current&&window.ClassCloud?.code===account;
      if(!active())return;
      if(hasPending(account)){
        target=null;
        card.classList.add('week-draft');
        status.textContent='Unsynced';
        go.textContent='Review draft →';
        description.textContent='Check your edits in this tab before closing it.';
        onOverview?.(null);
        return;
      }
      let summary=null;
      try{
        const result=await window.ClassCloud.g12Work().overview();
        if(!active())return;
        const {version,editing,graded,marks}=result,missed=gaps(marks);
        target=null;
        card.classList.toggle('week-draft',!!editing);
        if(version&&version===graded&&missed.length){
          status.textContent=editing?'V'+(version+1)+' not submitted':score(result);
          description.textContent='V'+version+(editing?' received · '+score(result):'')+' · '+missed.length+' to review';
          go.textContent=editing?'Continue →':'Review feedback →';
          target={version,resume:true};
        }else if(editing){
          status.textContent=version?'V'+(version+1)+' not submitted':'Not submitted';
          description.textContent=version?'V'+version+' received · '+due:'Private draft · '+due;
          go.textContent='Continue →';
        }else if(version){
          status.textContent=graded===version?score(result):'Submitted';
          description.textContent=received(result);
          go.textContent=graded===version?'View feedback →':'View submission →';
        }else{
          status.textContent='30 marks';description.textContent=due;go.textContent='Open homework →';
        }
        summary=result;
      }catch{
        if(!active())return;
        card.classList.add('week-draft');
        target=null;status.textContent='Check status';go.textContent='Open homework →';
        description.textContent='Open homework to check your latest version.';
      }
      onOverview?.(summary);
    }
    refresh();
    return refresh;
  }
  function mistakes(host,{add,button,open,total,other,practice,report}){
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
        if(report)report(missed.length>0,pending?0:missed.length);
        else{
          if(empty)empty.hidden=!!missed.length;
          total.textContent=(other+(pending?0:missed.length))+' to revisit';
        }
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
        last='';group.hidden=false;group.replaceChildren();
        const empty=host.querySelector('.empty-book');
        if(report)report(true,0);
        else{
          if(empty)empty.hidden=true;
          total.textContent=other+' to revisit';
        }
        add(group,'summary','','G12 feedback unavailable');
        button(group,'small-btn','Try again',refresh);
      }
    }
    refresh();
    return refresh;
  }
  function mount(app,{add,button,back,focus,example,pythonProgress}){
    const code=window.ClassCloud.code;
    const root=add(app,'section','library');
    const top=add(root,'div','library-bar');
    const leave=button(top,'hw-link',focus?.book?'← Mistakes':'← Today',async()=>{
      if(await guard()&&live())back();
    });
    const status=add(top,'span','','G12 · Week 1');
    status.setAttribute('role','status');
    window.StudyDesk?.notes(top,code,'G12 · Library systems');
    const panel=add(root,'section','library-panel');
    const live=()=>root.isConnected&&window.ClassCloud.code===code;
    const title=(t,announce=true)=>{
      const h=add(panel,'h1','',t);
      h.tabIndex=-1;
      if(announce){h.focus({preventScroll:true});window.scrollTo(0,0);}
    };
    const head=t=>add(panel,'div','library-overline',t);
    const desc=t=>add(panel,'p','library-note',t);
    const action=(p,t,fn)=>button(p,'primary',t,fn);
    let api,versions=[],answers,stamp,dirty=false,busy=false,writing=null,timer,controller,conflict=false;
    let edits={},lastEdit,position,backupOK=true,recovering=false;
    const unfinished=q=>q&&(week.validate(q.id,answers[q.id])||missing(q,answers[q.id]).length);
    // A complete answer arriving from another exercise must not displace
    // the last unfinished question while the new draft is being saved.
    const recentUnfinished=()=>[lastEdit,position].map(id=>items.find(q=>q.id===id)).find(unfinished);
    // A tab remembers only a question number and a binding to this exact
    // account draft. Without storage or Web Crypto, use the omissions in it.
    async function draftPosition(write=false){
      if(!stamp||!code||!window.ClassCloud.g12||!window.crypto?.subtle)return;
      const version=versions.length+1,revision=stamp;
      try{
        const index=items.findIndex(q=>q.id===position);
        if(write&&!unfinished(items[index]))return forgetPosition();
        const site=new URL('./',location.href).pathname;
        const bytes=new TextEncoder().encode(JSON.stringify([site,code,week.id,version,revision]));
        const hash=await window.crypto.subtle.digest('SHA-256',bytes);
        if(!live()||!window.ClassCloud.g12||revision!==stamp||version!==versions.length+1)return;
        const tag=Array.from(new Uint8Array(hash)).join('.');
        if(write)sessionStorage.setItem(positionKey,JSON.stringify({tag,index}));
        else{
          const row=JSON.parse(sessionStorage.getItem(positionKey));
          if(row?.tag===tag&&Number.isInteger(row.index))position=items[row.index]?.id;
        }
      }catch{/* Optional navigation hint. Draft saving is independent. */}
    }
    // Only small status codes for the current editable copy. No results or
    // answer text enter recovery, account sync, submissions or history here.
    const checks=new Map();
    // These are task-level practice signals, separate from this homework's
    // current checks, answers, receipts and teacher marks.
    const attempted=new Set(),touched=new Set();
    // Two tabs can have identical Python text awaiting different receipts.
    // Keep the owner on the local link and the tab backup only.
    const writer=pythonProgress?'w'+Math.random().toString(36).slice(2):undefined;
    const pythonTask=q=>q.task&&window.OOPTasks.find(t=>t.id===q.task);
    function noteAttempt(q,text){
      if(!pythonProgress||!q.task||attempted.has(q.id)||week.validate(q.id,text)||!live())return;
      const task=pythonTask(q);
      if(task){attempted.add(q.id);pythonProgress.attempt?.(task);}
    }
    function practiceInfo(task,text){
      if(!task||!pythonProgress||!live())return {};
      const row=pythonProgress.read?.(task);
      const total=task.tests.length;
      if(row?.source===text&&Number.isInteger(row.checked)&&row.checked>=0&&row.checked<=total){
        return {label:'Paper 4 · '+row.checked+'/'+total+' checks passed',status:row.checked===total?'pass':'review'};
      }
      if(row?.best>0)return {label:'Paper 4 · Previous best '+row.best+'/'+total};
      return {label:row?.attempted?'Paper 4 practice · Attempted':''};
    }
    function practiceDraft(q,task){
      if(!code||!live()||!window.ClassCloud.g12||!pythonProgress?.resume)return;
      const text=answers[q.id];
      const eligible=!versions.length&&!touched.has(q.id)&&!recovering&&!conflict&&
        !busy&&!writing&&!dirty&&!hasPending(code);
      // A saved starter may be a deliberate reset. The same task on another
      // sheet can take over the practice link, so check the account draft too.
      const pristine=eligible&&!stamp&&text===q.starter;
      const draft=pythonProgress.resume(task,text,{key:week.id,pristine});
      if(draft?.mode!=='resume')return draft;
      const linked=draft.linked===true&&!week.validate(q.id,text);
      // Partial code can resume. Keep private comments and annotated
      // starters out of the automatic homework save in either view.
      if(!eligible||!(pristine||linked)||week.validate(q.id,draft.source))return {...draft,mode:'conflict'};
      return draft;
    }
    function resumeOverview(){
      if(!pythonProgress||!code||!live()||versions.length||recovering||conflict||busy||writing||dirty||hasPending(code))return;
      // Resolve both links against one clean snapshot before marking either
      // answer dirty. One backup and one normal save cover the whole batch.
      const copies=[];
      for(const q of items)if(q.task){
        const task=pythonTask(q),draft=practiceDraft(q,task);
        if(draft?.mode==='resume'&&draft.source!==answers[q.id])copies.push({q,task,draft});
      }
      if(!copies.length)return;
      for(const {q,task,draft} of copies){
        answers[q.id]=edits[q.id]=draft.source;
        touched.add(q.id);lastEdit=q.id;
        pythonProgress.edit?.(task,draft.source,{key:week.id,cursor:draft.cursor,pending:true,writer});
        noteAttempt(q,draft.source);
      }
      dirty=true;queueSave();
      return copies.map(({q})=>questionNumber(q)).join(' and ');
    }
    function observeAnswers(restoring,previousWriter){
      if(!pythonProgress||!live())return;
      for(const q of items)if(q.task){
        const text=answers[q.id];
        noteAttempt(q,text);
        if(!attempted.has(q.id)&&latest())noteAttempt(q,latest().answers[q.id]);
        if(!week.safeDraft(q.id,text))continue;
        const task=pythonTask(q);
        if(restoring?.has(q)){
          // Restoring this tab's homework does not replace independent practice.
          const local=pythonProgress.read?.(task);
          if(local?.anchor?.pending&&(local.anchor.key!==week.id||local.anchor.writer!==previousWriter))continue;
          if(local?.hasSource===false||typeof local?.source!=='string'||local.source===text){
            pythonProgress.edit?.(task,text,{key:week.id,cursor:local?.cursor,pending:true,writer});
          }
        }else if(text.trim()&&text!==q.starter)pythonProgress.observe?.(task,text,{key:week.id});
      }
    }
    function confirmPractice(saved,changed,owner){
      if(!pythonProgress?.confirm||!live())return;
      for(const q of items)if(q.task&&Object.hasOwn(changed,q.id)&&
          saved[q.id]===changed[q.id]&&saved[q.id]===answers[q.id]){
        pythonProgress.confirm(pythonTask(q),saved[q.id],{key:week.id,writer:owner});
      }
    }
    const backup=()=>{
      const data={version:versions.length+1,stamp,edits,last:lastEdit};
      if(writer&&items.some(q=>q.task&&Object.hasOwn(edits,q.id)))data.writer=writer;
      backupOK=pending.save(code,data);
      return data;
    };
    function synced(){
      edits={};lastEdit=undefined;dirty=false;backupOK=true;
      pending.clear(code);
    }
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
    const warn=e=>{
      if(live()&&(dirty||busy||hasPending(code))){e.preventDefault();e.returnValue=true;}
    };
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
    window.removeEventListener('beforeunload',warnOutsideHomework);
    window.addEventListener('beforeunload',warn);
    document.addEventListener('visibilitychange',onHide);
    guard=async signingOut=>{
      if(busy)return false;
      if(dirty&&!recovering)await flush();
      if(!dirty&&!hasPending(code))return true;
      if(!backupOK)return window.confirm('This tab could not keep a backup. Leave and lose unsaved answers?');
      if(signingOut)return true; // The account menu confirms disposal separately.
      return window.confirm('These edits are only in this tab. Leave homework and keep them here for later?');
    };
    dispose=()=>{
      clearTimeout(timer);stopWatching();cancel();checks.clear();
      window.removeEventListener('beforeunload',warn);
      if(hasPending(code))window.addEventListener('beforeunload',warnOutsideHomework);
      document.removeEventListener('visibilitychange',onHide);
    };
    const notify=(message,error=false)=>{
      status.textContent=message;status.classList.toggle('library-error',error);
    };
    function failed(e){
      conflict=e?.code==='conflict';
      if(conflict){
        notify('Another device saved a different copy. ',true);
        button(status,'hw-link','Compare answers',()=>load(backup()));
      }else if(e?.message==='Please sign in again.'&&backupOK){
        notify('Session ended. Sign in again in this tab to recover your edits. ',true);
        button(status,'hw-link','Sign in again',()=>{
          window.ClassCloud.logout();location.reload();
        });
      }else{
        notify(backupOK?'Unsynced · Keep this tab open. ':'No backup · Keep this page open. ',true);
        button(status,'hw-link','Retry',flush);
      }
    }
    function queueSave(){
      backup();clearTimeout(timer);
      if(!conflict){
        notify(backupOK?'Saving…':'No backup · Keep this page open.',!backupOK);
        timer=setTimeout(flush,700);
      }
    }
    async function flush(){
      clearTimeout(timer);
      if(conflict||recovering)return false;
      if(writing)return writing;
      if(!dirty)return true;
      writing=(async()=>{
        try{
          while(dirty){
            const copy={...answers};
            notify(backupOK?'Saving draft…':'Saving · Keep this page open.',!backupOK);
            stamp=await api.save(versions.length+1,copy,stamp);
            if(!live())return false;
            // A second keystroke may have arrived while this save was in flight.
            confirmPractice(copy,edits,writer);
            for(const {id} of items)if(copy[id]===answers[id])delete edits[id];
            dirty=Object.keys(edits).length>0;
            if(dirty){
              if(!Object.hasOwn(edits,lastEdit))lastEdit=Object.keys(edits)[0];
              backup();
            }else{
              position=recentUnfinished()?.id;
              synced();
              await draftPosition(true);
              if(!live())return false;
            }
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
    function summary(editing=false,background=false,resumed=''){
      page();
      const v=latest(),draft=editing||stamp||dirty;
      const locked=!!v&&!draft;
      head('G12  /  Week 1   ·   '+week.total+' marks');
      title(week.title,!background);
      desc(week.minutes+' min · '+due);
      if(v){
        const receipt=add(panel,'div','library-received');
        add(receipt,'strong','',received(v));
        const timing=weekOne?.notice('g12',versions);
        if(timing)add(receipt,'p','library-prompt',timing);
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
      }else if(resumed)desc('Resumed '+resumed+' from Paper 4. Your draft has not been submitted.');
      else desc('Leave names and contact details out of your answers. A saved draft is private until you submit.');
      const ready=count(answers),first=items.find(q=>week.validate(q.id,answers[q.id]));
      const partial=items.filter(q=>!week.validate(q.id,answers[q.id])&&missing(q,answers[q.id]).length);
      const resume=recentUnfinished()||partial[0]||first;
      const omissions=partial.map(q=>questionNumber(q)+' '+missing(q,answers[q.id]).join(', ')).join(' · ');
      let preview;
      const review=()=>{
        if(!preview)return submit();
        preview.open=true;
        preview.querySelector('summary').focus();
        preview.scrollIntoView({block:'start'});
      };
      const left=remaining(),fixes=missed(),next=left[0],canRevise=v&&v.version<10;
      const submitLabel=workspace?'Review & submit':v?'Submit V'+(v.version+1):'Submit homework';
      const followFeedback=!first&&canRevise&&next;
      const bar=add(panel,'div','library-actions');
      if(locked){
        if(canRevise&&next){
          action(bar,'Revise '+questionNumber(next)+' →',()=>guide(next));
          add(bar,'span','',left.length+' to review');
        }
        if(canRevise)button(bar,'small-btn','Edit and resubmit',()=>summary(true));
        else desc('All ten versions have been submitted.');
      }else if(first||partial.length&&!followFeedback){
        action(bar,draft?'Continue · '+questionNumber(resume):'Start homework →',()=>question(items.indexOf(resume)));
        add(bar,'span','',(ready-partial.length)+' / '+items.length+' answered');
        if(draft&&resume.starter&&answers[resume.id].trim())desc(questionNumber(resume)+' · '+week.validate(resume.id,answers[resume.id]));
        // A missing subpart is a reminder, never a new submission requirement.
        if(!first&&!same())button(bar,'small-btn',submitLabel,review);
      }else if(canRevise&&next){
        action(bar,'Continue · '+questionNumber(next),()=>guide(next));
        add(bar,'span','',(fixes.length-left.length)+' / '+fixes.length+' revised');
        if(!same())button(bar,'small-btn','Submit V'+(v.version+1),review);
      }else if(!same()){
        action(bar,submitLabel,review);
        add(bar,'span','',v?items.filter(changed).length+' changed · Review below':'6 / 6 answered · Review below');
      }else add(bar,'span','','Change an answer before submitting another version.');
      if(!locked&&partial.length){
        const warn=add(panel,'div','hw-omissions');
        add(warn,'span','','Check missing parts · '+omissions);
        if(followFeedback&&next!==resume)button(warn,'hw-link','Go to '+questionNumber(resume),()=>question(items.indexOf(resume)));
      }
      // New submissions can check all answered rows. On a revision, keep
      // teacher marks on unchanged answers unless explicitly checked again.
      const practice=new Map(items.filter(q=>q.task).map(q=>[q.id,practiceInfo(pythonTask(q),answers[q.id])]));
      const visibleChecks=new Map();
      if(!locked)for(const q of items){
        if(week.validate(q.id,answers[q.id])||(v&&!changed(q)&&!checks.has(q.id)))continue;
        visibleChecks.set(q.id,checks.get(q.id)||practice.get(q.id)?.status||'unchecked');
      }
      if(visibleChecks.size){
        const states=[...visibleChecks.values()];
        const review=states.filter(s=>s==='review').length;
        const unchecked=states.filter(s=>s==='unchecked').length;
        const box=add(panel,'div','library-check-summary');
        add(box,'strong','','Optional checks'+(review?' · '+review+' to review':'')+
          (unchecked?' · '+unchecked+' not run':''));
        add(box,'div','','Checks cover selected parts of your current answers. You can submit without them.');
      }
      let topic;
      for(const [i,q] of items.entries()){
        if(topic!==q.topic)add(panel,'h2','',topic=q.topic);
        const done=!week.validate(q.id,answers[q.id]);
        const gap=fixes.includes(q);
        const row=button(panel,'library-row'+(gap?' library-gap':''),'',()=>question(i,locked&&(!canRevise||!gap)));
        const name=add(row,'span','',(i+1)+'. '+q.title);
        const label=practice.get(q.id)?.label;
        if(label){add(name,'br');add(name,'span','library-note',label);}
        const progress=!locked&&partial.includes(q)?'Partly answered':!done&&v?'Incomplete':changed(q)?'Edited':v?.feedback?v.feedback.marks[q.id]+' / '+q.marks:
          done?'Answered':q.marks+' marks';
        const check=visibleChecks.get(q.id);
        if(check){
          const side=add(row,'span','library-check-state');
          if(v||partial.includes(q))add(side,'small','',progress);
          add(side,'span','check-'+check,checkLabels[check]+'  ›');
        }else add(row,'small','',progress+'  ›');
        if(done&&!partial.includes(q))row.classList.add('answered');
      }
      if(!locked&&ready&&workspace){
        preview=workspace.preview({panel,add,entries:items.map(q=>({
          title:questionNumber(q)+' · '+q.title,text:answers[q.id]===q.starter?'':answers[q.id]
        }))});
        if(ready===items.length&&!same()){
          if(omissions)add(preview,'p','hw-omissions','Check missing parts · '+omissions);
          if(weekOne)add(preview,'p','library-note','Only submitted versions count. Late submissions are accepted and marked late.');
          const confirm=add(preview,'div','library-actions');
          action(confirm,'Confirm submission · V'+(versions.length+1),submit);
          button(confirm,'hw-link','Keep editing',()=>{preview.open=false;bar.scrollIntoView({block:'nearest'});});
        }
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
        versions.push(saved);stamp=null;synced();checks.clear();position=undefined;forgetPosition();
        notify('Submitted');
        if(live())summary();
      }catch(e){
        if(e.code==='conflict'){
          const prior=latest()?.answers||blank();
          for(const {id} of items){
            if(answers[id]!==prior[id]){edits[id]=answers[id];lastEdit=id;}
          }
          if(lastEdit){dirty=true;backup();}
          failed(e);
        }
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
      if(!historical&&mark<q.marks)return example?.(box,q);
    }
    function question(i,locked=false,prior=null){
      page();
      const q=items[i],v=prior||latest(),guided=!locked&&missed().includes(q);
      head('Question '+(i+1)+' of 6   /   '+q.topic+'   ·   '+q.marks+' marks');
      title(q.title);
      const refresh=workspace?.header({panel,items,index:i,add,button,
        progress:item=>week.validate(item.id,answers[item.id])?'Unanswered':
          missing(item,answers[item.id]).length?'Partly answered':'Answered',
        go:prior||guided||locked?null:n=>{flush();question(n);}
      });
      const feedbackLink=v?.feedback&&guidance(q,v,locked,!!prior);
      const grid=add(panel,'div','library-grid'),left=add(grid,'div'),right=add(grid,'div');
      if(workspace)workspace.reading({q,left,right,add,button});
      else{
        add(left,'p','library-prompt',q.prompt);
        if(q.code)add(left,'pre','',q.code);
      }
      const label=add(right,'label','',locked?'Submitted answer · V'+v.version:v?'Your revised answer':q.task?'Your Python class':'Your answer');
      const task=pythonTask(q);
      const historyLine=task&&pythonProgress&&add(right,'p','library-note');
      function showHistory(){
        if(!historyLine)return;
        historyLine.textContent=practiceInfo(task,locked?v.answers[q.id]:answers[q.id]).label||'';
        historyLine.hidden=!historyLine.textContent;
      }
      showHistory();
      if(locked){
        add(right,'pre','',v.answers[q.id]);
      }else{
        const numbered=q.task||q.id==='program';
        const editor=numbered?add(right,'div','library-editor'):right;
        const input=add(editor,'textarea');
        input.id='library-answer';label.htmlFor=input.id;
        input.autocapitalize='off';input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocorrect','off');
        input.rows=q.task?18:q.id==='program'?14:10;input.maxLength=week.limit;
        input.placeholder=q.placeholder||'';input.value=answers[q.id];
        if(numbered)input.wrap='off';
        const controls=add(right,'div','library-actions');
        let separate=false,relink=false,previewHomework;
        let expected=task?pythonProgress?.read?.(task)?.source:undefined;
        const result=add(right,'div','library-result');
        result.setAttribute('role','status');
        function checked(status,report){
          checks.set(q.id,status);
          const practice=status==='review'&&example?.(result,q,{report});
          if(feedbackLink)feedbackLink.hidden=!!practice;
        }
        function update(){
          if(feedbackLink)feedbackLink.hidden=false;
          checks.delete(q.id);
          answers[q.id]=input.value;dirty=true;
          refresh?.();
          edits[q.id]=input.value;lastEdit=q.id;queueSave();
          result.replaceChildren();
          if(task&&pythonProgress&&live()){
            touched.add(q.id);
            if(previewHomework)previewHomework.textContent=input.value||'(Empty answer)';
            if(!separate&&!recovering&&!conflict&&week.safeDraft(q.id,input.value)){
              if(pythonProgress.edit?.(task,input.value,{key:week.id,cursor:input.selectionStart,pending:true,expected,relink,writer})===false){
                separate=true;
                add(right,'p','library-note','Editing homework only. Reopen this question to check your Paper 4 draft.').setAttribute('role','status');
              }else expected=input.value;
            }
            noteAttempt(q,input.value);showHistory();
          }
        }
        input.oninput=update;
        if(numbered){
          const numbers=add(editor,'div','library-lines');
          numbers.setAttribute('aria-hidden','true');
          const sync=()=>{numbers.scrollTop=input.scrollTop;};
          const lines=()=>{
            numbers.textContent=input.value.split('\n').map((_,index)=>index+1).join('\n');
            sync();
          };
          input.addEventListener('scroll',sync);
          input.addEventListener('input',lines);
          lines();
        }
        if(q.task){
          const draft=practiceDraft(q,task);
          const select=cursor=>{
            if(Number.isInteger(cursor)&&cursor>=0&&cursor<=input.value.length)input.setSelectionRange?.(cursor,cursor);
          };
          function insert(source,cursor){
            input.value=source;select(cursor);
            if(input.dispatchEvent)input.dispatchEvent(new Event('input',{bubbles:true}));
            else input.oninput();
          }
          if(draft?.separate){
            separate=true;
            if(draft.mode!=='conflict')add(right,'p','library-note','Editing homework keeps your Paper 4 draft separate.');
          }
          if(draft?.mode==='same')select(draft.cursor);
          if(draft?.mode==='resume'||draft?.mode==='conflict'){
            const source=draft.source;
            const reusable=!week.validate(q.id,source);
            if(draft.mode==='resume'&&source!==input.value){
              insert(source,draft.cursor);
              add(right,'p','library-note','Resumed your Paper 4 draft. Not submitted.');
            }else if(source!==input.value){
              separate=true;
              if(!reusable){
                const note=add(right,'p','library-note',week.safeDraft(q.id,source)?
                  'Your unfinished Paper 4 draft stays separate. ':typeof source==='string'&&source.length>week.limit?
                    'Practice code exceeds the 6,000-character homework limit. ':'This practice draft cannot be copied. ');
                add(note,'a','hw-link','Open Paper 4 practice').href='#paper-4/'+task.id;
              }else{
                const compare=add(right,'details','library-copy');
                add(compare,'summary','','View practice draft');
                add(compare,'p','library-note','These drafts differ. Editing here keeps your practice draft separate.');
                add(compare,'strong','','Homework answer');
                previewHomework=add(compare,'pre','',input.value||'(Empty answer)');
                add(compare,'strong','','Paper 4 practice');
                add(compare,'pre','',source||'(Empty draft)');
                const editable=()=>live()&&input.isConnected!==false&&!input.readOnly&&!controller&&!busy&&!conflict&&!recovering;
                button(compare,'hw-link','Use practice draft',()=>{
                  if(!editable()||!compare.open||!separate||input.value===source)return;
                  const current=pythonProgress.resume?.(task,input.value,{key:week.id,pristine:false});
                  if(current?.source!==source){
                    notify('Practice changed. Reopen this question to compare the latest drafts.',true);
                    return;
                  }
                  if(!window.confirm('Replace this homework answer with the practice draft? This saves a private draft only.'))return;
                  const prior=pythonProgress.read?.(task);
                  if(!editable()||prior?.source!==source){
                    notify('Practice changed. Reopen this question to compare the latest drafts.',true);
                    return;
                  }
                  const old=input.value,cursor=input.selectionStart;
                  compare.hidden=true;separate=false;expected=source;
                  relink=true;
                  try{insert(source,draft.cursor);}finally{relink=false;}
                  const undo=button(right,'hw-link','Undo replacement',()=>{
                    if(!editable()||undo.hidden)return;
                    const value=input.value;
                    if(value!==source&&!window.confirm('Discard edits since the replacement and restore your previous homework answer?'))return;
                    if(!editable()||input.value!==value||value===old)return;
                    if(!separate&&pythonProgress.read?.(task)?.source===value&&
                       pythonProgress.detach?.(task,value,{key:week.id,previous:value===source?prior.anchor:undefined})===false){
                      notify('Could not keep these drafts separate. Your homework is unchanged.',true);
                      return;
                    }
                    separate=true;undo.hidden=true;compare.hidden=false;compare.open=false;
                    insert(old,cursor);
                    if(pythonProgress.read?.(task)?.source!==source){
                      compare.hidden=true;
                      notify('Practice changed. Reopen this question to compare the latest drafts.',true);
                    }
                  });
                });
              }
            }
          }
          const coach=window.CodeCoach.create({input,report:result,task,add,button,homework:true});
          const run=button(controls,'small-btn','Check code',async()=>{
            if(controller){controller.abort();return;}
            const control=controller=new AbortController();
            checks.delete(q.id);
            if(feedbackLink)feedbackLink.hidden=false;
            control.signal.addEventListener('abort',()=>checks.set(q.id,'stopped'),{once:true});
            input.readOnly=true;indent.disabled=true;run.textContent='Stop';
            const show=text=>{result.textContent=text;};
            try{
              const source=input.value;
              const r=await window.PythonPractice.run(source,task.tests.map(t=>t.code),control.signal,show);
              if(controller!==control||!live()||input.value!==source)return;
              if(control.signal.aborted){show('Stopped');return;}
              coach.display(r);
              const status=pythonStatus(r,task);
              checked(status,r);
              if(pythonProgress&&!r.message&&(status==='review'||status==='pass')&&!week.validate(q.id,source)){
                pythonProgress.record?.(task,r.rows.filter(row=>row.ok).length,source);
                showHistory();
              }
              result.scrollIntoView({block:'nearest'});
            }catch(e){
              if(controller!==control||!live())return;
              if(!control.signal.aborted)checks.set(q.id,'unavailable');
              if(!control.signal.aborted&&e.message.startsWith('Time limit'))coach.display({message:e.message});
              else show(control.signal.aborted?'Stopped':e.message);
            }
            finally{
              if(controller===control)controller=null;
              input.readOnly=false;run.textContent='Check code';indent.disabled=false;
            }
          });
          const indent=button(controls,'hw-link','Indent',window.CodeCoach.bindEditor(input,()=>run.click()));
        }else{
          const lineLink=workspace?.editor({q,input,label,right,add,button,onSwitch:()=>{
            result.replaceChildren();
            if(feedbackLink)feedbackLink.hidden=false;
          }});
          window.G12Checks.mount(q,{input,controls,result,add,button,lineLink,onCheck:checked});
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
    function review(copy,changes){
      const {changed,stale}=changes;
      const canSave=versions.length<10;
      recovering=true;
      page();notify('Unsynced · This tab only',true);
      head(week.title+'   /   Week 1');
      title(stale?'Compare your answers':'Recover your draft');
      desc(!canSave?'All ten versions have been submitted. Copy any text you need before discarding these edits.':
        stale?'Your account changed. Choose which edits to keep from this tab. Other answers will stay as they are in your account.':
        'This tab has unsaved work. Restore it to your private draft and continue where you left off.');
      const selected=new Set(stale?[]:changed);
      const label=()=>changed.length===1?'Restore answer':'Restore draft';
      let restore;
      for(const q of changed){
        const row=add(panel,'details','library-copy library-compare');
        row.open=stale&&q===changed[0];
        add(row,'summary','',questionNumber(q)+' · '+q.title);
        const grid=add(row,'div','library-grid');
        for(const [from,text] of [['Account',answers[q.id]],['This tab',copy.edits[q.id]]]){
          const col=add(grid,'div');
          add(col,'strong','',from);
          add(col,'pre','',text||'(Empty answer)');
        }
        if(stale&&canSave){
          const choice=add(row,'label');
          const check=add(choice,'input');
          check.type='checkbox';
          add(choice,'span','','Keep '+questionNumber(q)+' from this tab');
          check.onchange=()=>{
            if(check.checked)selected.add(q);else selected.delete(q);
            restore.disabled=!selected.size;
          };
        }
      }
      const bar=add(panel,'div','library-actions');
      if(canSave){
        restore=action(bar,stale?'Save selected edits':label(),()=>{
          if(!selected.size||!live())return;
          if(stale&&!window.confirm('Save '+[...selected].map(questionNumber).join(', ')+
            ' to your private draft? Unselected edits from this tab will be discarded.'))return;
          edits={};
          for(const {id} of selected)answers[id]=edits[id]=copy.edits[id];
          for(const q of selected){touched.add(q.id);noteAttempt(q,answers[q.id]);}
          lastEdit=Object.hasOwn(edits,copy.last)?copy.last:[...selected][0].id;
          dirty=true;recovering=conflict=false;backup();observeAnswers(selected,copy.writer);
          question(items.findIndex(q=>q.id===lastEdit));
          flush();
        });
        restore.disabled=!selected.size;
      }
      button(bar,'hw-link','Discard tab edits',()=>{
        if(!window.confirm('Discard the unsynced answers in this tab? Your account will stay unchanged.'))return;
        synced();recovering=conflict=false;notify(stamp?'Draft saved to your account':'G12 · Week 1');
        observeAnswers();
        summary();
      });
      if(canSave)desc('Restoring a draft will not submit it to your teacher.');
    }
    async function load(copy=pending.read(code)){
      page();checks.clear();desc('Opening homework…');notify('G12 · Week 1');
      recovering=!!copy;
      try{
        api=window.ClassCloud.g12Work();
        const data=await (pythonProgress?.freshWork?
          pythonProgress.freshWork(()=>api.load(),items.map(q=>q.task),live):api.load());
        if(!live())return;
        versions=data.versions;
        answers={...(data.draft?.answers||latest()?.answers||blank())};
        stamp=data.draft?.stamp||null;
        position=undefined;
        if(stamp&&data.draft.version===versions.length+1)await draftPosition();
        if(!live())return;
        if(copy){
          const changes=pending.compare(copy,versions,stamp,answers);
          if(stamp||latest())confirmPractice(answers,copy.edits,copy.writer);
          if(changes.changed.length)return review(copy,changes);
          synced();recovering=conflict=false;
        }
        observeAnswers();
        if(stamp)notify('Draft saved to your account');
        if(focus?.version){
          const record=versions.find(v=>v.version===focus.version);
          const q=focus.resume?remaining()[0]:items.find(t=>t.id===focus.id);
          if(record&&q&&gaps(record.feedback?.marks).includes(q)){
            if(record!==latest())return question(items.indexOf(q),true,record);
            return guide(q);
          }
        }
        const resumed=!copy&&resumeOverview();
        summary(false,false,resumed);
      }catch(e){
        if(!live())return;
        page();desc('Could not check your latest work. Check your connection or sign in again.');
        if(copy)desc('Your unsynced edits are in this tab. Keep it open.');
        if(e?.message==='Please sign in again.'&&backupOK)failed(e);
        else button(panel,'small-btn','Try again',()=>load(copy));
      }
    }
    load();
  }
  return {mount,tile,mistakes,stop,hasPending,clearPending(code){pending.clear(code);forgetPosition();},
    get active(){return !!guard;},prepareLeave:signingOut=>guard?.(signingOut)??true};
})();
