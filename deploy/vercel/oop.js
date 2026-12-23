'use strict';
// A coding draft belongs to this browser and profile only. Never add the
// program, output, or errors to shared progress or the feedback payload.
window.OOPPractice=(()=>{
  const tasks=window.OOPTasks;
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
  function library(base){
    const key=t=>base+':python:v1:'+t.id;
    function read(t){
      try{
        const x=JSON.parse(localStorage.getItem(key(t))||'null');
        if(typeof x?.source==='string'&&x.source.length<=24000){
          return {source:x.source,best:Number.isInteger(x.best)&&x.best>=0&&x.best<=t.tests.length?x.best:0};
        }
      }catch{}
      return {source:t.starter,best:0};
    }
    const save=(t,x)=>{
      try{localStorage.setItem(key(t),JSON.stringify(x));return true;}catch{return false;}
    };
    return {read,save};
  }
  function tile(host,{add,button,storageKey,open}){
    const {read}=library(storageKey);
    const done=tasks.filter(t=>read(t).best===t.tests.length);
    const next=tasks.find(t=>!done.includes(t));
    const row=add(host,'section','python-tile');
    const picture=add(row,'span','python-glyph','>_');
    picture.setAttribute('aria-hidden','true');
    const words=add(row,'div','');
    add(words,'small','','Paper 4 · Python');
    add(words,'h2','','Object-oriented programming');
    add(words,'p','',done.length+' / '+tasks.length+' complete'+(next?' · '+next.skill:''));
    button(row,'secondary',done.length?'Continue':'Start coding',()=>open(next?.id||tasks[0].id));
  }
  function render(host,id,{add,button,storageKey,open,back}){
    stop();
    const task=tasks.find(x=>x.id===id);
    const {read,save}=library(storageKey);
    const panel=add(host,'section','oop-space');
    const top=add(panel,'div','session');
    button(top,'exit','‹ G12',back);
    add(top,'strong','','Paper 4 · Python');
    if(!task){
      add(top,'span','','OOP');
      add(panel,'h1','','Object-oriented programming');
      add(panel,'p','oop-note','Choose an exercise. Your drafts and results stay on this device.');
      const list=add(panel,'div','oop-list');
      tasks.forEach((t,i)=>{
        const row=button(list,'oop-row','',()=>open(t.id));
        const {source,best}=read(t);
        add(row,'span','oop-number',String(i+1).padStart(2,'0'));
        const name=add(row,'span','');
        add(name,'strong','',t.title);
        add(name,'small','',t.skill);
        add(row,'span','oop-progress',best===t.tests.length?'Passed':best?best+' / '+t.tests.length:source===t.starter?'Start':'Resume');
      });
      return;
    }
    const pos=tasks.indexOf(task);
    button(top,'exit','All tasks',()=>open());
    const current=read(task);
    const grid=add(panel,'div','oop-grid');
    const prompt=add(grid,'article','oop-brief');
    add(prompt,'div','eyebrow','Task '+(pos+1)+' / '+tasks.length+' · '+task.skill);
    add(prompt,'h1','',task.title);
    add(prompt,'p','',task.brief);
    const steps=add(prompt,'ol','');
    for(const instruction of task.requirements)add(steps,'li','',instruction);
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
    const tools=add(editor,'div','oop-tools');
    const reset=button(tools,'','Reset',()=>{
      if(input.value===task.starter||!window.confirm('Replace your code with the starter? Your best score will stay.'))return;
      input.value=task.starter;changed();input.focus();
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
    const update=()=>{
      saveState.textContent=save(task,current)?'Saved on this device':'Unsaved · Download .py';
    };
    const lines=()=>{
      numbers.textContent=Array.from({length:input.value.split('\n').length},(_,i)=>i+1).join('\n');
      highlight(mirror,input.value);align();
    };
    function changed(){
      current.source=input.value;
      lines();update();report.replaceChildren();
    }
    function align(){
      numbers.scrollTop=input.scrollTop;
      mirror.style.width=input.clientWidth+'px';mirror.style.height=input.clientHeight+'px';
      mirror.scrollLeft=input.scrollLeft;mirror.scrollTop=input.scrollTop;
    }
    lines();input.oninput=changed;input.onscroll=align;
    const observer=new ResizeObserver(()=>{if(!input.isConnected)observer.disconnect();else align();});
    observer.observe(input);
    input.onkeydown=e=>{
      if(e.isComposing)return;
      if(input.readOnly)return;
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();checkButton.click();return;}
      if(e.key!=='Enter'&&e.key!=='Tab'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return;
      e.preventDefault();
      const line=input.value.slice(0,input.selectionStart).split('\n').at(-1);
      const text=e.key==='Tab'?'    ':'\n'+line.match(/^\s*/)[0]+(line.trimEnd().endsWith(':')?'    ':'');
      if(input.value.length+text.length-(input.selectionEnd-input.selectionStart)>input.maxLength)return;
      input.setRangeText(text,input.selectionStart,input.selectionEnd,'end');
      changed();
      const y=(input.value.slice(0,input.selectionStart).split('\n').length+1)*22;
      if(y>input.scrollTop+input.clientHeight)input.scrollTop=y-input.clientHeight+12;
    };
    const lineLink=(host,n)=>{
      if(!Number.isInteger(n)||n<1)return;
      button(host,'oop-line','Line '+n,()=>{
        const text=input.value.split('\n');
        const start=text.slice(0,n-1).reduce((sum,s)=>sum+s.length+1,0);
        input.focus();input.setSelectionRange(start,start+(text[n-1]||'').length);
        input.scrollTop=Math.max(0,(n-4)*22);
      });
    };
    async function run(mark){
      if(running){stop();return;}
      const control=new AbortController();running=control;
      input.readOnly=true;reset.disabled=true;checkButton.disabled=true;runButton.textContent='Stop';
      report.textContent='Preparing…';
      try{
        const r=await window.PythonPractice.run(input.value,mark?task.tests.map(t=>t.code):[],
          control.signal,text=>{report.textContent=text;});
        if(control.signal.aborted||!report.isConnected)return;
        report.replaceChildren();
        if(r.message){
          lineLink(report,r.line);add(report,'strong','oop-error',r.message);
        }else if(mark){
          if(r.rows.length!==task.tests.length)throw Error('Check incomplete. Try again.');
          const passed=r.rows.filter(x=>x.ok).length;
          current.best=Math.max(current.best,passed);update();
          const summary=add(report,'div','oop-summary');
          add(summary,'strong','',passed+' / '+task.tests.length+' checks passed');
          if(passed===task.tests.length){
            const next=tasks[pos+1];
            button(summary,'small-btn',next?'Next task':'All tasks',()=>open(next?.id));
          }
          let first=true;
          r.rows.forEach((v,i)=>{
            const test=task.tests[i];
            if(v.ok){add(report,'div','oop-ok','✓  '+test.name);return;}
            const fail=add(report,'details','oop-fail');fail.open=first;first=false;
            add(fail,'summary','',test.name+' · Review');
            lineLink(fail,v.line);
            add(fail,'p','',v.message.replace(/^AssertionError: /,''));
            add(fail,'small','',test.hint);
          });
        }else add(report,'strong','','Run complete');
        if(r.output)add(report,'pre','oop-output',r.output);
        else if(!mark&&!r.message)add(report,'p','','No output. Use print() to inspect values or Check code to run the tests.');
      }catch(error){
        report.textContent=control.signal.aborted?'Stopped. Your draft is safe.':error.message;
      }finally{
        if(running===control)running=null;
        input.readOnly=false;reset.disabled=false;checkButton.disabled=false;runButton.textContent='Run';
        if(report.isConnected)report.scrollIntoView({block:'nearest'});
      }
    }
  }
  return {render,tile,stop};
})();
