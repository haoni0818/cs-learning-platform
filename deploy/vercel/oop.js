'use strict';
// A coding draft belongs to this browser and profile only. Never add the
// program, output, or errors to shared progress or the feedback payload.
window.OOPPractice=(()=>{
  const tasks=window.OOPTasks;
  // Optional weekly presets share the workspace, but never increase the
  // original practice target or take over the last task's Next button.
  const core=tasks.filter(t=>!t.weeklyOnly);
  const groups=new Map();
  for(const task of core){
    const group=task.group||'Object-oriented programming';
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(task);
  }
  let running;
  const stop=()=>{running?.abort();running=null;};
  // Keep editing, selection and IME input in a native textarea. The mirror
  // contains only text and fixed token colours, never student HTML.
  function highlight(mirror,text){
    const re=/(#[^\n]*)|((?:[frb]{0,2})(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'))|\b(class|def|return|if|else|elif|for|in|while|not|and|or|pass|is|from|import|try|except|raise|as|break|continue)\b|\b(self|super|print|str|int|float|list|len|range|bool|None|True|False|\d+)\b|(\b[a-zA-Z_]\w*(?=\())/g;
    const part=document.createDocumentFragment();
    let pos=0;
    for(const m of text.matchAll(re)){
      part.append(text.slice(pos,m.index));
      const token=document.createElement('span');
      token.className='py-'+m.findIndex((v,i)=>i&&v!==undefined);
      token.textContent=m[0];part.append(token);
      pos=m.index+m[0].length;
    }
    part.append(text.slice(pos)+'\n');
    mirror.replaceChildren(part);
  }
  // One profile and one canonical task, regardless of the entry point.
  // Only numeric results go to the progress snapshot. The source and the
  // last common homework draft stay in the existing browser workspace.
  const hasDraft=(t,x)=>x.attempted&&x.source?.trim()&&x.source.trim()!==t.starter.trim();
  function unfinished(t,x){
    if(!hasDraft(t,x)||x.checked===t.tests.length)return false;
    // An unedited account draft can still be a different version from
    // the one that earned the best score. Legacy bests have no such link.
    return x.checked!=null||!!x.edited||!!x.anchor||x.best!==t.tests.length;
  }
  function library(base,{state={},saveProgress=()=>{},live=()=>true}={}){
    const key=t=>base+':python:v1:'+t.id;
    const valid=(t,n)=>Number.isInteger(n)&&n>=0&&n<=t.tests.length;
    const text=s=>typeof s==='string'&&s.length<=24000&&!s.includes('\0');
    const changed=(t,s)=>text(s)&&s.trim()&&s.trim()!==t.starter.trim();
    // Running the untouched starter offline stores check history, not a
    // deliberate reset. Keep older saves and explicit edits authoritative.
    const starterCheck=(t,x)=>x?.starterCheck===true&&x.source===t.starter&&!x.anchor&&!x.separated?.length;
    const known=t=>live()&&tasks.includes(t);
    const stat=t=>Object.hasOwn(state.pythonProgress||{},t.id)?state.pythonProgress[t.id]?.best:undefined;
    function read(t){
      if(!known(t))return {source:'',best:0};
      let x;
      try{
        x=JSON.parse(localStorage.getItem(key(t))||'null');
      }catch{}
      if(!text(x?.source))x={};
      const best=Math.max(valid(t,x.best)?x.best:0,valid(t,stat(t))?stat(t):0);
      const source=x.source??t.starter;
      const history=Array.isArray(x.history)?x.history.filter(n=>valid(t,n)).slice(-10):[];
      return {source,best,history,hasSource:x.source!==undefined&&!starterCheck(t,x),
        checked:valid(t,x.checked)?x.checked:undefined,
        edited:Number.isSafeInteger(x.edited)&&x.edited>0?x.edited:0,
        attempted:!!(valid(t,stat(t))||best||x.attempted===true||(x.attempted==null&&changed(t,source))),
        cursor:Number.isInteger(x.cursor)?Math.min(source.length,Math.max(0,x.cursor)):undefined,
        separated:Array.isArray(x.separated)?x.separated.filter(k=>typeof k==='string'&&k.length<=64):[],
        anchor:typeof x.anchor?.key==='string'&&text(x.anchor.source)?
          {key:x.anchor.key,source:x.anchor.source,pending:x.anchor.pending===true,
            ...(x.anchor.pending===true&&typeof x.anchor.writer==='string'&&x.anchor.writer.length<=32?{writer:x.anchor.writer}:{})}:undefined};
    }
    function score(t,n){
      if(!known(t)||!valid(t,n)||stat(t)>=n)return false;
      state.pythonProgress={...state.pythonProgress,[t.id]:{best:n}};
      return true;
    }
    function store(t,x){
      if(!known(t)||!text(x.source))return false;
      try{localStorage.setItem(key(t),JSON.stringify(x));return true;}catch{return false;}
    }
    function migrate(){
      // Older clients stored only source + best. Never backfill a guest
      // workspace into an account or guess which code earned that best.
      let dirty=false;
      for(const t of tasks){
        const x=read(t);
        if(x.attempted&&score(t,x.best))dirty=true;
      }
      if(dirty)saveProgress();
    }
    function attempt(t){if(score(t,0))saveProgress();}
    function record(t,n,source){
      if(!known(t)||!valid(t,n))return;
      const x=read(t);
      x.best=Math.max(n,x.best);x.attempted=true;
      x.history=[...x.history,n].slice(-10);
      if(!x.hasSource)x.starterCheck=true;
      if(x.source===source)x.checked=n;
      store(t,x);
      if(score(t,x.best))saveProgress();
    }
    function edit(t,source,{key:sheet,cursor,pending=false,observed=false,expected,relink=false,writer}={}){
      if(!known(t)||!text(source))return false;
      const x=read(t);
      if(expected!==undefined&&x.source!==expected&&x.source!==source)return false;
      // A stale tab may still have identical text. Only a confirmed choice
      // to use the current practice draft can reverse an Undo for this sheet.
      if(sheet&&x.separated.includes(sheet)){
        if(!relink||source!==x.source)return false;
        x.separated=x.separated.filter(k=>k!==sheet);
      }
      if(sheet)x.anchor={key:sheet,source,pending,...(pending&&writer?{writer}:{})};
      if(source!==x.source)x.checked=undefined;
      if(!observed&&source!==x.source)x.edited=Date.now();
      x.source=source;x.cursor=cursor;
      if(changed(t,source)){x.attempted=true;attempt(t);}
      return store(t,x);
    }
    function confirm(t,source,{key:sheet,writer}){
      if(!known(t))return;
      const x=read(t);
      if(x.anchor?.pending&&x.anchor.key===sheet&&x.anchor.source===source&&x.anchor.writer===writer){
        x.anchor.pending=false;delete x.anchor.writer;store(t,x);
      }
    }
    // Undo may race the receipt for the copied code. Only remove our link,
    // keeping the current practice text, check history and any earlier sheet.
    function detach(t,source,{key:sheet,previous}){
      if(!known(t))return false;
      const x=read(t);
      if(x.source!==source||!x.anchor||x.anchor.key!==sheet||x.anchor.source!==source)return false;
      if(!x.separated.includes(sheet))x.separated.push(sheet);
      x.anchor=previous&&!x.separated.includes(previous.key)?previous:undefined;
      return store(t,x);
    }
    function last(){
      // No timestamps on legacy drafts. Only infer a next task from an
      // undated draft when there is exactly one unfinished candidate.
      const pending=tasks.map(task=>({task,x:read(task)})).filter(({task,x})=>unfinished(task,x))
        .sort((a,b)=>b.x.edited-a.x.edited);
      if(pending.length===1||pending[0]?.x.edited)return pending[0].task;
    }
    function observe(t,source,{key:sheet}){
      if(!known(t)||!changed(t,source))return;
      const x=read(t);
      if(x.anchor?.pending||x.separated.includes(sheet))return;
      // Advance from the account only when the local copy is unchanged.
      if(!x.hasSource||x.source===source||
          (x.anchor?.key===sheet&&x.source===x.anchor.source&&changed(t,x.source))){
        edit(t,source,{key:sheet,cursor:x.source===source?x.cursor:undefined,observed:true});
      }
    }
    // Opening a submitted program is a local copy, not an edit, a check or a
    // new link to that assignment. A blank/reset workspace is still occupied.
    function receipt(t,source,{key:sheet,open=false}){
      if(!known(t)||!changed(t,source))return false;
      const x=read(t);
      if(x.hasSource)return x.source===source&&(!x.anchor||
        (!x.anchor.pending&&x.anchor.key===sheet&&x.anchor.source===source));
      try{
        // Fail closed if storage is unavailable or a newer/unreadable copy exists.
        const saved=localStorage.getItem(key(t));
        if(saved!=null&&!starterCheck(t,JSON.parse(saved)))return false;
      }catch{return false;}
      return !open||store(t,{source,edited:Date.now(),attempted:x.attempted,best:x.best,history:x.history});
    }
    async function restore(t,active=()=>true){
      const q=window.G12Week?.items?.find(q=>q.task===t.id);
      if(!q||!known(t)||!window.ClassCloud?.g12)return;
      const local=read(t);
      if(local.hasSource&&(!local.anchor||local.anchor.pending||local.anchor.key!==window.G12Week.id||
        local.source!==local.anchor.source||!changed(t,local.source)))return;
      const pending=window.G12Pending?.read(window.ClassCloud.code);
      if(pending)return;
      const answers=await window.ClassCloud.g12Work().pythonDrafts?.();
      if(!active()||!known(t)||!answers||window.G12Pending?.read(window.ClassCloud.code))return;
      const current=read(t);
      if(current.source!==local.source||current.hasSource!==local.hasSource||
         JSON.stringify(current.anchor)!==JSON.stringify(local.anchor))return;
      observe(t,answers[q.id],{key:window.G12Week.id});
    }
    // A different tab may type AND finish saving while this request is
    // pending. In that case the pending flag alone can't detect a stale read.
    async function freshWork(load,ids,active){
      const relevant=tasks.filter(t=>ids.includes(t.id));
      function snapshot(){
        return JSON.stringify(relevant.map(t=>{
          const x=read(t);
          return [x.hasSource,x.source,x.anchor,x.separated];
        }));
      }
      for(let n=0;n<2;n++){
        const before=snapshot();
        const result=await load();
        if(!live()||!active())throw Error('Session changed');
        if(before===snapshot())return result;
      }
      throw Error('Draft changed in another tab');
    }
    function resume(t,answer,{key:sheet,pristine}){
      if(!known(t)||!text(answer))return {mode:'none'};
      const x=read(t);
      if(!x.hasSource)return {mode:'none'};
      const {source,cursor}=x;
      if(x.separated.includes(sheet)){
        const mode=source===answer?'same':changed(t,source)?'conflict':'none';
        return {mode,source,cursor,separate:true};
      }
      if(source===answer){
        if(changed(t,answer))observe(t,answer,{key:sheet});
        return {mode:'same',source,cursor};
      }
      if(!changed(t,source))return {mode:'none'};
      // Once this question has shared a draft, a blank field or starter
      // can be a deliberate reset on either device. Keep both copies.
      if(x.anchor?.key===sheet&&!changed(t,answer))return {mode:'conflict',source,cursor,linked:false};
      const linked=x.anchor?.key===sheet&&x.anchor.source===answer;
      const untouched=pristine&&(!answer.trim()||answer===t.starter);
      return {mode:!x.anchor?.pending&&(linked||untouched)?'resume':'conflict',source,cursor,linked};
    }
    function reset(){
      for(const t of tasks){
        const x=read(t);
        if(!x.hasSource){
          if(x.history.length)store(t,{source:t.starter,starterCheck:true,attempted:false});
          continue;
        }
        // Clearing progress never erases an answer.
        store(t,{source:x.source,cursor:x.cursor,anchor:x.anchor,separated:x.separated,best:0,attempted:false,history:[]});
      }
    }
    return {read,edit,attempt,record,migrate,resume,observe,restore,reset,confirm,detach,last,freshWork,receipt};
  }
  function tile(host,{add,button,storageKey,open,pythonProgress}){
    const progress=pythonProgress||library(storageKey);
    const recent=progress.last?.();
    const row=add(host,'section','python-tile');
    const picture=add(row,'span','python-glyph','>_');
    picture.setAttribute('aria-hidden','true');
    const words=add(row,'div','');
    add(words,'small','','Paper 4 · Python');
    if(tasks.includes(recent)){
      const entry=progress.read(recent),{history,best,checked}=entry;
      const latest=history?.at(-1);
      const checks=Number.isInteger(latest)?latest:best||null;
      add(words,'h2','',recent.title);
      add(words,'p','',Number.isInteger(checked)?'This draft · '+checked+' of '+recent.tests.length+' passed':
        checks===null?'Draft saved on this device':entry.edited||entry.anchor?'Draft not checked':
        (Number.isInteger(latest)?'Last check':'Best result')+' · '+checks+' of '+recent.tests.length+' passed');
      const actions=add(row,'div','oop-resume-actions');
      button(actions,'oop-all','All tasks',()=>open());
      button(actions,'primary','Continue',()=>open(recent.id)).setAttribute('aria-label','Continue '+recent.title);
      return;
    }
    const done=core.filter(t=>progress.read(t).best===t.tests.length);
    add(words,'h2','',groups.size>1?'OOP, algorithms and files':'Object-oriented programming');
    add(words,'p','',done.length+' / '+core.length+' passed at least once');
    button(row,'secondary','Choose a task',()=>open());
  }
  function render(host,id,{add,button,storageKey,open,back,pythonProgress}){
    stop();
    const task=tasks.find(x=>x.id===id);
    const {read,edit,record}=pythonProgress||library(storageKey);
    const panel=add(host,'section','oop-space');
    const top=add(panel,'div','session');
    button(top,'exit','‹ G12',back);
    add(top,'strong','','Paper 4 · Python');
    const weekly=tasks.filter(t=>t.weeklyOnly);
    if(!task){
      const recent=(pythonProgress||library(storageKey)).last?.();
      add(panel,'h1','','Python practice');
      add(panel,'p','oop-note','Matching homework and practice tasks share your work on this device.');
      function rows(list,items){
        for(const t of items){
          const row=button(list,'oop-row','',()=>open(t.id));
          const entry=read(t),{source,best,attempted,checked}=entry;
          add(row,'span','oop-number',String((t.weeklyOnly?weekly:core).indexOf(t)+1).padStart(2,'0'));
          const name=add(row,'span','');
          add(name,'strong','',t.title);
          add(name,'small','',t.skill);
          if(t===recent)row.setAttribute('aria-current','step');
          add(row,'span','oop-progress',t===recent?'Continue':
            checked===t.tests.length?'Passed':Number.isInteger(checked)?checked+' / '+t.tests.length:
            unfinished(t,entry)?'Resume':best?'Best '+best+' / '+t.tests.length:attempted||source!==t.starter?'Resume':'Start');
        }
      }
      if(weekly.length){
        const extra=add(panel,'details','oop-weekly');
        const count=weekly.filter(t=>read(t).best===t.tests.length).length;
        add(extra,'summary','','Weekly practice · '+count+' / '+weekly.length+' passed');
        add(extra,'p','oop-note','Optional. Your best results count here. Submit assigned work in Homework.');
        extra.open=weekly.includes(recent);
        rows(add(extra,'div','oop-paths'),weekly);
      }
      const paths=add(panel,'div','oop-paths');
      for(const [group,items] of groups){
        const list=add(paths,'section','oop-list');
        add(list,'h2','',group);
        rows(list,items);
      }
      return;
    }
    const sequence=task.weeklyOnly?weekly:core,pos=sequence.indexOf(task);
    button(top,'exit','All tasks',()=>open());
    const current=read(task);
    const grid=add(panel,'div','oop-grid');
    const prompt=add(grid,'article','oop-brief');
    add(prompt,'div','eyebrow',(task.weeklyOnly?'Weekly practice ':'Task ')+(pos+1)+' / '+sequence.length+' · '+task.skill);
    add(prompt,'h1','',task.title);
    const progress=add(prompt,'p','oop-note');
    const recent=add(prompt,'details','oop-hint');
    add(recent,'summary','','Recent checks');
    const scores=add(recent,'ol','');
    function showBest(editing=false){
      const x=read(task);
      progress.hidden=!x.attempted;
      const checked=current.source===x.source?x.checked:undefined;
      progress.textContent=(Number.isInteger(checked)?'This draft · '+checked+' / '+task.tests.length+' checks passed':
        x.history.length||x.best?'Draft not checked':'Started')+
        (x.best>0&&x.best!==checked?' · Best '+x.best+' / '+task.tests.length:'');
      if(editing)return;
      recent.hidden=x.history.length<2;
      scores.replaceChildren();
      for(const [i,n] of x.history.slice().reverse().entries())
        add(scores,'li','',(i?'':'Latest · ')+n+' / '+task.tests.length+' checks passed');
    }
    showBest();
    const brief=add(prompt,'p','',task.brief);
    window.ExamLayout?.written(brief);
    if(task.requirements.length){
      const steps=add(prompt,'ol','');
      for(const instruction of task.requirements)add(steps,'li','',instruction);
    }
    if(task.weeklyOnly&&task.note)add(prompt,'p','oop-note',task.note);
    add(prompt,'strong','', 'Example');
    add(prompt,'pre','oop-example',task.example);
    const hint=add(prompt,'details','oop-hint');
    add(hint,'summary','','Hint');
    add(hint,'p','',task.hint);
    const desk=add(grid,'section','oop-work');
    const editor=add(desk,'div','oop-editor');
    const bar=add(editor,'div','oop-title');
    add(bar,'strong','',task.id+'.py');
    const saveState=add(bar,'small','','This device only');
    saveState.setAttribute('role','status');
    const box=add(editor,'div','oop-source');
    const numbers=add(box,'div','oop-lines');
    numbers.setAttribute('aria-hidden','true');
    const mirror=add(box,'pre','oop-mirror');
    mirror.setAttribute('aria-hidden','true');
    const input=add(box,'textarea','oop-input');
    input.setAttribute('aria-label','Python code');
    input.setAttribute('autocorrect','off');
    input.setAttribute('autocapitalize','off');
    input.autocomplete='off';input.spellcheck=false;input.wrap='off';input.maxLength=24000;
    input.value=current.source;
    if(current.cursor!=null)input.setSelectionRange(current.cursor,current.cursor);
    const tools=add(editor,'div','oop-tools');
    const reset=button(tools,'','Reset',()=>{
      if(input.value===task.starter||!window.confirm('Replace your code with the starter? Your best score will stay.'))return;
      coach.reset();input.value=task.starter;
      input.dispatchEvent(new Event('input',{bubbles:true}));(window.PythonEditor?.get(input)||input).focus();
    });
    button(tools,'','Download .py',()=>{
      const a=add(tools,'a');
      a.download=task.id+'.py';
      a.href=URL.createObjectURL(new Blob([input.value],{type:'text/plain'}));
      a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    });
    const runButton=button(tools,'oop-run','Run',()=>run(false));
    const checkButton=button(tools,'primary','Check code',()=>run(true));
    const report=add(desk,'section','oop-report');
    report.setAttribute('role','status');report.tabIndex=-1;
    const note=add(desk,'p','oop-note','Practice only · Python runs on this device. ');
    const legal=add(note,'a','','Runtime notices');legal.href='./python-notices.txt';legal.target='_blank';legal.rel='noopener';
    let previous=current.source,restoring=false,restoreTimer;
    function finishRestore(label){
      if(!restoring)return;
      restoring=false;clearTimeout(restoreTimer);
      runButton.disabled=checkButton.disabled=false;
      saveState.textContent=label;
    }
    const update=()=>{
      const saved=edit(task,current.source,{cursor:input.selectionStart,expected:previous});
      if(saved)previous=current.source;
      saveState.textContent=saved?'Saved on this device':
        read(task).source!==previous?'Draft changed in another tab · Download .py':'Unsaved · Download .py';
    };
    const lines=()=>{
      numbers.textContent=Array.from({length:input.value.split('\n').length},(_,i)=>i+1).join('\n');
      highlight(mirror,input.value);align();
    };
    function changed(){
      finishRestore('This device only');
      current.source=input.value;
      lines();update();report.replaceChildren();showBest(true);
    }
    function align(){
      numbers.scrollTop=input.scrollTop;
      mirror.style.width=input.clientWidth+'px';mirror.style.height=input.clientHeight+'px';
      mirror.scrollLeft=input.scrollLeft;mirror.scrollTop=input.scrollTop;
    }
    lines();input.oninput=changed;input.onscroll=align;
    const observer=new ResizeObserver(()=>{if(!input.isConnected)observer.disconnect();else align();});
    observer.observe(input);
    window.CodeCoach.bindEditor(input,()=>checkButton.click());
    // Keep typing available. A quick check of the starter must not race a
    // homework restore. On a slow connection allow the device copy to run.
    if(pythonProgress&&window.ClassCloud?.g12&&window.G12Week?.items?.some(q=>q.task===task.id)){
      const before=input.value;
      const active=()=>restoring&&input.isConnected&&input.value===before;
      restoring=true;runButton.disabled=checkButton.disabled=true;
      saveState.textContent='Checking homework…';
      restoreTimer=setTimeout(()=>{
        if(!active())return;
        runButton.disabled=checkButton.disabled=false;
        saveState.textContent='Device copy · Still checking homework';
      },3000);
      pythonProgress.restore(task,active).then(()=>{
        if(!active())return;
        finishRestore('This device only');
        const saved=read(task);
        if(!saved.hasSource||saved.source===before)return;
        input.value=current.source=saved.source;
        if(saved.cursor!=null)input.setSelectionRange(saved.cursor,saved.cursor);
        input.dispatchEvent(new Event('input',{bubbles:true}));
        showBest();
      }).catch(()=>{
        finishRestore('Device copy · Could not check homework');
      });
    }
    const coach=window.CodeCoach.create({input,report,task,add,button,onPassed(passed,summary){
      record(task,passed,input.value);showBest();
      if(passed===task.tests.length){
        if(task.follow){
          const transfer=add(report,'details','oop-hint');
          add(transfer,'summary','',task.follow[0]);
          add(transfer,'p','',task.follow[1]);
        }
        const next=sequence[pos+1];
        button(summary,'small-btn',next?'Next task':'Choose another task',()=>open(next?.id));
      }
    }});
    async function run(mark){
      if(runButton.disabled)return;
      finishRestore('Device copy · Reopen to check homework');
      if(running){stop();return;}
      const control=new AbortController();running=control;
      input.readOnly=true;reset.disabled=true;checkButton.disabled=true;runButton.textContent='Stop';
      report.textContent='Preparing…';
      try{
        const checkedSource=input.value;
        const checks=!mark?[]:task.weeklyOnly?window.WeeklyPython.checks(task,checkedSource):task.tests.map(t=>t.code);
        const r=await window.PythonPractice.run(checkedSource,checks,
          control.signal,text=>{report.textContent=text;});
        if(control.signal.aborted||!report.isConnected||input.value!==checkedSource)return;
        coach.display(r,mark);
      }catch(error){
        if(!control.signal.aborted&&error.message.startsWith('Time limit'))coach.display({message:error.message});
        else report.textContent=control.signal.aborted?'Stopped. Your draft is safe.':error.message;
      }finally{
        if(running===control)running=null;
        input.readOnly=false;reset.disabled=false;checkButton.disabled=false;runButton.textContent='Run';
        if(report.isConnected)report.scrollIntoView({block:'nearest'});
      }
    }
  }
  return {render,tile,stop,library};
})();
