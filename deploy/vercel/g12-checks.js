'use strict';

// Optional help for the editable copy only. Nothing in this view sets a
// submission flag, awards a mark or becomes part of a synced draft.
window.G12Checks=(()=>{
  const scope={
    clauses:'Part (c) · Two facts',
    rules:'Parts (a) and (b) · Rule and goal',
    trace:'Load rows and total',
    program:'Stock and result'
  };
  function check(q,raw){
    if(!raw.trim())return {status:'limited',title:'Try the question first',hint:'Write an answer above to get feedback.'};
    switch(q.id){
      case 'clauses':case 'rules':return window.G12Logic.check(q.id,raw);
      case 'trace':return window.G12Trace.check(raw,q.code);
      case 'program':return window.G12Assembly.check(raw);
    }
  }
  function table(host,add,labels,cls){
    const view=add(host,'table',cls);
    const header=add(add(view,'thead'),'tr');
    for(const label of labels)add(header,'th','',label).scope='col';
    return add(view,'tbody');
  }
  function compare(host,add,ex){
    add(host,'p','sim-start','Starting stock '+ex.stock+' · Previous result '+ex.previous);
    const body=table(host,add,['At END','Expected','Yours'],'sim-compare');
    for(const [label,value,expected] of [['Stock',ex.actualStock,ex.expectedStock],['Result',ex.actualResult,ex.expectedResult]]){
      const row=add(body,'tr');
      add(row,'th','',label).scope='row';
      add(row,'td','',expected);
      const cell=add(row,'td',value===expected?'':'sim-diff',value);
      if(value!==expected)cell.setAttribute('aria-label',value+' differs from expected '+expected);
    }
  }
  function trace(host,add,report,raw){
    const box=add(host,'details','sim-trace');
    add(box,'summary','','Instruction trace');
    const draw=({steps,example,detail})=>{
      content.replaceChildren();
      add(content,'p','sim-key','After each instruction · 220 is stock, 221 is the result.');
      if(report.status==='pass'&&detail)add(content,'p','sim-key',detail);
      const body=table(content,add,['Line','Code','ACC','220','221'],'sim-steps');
      let last=example?{stock:example.stock,result:example.previous}:null;
      for(const step of steps){
        const row=add(body,'tr');
        add(row,'th','',step.line).scope='row';
        const op=add(row,'td','',step.op);
        if('comparison' in step)add(op,'small','',step.comparison?'Equal':'Not equal');
        if('jump' in step)add(op,'small','',step.jump?'Jump to '+step.jump:'No jump');
        for(const k of ['acc','stock','result']){
          const changed=last&&last[k]!==undefined&&step[k]!==last[k];
          add(row,'td',changed?'sim-changed':'',step[k]??'–');
        }
        last=step;
      }
    };
    if(report.status==='pass'){
      const choice=add(box,'select');
      choice.setAttribute('aria-label','Trace starting stock and previous result');
      const cases=[[1,0],[0,1],[99,1]];
      for(const [n,[stock,prior]] of cases.entries()){
        add(choice,'option','','Stock '+stock+' · Previous result '+prior).value=String(n);
      }
      choice.onchange=()=>draw(window.G12Assembly.run(raw,...cases[Number(choice.value)]));
    }
    const content=add(box,'div');
    draw(report);
  }
  function mount(q,{input,controls,result,add,button,onCheck,lineLink}){
    if(!Object.hasOwn(scope,q.id))return;
    const run=()=>{
      const raw=input.value;
      result.replaceChildren();
      const area=add(result,'div','library-check');
      let report;
      try{report=check(q,raw);}
      catch{
        report={status:'unavailable',title:'Check unavailable',hint:'Keep editing or submit as usual. Your teacher will review the answer.'};
      }
      area.dataset.status=report.status;
      const head=add(area,'div','check-head');
      add(head,'strong','',report.title);
      if(!lineLink?.(head,report.line))window.CodeCoach.lineLink(input,button,head,report.line);
      if(report.detail&&report.status!=='pass')add(area,'p','check-detail',report.detail);
      if(report.example&&report.status!=='pass')compare(area,add,report.example);
      add(area,'p','',report.hint);
      if(report.steps?.length)trace(area,add,report,raw);
      onCheck?.(report.status,report);
      result.scrollIntoView({block:'nearest'});
    };
    const action=button(controls,'small-btn','Check answer',run);
    const label=add(controls,'span','check-scope',scope[q.id]);
    label.id='check-scope';
    action.setAttribute('aria-describedby',label.id);
    input.onkeydown=e=>{
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();run();}
    };
  }
  return Object.freeze({mount});
})();
