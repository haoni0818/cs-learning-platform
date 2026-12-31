'use strict';

// Student only. This controller lives for one editable sheet, never for
// a receipt or teacher view. Emit only bounded signals to the local preview.
window.WeeklyEditor=(()=>{
  const {add,action,field,status}=window.Weekly,P=window.WeeklyPython;
  const button=(host,cls,label,fn)=>{
    const b=action(host,label,fn);b.className=cls;return b;
  };
  // A separate, small input to reason about. Students can trace it on paper
  // before testing, or explain a boundary after all examples pass.
  const traces={
    bookmark:['A 30-page log is at 12. After set_page(8) and set_page(31), which page is saved?',8,'8 is valid. The rejected call leaves 8 in place.'],
    counter:['a and b start at 0. Call a.add(4), b.add(6), a.add(2). What is a.value?',6,'Only the two calls on a contribute to its value.'],
    constructor:['a = Book("Ice", 2003) and b = Book("Ash", 2019). What does a.get_year() return?',2003,'Each object keeps its own year.'],
    setter:['A 60-page log accepts page 41 and then rejects −2. How many pages are left?',19,'The bookmark is still 41. Subtract it from 60.'],
    collection:['The issue years are 2010, 2012, 2012, 2018. How many are from 2012 onwards?',3,'Count both issues from 2012 and the one from 2018.'],
    aggregation:['One article appears twice in the same list. Its time changes from 4 to 7 minutes. What is the new total?',14,'Both entries refer to the same article. Each now contributes 7.'],
    inheritance:['A file is 17 KiB. Exactly 17 KiB is free. What Boolean should fits(17) return?','True','An exact fit is allowed.'],
    polymorphism:['One student loan and one staff loan are each 10 days late. Give the combined fee in cents.',62,'The student pays 8 × 4. The staff fee is capped at 30.'],
    queue:['A queue of size 4 has front = 3 and count = 2. Which index receives the next job?',1,'Indices 3 and 0 are in use. (3 + 2) MOD 4 = 1.'],
    stack:['Push 11, push 6, peek, pop, then peek again. What does the last peek return?',11,'The first peek leaves 6 in place. The pop removes it.'],
    walk:['data = [5, 2, 9], link = [1, -1, 0], head = 2. What is the second data value visited?',5,'Start at index 2 and follow link[2] to index 0. Read data[0].'],
    binary:['Search [3, 6, 8, 9, 14, 21] for 14. Which index is tested second?',4,'Test index 2 first. The next interval is 3 to 5, so the middle index is 4.'],
    recursive:['In total(4, 2), what does the inner call total(2, 2) return?',5,'total(0, 2) returns 2. Add 1, then 2.']
  };
  function trace(box,task,signal){
    const [question,expected,why]=traces[task.id];
    const area=add(box,'section','wk-plan');
    add(area,'strong','wk-kicker','TRACE ONE CASE');
    const input=field(area,question,'input','',32),message=status(area);
    const bar=add(area,'div','wk-buttons');
    const check=action(bar,'Check prediction',()=>{
      if(!input.value.trim()){message('Enter a prediction first.',true);return;}
      const match=input.value.trim().replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replaceAll('−','-').toLowerCase()===String(expected).toLowerCase();
      signal('trace',match?'correct':'wrong');
      if(match){message('Correct. '+why);finish();}
      else{
        message('Trace each step again. '+task.zh,true);
        explain.hidden=false;
      }
    });
    const explain=action(bar,'Show explanation',()=>{signal('trace','reveal');message('Answer · '+expected+'. '+why);finish();});
    explain.hidden=true;
    function finish(){input.disabled=true;check.disabled=explain.disabled=true;bar.hidden=true;}
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();check.click();}};
    (window.PythonEditor?.get(input)||input).focus();
  }

  function originalTask(task){
    if(!task||P.match('g12',task.prompt)!==task)return;
    return window.OOPTasks?.find(t=>t.id===task.id&&t.tests===task.tests&&t.starter===task.starter);
  }
  function create(active,pythonProgress){
    let running=null,saving=false;
    const editors=[];
    function sync(){for(const editor of editors)editor.sync();}
    function stop(){
      const job=running;
      if(!job)return;
      running=null;job.control.abort();job.report.textContent='Stopped.';sync();
    }
    function lock(value){saving=value;if(value)stop();sync();}
    // The weekly client recognises only the full published G12 prompt.
    // Only its registered clone shares its checks with a Paper 4 task.
    function practice(host,input,task,insert,{key,pristine=false,firstDraft=false}={}){
      if(!pythonProgress||!key)return;
      const original=originalTask(task);
      if(!original)return;
      const row=add(host,'div');
      input.parentElement?.before?.(row);
      const label=add(row,'span','wk-sub');
      label.setAttribute('role','status');
      const valid=value=>window.Weekly.answers({questions:[task.prompt]},[value])&&!P.unfinished(task,value);
      const writable=()=>active()&&!saving&&!running&&!input.disabled&&!input.readOnly;
      let attempted=false,started=false,separate=false,relink=false,notice='',copy,compare,undo,checkedHere;
      const read=()=>pythonProgress.read?.(original);
      // This marker lives only on a pending device draft. A second tab can
      // write the exact same text while waiting for a different receipt.
      const writer=Math.random().toString(36).slice(2);
      // A dialog, an open diff or a pending save can outlive another tab's edit.
      // Compare the actual text and ownership again, not just the last check count.
      const snapshot=x=>({source:x?.source,hasSource:x?.hasSource,key:x?.anchor?.key,base:x?.anchor?.source,
        writer:x?.anchor?.writer,pending:!!x?.anchor?.pending,separate:x?.separated?.includes(key)});
      let seen=snapshot(read());
      let canRevert=firstDraft&&!seen.pending;
      function current(){
        const now=snapshot(read());
        if(Object.keys(seen).every(k=>seen[k]===now[k]))return true;
        separate=true;
        if(undo)undo.hidden=true;
        if(compare){compare.hidden=true;compare.open=false;}
        notice='Practice changed elsewhere. Your homework is unchanged. Reopen the assignment to compare the latest drafts.';
        refresh();
        return false;
      }
      function conflict(other){
        separate=true;
        notice='Your homework and Paper 4 drafts differ. Both are safe.';
        compare=add(row,'details','wk-code-info');
        add(compare,'summary','','Compare drafts');
        add(compare,'strong','','Current homework');
        copy=add(compare,'pre','wk-answer',input.value||'Empty');
        add(compare,'strong','','Paper 4 practice');
        add(compare,'pre','wk-answer',other.source);
        const actions=add(compare,'div','wk-buttons');
        action(actions,'Keep homework',()=>{compare.open=false;});
        let previous;
        action(actions,'Use practice draft',()=>{
          if(!writable()||!separate||compare.hidden||!current())return;
          const before={value:input.value,cursor:input.selectionStart};
          if(!window.confirm('Replace this homework draft with the practice code? You can undo this before editing.')||
             !writable()||!separate||input.value!==before.value||!current())return;
          previous={...before,anchor:read()?.anchor};
          separate=false;compare.hidden=true;compare.open=false;
          relink=true;
          try{insert(other.source,other.cursor);}finally{relink=false;}
          if(separate)return;
          notice='Practice code restored to your homework draft.';
          undo.hidden=false;refresh();
        });
        undo=action(row,'Undo replacement',()=>{
          if(!writable()||undo.hidden||!previous||input.value!==other.source||!current())return;
          if(pythonProgress.detach?.(original,other.source,{key,previous:previous.anchor})===false){
            notice='Could not keep these drafts separate. Your homework is unchanged.';
            refresh();return;
          }
          seen=snapshot(read());
          separate=true;compare.hidden=false;
          notice='Homework restored. Your practice draft is unchanged.';
          insert(previous.value,previous.cursor);
        });
        undo.hidden=true;
      }
      function resume(){
        if(started||!writable())return;
        started=true;
        const saved=pythonProgress.resume?.(original,input.value,{key,pristine});
        seen=snapshot(read());
        if(saved?.separate){
          separate=true;
          notice='Editing homework keeps your Paper 4 draft separate.';
        }
        if(saved?.mode==='resume'||saved?.mode==='conflict'){
          if(seen.source!==saved.source){
            separate=true;notice='Practice changed elsewhere. Reopen the assignment to see the latest draft.';
            refresh();return;
          }
          if(typeof saved.source==='string'&&saved.source.length>input.maxLength){
            separate=true;notice='Your Paper 4 draft exceeds the '+input.maxLength+' character limit. It stays in practice.';
          }else if(valid(saved.source)&&saved.source!==input.value){
            if(saved.mode==='resume'&&((pristine&&!input.value)||(firstDraft&&saved.linked&&valid(input.value)))){
              insert(saved.source,saved.cursor);
              notice='Resumed your latest Paper 4 draft.';
            }else conflict(saved);
          }else if(saved.source&&saved.source!==input.value){
            // A starter with a student's comments is still their work.
            // Keep it out of homework and don't overwrite it on first input.
            separate=true;notice='Your unfinished Paper 4 draft stays separate.';
          }
        }else if(saved?.mode==='same'&&Number.isInteger(saved.cursor)){
          input.setSelectionRange?.(saved.cursor,saved.cursor);
        }
        if(!separate&&saved?.mode!=='resume'&&valid(input.value)&&current()){
          pythonProgress.observe?.(original,input.value,{key});
          seen=snapshot(read());
        }
        refresh();
      }
      function edited(){
        checkedHere=undefined;
        started=true;
        if(undo)undo.hidden=true;
        if(copy)copy.textContent=input.value||'Empty';
        if(!separate&&active()&&current()){
          notice='';
          const stored=pythonProgress.edit?.(original,input.value,{
            key,cursor:input.selectionStart,pending:true,expected:seen.source,relink,writer
          });
          if(stored===false){
            if(current()){
              separate=true;
              notice='Could not update the practice draft on this device. Your homework is still editable.';
            }
            return;
          }
          seen=snapshot(read());
        }
      }
      function confirm(source,reverted){
        if(!active()||separate||typeof source!=='string'||input.value!==source)return;
        const entry=read();
        if(reverted&&(!canRevert||entry?.anchor?.writer!==writer))return;
        if(entry?.anchor?.writer&&entry.anchor.writer!==writer)return;
        if(entry?.source===source&&entry.anchor?.key===key&&entry.anchor.source===source){
          pythonProgress.confirm?.(original,source,{key,writer});
          seen=snapshot(read());
          canRevert=!seen.pending;
        }
      }
      function refresh(){
        if(!attempted&&active()&&valid(input.value)){
          attempted=true;
          pythonProgress.attempt?.(original);
        }
        const entry=pythonProgress.read?.(original);
        // The all-time best may belong to other code, including a separate
        // practice copy. Only an exact source match can label this answer.
        const total=original.tests.length;
        const n=checkedHere?.source===input.value?checkedHere.count:
          entry?.source===input.value?entry?.checked:undefined;
        const current=Number.isInteger(n)&&n>=0&&n<=total;
        const progress=current?'This draft · '+n+' / '+total+' checks passed'+
          (entry?.best>n?' · Best '+entry.best+' / '+total:''):
          entry?.best?(entry.source===input.value?'Draft not checked · ':'')+'Previous best '+entry.best+' / '+total:
          entry?.attempted?'Attempted':'';
        row.hidden=!(notice||progress);
        label.textContent=[notice,progress&&'Paper 4 practice · '+progress].filter(Boolean).join(' ');
      }
      function record(count,source){
        // A separately edited answer can earn a result here without
        // replacing the other draft or attaching a score to its source.
        checkedHere={count,source};
        pythonProgress.record?.(original,count,source);
      }
      return {refresh,resume,edited,confirm,record};
    }
    function mount(host,input,task,signal=()=>{},context){
      const coach=window.CodeCoach;
      const tools=add(host,'div','wk-code');
      input.rows=Math.min(22,Math.max(9,task?.starter.split('\n').length||0,input.value.split('\n').length+1));
      input.className='wk-source';input.wrap='off';
      input.autocapitalize='off';input.autocomplete='off';input.setAttribute('autocorrect','off');
      const bar=add(tools,'div','wk-buttons'),report=add(tools,'div','wk-report');
      report.setAttribute('role','status');
      const output=coach?.create({input,task,report,add,button,homework:true});
      const check=task&&action(bar,'Check code',()=>run(true),true);
      const play=action(bar,'Run code',()=>run(false),!task);
      const cancel=action(bar,'Stop',stop);
      function setCode(source,cursor,focus=false){
        input.value=source;
        if(Number.isInteger(cursor))input.setSelectionRange?.(cursor,cursor);
        if(input.dispatchEvent&&input.ownerDocument)input.dispatchEvent(new Event('input',{bubbles:true}));
        else input.oninput();
        if(focus)(window.PythonEditor?.get(input)||input).focus();
      }
      const linked=practice(host,input,task,setCode,context);
      const insert=task&&action(bar,'Insert starter',()=>{
        if(!active()||saving||input.value.trim())return;
        setCode(task.starter,undefined,true);
      });
      const indent=coach&&action(bar,'Indent',coach.bindEditor(input,()=>run(!!task)));
      const support=add(tools,'div','wk-buttons wk-help');
      if(task?.zh){
        const hint=action(support,'Hint in Chinese',()=>{
          tip.hidden=!tip.hidden;hint.setAttribute('aria-expanded',String(!tip.hidden));
          if(!tip.hidden)signal('hint');
        });
        hint.lang='zh-CN';hint.setAttribute('aria-expanded','false');
        const tip=add(tools,'p','wk-notice',task.zh);tip.lang='zh-CN';tip.hidden=true;
      }
      if(task&&Object.hasOwn(traces,task.id)){
        action(support,'Trace one case',()=>{
          if(!active())return;
          if(!mini.children.length)trace(mini,task,signal);
          else mini.hidden=!mini.hidden;
        });
        const mini=add(tools,'div');
      }
      const detail=add(tools,'details','wk-code-info');
      add(detail,'summary','','How checks work');
      add(detail,'p','wk-sub','Run code shows printed output. Use built-in Python only. Imports, files and input() are unavailable. Ctrl/⌘ + Enter runs the main action. Esc then Tab leaves the editor.');
      if(task)for(const t of task.tests)add(detail,'p','wk-sub',t.name);
      function refresh(){
        const here=running?.input===input;
        play.disabled=saving||!!running;
        if(check)check.disabled=play.disabled;
        if(indent)indent.disabled=saving;
        if(insert){insert.hidden=!!input.value.trim();insert.disabled=saving||here;}
        linked?.refresh();
        cancel.hidden=!here;cancel.disabled=!here;
      }
      function edited(){
        if(running?.input===input)stop();
        linked?.edited();
        report.replaceChildren();refresh();
      }
      editors.push({sync:refresh,resume:linked?.resume,confirm:linked?.confirm,index:context?.index});refresh();

      async function run(mark){
        if(!active()||saving||running)return;
        const source=input.value;
        if(!source.trim()){
          report.textContent=task?'Write some Python or insert the starter.':'Write some Python first.';
          (window.PythonEditor?.get(input)||input).focus();return;
        }
        if(!output||!window.PythonPractice?.run||typeof AbortController==='undefined'){
          report.textContent='Python is unavailable in this view. Your code can still be saved and submitted.';return;
        }
        const job=running={input,report,control:new AbortController()};
        const live=()=>active()&&running===job&&!job.control.signal.aborted&&source===input.value;
        const notify=message=>{if(live())report.textContent=message;};
        signal('start');
        sync();notify('Starting Python…');
        try{
          const result=await window.PythonPractice.run(source,mark?P.checks(task,source):[],job.control.signal,notify);
          if(!live())return;
          output.display(result,mark);
          if(result.message)signal('result','error');
          else if(!mark||P.unfinished(task,source))signal('result','run');
          else if(Array.isArray(result.rows)&&result.rows.length===5&&task.tests.length===5&&
            result.rows.every(x=>typeof x?.ok==='boolean')){
            linked?.record(result.rows.filter(x=>x.ok).length,source);
            signal('result',result.rows.map(x=>Number(x.ok)).join(''));
          }
          if(mark&&Object.hasOwn(traces,task.id)&&!result.message&&result.rows?.length===task.tests.length&&result.rows.every(x=>x?.ok===true)){
            add(report,'p','wk-sub','Now try Trace one case. Explain the result without running the program.');
          }
          report.scrollIntoView({block:'nearest'});
        }catch(e){
          if(live()&&e?.message?.startsWith('Time limit'))output.display({message:e.message},mark);
          else notify(e?.message||'Python could not run. Try again.');
        }
        finally{if(running===job){running=null;sync();}}
      }
      return edited;
    }
    return {mount,stop,lock,
      resume(){for(const editor of editors)editor.resume?.();},
      confirm(answers,reverted=false){for(const editor of editors)editor.confirm?.(answers[editor.index],reverted);}
    };
  }
  return Object.freeze({create,originalTask});
})();
