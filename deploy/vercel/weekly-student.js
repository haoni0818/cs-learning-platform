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
  function detail(s,status){
    if(!status)return 'Open to check your submission';
    const {draft,version,feedback}=status;
    const received=version?'V'+version+' received':'';
    if(!s.open)return ['Closed',received||'No submission',feedback?'Feedback ready':''].filter(Boolean).join(' · ');
    if(draft)return [received,'V'+draft+' draft · Not submitted'].filter(Boolean).join(' · ');
    if(version)return received+(feedback?' · Feedback ready':' · Awaiting feedback');
    return 'Not submitted';
  }
  function pick(sheets,today){
    // Unfinished work first. Among similarly urgent weeks, prioritise a
    // current deadline over older assignments still accepting late work.
    function priority(s){
      const pending=s.open&&s.status&&(s.status.draft||!s.status.version);
      if(pending)return s.due&&s.due<today?2:0;
      if(!s.status)return 3;
      return s.status.feedback?4:5;
    }
    return [...sheets].sort((a,b)=>priority(a)-priority(b)||
      (priority(a)===0?(a.due||'9999').localeCompare(b.due||'9999'):0)||W.byWeek(a,b))[0];
  }
  // This footer belongs to the homework card, not the daily goal count.
  function today(host,open,onCandidate){
    if(!cloud?.weekly)return;
    const api=cloud.weekly(course());
    if(!api.agenda)return;
    const row=add(host,'div','wk-next');
    row.hidden=true;
    let request=0;
    async function update(fresh=false){
      const token=++request;
      let data;
      try{data=await api.agenda(fresh);}
      catch{/* The Week 1 controls remain usable during a connection issue. */}
      if(!row.isConnected||token!==request)return;
      row.replaceChildren();row.hidden=data?.count===0;
      if(row.hidden){onCandidate?.(null);return;}
      if(!data){
        onCandidate?.(null);
        action(row,'Check weekly assignments →',()=>open());
        return;
      }
      const check=data.pending?.[0],s=pick(data.sheets,W.day(new Date().toISOString()));
      const lead=action(row,'',()=>check?open(null,check):open(W.key(s)));
      lead.className='wk-next-lead';
      const body=add(lead,'span','wk-next-copy');
      const name=check?check.title:W.titleOf(s);
      add(body,'strong','',name);
      let label;
      if(check){
        label='Open check · '+W.taskTitle(check)+(data.pending.length>1?' · '+(data.pending.length-1)+' more':'');
      }else{
        const {status}=s;
        const pending=status&&s.open&&(!status.version||status.draft);
        const deadline=pending&&s.due?' · Due '+dueDate.format(new Date(s.due+'T00:00:00+08:00')):'';
        label=(pending?(status.draft?'Continue V'+status.draft+' draft · Not submitted':'Start assignment'):
          detail(s,status))+deadline;
      }
      add(body,'span','',label);
      add(lead,'span','wk-next-arrow','›').setAttribute('aria-hidden','true');
      action(row,'All weeks',()=>open()).className='wk-next-all';
      // Open weekly work joins the Today planner as homework (the
      // row below the main card stays as the full entry).
      const pendingWork=check||(s.status&&s.open&&(!s.status.version||s.status.draft));
      onCandidate?.(pendingWork?
        {kind:'homework',id:'weekly-'+(check?check.id||check.title:W.key(s)),
          title:name,cta:check?'Open check':'Continue homework',
          open:()=>check?open(null,check):open(W.key(s))}:null);
      if(data.pending===null)add(row,'span','wk-next-warn','Checks unavailable. Open All weeks to retry.');
    }
    update();
    return update;
  }

  function mount(app,back,initialKey,initialCheck,locate,{pythonProgress}={}){
    stop();
    const api=cloud.weekly(course());
    const student=cloud.code;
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
    let page=0,busy=false,dirty=false,editor;
    const active=token=>panel.isConnected&&token===page&&student===cloud.code;
    const desk=window.StudyDesk;
    const prefix=student?'cs-resume:'+student+':'+course()+':':null;
    const copies=key=>prefix?(desk?.draftCopies(prefix)||[]).filter(row=>!key||row.sheet===key):[];
    function showCopies(host,rows,restore){
      if(!rows.length)return;
      const list=add(host,'section','wk-box');
      add(list,'h2','','Drafts saved on this device');
      for(const row of rows){
        const item=add(list,'details','wk-code-info');
        const date=new Date(row.data.at);
        const when=Number.isFinite(date.getTime())?' · '+date.toLocaleString():'';
        add(item,'summary','','Week '+Number(row.sheet.split('-w')[1])+' · V'+row.version+when);
        row.data.answers.forEach((a,i)=>{
          add(item,'strong','','Q'+(i+1));
          add(item,'pre','wk-answer',a||'No answer');
        });
        if(restore)action(item,'Compare and restore',()=>restore(row));
        action(item,'Discard this device copy',()=>{
          if(!window.confirm('Discard only this device copy?'))return;
          desk.removeDraft(row);item.remove();
        });
      }
    }
    guard=()=>!busy&&(!dirty||window.confirm('Leave without saving these changes? Saved drafts and submissions will stay in your account.'));
    function warn(event){if(dirty||busy){event.preventDefault();event.returnValue='';}}
    window.addEventListener('beforeunload',warn);
    dispose=()=>{page++;editor?.stop();window.removeEventListener('beforeunload',warn);};
    const leave=()=>{if(prepareLeave()){stop();back();}};
    function show(){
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
          if(s&&t?.state==='sent'&&t.question<s.questions.length){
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
        if(active(token)){
          note('Could not load weekly assignments. Saved device copies are available below.',true);
          showCopies(panel,copies(initialKey==='wrong-class'?null:initialKey));
        }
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
          const match=pending.find(t=>t.sheet===requested.sheet&&t.stage===requested.stage&&t.version===requested.version&&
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
            action(model,'Start guided practice',()=>{
              if(!active(token))return;
              show();window.WeeklyPractice.mount(panel,course(),t.practice,()=>openCheck(s,t));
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
        const data=await api.work(s);
        if(active(token))draw(s,data);
      }catch{
        if(!active(token))return;
        note('Could not verify your saved work. Device copies remain available below.',true);
        showCopies(panel,copies(W.key(s)));
        action(panel,'Retry',()=>load(s));
      }
    }
    function history(s,versions,editing){
      for(const v of versions.slice().reverse()){
        const box=add(panel,'details','wk-box');
        const f=v.feedback;
        add(box,'summary','',W.receipt(s,v)+(f?' · '+W.score(s,f):' · Awaiting feedback'));
        box.open=v===versions.at(-1)&&!editing;
        if(f?.comment)add(box,'p','wk-notice wk-text',f.comment);
        s.questions.forEach((q,i)=>{
          add(box,'h3','','Q'+(i+1)+(f?' · '+f.marks[i]+' / '+s.maxima[i]:''));
          add(box,'p','wk-text',q);
          window.G11Revision?.original(box,s,i);
          add(box,'pre','wk-answer',v.answers[i]);
          add(box,'p','wk-sub','You reported · '+(W.uses[v.help[i]]||'Not declared'));
          if(v.process)add(box,'p','wk-sub','Shared summary · '+P.describe(P.decode(v.process[i]),window.WeeklyPython.match(s.course,q)));
        });
      }
    }
    function draw(s,data,revise=false,restore=null){
      const {versions,draft}=data,latest=versions.at(-1),n=versions.length+1;
      const token=header(s),canEdit=!closed(s)&&n<=10;
      const cache=prefix?desk?.recovery(prefix+W.key(s)+':'+n):null;
      const local=copies(W.key(s)).filter(row=>W.answers(s,row.data.answers,true));
      const recover=row=>{
        if(!active(token)||busy||!canEdit)return;
        if(dirty&&!backupBeforeRestore())return;
        draw(s,data,true,row);
      };
      const timed=collects(s);
      const editing=canEdit&&(!latest||draft||revise||local.some(row=>row.version===n));
      // Closing over this callback lets the read-only receipt offer recovery
      // without reading response fields from the editable view.
      let backupBeforeRestore=()=>true;
      if(s.open&&closed(s)){
        add(panel,'p','wk-notice','Read only. Refresh to check your receipt if automatic submission is still in progress.');
        if(draft)action(panel,'Refresh receipt',()=>load(s));
      }
      if(!s.open)add(panel,'p','wk-notice','Collection is closed. Your previous work is still available.');
      if(!editing){
        showCopies(panel,local,canEdit?recover:null);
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
        history(s,versions,false);
        action(panel,'Refresh weeks',list);return;
      }
      const intro=add(panel,'div','wk-notice');
      add(intro,'strong','','V'+n+' · '+W.policies[s.policy]);
      add(intro,'p','',timed?'Your latest synced, non-empty draft will be submitted at the deadline, even if incomplete. AI use choices are saved with your answers. Blank choices are marked as undeclared.':'Answers save privately as you type. Select Submit to send your answers and AI use choices to your teacher.');
      add(intro,'p','','An optional summary of this visit stays here unless you share it below. You can preview it before submitting. It does not change your mark.');
      if(latest)add(intro,'p','','V'+latest.version+(timed?' was submitted. You can resubmit your edits or wait for automatic submission at the deadline.':' is still submitted. Your edits stay private until you submit again.'));
      const source=draft?.answers||latest?.answers||s.questions.map(()=>'');
      let saved=[...source],stamp=draft?.stamp||null;
      let timer,inFlight,blocked=false,cacheRow;
      let savedHelp=draft?.declarations||source.map(()=>'');
      const liveStatus=add(intro,'p','wk-sub');
      liveStatus.setAttribute('role','status');
      const recovery=restore?desk.mergeDraft(restore.version===n?restore.data.base:null,restore.data.answers,source):null;
      const validHelp=value=>Array.isArray(value)&&value.length===s.questions.length&&
        value.every(v=>typeof v==='string'&&(v===''||Object.hasOwn(W.uses,v)));
      const recoveredHelp=restore&&validHelp(restore.data.declarations)?
        desk.mergeDraft(restore.version===n&&validHelp(restore.data.baseHelp)?restore.data.baseHelp:null,
          restore.data.declarations,savedHelp):null;
      const unresolved=new Set(recovery?.conflicts.map(i=>'answer'+i));
      recoveredHelp?.conflicts.forEach(i=>unresolved.add('help'+i));
      if(restore)add(intro,'p','wk-sub','Review the restored copy. Where both copies differ, choose which answer to keep.');
      showCopies(intro,local.filter(row=>row.key!==restore?.key),recover);
      function backup(){
        if(!cache||!active(token))return false;
        try{
          cacheRow=cache.save(JSON.stringify({answers:copy(),base:saved,declarations:declaration(),
            baseHelp:savedHelp,at:Date.now()}));
          return true;
        }catch{liveStatus.textContent='Local backup unavailable. Keep this tab open.';return false;}
      }
      backupBeforeRestore=backup;
      // Flush only this document's acknowledged copy. A recovered source
      // can be retired only after all conflicts are resolved and stored.
      function cleaned(confirmed=false,submitted=false){
        if(!cache)return;
        if(cacheRow&&(submitted||!declaration().some((v,i)=>!timed&&v!==savedHelp[i]))){
          cache.clear(cacheRow);cacheRow=null;
        }
        if(restore&&confirmed&&!unresolved.size&&
            (submitted||!declaration().some((v,i)=>!timed&&v!==savedHelp[i])))cache.clear(restore);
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
        const answer=field(card,coding?'Your Python code':'Your answer','textarea',recovery?.values[i]??source[i],4000);
        answer.spellcheck=false;answer.rows=5;
        if(!coding){
          // The structured widgets initialise from one answer. Keep the
          // editable text visible while a conflicting copy is being chosen.
          if(unresolved.has('answer'+i))desk?.plain(answer);
          else desk?.weekly(card,answer,q);
        }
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
          key:'weekly-'+W.key(s)+'-'+(i+1),
          pristine:!latest&&!revise&&!draft&&!local.length&&!answer.value,
          firstDraft:!latest&&!revise&&!!draft&&!local.length&&!!answer.value.trim()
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
        if(timed||recoveredHelp)help.value=(recoveredHelp?.values[i]??savedHelp[i])||'';
        choices.push(help);
        function decide(kind,value,apply){
          if(!unresolved.has(kind+i))return;
          const choice=add(card,'section','wk-notice');
          add(choice,'strong','',kind==='answer'?'This answer differs between the copies':'AI use differs between the copies');
          add(choice,'p','wk-sub','Recovered device copy');
          add(choice,'pre','wk-answer',kind==='answer'?(value||'No answer'):(W.uses[value]||'Not declared'));
          const choose=use=>{
            if(!active(token)||busy)return;
            if(use)apply();
            unresolved.delete(kind+i);
            choice.remove();
            if(unresolved.size)backup();
            else if(!changed()){
              cleaned(true);update();
            }else schedule();
          };
          const use=action(choice,'Use recovered '+(kind==='answer'?'answer':'choice'),()=>choose(true));
          const keep=action(choice,'Keep current '+(kind==='answer'?'answer':'choice'),()=>choose(false));
          controls.push(use,keep);
        }
        decide('answer',restore?.data.answers[i],()=>{
          answer.value=restore.data.answers[i];
          answer.dispatchEvent(new Event('input',{bubbles:true}));
        });
        decide('help',restore?.data.declarations?.[i],()=>{help.value=restore.data.declarations[i];});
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
      function setBusy(b){
        busy=b;b=b||closed(s);editor?.lock(b);
        for(const el of [...inputs,...choices,...controls,save,submit,...panel.querySelectorAll?.('.sd-inline,.sd-board button')||[]])el.disabled=b;
      }
      function update(){
        dirty=changed()||!timed&&declaration().some((v,i)=>v!==savedHelp[i]);
        message(changed()?'Unsaved answer changes.':stamp?(timed?'Synced · Will submit at the deadline':'Answers saved privately. AI use choices are sent only on submission.'):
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
        if(unresolved.size){
          liveStatus.textContent='Choose which copy to keep for each highlighted question before syncing.';
          return;
        }
        if(!changed()&&!inFlight){cleaned();liveStatus.textContent='Draft saved on this device.';return;}
        if(!blocked){
          liveStatus.textContent='Saving…';
          timer=setTimeout(auto,timed?Math.max(0,Math.min(450,window.StudyDesk.cutoff(s.due)-Date.now()-2500)):750);
        }
      }
      async function auto(){
        if(busy||blocked||inFlight||unresolved.size||!active(token)||!changed())return;
        if(closed(s))return lock();
        const snapshot=copy(),declared=declaration();
        if(!timed&&!snapshot.some(x=>x.trim())){
          liveStatus.textContent='Empty answers stay on this device. Your account copy has not changed.';
          return;
        }
        inFlight=api.save(s,n,snapshot,stamp,timed?declared:undefined);
        try{
          const stored=await inFlight;
          if(!active(token))return;
          stamp=stored.stamp;saved=[...stored.answers];if(timed)savedHelp=declared;
          if(!changed())cleaned(true);else backup();
          if(!busy){
            update();
            if(changed())schedule();
            else liveStatus.textContent='Saved automatically · Not submitted';
          }
        }catch(e){
          if(!active(token))return;
          blocked=e.code==='conflict'||e.status===403;
          liveStatus.textContent=cacheRow?'Sync unconfirmed. Your draft is saved on this device.':'Sync unconfirmed. Keep this page open.';
          message(W.report(e),true);
          if(blocked)await conflict();
        }finally{inFlight=null;if(closed(s))lock();}
      }
      inputs.forEach((el,i)=>{el.oninput=()=>{
        if(closed(s))return lock();
        stats.event(i,'edit');onEdit[i]?.();refreshPreview();update();schedule();
      };});
      if(restore)schedule();
      if(window.StudyDesk){
        const flush=()=>{if(document.hidden&&active(token)&&!closed(s))auto();};
        const reconnect=()=>{if(active(token)&&!closed(s))auto();};
        document.addEventListener('visibilitychange',flush);
        window.addEventListener('online',reconnect);
        const observer=new MutationObserver(()=>{
          if(!active(token)){
            observer.disconnect();document.removeEventListener('visibilitychange',flush);
            window.removeEventListener('online',reconnect);
          }
        });
        observer.observe(app,{childList:true,subtree:true});
      }
      if(timed)window.StudyDesk.watch(liveStatus,window.StudyDesk.cutoff(s.due),lock);
      for(const el of choices)el.onchange=()=>{update();if(timed)schedule();else backup();};
      // Restore only after every input and its normal draft-saving handler exist.
      editor?.resume?.();
      update();
      async function conflict(){
        compare.replaceChildren();
        try{
          const remote=await api.work(s);
          if(!active(token))return;
          const recent=remote.versions.at(-1);
          const box=add(compare,'section','wk-box');
          add(box,'h3','','Account copy · '+(remote.draft?'Private draft V'+remote.draft.version:
            recent?'Submitted V'+recent.version:'No saved work'));
          const answers=remote.draft?.answers||recent?.answers;
          if(answers)answers.forEach((answer,i)=>{
            add(box,'strong','','Q'+(i+1));add(box,'pre','wk-answer',answer||'No answer');
          });
          add(box,'p','wk-sub','Your edits are still above and your device draft can be compared with the latest account copy.');
          action(box,'Compare with latest copy',()=>{
            if(!active(token)||busy||!backup())return;
            draw(s,remote,true,{...cacheRow,version:n,data:JSON.parse(cacheRow.raw)});
          });
        }catch{if(active(token))message('Could not load the account copy. Keep your edits and check your connection.',true);}
      }
      async function send(final){
        if(!active(token)||busy)return;
        if(closed(s))return lock();
        if(unresolved.size){
          message('Resolve the highlighted differences before saving or submitting.',true);return;
        }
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
          if(!active(token)||blocked||closed(s))return;
          if(!stamp||changed()){
            const stored=await api.save(s,n,answers,stamp,timed?help:undefined);
            if(!active(token))return;
            stamp=stored.stamp;saved=stored.answers;if(timed)savedHelp=help;
          }
          cleaned(true);liveStatus.textContent='Answers saved to your account · Not submitted';
          if(!final){update();return;}
          if(closed(s))return lock();
          const result=await api.submit(s,n,answers,stamp,help,summary);
          if(!active(token))return;
          cleaned(true,true);
          draw(s,{versions:[...versions,result],draft:null});
          panel.scrollIntoView({block:'start'});
        }catch(e){
          if(!active(token))return;
          message(summary&&e.status===403?'Submission refused. Check that collection is open, or remove the optional summary and try again.':W.report(e),true);
          if(e.code==='conflict')await conflict();
        }finally{if(active(token))setBusy(false);}
      }
      if(versions.length)add(panel,'h2','','Submitted versions');
      history(s,versions,true);
    }
    list();
  }
  return Object.freeze({mount,entry,today,prepareLeave,stop});
})();
