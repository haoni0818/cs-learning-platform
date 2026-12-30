'use strict';

window.WeeklyStudent=(()=>{
  const W=window.Weekly,P=window.WeeklyProcess,{add,action,field,select,status}=W;
  const cloud=window.ClassCloud;
  // Only the standalone demo has a deadline collector. The live service
  // treats the due date as a late marker until the teacher closes collection.
  const collects=s=>!!(s.due&&cloud?.previewDeadlines&&window.StudyDesk);
  const closed=s=>!s.open||collects(s)&&window.StudyDesk.closed(s.due);
  const state=s=>!s.open?'CLOSED':closed(s)?'PAST DUE':'OPEN';
  const course=()=>cloud.g12?'g12':'g11';
  let guard=null,dispose=null;
  const prepareLeave=()=>!guard||guard();
  function stop(){dispose?.();guard=dispose=null;}

  function entry(app,open){
    if(!cloud?.weekly)return;
    const row=add(app,'section','wk wk-entry');
    add(row,'strong','',course().toUpperCase()+' · Weekly assignments and checks');
    action(row,'Week 2 onwards →',open);
  }

  const dueDate=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'Asia/Shanghai'});
  const unfinished=s=>s&&!closed(s)&&s.status&&(s.status.draft||s.status.version===0);
  const sameCheck=(t,requested)=>t?.state==='sent'&&t.sheet===requested.sheet&&
    t.version===requested.version&&t.stage===requested.stage&&t.question===requested.question;
  function detail(s,status){
    if(!status)return 'Open to check your submission';
    const {draft,version,feedback}=status;
    const received=version?'V'+version+' received':'';
    if(closed(s))return ['Closed',received||'No submission',feedback?'Feedback ready':''].filter(Boolean).join(' · ');
    if(draft)return [received,'V'+draft+' draft · Not submitted'].filter(Boolean).join(' · ');
    if(version)return received+(feedback?' · Feedback ready':' · Awaiting feedback');
    return 'Not submitted';
  }
  function ordered(sheets,today){
    // Unfinished work first. Among similarly urgent weeks, prioritise a
    // current deadline over older assignments still accepting late work.
    const priority=s=>unfinished(s)?0:!s.status?1:s.status.feedback?2:3;
    return sheets.filter(Boolean).sort((a,b)=>priority(a)-priority(b)||
      (unfinished(a)?W.byDeadline(a,b,today):W.byWeek(a,b)));
  }
  const deadline=(s,date)=>s.due?' · '+(s.due<date?'Past due ':'Due ')+
    dueDate.format(new Date(s.due+'T00:00:00+08:00'))+
    (s.due.slice(0,4)===date.slice(0,4)?'':' '+s.due.slice(0,4)):'';
  // This footer belongs to the homework card, not the daily goal count.
  function today(host,open,onCandidate){
    if(!cloud?.weekly)return;
    const grade=course(),owner=cloud.code,api=cloud.weekly(grade);
    if(!api.agenda)return;
    const row=add(host,'div','wk-next');
    row.hidden=true;
    let request=0;
    const visible=new Set();
    const active=()=>row.isConnected&&cloud.code===owner&&course()===grade;
    const allWeeks=()=>{if(active())open();};
    // Keep unchanged buttons live across refreshes, but never open a
    // different version, replaced check or previous account's work.
    function launch(key,...args){
      visible.add(key);
      return ()=>{if(active()&&visible.has(key))return open(...args);};
    }
    async function update(fresh=false){
      const token=++request;
      let data;
      try{data=await api.agenda(fresh);}
      catch{/* The Week 1 controls remain usable during a connection issue. */}
      if(!active()||token!==request)return;
      visible.clear();
      row.replaceChildren();row.hidden=data?.count===0;
      if(row.hidden){onCandidate?.(null);return;}
      const date=W.day(new Date().toISOString());
      const sheets=ordered(data?.sheets||[],date),s=sheets[0];
      const pending=(data?.pending||[]).filter(t=>t&&(!t.state||t.state==='sent'));
      const check=pending[0];
      if(!s&&!check){
        onCandidate?.(null);
        action(row,'Check weekly assignments →',allWeeks);
        return;
      }
      // One lead assignment, one distinct next assignment and the oldest
      // waiting check. The shared planner orders these behind Daily.
      const tasks=[];
      for(const sheet of sheets){
        if(!unfinished(sheet)||tasks.length===2)break;
        const key=W.key(sheet),status=sheet.status;
        if(tasks.some(task=>task.id==='weekly-'+key))continue;
        tasks.push({kind:'homework',id:'weekly-'+key,title:W.titleOf(sheet),
          cta:status.draft?'Continue homework':'Start homework',reason:detail(sheet,status)+deadline(sheet,date),
          open:launch(key+'-v'+status.version+'-draft'+(status.draft||0),key)});
      }
      if(check){
        const id='weekly-check-'+check.sheet+'-v'+check.version+'-'+check.stage+'-q'+(check.question+1);
        tasks.push({kind:'followup',id,title:'Independent check · '+check.title,cta:'Open check',
          reason:W.taskTitle(check)+' · Work without notes or AI.',
          verify:'This check does not change your homework mark.',open:launch(id,null,check)});
      }
      const candidate=tasks[0]||null;
      if(tasks.length>1)candidate.upNext=tasks.slice(1);
      const inPlanner=onCandidate?.(candidate)===true;
      if(candidate&&inPlanner){
        add(row,'strong','wk-next-copy','Weekly assignments and checks');
      }else{
        // Without the planner retain the direct shortcut. A read-only
        // receipt or an unknown status also keeps its link here.
        const lead=action(row,'',candidate?.open||launch('receipt-'+W.key(s),W.key(s)));
        lead.className='wk-next-lead';
        const body=add(lead,'span','wk-next-copy');
        const checking=candidate?.kind==='followup';
        add(body,'strong','',checking?check.title:W.titleOf(s));
        const label=checking?'Open check · '+W.taskTitle(check)+(pending.length>1?' · '+(pending.length-1)+' more':''):
          unfinished(s)?(s.status.draft?'Continue V'+s.status.draft+' draft · Not submitted':'Start assignment')+deadline(s,date):
            detail(s,s.status)+(s.status?'':deadline(s,date));
        add(body,'span','',label);
        add(lead,'span','wk-next-arrow','›').setAttribute('aria-hidden','true');
      }
      action(row,'All weeks',allWeeks).className='wk-next-all';
      const missing=candidate&&sheets.some(sheet=>!sheet.status);
      if(missing||data.pending===null)add(row,'span','wk-next-warn',missing?
        (data.pending===null?'Some receipts and checks unavailable.':'Some receipts unavailable.')+' Open All weeks to check.':
        'Checks unavailable. Open All weeks to retry.');
    }
    update();
    return update;
  }

  function mount(app,back,initialKey,initialCheck,locate,{pythonProgress,openPython,dailyEvidence}={}){
    stop();
    const api=cloud.weekly(course()),owner=cloud.code;
    const panel=add(app,'section','wk wk-student');
    const drafts=cloud.checkDrafts?.();
    // A reload can return to the current check. Only a random reference goes
    // into history. Explicit week links and All weeks always take priority.
    let resumeId=drafts&&!initialKey&&!initialCheck&&window.location?.hash==='#weekly'?
      window.history?.state?.weeklyCheck:null;
    function markCheck(id){
      if(!drafts||window.location?.hash!=='#weekly')return;
      try{
        const h=window.history;
        if((h.state?.weeklyCheck||null)===(id||null))return;
        const state={...h.state};
        if(id)state.weeklyCheck=id;
        else delete state.weeklyCheck;
        h.replaceState(state,'');
      }catch{ /* Reopening from All weeks still restores the text. */ }
    }
    let page=0,busy=false,dirty=false,editor,lesson;
    const active=token=>panel.isConnected&&token===page;
    // Private practice belongs to this visit to Weekly assignments. A new
    // submission, prompt or teacher check must never inherit an old attempt.
    const practice=new Map();
    function practiceFor(s,i,receipt,key){
      const slot=JSON.stringify([s.course,W.key(s),i,receipt.stage||'assignment']);
      const signature=JSON.stringify([receipt.version,receipt.received,s.questions[i],s.maxima[i],receipt.prompt,key]);
      if(practice.get(slot)?.signature!==signature)practice.set(slot,{signature});
      return practice.get(slot);
    }
    guard=()=>!busy&&(!dirty||window.confirm('Leave without saving these changes? Saved drafts and submissions will stay in your account.'));
    function warn(event){if(dirty||busy){event.preventDefault();event.returnValue='';}}
    window.addEventListener('beforeunload',warn);
    dispose=()=>{page++;practice.clear();lesson?.remove();editor?.stop();window.removeEventListener('beforeunload',warn);};
    const leave=()=>{if(prepareLeave()){stop();back();}};
    function show(){
      if(lesson){lesson.remove();lesson=null;panel.hidden=false;}
      page++;editor?.stop();editor=null;panel.replaceChildren();busy=dirty=false;
      return page;
    }
    async function list(){
      const token=show();
      const bar=add(panel,'div','wk-bar');
      action(bar,'‹ Today',leave);
      add(bar,'span','wk-kicker',course().toUpperCase()+' · HOMEWORK');
      window.StudyDesk?.notes(bar,cloud.code,'Weekly assignments');
      add(panel,'h1','','Weekly assignments');
      const note=status(panel);
      note('Checking your class…');
      try{
        const key=initialKey,check=initialCheck;
        if(key&&key!=='wrong-class'&&api.sheet){
          const selected=await api.sheet(key);
          if(!active(token))return;
          if(selected){initialKey=null;return load(selected);}
        }
        if(check&&api.assigned){
          const [s,t]=await Promise.all([api.sheet(check.sheet),api.assigned(check)]);
          if(!active(token))return;
          if(s&&W.key(s)===check.sheet&&sameCheck(t,check)&&t.question<s.questions.length){
            initialCheck=null;return openCheck(s,t);
          }
        }
        const all=await api.sheets();
        if(!active(token))return;
        initialKey=initialCheck=null;
        const selected=key&&all.find(s=>W.key(s)===key);
        if(selected)return load(selected);
        if(!key)locate?.(null);
        note(key?'This assignment is unavailable for your class. Check the link and student account.':
          all.length?'Select a week to see your private draft, receipts and feedback.':'No new weeks yet. You can find Week 1 on Today.',!!key);
        if(all.length)checks(token,add(panel,'div'),all,check);
        const cards=[];
        for(const s of all){
          const card=add(panel,'article','wk-box');
          add(card,'span','wk-kicker',s.year+' · '+state(s));
          add(card,'h2','',W.titleOf(s));
          add(card,'p','wk-sub',info(s));
          if(api.summary&&!cloud.demo){
            const state=add(card,'p','wk-receipt','Checking receipt…');
            cards.push({s,state});
          }
          action(card,closed(s)?'View previous work':'Open assignment →',()=>load(s),!closed(s));
        }
        // Keep the list immediately navigable, even if one receipt fails.
        // Read only a small batch until the learner asks for older results.
        async function more(){
          const batch=cards.splice(0,5);
          await Promise.all(batch.map(async({s,state})=>{
            let status;
            try{status=await api.summary(s);}catch{}
            if(!active(token))return;
            state.textContent=detail(s,status);
            if(status?.draft||status?.feedback)state.className+=' wk-ready';
          }));
        }
        if(cards.length){
          for(const c of cards.slice(5))c.state.textContent='';
          more();
          if(cards.length){
            const next=action(panel,'Check older receipts',async()=>{
              next.disabled=true;
              await more();
              if(!active(token))return;
              next.disabled=false;next.hidden=!cards.length;
            });
          }
        }
      }catch{
        if(active(token))note('Could not load weekly assignments. Week 1 is still available on Today.',true);
      }
      if(active(token))action(panel,'Refresh weeks',list);
    }
    // Keep check retrieval independent. An unavailable inbox must not
    // block the homework list, drafts or existing receipts.
    async function checks(token,slot,sheets,requested){
      const note=status(slot);note('Checking for new questions…');
      try{
        const rows=await api.inbox();
        if(!active(token))return;
        const index=new Map(sheets.map(s=>[W.key(s),s]));
        if(rows.some(t=>!index.has(t.sheet)))throw Error('Refresh weeks');
        const pending=rows.filter(t=>t.state==='sent'),sent=rows.filter(t=>t.state==='answered');
        slot.replaceChildren();
        let saved=new Map();
        if(drafts)try{saved=drafts.reconcile(rows);}catch{ /* Tab storage is optional. */ }
        if(resumeId&&!requested){
          const next=rows.find(t=>saved.get(t)?.id===resumeId);
          resumeId=null;
          if(next&&next.question<index.get(next.sheet).questions.length)return openCheck(index.get(next.sheet),next,saved.get(next));
          markCheck(null);
        }
        if(requested){
          const match=pending.find(t=>sameCheck(t,requested)&&
            t.question<index.get(t.sheet).questions.length);
          if(match)return openCheck(index.get(match.sheet),match);
          add(slot,'p','wk-sub','That check is no longer waiting for an answer.');
        }
        if(pending.length){
          const box=add(slot,'section','wk-notice wk-inbox');
          add(box,'strong','wk-kicker','INDEPENDENT CHECKS · '+pending.length+' TO DO');
          for(const t of pending){
            const s=index.get(t.sheet),bar=add(box,'div','wk-bar');
            add(bar,'span','',W.titleOf(s)+' · '+W.taskTitle(t));
            action(bar,saved.has(t)?'Resume check →':'Open check →',()=>openCheck(s,t),true);
          }
        }
        if(sent.length){
          const archive=add(slot,'details','wk-box');
          const available=sent.filter(t=>t.solution).length;
          add(archive,'summary','','My check receipts · '+sent.length+(available?' · Worked answers · '+available:''));
          archive.open=!!available&&!pending.length;
          for(const t of sent){
            const s=index.get(t.sheet),bar=add(archive,'div','wk-bar');
            add(bar,'span','',W.titleOf(s)+' · '+W.taskTitle(t));
            action(bar,t.solution?'View worked answer':'View receipt',()=>openCheck(s,t,saved.get(t)));
          }
        }
      }catch{
        if(active(token))note('Checks are unavailable. Refresh weeks to try again. Your homework is below.',true);
      }
    }
    function openCheck(s,t,previous){
      const token=show();
      const nav=add(panel,'div','wk-bar');
      action(nav,'‹ All weeks',()=>{if(prepareLeave()){markCheck(null);list();}});
      add(nav,'span','wk-kicker',W.taskTitle(t));
      add(panel,'h1','','Independent check');
      add(panel,'p','wk-sub',s.year+' · '+W.titleOf(s));
      const box=add(panel,'article','wk-box');
      add(box,'strong','wk-kicker','QUESTION');
      add(box,'p','wk-text wk-prompt',t.prompt);
      if(window.WeeklyPython.match(s.course,s.questions[t.question])){
        const context=add(box,'details','wk-guide');
        add(context,'summary','','Original programming task');
        add(context,'p','wk-text',s.questions[t.question]);
      }
      panel.scrollIntoView({block:'start'});
      if(t.reply){
        markCheck(null);
        add(box,'p','wk-notice','Check sent to your teacher · '+W.date(t.received)+' Shanghai');
        add(box,'h3','',t.reply.stuck?'I am stuck':'Your answer');
        if(t.reply.answer)add(box,'pre','wk-answer',t.reply.answer);
        add(box,'strong','','Your working');
        add(box,'pre','wk-answer',t.reply.working);
        add(box,'p','wk-sub','You reported · '+W.uses[t.reply.help]);
        if(previous&&(previous.answer.trim()!==t.reply.answer||previous.working.trim()!==t.reply.working||
          previous.stuck!==t.reply.stuck)){
          const other=add(box,'details','wk-guide');
          add(other,'summary','','Different draft in this tab · Not submitted');
          add(other,'p','wk-sub','The receipt above is final. Copy this draft before leaving.');
          if(previous.answer)add(other,'pre','wk-answer',previous.answer);
          if(previous.working)add(other,'pre','wk-answer',previous.working);
          if(previous.stuck)add(other,'p','wk-sub','I am stuck');
        }
        if(t.solution){
          const model=add(panel,'section','wk-notice');
          add(model,'strong','','Worked answer from your teacher');
          add(model,'p','wk-text',t.solution);
          add(model,'p','wk-sub','Compare each step. Which step would you change?');
          if(t.practice){
            add(model,'p','wk-kicker','NEXT · '+W.focuses[course()][t.practice]);
            const session=practiceFor(s,t.question,t,t.practice);
            action(model,session.step?'Resume practice':'Start guided practice',()=>{
              if(!active(token)||cloud.code!==owner||course()!==s.course)return;
              const view=show();
              window.WeeklyPractice.mount(panel,course(),t.practice,()=>openCheck(s,t,previous),
                '‹ Worked answer',null,session,()=>active(view)&&cloud.code===owner&&course()===s.course);
            },true);
          }
        }else add(panel,'p','wk-sub','Your teacher will check your method. Your homework mark stays the same.');
        action(panel,'Back to weekly assignments',list);return;
      }
      add(box,'p','wk-sub','Work on your own, without notes or AI. This check does not change your homework mark.');
      const flag=add(box,'label','wk-stuck');
      const stuck=add(flag,'input');stuck.type='checkbox';stuck.checked=false;
      add(flag,'span','','I am stuck');
      const answer=field(box,'Your answer','textarea','',600);
      answer.rows=2;answer.spellcheck=false;
      const working=field(box,'Show one step','textarea','',1200);
      working.rows=3;working.spellcheck=false;
      const tip=add(box,'p','wk-sub');
      const help=select(box,'AI use for this check',{'':'Select one',...W.uses},'');
      const note=status(box);
      const send=action(box,'Submit check',submit,true);
      const reminder=add(box,'p','wk-sub');
      const local='Text stays in this tab until you submit or sign out. You can submit once.';
      const unsaved='Keep this tab open. Leaving discards unsaved text. You can submit once.';
      let restored,storageOK=!!drafts;
      try{restored=drafts?.get(t);}catch{storageOK=false;}
      if(restored){
        answer.value=restored.answer;working.value=restored.working;stuck.checked=restored.stuck;
      }
      markCheck(restored?.id);
      function changed(save=true){
        if(!active(token)||busy)return;
        dirty=!!(answer.value||working.value||help.value||stuck.checked);
        if(save&&drafts)try{
          markCheck(drafts.save(t,{answer:answer.value,working:working.value,stuck:stuck.checked}));
          storageOK=true;
        }catch{storageOK=false;}
        reminder.textContent=storageOK?local:unsaved;
        if(storageOK)dirty=false;
        tip.textContent=stuck.checked?'You can leave the answer blank. Write the last step you tried or what you do not understand. English or Chinese is fine.':
          'Give one calculation, trace a value or explain why. English or Chinese is fine.';
        note('');
      }
      stuck.onchange=help.onchange=answer.oninput=working.oninput=changed;
      changed(false);
      if(restored)note('Draft restored · Not submitted. Select AI use again before submitting.');
      async function submit(){
        if(!active(token)||busy)return;
        const reply={answer:answer.value.trim(),working:working.value.trim(),help:help.value,stuck:stuck.checked};
        if(!reply.answer&&!reply.stuck){
          answer.focus();note('Write your answer or choose “I am stuck”.',true);return;
        }
        if(!reply.working){working.focus();note('Show one step or tell your teacher where you got stuck.',true);return;}
        if(!reply.help){help.focus();note('Choose the AI use option for this check.',true);return;}
        if(!W.validReply(reply))return note('Check your answer and working.',true);
        if(!window.confirm('Send this check to your teacher? You cannot edit it after submission.'))return;
        const lock=value=>{busy=value;for(const el of [answer,working,help,stuck,send])el.disabled=value;};
        lock(true);note('Sending…');
        try{
          const saved=await api.answerTask(t,reply);
          try{drafts?.save(t,{answer:'',working:'',stuck:false});}catch{ /* The receipt is authoritative. */ }
          if(active(token)){markCheck(null);openCheck(s,saved);}
        }catch(e){
          if(!active(token))return;
          lock(false);
          note(e.code==='conflict'||e.status===403?
            'This check may have closed or been answered elsewhere. Copy your text before reopening the week.':
            'Could not confirm submission. Keep your text here and try again.',true);
        }
      }
    }
    function info(s){
      return s.questions.length+(s.questions.length===1?' question':' questions')+' · '+W.total(s)+
        ' marks'+(s.due?' · Due '+s.due+' at 23:59 Shanghai':' · No due date set');
    }
    function header(s){
      const token=show();
      const bar=add(panel,'div','wk-bar');
      action(bar,'‹ All weeks',()=>{if(prepareLeave())list();});
      add(bar,'span','wk-kicker',course().toUpperCase()+' · '+s.year+' · '+state(s));
      window.StudyDesk?.notes(bar,cloud.code,W.titleOf(s),false,'Notes and answer tools');
      add(panel,'h1','',W.titleOf(s));
      add(panel,'p','wk-sub',info(s));
      return token;
    }
    async function load(s){
      locate?.(W.key(s));
      const token=header(s),note=status(panel);
      note('Checking drafts and receipts…');
      try{
        const ids=s.questions.map(text=>window.WeeklyPython?.match(course(),text)?.id).filter(Boolean);
        const data=await (ids.length&&pythonProgress?.freshWork?
          pythonProgress.freshWork(()=>api.work(s),ids,()=>active(token)):api.work(s));
        if(active(token))draw(s,data);
      }catch{
        if(!active(token))return;
        note('Could not verify your saved work. Reopen the week to check.',true);
        action(panel,'Retry',()=>load(s));
      }
    }
    // Match only released marks to independent examples. Keep the receipt in
    // place, including expanded versions and any original question images.
    async function offerPractice(row,note,s,i,token,version){
      const after=version.feedback.returnedDay;
      const targets=window.WeeklyTargets;
      const current=()=>active(token)&&row.isConnected&&cloud.code===owner&&course()===s.course;
      if(!current()||!targets?.guided||!window.WeeklyPractice?.mount)return;
      let key;
      try{key=await targets.guided(s.course,s.questions[i],s.maxima[i]);}catch{return;}
      if(!current())return;
      // A related trace is not evidence of solving the assigned Python task.
      // Match Daily against the original prompt, even when a lesson is shared.
      if(dailyEvidence&&Number.isInteger(after)){
        try{
          const target=key&&!window.WeeklyPython?.match(s.course,s.questions[i])
            ?key:await targets.identify(s.course,s.questions[i]);
          if(!current())return;
          if(target&&targets.expectedMarks(s.course,target)===s.maxima[i]){
            const report=dailyEvidence(s.course,target,after);
            const text={
              independent:'Correct without a hint',retained:'Two different examples solved without hints on separate days',
              miss:'Missed on the first try',helped:'Correct with a hint',unknown:'Correct · Hint use unknown'
            }[report?.status];
            if(text&&report.day>after){
              const date=new Date(report.day*86400000).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short'});
              const good=report.status==='independent'||report.status==='retained';
              note.className='wk-daily-result'+(good?' wk-independent':'');
              add(note,'span','','Daily follow-up · '+date);
              add(note,'strong','',report.title?report.title+' · '+text:text);
              note.hidden=false;
            }
          }
        }catch{/* Missing Daily evidence must never block a released lesson. */}
      }
      if(!current())return;
      const code=key?null:window.WeeklyCodePractice?.find(s.course,s.questions[i],s.maxima[i]);
      if(!key&&!code)return;
      row.className='wk-bar';
      const number='Q'+(i+1);
      const session=practiceFor(s,i,version,key||code.title);
      function label(){
        button.textContent=session.step?'Resume practice':'Practise this skill';
        button.setAttribute('aria-label',button.textContent+' for '+number+' · '+(code?.title||W.focuses[s.course][key]));
      }
      const button=action(row,'Practise this skill',()=>{
        if(!current()||lesson)return;
        panel.hidden=true;
        const tutor=lesson=add(app,'section','wk wk-student');
        window.WeeklyPractice.mount(tutor,s.course,key,()=>{
          if(!current()||lesson!==tutor)return;
          tutor.remove();lesson=null;panel.hidden=false;
          label();
          button.focus({preventScroll:true});
          button.scrollIntoView({block:'center'});
        },'‹ Back to '+number,code,session,()=>current()&&lesson===tutor);
      });
      label();
    }
    const recoveryFor=(s,n)=>owner?window.StudyDesk?.recovery('cs-resume:'+owner+':'+course()+':'+W.key(s)+':'+n):null;
    function continueCode(box,s,v,i,token){
      if(!owner||s.course!=='g12'||!openPython||!pythonProgress?.receipt)return;
      const prompt=s.questions[i],source=v.answers[i];
      const task=window.WeeklyEditor?.originalTask(window.WeeklyPython.match(s.course,prompt));
      const key='weekly-'+W.key(s)+'-'+(i+1);
      if(!task||!W.answers({questions:[prompt]},[source])||window.WeeklyPython.unfinished(task,source)||
         !pythonProgress.receipt(task,source,{key}))return;
      const row=add(box,'div','wk-bar');
      const button=action(row,'Continue in Paper 4',()=>{
        if(!active(token)||cloud.code!==owner||course()!==s.course||busy||dirty)return;
        // Recheck this tab and the shared workspace at click time. This view
        // may have stayed open while the learner was editing elsewhere.
        let draft;
        try{draft=recoveryFor(s,v.version+1)?.read();}catch{draft=true;}
        if(draft||!pythonProgress.receipt(task,source,{key,open:true})){
          button.disabled=true;
          add(row,'p','wk-sub','Could not open this copy safely. Your submission and existing drafts are unchanged.').setAttribute('role','status');
          return;
        }
        openPython(task.id);
      });
      button.setAttribute('aria-label','Continue in Paper 4 · Q'+(i+1)+' · '+task.title);
    }
    function history(s,versions,editing,allowPractice=false){
      for(const v of versions.slice().reverse()){
        const box=add(panel,'details','wk-box');
        const f=v.feedback;
        add(box,'summary','',W.receipt(s,v)+(f?' · '+W.score(s,f):' · Awaiting feedback'));
        box.open=v===versions.at(-1)&&!editing;
        if(f?.comment)add(box,'p','wk-notice wk-text',f.comment);
        const returned=allowPractice&&v===versions.at(-1)&&W.feedback(s,f);
        s.questions.forEach((q,i)=>{
          const missed=returned&&f.marks[i]<s.maxima[i];
          const row=missed?add(box,'div'):box;
          add(row,'h3','','Q'+(i+1)+(f?' · '+f.marks[i]+' / '+s.maxima[i]:''));
          if(missed){
            const note=add(box,'p','wk-sub');
            note.hidden=true;
            offerPractice(row,note,s,i,page,v);
          }
          add(box,'p','wk-text',q);
          window.G11Revision?.original(box,s,i);
          add(box,'pre','wk-answer',v.answers[i]);
          if(allowPractice&&v===versions.at(-1))continueCode(box,s,v,i,page);
          add(box,'p','wk-sub','You reported · '+(W.uses[v.help[i]]||'Not declared'));
          if(v.process)add(box,'p','wk-sub','Shared summary · '+P.describe(P.decode(v.process[i]),window.WeeklyPython.match(s.course,q)));
        });
      }
    }
    function draw(s,data,revise=false){
      const {versions,draft}=data,latest=versions.at(-1),n=versions.length+1;
      const token=header(s),canEdit=!closed(s)&&n<=10;
      const cache=recoveryFor(s,n);
      let local=null;
      try{if(cache)local=cache.read();}catch{}
      if(!local||!W.answers(s,local.answers,true))local=null;
      const timed=collects(s);
      const editing=canEdit&&(!latest||draft||revise||local);
      if(s.open&&closed(s)){
        add(panel,'p','wk-notice','Read only. Refresh to check your receipt if automatic submission is still in progress.');
        if(draft)action(panel,'Refresh receipt',()=>load(s));
      }
      if(!s.open)add(panel,'p','wk-notice','Collection is closed. Your previous work is still available.');
      if(!editing){
        if(local&&JSON.stringify(local.answers)!==JSON.stringify(draft?.answers)){
          const box=add(panel,'section','wk-box');add(box,'h2','','Local draft · Not submitted');
          local.answers.forEach((a,i)=>add(box,'pre','wk-answer','Q'+(i+1)+'  '+a));
        }
        if(latest){
          add(panel,'p','wk-notice','Submitted to your teacher · '+W.receipt(s,latest));
          if(canEdit)action(panel,'Revise for V'+n,()=>draw(s,data,true));
          else if(n>10)add(panel,'p','wk-sub','All 10 versions have been submitted.');
        }
        if(draft||!latest){
          const box=add(panel,'section','wk-box');
          add(box,'h2','',draft?'Private draft · Not submitted':'No submission');
          s.questions.forEach((q,i)=>{
            add(box,'p','wk-text','Q'+(i+1)+'   '+q);
            window.G11Revision?.original(box,s,i);
            if(draft)add(box,'pre','wk-answer',draft.answers[i]||'No answer');
          });
        }
        history(s,versions,false,s.week>=2&&!draft&&!local&&!revise);
        action(panel,'Refresh weeks',list);return;
      }
      const intro=add(panel,'div','wk-notice');
      add(intro,'strong','','V'+n+' · '+W.policies[s.policy]);
      add(intro,'p','',timed?'Your latest synced, non-empty draft will be submitted at the deadline, even if incomplete. AI use choices are saved with your answers. Blank choices are marked as undeclared.':'Answers save privately as you type. Select Submit to send your answers and AI use choices to your teacher.');
      add(intro,'p','','An optional summary of this visit stays here unless you share it below. You can preview it before submitting. It does not change your mark.');
      if(latest)add(intro,'p','','V'+latest.version+(timed?' was submitted. You can resubmit your edits or wait for automatic submission at the deadline.':' is still submitted. Your edits stay private until you submit again.'));
      const source=draft?.answers||latest?.answers||s.questions.map(()=>'');
      let saved=[...source],stamp=draft?.stamp||null;
      let timer,inFlight,blocked=false,pending,cacheValue;
      let savedHelp=draft?.declarations||source.map(()=>'');
      const liveStatus=add(intro,'p','wk-sub');
      liveStatus.setAttribute('role','status');
      const recovery=local&&(JSON.stringify(local.answers)!==JSON.stringify(source)||timed&&local.declarations&&JSON.stringify(local.declarations)!==JSON.stringify(savedHelp));
      const restore=recovery&&confirm('Restore unsynced answers from this device? Cancel to keep your account copy and see the local answers below.');
      if(recovery&&!restore){
        const box=add(intro,'details');add(box,'summary','','Unsynced answers on this device');
        local.answers.forEach((a,i)=>add(box,'pre','wk-answer','Q'+(i+1)+'  '+a));
      }
      function backup(){
        if(!cache)return;
        try{
          const next=JSON.stringify({answers:copy(),...(timed?{declarations:declaration()}:{})});
          cache.save(next);cacheValue=next;
        }catch{liveStatus.textContent='Local backup unavailable. Keep this tab open.';}
      }
      function cleaned(){
        if(!cache)return;
        try{if(cacheValue)cache.clear(cacheValue);}catch{}
      }
      const inputs=[],choices=[],onEdit=[],controls=[],stats=P.collector(s.questions.length);
      let sharing=false,preview;
      function refreshPreview(){
        if(!preview?.open)return;
        const codes=stats.snapshot();
        lines.replaceChildren();
        codes.forEach((code,i)=>add(lines,'p','wk-sub','Q'+(i+1)+' · '+P.describe(P.decode(code),tasks[i])));
      }
      const tasks=s.questions.map(q=>window.WeeklyPython.match(s.course,q));
      const runnable=i=>s.course==='g12'&&(tasks[i]||s.questions[i].startsWith('Python · '));
      if(s.questions.some((_,i)=>runnable(i))){
        editor=window.WeeklyEditor.create(()=>active(token)&&!closed(s),pythonProgress);
        add(intro,'p','','Python runs here. Output and prediction text stay private. You may share test results and the trace outcome in the summary.');
      }
      s.questions.forEach((q,i)=>{
        const card=add(panel,'section','wk-box');
        add(card,'h2','','Q'+(i+1)+' · '+s.maxima[i]+(s.maxima[i]===1?' mark':' marks'));
        add(card,'p','wk-text',q);
        window.G11Revision?.original(card,s,i);
        const task=tasks[i],coding=runnable(i);
        if(task){
          if(task.note)add(card,'p','wk-sub',task.note);
          const demo=add(card,'details','wk-code-info');
          add(demo,'summary','','Starter and example');
          add(demo,'pre','wk-answer',task.starter);
          add(demo,'pre','wk-answer',task.example);
        }else if(coding)add(card,'p','wk-sub','Custom Python question. Run your code and check the printed output yourself.');
        const answer=field(card,coding?'Your Python code':'Your answer','textarea',restore?local.answers[i]:source[i],4000);
        answer.spellcheck=false;answer.rows=5;
        if(!coding)window.StudyDesk?.weekly(card,answer,q);
        card.addEventListener?.('focusin',e=>{
          if(!busy&&e.target.matches('.sd-inline,.sd-port'))stats.touch(i);
        });
        inputs.push(answer);
        const signal=(type,value)=>{
          if(!active(token)||busy)return;
          stats.event(i,type,value);refreshPreview();
        };
        answer.onfocus=()=>{if(!busy)stats.touch(i);};
        if(coding)onEdit[i]=editor.mount(card,answer,task,signal,{
          index:i,key:'weekly-'+W.key(s)+'-'+(i+1),
          pristine:!latest&&!revise&&!draft&&!local&&!answer.value,
          firstDraft:!latest&&!revise&&!!draft&&!local&&!!answer.value.trim()
        });
        const review=add(card,'details','wk-code-info');
        add(review,'summary','','Review my answer · optional');
        add(review,'p','wk-sub',coding?
          'Trace one normal case and one boundary. Explain what changes and what stays the same.':
          'Read the command word again. Did you answer every part? Check one step and any units.');
        review.ontoggle=()=>{if(review.open&&answer.value.trim())signal('review');};
        function reflection(title,key,options){
          add(review,'strong','',title);
          const row=add(review,'div','wk-buttons wk-reflect');
          const buttons=options.slice(1).map((label,j)=>{
            const b=action(row,label,()=>{
              if(busy||!active(token))return;
              signal(key,j+1);
              const choice=P.decode(stats.snapshot()[i])[key];
              buttons.forEach((btn,k)=>btn.setAttribute('aria-pressed',String(choice===k+1)));
            });
            b.setAttribute('aria-pressed','false');controls.push(b);return b;
          });
        }
        reflection('What was hardest?','hard',P.difficulty);
        reflection('Can you explain one step?','ready',P.flow);
        add(review,'p','wk-sub','To show your teacher these choices, share the summary below when you submit.');
        const help=select(card,'AI use for this answer',{'':'Select one',...W.uses},'');
        if(timed)help.value=(restore?local.declarations?.[i]:savedHelp[i])||'';
        choices.push(help);
      });
      const consent=add(panel,'section','wk-plan');
      preview=add(consent,'details');
      add(preview,'summary','','Preview learning summary');
      add(preview,'p','wk-sub','This visit only. Time counts short gaps between actions on one question, in 15-second blocks. Gaps over a minute are left out. Counts stop at 99. No typing history, clipboard or other tabs.');
      const lines=add(preview,'div');
      preview.ontoggle=refreshPreview;
      const share=action(consent,'Share summary with teacher',()=>{
        if(busy||!active(token))return;
        sharing=!sharing;
        share.setAttribute('aria-pressed',String(sharing));
        share.textContent=sharing?'Remove summary from submission':'Share summary with teacher';
        sharingNote.textContent=sharing?'After submission, your summary will stay with V'+n+'.':'Optional · Your summary stays on this page.';
        if(sharing){preview.open=true;refreshPreview();}
      });
      share.setAttribute('aria-pressed','false');controls.push(share);
      const sharingNote=add(consent,'p','wk-sub','Optional · Your summary stays on this page.');
      sharingNote.setAttribute('role','status');
      const bar=add(panel,'div','wk-buttons');
      const save=action(bar,'Save private draft',()=>send(false));
      const submit=action(bar,'Submit V'+n,()=>send(true),true);
      const message=status(panel),compare=add(panel,'div');
      const copy=()=>inputs.map(node=>node.value);
      const declaration=()=>choices.map(node=>node.value);
      const changed=()=>copy().some((x,i)=>x!==saved[i])||timed&&declaration().some((x,i)=>x!==savedHelp[i]);
      const current=()=>active(token)&&cloud.code===owner&&course()===s.course;
      const unsaved=()=>!!pending||blocked||changed();
      const same=(a,b)=>Array.isArray(a)&&a.length===b?.length&&a.every((v,i)=>v===b[i]);
      const matches=(d,answers,help)=>d?.version===n&&d.stamp&&same(d.answers,answers)&&(!timed||same(d.declarations,help));
      async function saveDraft(answers,help,automatic=false){
        let stored;
        // A failed response can hide a committed write. Check this version
        // before trusting Undo or retrying with a stale draft stamp.
        if(pending){
          const remote=await api.work(s);
          if(!current()||closed(s))return;
          const d=remote.draft;
          if(remote.versions.length!==n-1||d&&d.version!==n)throw {code:'conflict',remote};
          if(!same(answers,copy())||timed&&!same(help,declaration()))return;
          // Undo to the submitted copy should not start a new revision.
          if(automatic&&!d&&!stamp&&!changed()){pending=null;return;}
          if(matches(d,answers,help))stored=d;
          else if((d?.stamp??null)!==stamp){
            // Advance the precondition only for our exact outstanding write.
            if(!matches(d,pending.answers,pending.help))throw {code:'conflict',remote};
            stamp=d.stamp;
          }
        }
        if(!stored){
          pending={answers,help};
          stored=await api.save(s,n,answers,stamp,timed?help:undefined);
          if(!current())return;
          if(!matches(stored,answers,help))throw {code:'conflict'};
        }
        stamp=stored.stamp;saved=[...answers];savedHelp=help;pending=null;
        editor?.confirm?.(saved);
      }
      function setBusy(b){
        busy=b;b=b||closed(s);editor?.lock(b);
        for(const el of [...inputs,...choices,...controls,save,submit,...panel.querySelectorAll?.('.sd-inline,.sd-board button')||[]])el.disabled=b;
      }
      function update(){
        const waiting=unsaved();
        dirty=waiting||!timed&&declaration().some(Boolean);
        message(waiting?'Unsaved answer changes.':stamp?(timed?'Synced · Will submit at the deadline':'Answers saved privately. AI use choices are sent only on submission.'):
          'Choose how you used AI for each answer before submitting.');
      }
      function lock(){
        if(!active(token))return;
        if(timer)clearTimeout(timer);setBusy(false);
        liveStatus.textContent='Closed · Checking for a submission receipt…';
        if(!compare.querySelector('.wk-reload'))action(compare,'Refresh receipt',()=>load(s)).classList.add('wk-reload');
        if(!dirty)setTimeout(async()=>{
          try{
            const latestData=await api.work(s);
            if(active(token))draw(s,latestData);
          }catch{if(active(token))message('Refresh to check your submission receipt.');}
        },4500);
        message('The deadline has passed. Answers are now read only.');
        for(const b of panel.querySelectorAll('.sd-board button'))b.disabled=true;
      }
      function schedule(){
        if(!window.StudyDesk)return;
        if(timer)clearTimeout(timer);backup();
        if(!unsaved()&&!inFlight){
          // A keystroke and Undo before autosave leave the verified private
          // draft intact. There will be no request to clear our pending link.
          if(stamp&&!latest&&!revise&&!local)editor?.confirm?.(saved,true);
          cleaned();liveStatus.textContent='No unsaved changes';return;
        }
        if(pending?.receipt&&!changed()){
          liveStatus.textContent='Submission unconfirmed. Reopen to check your receipt.';return;
        }
        if(!blocked){
          liveStatus.textContent='Saving…';
          timer=setTimeout(auto,timed?Math.max(0,Math.min(450,window.StudyDesk.cutoff(s.due)-Date.now()-2500)):750);
        }
      }
      async function auto(){
        if(busy||blocked||inFlight||!current()||!changed()&&!pending?.answers)return;
        if(closed(s))return lock();
        const snapshot=copy(),declared=declaration();
        if(!timed&&!snapshot.some(x=>x.trim())){
          liveStatus.textContent='Empty answers stay on this device. Check your account copy before leaving.';
          return;
        }
        inFlight=saveDraft(snapshot,declared,true);
        try{
          await inFlight;
          if(!current()||closed(s))return;
          if(!unsaved())cleaned();
          if(!busy){
            update();
            if(unsaved())schedule();
            else liveStatus.textContent=stamp?'Saved automatically · Not submitted':'No unsaved changes';
          }
        }catch(e){
          if(!current())return;
          dirty=true;blocked=e.code==='conflict'||e.status===403;
          liveStatus.textContent='Sync unconfirmed. Keep this page open.';
          message(W.report(e),true);
          if(blocked)await conflict(e.remote);
        }finally{inFlight=null;if(current()&&closed(s))lock();}
      }
      inputs.forEach((el,i)=>{el.oninput=()=>{
        if(closed(s))return lock();
        stats.event(i,'edit');onEdit[i]?.();refreshPreview();update();schedule();
      };});
      if(restore)schedule();
      if(window.StudyDesk){
        const retry=()=>{if(pending?.answers&&!closed(s))return auto();};
        const flush=()=>document.hidden?auto():retry();
        document.addEventListener('visibilitychange',flush);
        window.addEventListener('online',retry);
        const observer=new MutationObserver(()=>{
          if(!active(token)){
            observer.disconnect();document.removeEventListener('visibilitychange',flush);
            window.removeEventListener('online',retry);
          }
        });
        observer.observe(app,{childList:true,subtree:true});
      }
      if(timed)window.StudyDesk.watch(liveStatus,window.StudyDesk.cutoff(s.due),lock);
      for(const el of choices)el.onchange=()=>{update();if(timed)schedule();};
      // Restore only after every input and its normal draft-saving handler exist.
      editor?.resume?.();
      update();
      async function conflict(remote){
        compare.replaceChildren();
        try{
          remote??=await api.work(s);
          if(!current())return;
          const recent=remote.versions.at(-1);
          const box=add(compare,'section','wk-box');
          add(box,'h3','','Account copy · '+(remote.draft?'Private draft V'+remote.draft.version:
            recent?'Submitted V'+recent.version:'No saved work'));
          const answers=remote.draft?.answers||recent?.answers;
          if(answers)answers.forEach((answer,i)=>{
            add(box,'strong','','Q'+(i+1));add(box,'pre','wk-answer',answer||'No answer');
          });
          add(box,'p','wk-sub','Your edits are still above. Copy anything you need before reopening.');
        }catch{if(active(token))message('Could not load the account copy. Keep your edits and check your connection.',true);}
      }
      async function send(final){
        if(!current()||busy)return;
        if(closed(s))return lock();
        if(blocked)return conflict();
        const answers=copy(),help=declaration();
        const blank=answers.findIndex(x=>!x.trim());
        if(!answers.some(x=>x.trim())||final&&blank>=0){
          const target=inputs[blank];
          (target.hidden?target.closest('.wk-box').querySelector('.sd-inline,.sd-port'):target).focus();
          message('Write an answer for Q'+(blank+1)+'.',true);return;
        }
        const skeleton=final?tasks.findIndex((task,i)=>task&&window.WeeklyPython.unfinished(task,answers[i])):-1;
        if(skeleton>=0){
          inputs[skeleton].focus();message('Complete the Python starter for Q'+(skeleton+1)+' or save a draft.',true);return;
        }
        if(final&&!W.help(s,help)){
          const i=help.findIndex(h=>!h);
          choices[i].focus();message('Choose the AI use option for Q'+(i+1)+'.',true);return;
        }
        const summary=final&&sharing?stats.snapshot():undefined;
        if(final&&!window.confirm((s.due?'Due '+s.due+' at 23:59 Shanghai.\n':'')+'Submit V'+n+' with your answers and AI use choices'+(sharing?' and learning summary':'')+' to your teacher?'))return;
        setBusy(true);message(final?'Submitting…':'Saving privately…');
        try{
          if(timer)clearTimeout(timer);
          if(inFlight)await inFlight;
          if(!current()||blocked||closed(s))return;
          if(!stamp||unsaved())await saveDraft(answers,help);
          if(!current()||closed(s)||unsaved())return;
          cleaned();liveStatus.textContent='Saved to your account · Not submitted';
          if(!final){update();return;}
          if(closed(s))return lock();
          const result=await api.submit(s,n,answers,stamp,help,summary);
          if(!active(token))return;
          draw(s,{versions:[...versions,result],draft:null});
          panel.scrollIntoView({block:'start'});
        }catch(e){
          if(!current())return;
          pending??={receipt:true};
          dirty=true;blocked=e.code==='conflict'||!!pending.answers&&e.status===403;
          liveStatus.textContent='Sync unconfirmed. Keep this page open.';
          message(summary&&e.status===403?'Submission refused. Check that collection is open, or remove the optional summary and try again.':W.report(e),true);
          if(blocked)await conflict(e.remote);
        }finally{if(active(token))setBusy(false);}
      }
      if(versions.length)add(panel,'h2','','Submitted versions');
      history(s,versions,true);
    }
    list();
  }
  return Object.freeze({mount,entry,today,prepareLeave,stop});
})();
