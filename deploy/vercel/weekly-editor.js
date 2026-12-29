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
      const match=input.value.trim().toLowerCase()===String(expected).toLowerCase();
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

  function create(active){
    let running=null,saving=false;
    const editors=[];
    function sync(){for(const editor of editors)editor.sync();}
    function stop(){
      const job=running;
      if(!job)return;
      running=null;job.control.abort();job.report.textContent='Stopped.';sync();
    }
    function lock(value){saving=value;if(value)stop();sync();}
    function mount(host,input,task,signal=()=>{}){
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
      const insert=task&&action(bar,'Insert starter',()=>{
        if(!active()||saving||input.value.trim())return;
        input.value=task.starter;
        if(input.dispatchEvent&&input.ownerDocument)input.dispatchEvent(new Event('input',{bubbles:true}));
        else input.oninput();
        (window.PythonEditor?.get(input)||input).focus();
      });
      const indent=coach&&action(bar,'Indent',coach.bindEditor(input,()=>run(!!task)));
      const support=add(tools,'div','wk-buttons wk-help');
      if(task){
        const hint=action(support,'Hint in Chinese',()=>{
          tip.hidden=!tip.hidden;hint.setAttribute('aria-expanded',String(!tip.hidden));
          if(!tip.hidden)signal('hint');
        });
        hint.lang='zh-CN';hint.setAttribute('aria-expanded','false');
        const tip=add(tools,'p','wk-notice',task.zh);tip.lang='zh-CN';tip.hidden=true;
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
        cancel.hidden=!here;cancel.disabled=!here;
      }
      function edited(){
        if(running?.input===input)stop();
        report.replaceChildren();refresh();
      }
      editors.push({sync:refresh});refresh();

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
            result.rows.every(x=>typeof x?.ok==='boolean'))
            signal('result',result.rows.map(x=>Number(x.ok)).join(''));
          if(mark&&!result.message&&result.rows?.length===task.tests.length&&result.rows.every(x=>x?.ok===true)){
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
    return {mount,stop,lock};
  }
  return Object.freeze({create});
})();
