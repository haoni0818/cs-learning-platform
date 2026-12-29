'use strict';
// A coding draft belongs to this browser and profile only. Never add the
// program, output, or errors to shared progress or the feedback payload.
window.OOPPractice=(()=>{
  const tasks=window.OOPTasks;
  const groups=new Map();
  for(const task of tasks){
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
    const row=add(host,'section','python-tile');
    const picture=add(row,'span','python-glyph','>_');
    picture.setAttribute('aria-hidden','true');
    const words=add(row,'div','');
    add(words,'small','','Paper 4 · Python');
    add(words,'h2','',groups.size>1?'OOP, algorithms and files':'Object-oriented programming');
    add(words,'p','',done.length+' / '+tasks.length+' complete on this device');
    button(row,'secondary','Choose a task',()=>open());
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
      add(panel,'h1','','Python practice');
      add(panel,'p','oop-note','Choose any task. Your drafts and results stay on this device.');
      const paths=add(panel,'div','oop-paths');
      for(const [group,items] of groups){
        const list=add(paths,'section','oop-list');
        add(list,'h2','',group);
        for(const t of items){
          const row=button(list,'oop-row','',()=>open(t.id));
          const {source,best}=read(t);
          add(row,'span','oop-number',String(tasks.indexOf(t)+1).padStart(2,'0'));
          const name=add(row,'span','');
          add(name,'strong','',t.title);
          add(name,'small','',t.skill);
          add(row,'span','oop-progress',best===t.tests.length?'Passed':best?best+' / '+t.tests.length:source===t.starter?'Start':'Resume');
        }
      }
      return;
    }
    const pos=tasks.indexOf(task);
    button(top,'exit','All tasks',()=>open());
    const current=read(task);
    const grid=add(panel,'div','oop-grid');
    const prompt=add(grid,'article','oop-brief');
    add(prompt,'div','eyebrow','Task '+(pos+1)+' / '+tasks.length+' · '+task.skill);
    add(prompt,'h1','',task.title);
    const brief=add(prompt,'p','',task.brief);
    window.ExamLayout?.written(brief);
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
    window.CodeCoach.bindEditor(input,()=>checkButton.click());
    const coach=window.CodeCoach.create({input,report,task,add,button,onPassed(passed,summary){
      current.best=Math.max(current.best,passed);update();
      if(passed===task.tests.length){
        if(task.follow){
          const transfer=add(report,'details','oop-hint');
          add(transfer,'summary','',task.follow[0]);
          add(transfer,'p','',task.follow[1]);
        }
        const next=tasks[pos+1];
        button(summary,'small-btn',next?'Next task':'Choose another task',()=>open(next?.id));
      }
    }});
    async function run(mark){
      if(running){stop();return;}
      const control=new AbortController();running=control;
      input.readOnly=true;reset.disabled=true;checkButton.disabled=true;runButton.textContent='Stop';
      report.textContent='Preparing…';
      try{
        const r=await window.PythonPractice.run(input.value,mark?task.tests.map(t=>t.code):[],
          control.signal,text=>{report.textContent=text;});
        if(control.signal.aborted||!report.isConnected)return;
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
  return {render,tile,stop};
})();
