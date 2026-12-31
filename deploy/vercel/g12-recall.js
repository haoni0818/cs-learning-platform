'use strict';

// Short, independent examples for the six Library systems questions. Only
// the last attempt per example travels in progress. Answers stay in the form.
window.G12Recall=(()=>{
  const bank=Object.freeze({...window.G12RecallOOP,...window.G12RecallLogic,...window.G12RecallAssembly});
  const outcomes=['first','assisted','tried','solution'];
  const validDay=n=>Number.isInteger(n)&&n>=0&&n<3000000;
  const solved=r=>r?.result==='first'||r?.result==='assisted';
  let dismiss;
  function stop(){dismiss?.(false);}
  function clean(input){
    const clean={};
    for(const [id,set] of Object.entries(bank)){
      if(!Object.hasOwn(input||{},id)||!Array.isArray(input[id]))continue;
      const rows=new Map();
      for(const row of input[id].slice(-set.length)){
        if(!validDay(row?.day)||!Number.isInteger(row.index)||!set[row.index]||!outcomes.includes(row.result))continue;
        const {index,day,result}=row;
        rows.delete(index);
        rows.set(index,{index,day,result});
      }
      if(rows.size)clean[id]=[...rows.values()];
    }
    return clean;
  }
  // Use structured diagnostics only. A partial teacher mark identifies
  // a topic, never a particular misconception or a failed test.
  function target(id,report){
    if(!report)return;
    if(id==='book'||id==='log'){
      const first=report.rows?.findIndex(row=>row.ok===false);
      return (id==='book'?[0,1,1,2,3]:[0,2,1,2,3])[first];
    }
    if(id==='clauses')return 3; // Only the two new facts are machine-checked.
    if(id==='rules')return report.concept==='goal'?2:report.concept==='join'?0:1;
    if(id==='trace')return report.concept==='sum'?2:report.concept==='sentinel'?1:0;
    if(id==='program'){
      const ex=report.example;
      if(!ex)return 0;
      if(ex.actualStock!==ex.expectedStock)return ex.stock===0?1:2;
      if(ex.actualResult!==ex.expectedResult)return 3;
    }
  }
  // Prefer the specific step flagged by the checker once, then rotate.
  // On a later day revisit a missed example before the next unseen one.
  function choose(size,rows,day,preferred,skip){
    const seen=rows.find(r=>r.index===preferred);
    if(Number.isInteger(preferred)&&preferred>=0&&preferred<size&&preferred!==skip&&
        (!seen||seen.day<day&&!solved(seen)))return preferred;
    const due=rows.find(r=>r.index!==skip&&!solved(r)&&r.day<day);
    if(due)return due.index;
    for(let i=0;i<size;i++)if(i!==skip&&!rows.some(r=>r.index===i))return i;
    return rows.find(r=>r.index!==skip)?.index??0;
  }
  function record(state,id,index,day,result,save){
    const original=state.g12Recall;
    const entries=clean(original);
    const rows=entries[id]||[];
    const prior=rows.find(r=>r.index===index);
    if(prior?.day>day)return false;
    // Reopening the same worked example today cannot turn a retry into
    // first-try evidence. Nor can a reveal award an independent success.
    if(prior?.day===day&&result==='first'&&prior.result!=='first')result='assisted';
    entries[id]=[...rows.filter(r=>r.index!==index),{index,day,result}];
    state.g12Recall=entries;
    try{if(save())return true;}catch{}
    if(original===undefined)delete state.g12Recall;
    else state.g12Recall=original;
    return false;
  }
  function pending(state){
    return Object.entries(clean(state.g12Recall)).flatMap(([id,rows])=>
      rows.filter(r=>!solved(r)).map(({index,day})=>({id,index,day})))
      .sort((a,b)=>a.day-b.day);
  }
  // Today offers one earlier miss. Same-day attempts remain available in
  // Mistakes without taking over the next suggestion.
  function ready(state,today){
    if(!validDay(today))return null;
    const item=pending(state).find(row=>row.day<today);
    return item?{...item,name:bank[item.id][item.index].title}:null;
  }
  function retry(launch,item,{state,save,today,add,button,refresh}){
    const current=ready(state,today());
    if(!current||current.id!==item?.id||current.index!==item.index||current.day!==item.day)return false;
    return practice(launch,{state,save,today,add,button,refresh,queue:[current],standalone:true});
  }
  function progress(state,id){
    const tried=clean(state.g12Recall)[id]||[];
    return tried.length?tried.filter(solved).length+' / '+bank[id].length+' solved':'';
  }
  function updateLinks(host,state){
    for(const el of host.querySelectorAll('[data-recall-progress]'))
      el.textContent=progress(state,el.dataset.recallProgress);
  }
  // Authored examples are also available before a first homework attempt.
  // Opening this section doesn't load a submission or look up a roster.
  function shelf(host,{state,save,today,add,button,changed}){
    const names={
      book:'Constructors and getters', log:'Validated setters',
      clauses:'Facts and clauses', rules:'Rules and goals',
      trace:'Indexed addressing', program:'Branches and stores'
    };
    const box=add(host,'details','recall-list');
    const summary=add(box,'summary');
    add(summary,'strong','','Short answer practice');
    const total=add(summary,'small');
    const menu=add(box,'div','recall-menu');
    const badges=new Map();
    function refresh(){
      const results=clean(state.g12Recall);
      let count=0;
      for(const [id,{badge,meter}] of badges){
        const n=results[id]?.filter(solved).length||0;
        badge.textContent=n+' / '+bank[id].length;
        meter.value=n;
        count+=n;
      }
      total.textContent=count?count+' / 24 solved':'24 examples';
    }
    for(const [id,name] of Object.entries(names)){
      const launch=button(menu,'','',()=>practice(launch,{state,save,today,add,button,id,standalone:true,
        refresh:()=>{refresh();changed?.();}}));
      launch.setAttribute('aria-haspopup','dialog');
      add(launch,'span','',name);
      const meter=add(launch,'progress');
      meter.max=bank[id].length;
      meter.setAttribute('aria-hidden','true');
      badges.set(id,{meter,badge:add(launch,'small')});
    }
    refresh();
    return refresh;
  }
  // A retry remains available even before teacher feedback or after the
  // homework has been corrected. Keep one short queue, separate from marks.
  function mistakes(host,{state,save,today,add,button,report,returnFocus}){
    const wrap=add(host,'div','recall-batch');
    const copy=add(wrap,'div');
    add(copy,'strong','','Quick practice');
    const caption=add(copy,'small');
    const retry=button(wrap,'small-btn','Retry',()=>{
      const queue=pending(state).slice(0,3);
      if(queue.length)practice(retry,{state,save,today,add,button,queue,refresh});
    });
    retry.setAttribute('aria-haspopup','dialog');
    function refresh(){
      const count=pending(state).length;
      wrap.hidden=!count;
      caption.textContent=count===1?'One example to revisit':count+' examples to revisit';
      retry.textContent=count>1?'Retry '+Math.min(count,3):'Retry';
      updateLinks(host,state);
      report(count>0,count);
      if(!count&&document.activeElement===retry)returnFocus();
    }
    refresh();
    return refresh;
  }
  function offer(host,q,{state,save,today,add,button,report,review,refresh}){
    const cloud=window.ClassCloud,owner=cloud?.code;
    const number=window.G12Week.items.findIndex(item=>item.id===q.id)+1;
    const set=bank[q.id];
    if(!cloud?.g12||!owner||!number||!set?.length)return;
    const preferred=target(q.id,report);
    const line=add(host,'div','recall-link');
    const launch=button(line,'','Try a similar question',()=>{
      if(owner!==cloud.code)return;
      practice(launch,{state,save,today,add,button,review,preferred,id:q.id,refresh:()=>{
        if(refresh)refresh();
        else updateLinks(host.closest('.library')||host,state);
      }});
    });
    launch.setAttribute('aria-label','Try a similar question for Q'+number);
    launch.setAttribute('aria-haspopup','dialog');
    const note=add(line,'span','',progress(state,q.id));
    note.dataset.recallProgress=q.id;
    return line;
  }
  function practice(launch,{state,save,today,add,button,review,preferred,id,queue,refresh,standalone}){
    const cloud=window.ClassCloud,owner=cloud?.code;
    const live=()=>launch.isConnected&&owner===cloud?.code&&cloud===window.ClassCloud&&
      !launch.closest('[inert],#app[hidden]');
    if(!live()||dismiss||document.querySelector('dialog[open]'))return false;
    const panel=add(document.body,'dialog','recall-panel');
    panel.setAttribute('aria-labelledby','recall-title');
    const head=add(panel,'div','profile-title');
    const label=add(head,'strong','recall-label');
    const close=button(head,'close-profiles','',()=>finish(true));
    close.setAttribute('aria-label','Close practice');
    const sheet=add(panel,'div','recall-sheet');
    const watcher=new MutationObserver(()=>{if(!live())finish(false);});
    function finish(focus,update=focus){
      if(dismiss!==finish)return;
      dismiss=null;watcher.disconnect();
      if(panel.open)panel.close();
      panel.remove();
      if(!update||!live())return;
      if(focus)launch.focus({preventScroll:true});
      refresh();
    }
    dismiss=finish;
    panel.onclose=()=>finish(true);
    watcher.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','inert']});
    function show(previous,pos=0){
      sheet.replaceChildren();
      const key=queue?queue[pos].id:id;
      const number=window.G12Week.items.findIndex(q=>q.id===key)+1;
      const set=bank[key];
      const rows=()=>clean(state.g12Recall)[key]||[];
      const index=queue?queue[pos].index:choose(set.length,rows(),today(),previous===undefined?preferred:undefined,previous);
      label.textContent=standalone&&queue?'Short answer retry':queue?'Retry '+(pos+1)+' of '+queue.length:
        standalone?'Short answer practice':'Q'+number+' · Practice only';
      const item=set[index];
      const title=add(sheet,'h2','',item.title);
      title.id='recall-title';title.tabIndex=-1;
      const progress=add(sheet,'div','recall-track');
      function updateTrack(){
        const current=rows();
        progress.replaceChildren();
        add(progress,'span','',current.filter(solved).length+' of '+set.length+' examples solved');
        const dots=add(progress,'div');
        dots.setAttribute('aria-hidden','true');
        for(let i=0;i<set.length;i++){
          const entry=current.find(r=>r.index===i);
          add(dots,'i',solved(entry)?'solved':i===index?'current':'');
        }
      }
      updateTrack();
      const prompt=add(sheet,'p','recall-prompt',item.prompt);
      prompt.id='recall-prompt';
      window.ExamLayout?.written(prompt);
      if(item.code){
        const code=add(sheet,'pre','',item.code);
        code.tabIndex=0;
      }
      const form=add(sheet,'form');
      form.onkeydown=e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();};
      const long=item.answer.length>25;
      const input=add(form,long?'textarea':'input');
      if(long){
        input.rows=2;
        input.onkeydown=e=>{
          if(e.key==='Enter'&&!e.isComposing){e.preventDefault();form.requestSubmit();}
        };
        input.oninput=()=>{if(input.value.includes('\n'))input.value=input.value.replace(/\n+/g,' ');};
      }
      input.setAttribute('aria-label','Your practice answer');
      input.setAttribute('aria-describedby','recall-prompt');
      input.maxLength=160;input.placeholder=item.placeholder;
      input.autocapitalize='off';input.autocomplete='off';input.spellcheck=false;
      input.setAttribute('autocorrect','off');input.enterKeyHint='go';
      const result=add(form,'div','recall-result');
      result.setAttribute('role','status');
      result.tabIndex=-1;
      const actions=add(form,'div','recall-actions');
      const alert=add(form,'p','recall-warning');
      alert.setAttribute('role','status');
      let helped=false,complete=false;
      const hint=button(actions,'recall-help','Hint',help);
      const check=add(actions,'button','primary','Check');
      check.type='submit';
      function message(heading,text,kind,answer){
        result.replaceChildren();
        result.dataset.kind=kind;
        add(result,'strong','',heading);
        if(answer)add(result,'code','fb-answer',answer);
        add(result,'p','fb-why',text);
      }
      function remember(outcome){
        if(!live())return;
        const ok=record(state,key,index,today(),outcome,save);
        alert.textContent=ok?'':'Practice progress could not be saved.';
        updateTrack();
        return ok;
      }
      function done(correct){
        complete=true;
        input.readOnly=true;
        const kept=remember(correct?(helped?'assisted':'first'):'solution');
        message(correct?'Correct':'Worked example',item.explain,correct?'right':'answer',item.answer);
        if(!correct&&kept)add(result,'small','','You can retry this example in Mistakes.');
        actions.replaceChildren();
        const more=queue&&pos+1<queue.length;
        if(!queue)button(actions,'recall-help','Another example',()=>show(index));
        const text=standalone?'Done':queue?(more?'Next example':'Back to mistakes'):
          (review?'Review Q':'Back to Q')+number;
        button(actions,'primary',text,()=>{
          if(more)return show(undefined,pos+1);
          const go=review&&live();
          finish(!go,true);
          if(go)review();
        });
        result.focus({preventScroll:true});
        result.scrollIntoView({block:result.offsetHeight>sheet.clientHeight?'start':'nearest'});
      }
      function help(){
        if(complete||!live())return;
        if(helped)return done(false);
        helped=true;
        message('Hint',item.hint,'hint');
        hint.textContent='Show answer';
        input.focus({preventScroll:true});
        result.scrollIntoView({block:'nearest'});
      }
      form.onsubmit=e=>{
        e.preventDefault();
        if(complete||!live())return;
        if(!input.value.trim()){input.focus();return;}
        const reply=item.check(input.value);
        if(reply.ok)return done(true);
        remember('tried');
        message('Check your answer',reply.message,'retry');
        helped=true;
        hint.textContent='Show answer';
        check.textContent='Try again';
        input.focus({preventScroll:true});
        result.scrollIntoView({block:'nearest'});
      };
      sheet.scrollTop=0;
      title.focus({preventScroll:true});
    }
    panel.showModal();show();
    return true;
  }
  return Object.freeze({offer,shelf,stop,clean,target,choose,record,mistakes,pending,ready,retry});
})();
