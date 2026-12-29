'use strict';

// Every ID identifies a fixed authored example. No student work is used to
// generate questions. Dates come from the same Shanghai calendar as Today.
window.CasePractice=(()=>{
  const modes=['beat','exam'];
  const names={beat:'Beat the AI',exam:'Be the Examiner'};
  const cases=mode=>mode==='beat'?window.BeatCases:mode==='exam'?window.ExamCases:[];
  const key=(mode,id)=>mode[0]+id;
  const get=(mode,id)=>Number.isInteger(id)?cases(mode)[id]:undefined;
  const size=mode=>cases(mode).length;
  const history=(state,mode)=>window.ReasoningLog.rows(state,mode);
  const solved=(state,mode)=>history(state,mode).filter(row=>row.score===2).length;
  const answer=(mode,item)=>mode==='beat'?item.error??item.steps.length:
    item.points.filter(p=>p.line!==null).length;
  const limit=(mode,item)=>mode==='beat'?item.steps.length:item.points.length;
  function pending(state,mode,id){
    const value=state.reasoningPending?.[key(mode,id)];
    const item=get(mode,id);
    if(item&&Number.isInteger(value)&&value>=0&&value<=limit(mode,item))return value;
  }
  function next(state,mode,today,except){
    const rows=history(state,mode);
    const remaining=cases(mode).map((_,i)=>i).filter(i=>i!==except);
    const resume=remaining.find(i=>pending(state,mode,i)!==undefined);
    if(resume!==undefined)return resume;
    const queued=rows.filter(r=>r.id!==except&&r.score<2)
      .sort((a,b)=>a.day-b.day||a.id-b.id);
    if(queued[0]?.day<today)return queued[0].id;
    // A miss stays available immediately in Mistakes. Give the learner a
    // different situation before asking them to revisit it in the rotation.
    const fresh=remaining.filter(i=>!rows.some(r=>r.id===i));
    if(fresh.length){
      const previous=get(mode,except);
      return fresh.find(i=>get(mode,i).topic!==previous?.topic)??fresh[0];
    }
    return queued[0]?.id??null;
  }
  function misses(state){
    return modes.flatMap(mode=>history(state,mode).filter(r=>r.missed)
      .map(r=>({...r,mode,corrected:r.score===2})))
      .sort((a,b)=>a.corrected-b.corrected||b.day-a.day||a.id-b.id);
  }
  function hash(mode,id){
    return get(mode,id)?(mode==='beat'?'#beat-the-ai/':'#examiner/')+(id+1):null;
  }
  function parse(value){
    const match=/^#(beat-the-ai|examiner)(?:\/([1-9]|1[0-8]))?$/.exec(value);
    if(!match||match[0]!==value)return null;
    return {mode:match[1]==='beat-the-ai'?'beat':'exam',id:match[2]?Number(match[2])-1:undefined};
  }
  function update(state,mode,id,first,second,today,save){
    const item=get(mode,id);
    if(!item||!Number.isInteger(first)||first<0||first>limit(mode,item))return false;
    const prior=state.reasoning,unfinished=state.reasoningPending;
    const done=second!==undefined;
    const locked=pending(state,mode,id);
    if(done){
      if(locked!==first||!Number.isInteger(second)||!item.options[second])return false;
      if(!window.ReasoningLog.record(state,mode,id,today,first===answer(mode,item),second===item.key))return false;
    }else if(locked!==undefined)return false;
    const work={...unfinished};
    if(done)delete work[key(mode,id)];
    else work[key(mode,id)]=first;
    if(Object.keys(work).length)state.reasoningPending=work;
    else delete state.reasoningPending;
    try{if(save())return true;}catch{}
    if(prior===undefined)delete state.reasoning;else state.reasoning=prior;
    if(unfinished===undefined)delete state.reasoningPending;else state.reasoningPending=unfinished;
    return false;
  }
  function add(host,tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    host.append(node);
    return node;
  }
  function button(host,cls,text,action){
    const b=add(host,'button',cls,text);
    b.type='button';b.onclick=action;return b;
  }

  // The two activity tiles share a 72 by 60 illustration grid.
  function picture(host,mode){
    const ns='http://www.w3.org/2000/svg';
    const el=(p,tag,attrs)=>{
      const node=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      p.append(node);return node;
    };
    const svg=el(host,'svg',{viewBox:'0 0 72 60','aria-hidden':'true',class:'case-art'});
    const path=(d,fill)=>el(svg,'path',{d,fill});
    const rect=(x,y,width,height,rx,fill)=>el(svg,'rect',{x,y,width,height,rx,fill});
    const dot=(cx,cy,r,fill)=>el(svg,'circle',{cx,cy,r,fill});
    const ink='#124740';
    el(svg,'ellipse',{cx:36,cy:55,rx:27,ry:3.3,fill:'#173a3619'});
    if(mode==='beat'){
      rect(28,8,4,11,2,ink);dot(30,7,5,ink);dot(30,7,3,'#ffbf52');
      rect(2,24,9,14,4,'#efa73f');rect(51,24,9,14,4,'#efa73f');
      rect(7,15,48,32,13,ink);rect(12,19,38,23,10,'#11675e');
      rect(19,25,4,9,2,'#fff5cc');rect(36,25,4,9,2,'#fff5cc');
      path('M26 34Q30 39 34 34Q30 44 26 34','#fff5cc');
      path('M54 41L68 51Q72 58 64 57L50 45Z',ink);
      dot(49,35,14,'#e48823');dot(49,34,14,'#ffc549');dot(49,34,10,'#f8fff9');
      path('M47 27H51L50 35H48Z',ink);dot(49,38,1.8,ink);
    }else{
      rect(9,12,42,42,7,'#daa662');rect(9,9,42,42,7,'#f0bc68');
      rect(14,13,32,33,3,'#fffefa');rect(21,6,18,9,4,ink);dot(30,7,4,ink);dot(30,7,1.7,'#fff2d1');
      for(const y of [21,28,35])rect(19,y,18,3,1.5,'#bcd7ce');
      path('M51 13L61 19 44 43 33 48 34 37Z','#158575');
      path('M51 13L55 7Q58 4 61 6L66 10Q69 13 66 16L61 21Z','#ef845c');
      path('M50 15L53 11 63 18 60 22Z',ink);
      path('M34 37L44 43 33 48Z','#ffe0b5');path('M33 43L38 46 33 48Z',ink);
      dot(56,42,11,ink);dot(56,41,10,'#38a97b');
      path('M49.5 41L52 38.5 55 42 60 36.5 62.5 39 55 46Z','white');
    }
  }
  function options(host,state,today,launch){
    const group=add(host,'section','case-tiles');
    group.setAttribute('aria-label','Practice activities');
    for(const mode of modes){
      const id=next(state,mode,today);
      const count=solved(state,mode);
      const resume=id!==null&&pending(state,mode,id)!==undefined;
      const action=button(group,'case-tile '+mode,'',()=>launch(mode,id??0));
      action.dataset.case=mode;
      picture(action,mode);
      const text=add(action,'span','case-tile-text');
      add(text,'strong','',names[mode]);
      const label=resume?'Continue case '+(id+1):count?count+' / '+size(mode)+' solved':
        mode==='beat'?'Spot a mistake':'Mark an answer';
      add(text,'small','',label);
    }
    return group;
  }
  function describe(ref){
    const item=get(ref.kind,ref.id);
    return {ref,kind:ref.kind,type:names[ref.kind],topic:item.skill,prompt:item.prompt,action:'Open case'};
  }
  function mistakes(host,rows,launch){
    if(!rows.length)return;
    const group=add(host,'details','book-group case-misses');
    const count=rows.filter(row=>!row.corrected).length;
    group.open=!!count;
    add(group,'summary','',count?'Reasoning · '+count+' to retry':'Reasoning · All corrected');
    for(const {mode,id,corrected,score} of rows){
      const row=add(group,'article','mistake');
      const line=add(row,'div','book-line'),copy=add(line,'div');
      add(copy,'strong','',get(mode,id).skill);
      add(copy,'span','book-date',names[mode]+' · '+(corrected?'Corrected':score+' / 2'));
      const b=button(line,'small-btn',corrected?'Revisit':'Retry',()=>launch(mode,id));
      b.dataset.retryCase=key(mode,id);
    }
  }

  function notation(host,text){
    // Keep bit patterns legible and selectable without changing the text.
    for(const piece of text.split(/(\b[01]{4,16}\b)/g)){
      if(/^[01]{4,16}$/.test(piece))add(host,'span','case-word',piece);
      else if(piece)host.append(piece);
    }
  }
  function lines(host,item,beat,marked=false){
    const box=add(host,'div','case-sample');
    add(box,'strong','case-small',beat?'Simulated AI answer':'Sample answer');
    (beat?item.steps:item.lines).forEach((line,i)=>{
      const row=add(box,'div','case-line');
      if(marked){
        if(beat&&i===item.error)row.classList.add('is-flaw');
        if(!beat&&item.points.some(p=>p.line===i))row.classList.add('is-credit');
      }
      const num=add(row,'span','case-num',i+1);
      num.setAttribute('aria-label',(beat?'Step ':'Line ')+(i+1));
      notation(add(row,'span','case-line-text'),line);
    });
  }
  function label(mode,item,choice){
    if(mode==='beat')return choice===item.steps.length?'All steps correct':'Step '+(choice+1);
    return choice+' / '+item.points.length;
  }
  function response(host,mode,item,choice){
    const correct=answer(mode,item),yes=correct===choice;
    const bar=add(host,'div','case-verdict '+(choice===undefined?'':yes?'pass':'miss'));
    const line=mode==='exam'?'Sample answer · '+correct+' of '+item.points.length+' marks':
      item.error===null?'All steps are correct':'First error · Step '+(correct+1);
    add(bar,'strong','',line);
    if(choice!==undefined)add(bar,'span','',yes?(mode==='exam'?'You marked it correctly':'Correct decision'):
      mode==='exam'?'You awarded '+choice+(choice===1?' mark':' marks'):'You chose '+label(mode,item,choice));
    return bar;
  }

  // Describe what to look for without revealing the allocation or the key.
  const criteria=[
    ['What changes in the timing of measurements?', 'How does this affect the waveform captured?'],
    ['Describe how BCD represents this value.', 'Give its complete bit pattern.'],
    ['Decide whether the result fits.', 'Justify using the range or the sign.'],
    ['Show the change from A to C.', 'Give the denary code.', 'Give the eight-bit representation.'],
    ['Describe the representation.', 'Give a property of the circle.', 'Account for a smooth edge after scaling.'],
    ['Encode the B run correctly.', 'Encode the A runs in order.', 'Explain the boundary between runs.'],
    ['Consider the character set of ASCII.', 'Relate Unicode to both languages.'],
    ['Give the positive pattern.', 'Show the inversion.', 'Give the final signed word.'],
    ['Give the exact number of amplitude levels.', 'Relate the spacing of levels to rounding.'],
    ['Choose a suitable method.', 'Explain what is recovered.', 'Connect this to the program.'],
    ['Give one benefit when checking by hand.', 'Give another distinct benefit.'],
    ['Rule out a shorter code.', 'Give the minimum width.', 'State its exact capacity.'],
    ['Give the leading bit’s contribution.', 'Give the contribution of the remaining bits.', 'Calculate the total.'],
    ['State the seven-bit capacity.', 'State the eight-bit capacity.', 'Explain how an extra bit changes the count.'],
    ['Explain how the word is stored.', 'Explain how repeats are represented.', 'Account for one cost.'],
    ['Choose the larger file.', 'Give the difference in bytes.'],
    ['Count the samples.', 'Calculate the size in bits.', 'Convert to bytes.'],
    ['Explain how the dimensions affect pixel count.', 'Relate this to storage at the same colour depth.'],
  ];
  function choose(host,{question,choices,kind,cta,submit}){
    const form=add(host,'form','case-form');
    const group=add(form,'fieldset','case-choices '+kind);
    add(group,'legend','',question==='Choose one answer'?'Tick (✓) one box.':question);
    const list=add(group,'div','case-options');
    let selected;
    choices.forEach((text,index)=>{
      const opt=add(list,'label','case-option');
      const radio=add(opt,'input','');
      radio.type='radio';radio.name='decision';radio.value=String(index);
      radio.required=true;
      radio.onchange=()=>{
        if(!radio.checked)return;
        selected=index;
        confirm.disabled=false;
      };
      const mark=kind==='steps'?(index===3?'':index+1):kind==='marks'?index:'ABC'[index];
      const token=kind==='reasons'?add(opt,'span','case-token exam-tick'):add(opt,'span','case-token',mark);
      token.setAttribute('aria-hidden','true');
      if(kind==='steps'&&index===3){
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        const path=document.createElementNS(svg.namespaceURI,'path');
        svg.setAttribute('viewBox','0 0 24 24');
        path.setAttribute('d','M4 12L9.5 17.5 20 6.5');
        svg.append(path);token.append(svg);
      }
      const copy=add(opt,'span','case-choice-text');
      if(kind==='steps'&&index!==3)add(copy,'span','case-read','Step '+(index+1)+'. ');
      notation(copy,text);
    });
    const message=add(form,'p','error case-error');
    message.setAttribute('role','alert');
    const confirm=add(form,'button','primary',cta);
    confirm.disabled=true;
    confirm.type='submit';
    form.onsubmit=event=>{
      event.preventDefault();
      if(!form.isConnected||confirm.disabled||selected===undefined)return;
      confirm.disabled=true;
      if(!submit(selected)){
        message.textContent='Could not save this decision. Your choice is still here. Check your profile and try again.';
        confirm.disabled=false;
      }
    };
  }

  function result(host,{state,mode,id,first,second,exit,launch,day,source,persistent}){
    const item=get(mode,id);
    const rows=history(state,mode);
    const entry=rows.find(r=>r.id===id);
    const perfect=entry.score===2;
    const count=solved(state,mode);
    // Reopened cases only store an aggregate score. Never infer which
    // decision was wrong when the student's actual choices are unavailable.
    const correct=answer(mode,item);
    const headline=perfect?(entry.missed?'Case corrected':'Both decisions correct'):
      first===undefined?(entry.score?'One decision correct':'Review both decisions'):
      first===correct?'Check your reasoning':mode==='exam'?'You gave '+first+'. The sample earns '+correct+'.':
      item.error===null?'All steps are correct':'First mistake in step '+(correct+1);
    const top=add(host,'div','case-result '+(perfect?'perfect':'review'));
    const title=add(top,'h2','',headline);
    const score=add(top,'div','case-score');
    add(score,'span','','Your score');
    add(score,'strong','',entry.score+' / 2');
    title.setAttribute('aria-label',headline+'. Your score is '+entry.score+' out of 2.');
    const solution=add(host,'section','case-solution');
    add(solution,'strong','',second===item.key?'Your reasoning was right':'Correct reasoning');
    notation(add(solution,'p','case-best'),item.options[item.key]);
    notation(add(solution,'p',''),item.why);
    if(second!==undefined&&second!==item.key){
      const other=add(solution,'p','case-incorrect');
      other.append('You chose “');notation(other,item.options[second]);other.append('”');
    }
    response(host,mode,item,first);
    if(mode==='exam'){
      const guide=add(host,'div','case-rubric');
      for(const p of [...item.points].sort((a,b)=>Number(a.line!==null)-Number(b.line!==null))){
        const earned=p.line!==null;
        const row=add(guide,'div','case-point'+(earned?'':' case-gap'));
        add(row,'span',earned?'earned':'missing',earned?'+1':'0');
        const copy=add(row,'div','');
        add(copy,'strong','',(earned?'Line '+(p.line+1)+' · ':'Missing from the sample · ')+p.label);
        add(copy,'p','',p.why);
      }
    }else{
      const line=item.error===null?'The method is sound.':item.steps[item.error];
      if(item.error!==null)notation(add(host,'p','case-fault'),line);
    }
    const details=add(host,'details','case-revisit');
    add(details,'summary','','See the original question');
    const prompt=add(details,'p','',item.prompt);
    window.ExamLayout?.preview(prompt);
    lines(details,item,mode==='beat',true);
    const note=!persistent?'Practice only · Changes will not be saved.':
      perfect?count+' / '+size(mode)+' cases solved':'Saved in Mistakes · Retry when ready';
    add(host,'p','case-stats',note+(entry.first!==entry.score?' · First try '+entry.first+' / 2':''));
    const following=next(state,mode,day(),id);
    if(following!==null&&source==='skills'){
      const resume=pending(state,mode,following)!==undefined;
      const retry=rows.some(r=>r.id===following&&r.score<2);
      button(host,'primary',resume?'Continue case':retry?'Retry a missed case':'Next case',()=>launch(mode,following));
    }else if(count===size(mode)&&source==='skills'){
      button(host,'primary','Review next case',()=>launch(mode,(id+1)%size(mode)));
    }else{
      button(host,'primary',source==='today'?'Back to today':source==='mistakes'?'Back to Mistakes':source==='saved'?'Back to Saved':'Back to practice',exit);
    }
  }

  function render(host,options){
    const {state,mode,id,source,exit,marks,terms,day,save}=options;
    const item=get(mode,id),beat=mode==='beat';
    const panel=add(host,'section','lesson case-panel '+mode);
    const top=add(panel,'div','case-bar');
    const back=source==='today'?'Today':source==='mistakes'?'Mistakes':source==='saved'?'Saved':'Practice';
    button(top,'exit','‹ '+back,exit);
    add(top,'strong','',names[mode]);
    marks.mount(top,{kind:mode,id},{compact:true,label:item.skill});
    const progress=add(panel,'div','case-progress');
    progress.setAttribute('role','progressbar');
    progress.setAttribute('aria-label','Decisions made');
    progress.setAttribute('aria-valuemin','0');
    progress.setAttribute('aria-valuemax','2');
    add(progress,'i','');add(progress,'i','');
    const stage=add(panel,'div','case-stage');
    function draw(first,second,review=false){
      stage.replaceChildren();
      const follow=first!==undefined,done=review||second!==undefined;
      const step=done?2:follow?1:0;
      progress.setAttribute('aria-valuenow',String(step));
      [...progress.children].forEach((node,i)=>node.classList.toggle('lit',step>i));
      if(done){
        options.showResult();
        result(stage,{...options,first,second});
      }else{
        const meta=add(stage,'div','case-meta');
        add(meta,'span','eyebrow',item.skill);
        add(meta,'span','','Case '+(id+1)+' / '+size(mode));
        const prompt=add(stage,'h2','case-prompt');
        terms(prompt,item.prompt);
        if(follow)stage.prepend(response(stage,mode,item,first));
        if(!beat||follow)lines(stage,item,beat,follow);
        if(!beat&&!follow){
          const tips=add(stage,'details','case-guide');
          add(tips,'summary','','Marking criteria · '+item.points.length+' marks');
          const list=add(tips,'ul','');
          for(const point of criteria[id])add(list,'li','',point);
        }
        const question=follow?item.ask:beat?'Where is the first mistake?':'How many marks would you award?';
        const choices=follow?item.options:beat?[...item.steps,'All steps are correct']:
          Array.from({length:item.points.length+1},(_,i)=>i+(i===1?' mark':' marks'));
        const cta=follow?'Check reasoning':beat?'Check answer':'Check my mark';
        choose(stage,{question,choices,kind:follow?'reasons':beat?'steps':'marks',cta,submit:value=>{
          const a=follow?first:value,b=follow?value:undefined;
          if(!update(state,mode,id,a,b,day(),save))return false;
          draw(a,b);
          return true;
        }});
        if(!follow)add(stage,'p','case-stats',beat?'Simulated AI solution · It could be correct.':
          'Original example · Practice marking guide');
      }
      const focus=stage.querySelector('.case-result h2, .case-verdict, h2');
      focus.tabIndex=-1;
      focus.focus({preventScroll:true});
      if(window.scrollY>panel.offsetTop)panel.scrollIntoView({block:'start',behavior:'instant'});
    }
    const locked=pending(state,mode,id);
    const review=options.restore&&locked===undefined&&history(state,mode).some(row=>row.id===id);
    draw(locked,undefined,review);
  }
  return Object.freeze({names,get,hash,parse,answer,next,update,misses,mistakes,describe,options,render,criteria,choose});
})();
