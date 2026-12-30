'use strict';

// Keep one check and one optional follow-up per chapter, separate from
// graded work, Daily three and the spaced recall schedule.
window.ChapterRound=(()=>{
  const valid=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<max;
  function round(raw){
    if(!Array.isArray(raw?.items)||raw.items.length<1||raw.items.length>5||
        !Array.isArray(raw.results)||raw.results.length>raw.items.length||
        !Array.from(raw.results).every(v=>typeof v==='boolean'))return;
    const items=[],skills=new Set();
    for(const row of raw.items){
      if(!valid(row?.skill,4096)||!valid(row?.variant,256)||skills.has(row.skill))return;
      items.push({skill:row.skill,variant:row.variant});skills.add(row.skill);
    }
    return {items,results:[...raw.results],feedback:raw.feedback===true&&!!raw.results.length};
  }
  function clean(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return;
    const out={};
    for(let c=1;c<=20;c++){
      const r=Object.hasOwn(raw,c)&&raw[c],first=round(r?.first);
      if(!first||!valid(r.seq,1000000))continue;
      const saved=out[c]={seq:r.seq,first};
      if(valid(r.day,3000000))saved.day=r.day;
      const retry=round(r.retry);
      if(retry&&first.results.length===first.items.length&&retry.items.every(row=>
        first.items.some((q,i)=>!first.results[i]&&q.skill===row.skill&&q.variant!==row.variant))){
        saved.retry=retry;
      }
      // Keep coverage when a new check replaces the previous one. Only
      // registered skill IDs belong here, never answers, scores or timestamps.
      const tried=new Set();
      function include(id,v){
        if(window.GuestRecall?.variant?.(id,v)&&window.GuestNetworks?.notesChapter?.(null,Math.floor(id/4))===c)
          tried.add(id);
      }
      if(Array.isArray(r.tried))for(const id of r.tried.slice(0,256))include(id,0);
      for(const run of [first,saved.retry]){
        if(run)run.items.slice(0,run.results.length).forEach(item=>include(item.skill,item.variant));
      }
      if(tried.size)saved.tried=Array.from(tried);
    }
    if(Object.keys(out).length)return out;
  }
  function resolve(run,bank){
    const items=run?.items.map(q=>bank.items.find(row=>row.skill===q.skill&&row.variant===q.variant));
    if(!items||items.some(q=>!q)||new Set(items.map(q=>q.key)).size!==items.length)return;
    return {...run,items};
  }
  // A single skill can contain several conversions. Keep the direction,
  // sign and register width of the original even when a slot is reserved.
  const related=(source,row)=>source.skill===row.skill&&
    window.GuestRecall?.sameOperation?.(source.skill,source.variant,row.variant)!==false;
  // A paused round can meet a new day's Daily selection. Keep every
  // checked item, and move only collisions to another prompt of that skill.
  function refresh(run,bank,prior=[]){
    const blocked=new Set([...bank.exclude,...prior.map(q=>q.key)]);
    const used=new Set(run.items.map(q=>q.key));
    let changed=false;
    // A displayed question can have a draft. Replace only future prompts.
    for(let i=run.results.length+Number(!run.feedback);i<run.items.length;i++){
      const current=run.items[i];
      const source=prior.find(q=>q.skill===current.skill)??current;
      // Older checks could pair different operations under a shared ID.
      // Preserve the displayed draft and repair only unshown follow-ups.
      if(!blocked.has(current.key)&&related(source,current))continue;
      const next=bank.items.find(q=>related(source,q)&&!blocked.has(q.key)&&!used.has(q.key));
      if(!next)continue;
      run.items[i]=next;used.add(next.key);changed=true;
    }
    return changed;
  }
  // Reuse the existing optional-practice channel. An exact correction
  // can close a miss, but passing another variant cannot rewrite it.
  function record(state,{skill,variant},right,repair,today){
    const recall=window.GuestRecall;
    recall.remember(state,skill,variant,right,4,repair);
    if(right){
      window.ChapterReview?.note?.(state,skill,variant);
      return;
    }
    const miss=state.skillMisses?.[skill]?.find(m=>m.index===variant);
    if(!miss)return;
    miss.quickCheck=true;
    if(Number.isSafeInteger(today)&&today>=0&&today<3000000)miss.quickDay=today;
    delete miss.quickPassed;
    window.ChapterReview?.note?.(state,skill,variant);
    // Nudge a future practice pick to a different variant without changing
    // a live session, a due question, a teacher's check or any mastery wins.
    const reserved=Object.values(state.sessions||{}).some(s=>s?.day===today&&s.ids?.includes(skill));
    if(!reserved&&!state.reviews?.[skill])(state.recent??={})[skill]=variant;
  }
  function mount(host,{chapter,topics,state,add,button,save,day,terms,networks,coach,check,daily,review,resume,profile,changed,pending}){
    const {plan,summary}=window.ChapterCheck;
    const load=()=>{
      const today=day();
      return window.ChapterBank.build({topics,state,chapter,day:today,daily:daily(today)});
    };
    let bank=load();
    const saved=clean(state.chapterChecks)?.[chapter];
    let first=resolve(saved?.first,bank),retry=first&&resolve(saved?.retry,bank),seq=saved?.seq||0;
    const active=()=>retry||first;
    const report=run=>summary(run.items,run.results);
    const recalled=q=>state.skillMisses?.[q.skill]?.some(m=>m.index===q.variant&&window.GuestRecall?.resolvedCheck?.(m,day()));
    function select(follow){
      const previous=[...(first?.items||[]),...(retry?.items||[])];
      const missed=first?first.items.filter((q,i)=>first.results[i]===false&&!recalled(q)):[];
      const keys=previous.map(q=>q.key);
      return plan({...bank,chapter,seed:[day(),chapter,seq,follow].join('-'),
        items:follow?bank.items.filter(row=>missed.some(q=>related(q,row))):bank.items,
        seen:bank.seen.concat(keys),weak:bank.weak.concat(missed.map(q=>q.skill)),
        exclude:follow?bank.exclude.concat(keys):bank.exclude});
    }
    const count=first?0:select(false).length;
    if(!first&&!count)return;
    if(resume&&(!first||saved.retry&&!retry))return false;
    const launch=resume?null:button(host,'cc-start','',open);
    if(launch)host.prepend(launch);
    function label(){
      if(!launch)return;
      const run=active();
      if(!run){
        launch.textContent='Quick check · '+count+(count===1?' question':' questions');
        return;
      }
      const {correct,answered,total,complete}=report(run);
      launch.textContent=(complete&&!run.feedback?'Review check · '+correct:
        'Continue check · '+answered)+'/'+total;
    }
    label();
    let dialog,body,stored=true,dirty=false;
    // Keep typed mistakes only while this dialog is open. A saved round
    // contains results and item references, never the student's answer.
    const typed=new WeakMap();
    function persist(){
      const tried=state.chapterChecks?.[chapter]?.tried??saved?.tried;
      state.chapterChecks=clean({...state.chapterChecks,[chapter]:{seq,first,retry,tried,day:day()}});
      dirty=true;
      stored=save()!==false;
      label();
    }
    function begin(follow){
      const items=select(follow);
      if(!items.length)return false;
      const run={items,results:[],feedback:false};
      if(follow)retry=run;
      else{first=run;retry=null;seq=(seq+1)%1000000;}
      persist();return true;
    }
    function open(){
      if(dialog?.open)return;
      bank=load();
      dialog=add(host,'dialog','cc-dialog');
      dialog.setAttribute('aria-label','Chapter '+chapter+' quick check');
      const current=dialog;
      current.onclose=()=>{
        current.remove();
        if(current!==dialog)return;
        if(first)typed.delete(first);
        if(retry)typed.delete(retry);
        if(launch?.isConnected)launch.focus({preventScroll:true});
        if(dirty&&launch?.isConnected&&current.returnValue!=='book')changed?.();
        if(resume&&current.returnValue!=='book')resume();
      };
      if(!first)begin(false);
      else if(refresh(active(),bank,retry?first.items:[]))persist();
      dialog.showModal();paint();
    }
    function frame(tag,title,done,total){
      dialog.replaceChildren();
      const head=add(dialog,'header','cc-head');
      add(head,'span','cc-label','Ch '+chapter+' · '+title);
      button(head,'cc-close','Close',()=>dialog.close());
      if(total){
        const progress=add(dialog,'progress','cc-progress');
        progress.max=total;progress.value=done;
        progress.setAttribute('aria-label','Questions answered');
      }
      body=add(dialog,tag,'cc-body');
      if(!stored)add(body,'p','cc-note','Progress could not be saved. Keep this page open.');
      dialog.scrollTop=0;
    }
    function focus(el){
      el.tabIndex=-1;
      el.focus({preventScroll:true});
    }
    const itemAt=({skill,variant})=>topics[Math.floor(skill/4)].skills[skill%4].items[variant];
    function choiceMeta(run,pos,item){
      const {skill,variant}=run.items[pos];
      return {profile:profile?.(),slot:'quick',id:skill,index:variant,item,
        run:JSON.stringify([chapter,seq,run===retry,pos,run.results.slice(0,pos)])};
    }
    function explain(run,pos,item,answer,reviewOnly){
      const right=run.results[pos];
      const result=add(body,'section','cc-feedback '+(right?'is-right':'is-wrong'));
      if(item.format==='choice'){
        const meta=choiceMeta(run,pos,item);
        networks.explain(result,item,answer,right,false,{add,button,terms,reviewOnly});
        if(!right&&answer===undefined&&meta.profile){
          let shown=false;
          window.PromptDraft?.readChoice?.(meta,right,picked=>{
            if(shown||!result.isConnected||!dialog?.open||(!reviewOnly&&(!run.feedback||run!==active()))||
                profile?.()!==meta.profile||!item.options.includes(picked)||picked===item.answer)return;
            shown=true;
            networks.picked(result,item,picked,{add,terms});
          });
        }
      }else coach.solution(result,item,{right,answer,used:false},{add,terms});
      const verdict=result.firstElementChild;
      verdict.classList.add('cc-verdict');
      if(!right)verdict.textContent='Not quite · Correct answer';
      return verdict;
    }
    const canOpen=q=>review&&!recalled(q)&&state.skillMisses?.[q.skill]?.some(m=>m.index===q.variant&&!m.corrected);
    function book(q,label){
      button(body,'cc-book',label,()=>{
        dialog.close('book');review(q.skill,q.variant);
      });
    }
    // An assignment can overlap an old check after the day changes.
    // Keep the original draft and withhold its solution until checked.
    function reserved(q,title){
      const held=pending?.(q);
      if(!held)return false;
      add(body,'p','cc-note',held.note+' Check your answer there first.');
      button(body,'cc-next',held.label,()=>{
        dialog.close('book');held.go();
      });
      focus(title);
      return true;
    }
    function reviewAnswer(run,pos){
      if(!dialog.open||!report(run).complete||run.feedback||typeof run.results[pos]!=='boolean')return;
      const q=run.items[pos],item=itemAt(q);
      frame('div',(run===retry?'Follow-up':'First check')+' · Q'+(pos+1));
      const title=add(body,'h2','cc-question');
      terms(title,item.prompt);
      if(reserved(q,title))return;
      const response=typed.get(run);
      explain(run,pos,item,response?.profile===profile?.()?response?.values[pos]:undefined,true);
      button(body,'cc-next','Back to results',()=>finish(run,pos));
      if(!run.results[pos]&&canOpen(q))book(q,'View in Mistakes');
      focus(title);
    }
    function finish(run,returnTo){
      const {correct,total,missedSkills}=report(run);
      frame('div',run===retry?'Follow-up':retry?'First check':'Quick check',total,total);
      body.classList.add('cc-result');
      focus(add(body,'h2','cc-score',correct+' / '+total+' correct'));
      if(retry){
        const other=run===retry?first:retry;
        const label=run===retry?'First check':'Follow-up';
        button(body,'cc-other','Review '+label.toLowerCase()+' · '+report(other).correct+' / '+other.items.length,()=>finish(other));
      }
      const list=add(body,'div','cc-answers');
      list.setAttribute('role','group');list.setAttribute('aria-label','Review answers');
      let origin;
      run.items.forEach((q,pos)=>{
        const right=run.results[pos],later=!right&&recalled(q);
        const name=window.PaperFocus?.variantLabel?.(q.skill,q.variant)||
          topics[Math.floor(q.skill/4)].skills[q.skill%4].name||q.topic;
        const row=button(list,'cc-answer','',()=>reviewAnswer(run,pos));
        row.classList.add(right?'is-right':'is-wrong');
        add(row,'span','cc-num','Q'+(pos+1));
        add(row,'span','cc-skill',name);
        add(row,'span','cc-status',right?'Correct':later?'Recalled later':'Missed');
        if(pos===returnTo)origin=row;
      });
      if(origin)origin.focus();
      if(run!==active())return;
      bank=load();
      const n=!retry&&missedSkills.length?select(true).length:0;
      if(n)button(body,'cc-retry','Try '+n+' similar '+(n===1?'question':'questions'),()=>{if(begin(true))paint();});
      else if(select(false).length)button(body,'cc-again','Start another check',()=>{if(begin(false))paint();});
      const missed=[run,...(retry?[first]:[])].flatMap(r=>r.items.filter((q,i)=>!r.results[i]));
      const original=missed.find(canOpen);
      if(original){
        const source=run.items.includes(original)?run:first;
        book(original,'View '+(source===run?'':'first check ')+'Q'+(source.items.indexOf(original)+1)+' in Mistakes');
      }
    }
    function paint(answer){
      const run=active();
      if(!run){
        frame('div','Quick check');
        add(body,'p','cc-note','These questions are in today’s practice. Try again later.');return;
      }
      const {answered,total,complete}=report(run);
      if(complete&&!run.feedback)return finish(run);
      const pos=answered-Number(run.feedback);
      const {skill,variant}=run.items[pos];
      const item=itemAt(run.items[pos]);
      const choice=item.format==='choice';
      frame(run.feedback?'div':'form',(retry?'Follow-up ':'')+(pos+1)+' of '+total,answered,total);
      const title=add(body,'h2','cc-question');
      terms(title,item.prompt);
      if(reserved(run.items[pos],title))return;
      if(run.feedback){
        const verdict=explain(run,pos,item,answer,false);
        button(body,'cc-next',complete?'See results':'Next question',()=>{
          run.feedback=false;persist();paint();
        });
        focus(verdict);return;
      }
      const form=body;
      const meta=choice&&choiceMeta(run,pos,item);
      let input;
      if(choice)networks.choices(form,item,add);
      else{
        const field=add(form,'label','field');
        window.ExamLayout?.working(field,item);
        input=add(field,'input');input.name='answer';input.maxLength=32;
        input.autocomplete='off';input.autocapitalize='off';input.spellcheck=false;
        input.setAttribute('aria-label','Your answer');input.placeholder='Your answer';
        if(item.format==='binary')window.ExamLayout?.input(input,item.answer.length);
        if(item.unit)add(field,'span','',item.unit);
      }
      const message=add(form,'p','cc-error');message.setAttribute('role','alert');
      const submit=add(form,'button','cc-check','Check answer');submit.type='submit';
      if(choice)submit.disabled=true;
      form.oninput=()=>{message.textContent='';submit.disabled=false;};
      const clearDraft=window.PromptDraft?.bind(form,{
        profile:profile?.(),day:day(),slot:'quick',id:skill,index:variant,item,pos,submit,
        run:JSON.stringify([chapter,seq,!!retry,run.results])
      });
      form.onsubmit=e=>{
        e.preventDefault();
        if(!form.isConnected||run.feedback)return;
        let raw,right;
        try{
          raw=choice?networks.read(form,item):coach.normalise(item,input.value);
          right=check(item,raw);
        }catch(err){message.textContent=err.message;return;}
        const repair=!right&&!choice?coach.match(skill,variant,raw):undefined;
        clearDraft?.();
        if(!right&&meta?.profile&&profile?.()===meta.profile)window.PromptDraft?.recordChoice?.(meta,raw,right);
        if(!right&&!choice){
          if(!typed.has(run))typed.set(run,{profile:profile?.(),values:[]});
          typed.get(run).values[pos]=raw;
        }
        record(state,run.items[pos],right,repair,day());
        run.results.push(right);run.feedback=true;persist();paint(raw);
      };
      focus(title);
    }
    if(resume){open();return true;}
  }
  return Object.freeze({clean,mount,refresh,record});
})();
