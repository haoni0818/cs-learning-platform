'use strict';

// Only the bank key and the validated response are used for the comparison.
// Match a pattern, never infer what a student was thinking from one number.
window.RepairCoach=((data)=>{
  const checks=[...window.RepairBits,...window.RepairMedia];
  function normalise(q,raw){
    let v=raw.normalize('NFKC').replaceAll('−','-').trim();
    if(q.format==='letter'){
      if(!/^[a-zA-Z]$/.test(v))throw Error('Enter one letter using the correct case.');
      return v;
    }
    if(['binary','hex'].includes(q.format)){
      const bin=q.format==='binary';
      const valid=bin?/^(?:0b)?[01](?: *[01])*$/i:/^(?:0x)?[0-9a-f]+$/i;
      const digits=v.replace(bin?/^0b/i:/^0x/i,'').replaceAll(' ','');
      if(!valid.test(v)||digits.length!==q.answer.length)throw Error('Enter '+q.answer.length+' '+(bin?'binary':'hexadecimal')+' digits, including any leading zeros.');
      return digits.toUpperCase();
    }
    if(q.unit==='%')v=v.replace(/ *%$/,'');
    if(!/^[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,3}(?: [0-9]{3})+)(?:\.0+)?$/.test(v))throw Error('Enter a whole number without units.');
    const digits=v.replace(/[ ,]/g,'').replace(/\.0+$/,'');
    const n=Number(digits);
    return Number.isSafeInteger(n)?String(n):digits;
  }
  function row(id,index){
    if(!Number.isInteger(id)||!Number.isInteger(index))return;
    return data?.matches[id]?.[index];
  }
  function valid(id,index,code){
    const candidates=row(id,index);
    return !!candidates&&typeof code==='string'&&Object.hasOwn(data.guides,code)&&
      Object.values(candidates).includes(code);
  }
  function match(id,index,answer){
    const candidates=row(id,index);
    if(!candidates||typeof answer!=='string'||!Object.hasOwn(candidates,answer))return;
    const code=candidates[answer];
    if(valid(id,index,code))return code;
  }
  function exercise(id,index,code){
    if(!row(id,index))return;
    const group=window.GuestRecall.operationGroup(id,index);
    const next=group&&window.RepairRegisters?.[id+'/'+(group===1?16:20)];
    if(next)return valid(id,index,code)?{...next,tip:data.guides[code].tip}:next;
    if(valid(id,index,code)){
      const guide=data.guides[code];
      if(id===14&&group===2&&code==='raw_pixel_count')
        return {...window.RepairSizes[2],title:guide.title,tip:guide.tip};
      return guide;
    }
    if(id===0&&index>=9)return window.RepairSizes[0];
    if(id===14&&group)return window.RepairSizes[group];
    return checks[id];
  }
  function display(item,value){
    if(item.format==='binary'&&/\bBCD\b/.test(item.prompt)&&value.length%4===0)return value.replace(/(.{4})(?=.)/g,'$1 ');
    if(item.format!=='denary'||!item.unit||item.unit==='denary')return value;
    return value+(item.unit==='%'?'':' ')+item.unit;
  }
  // Land at the answer, even when a long explanation or optional exercise
  // would put the Continue button a full screen below it.
  function focusFeedback(block){
    block.tabIndex=-1;
    block.focus({preventScroll:true});
    const height=window.visualViewport?.height||window.innerHeight;
    block.scrollIntoView({block:block.offsetHeight>height*.8?'start':'nearest'});
  }
  function solution(block,item,{right,used,answer},{add,terms}){
    add(block,'strong','',right?(used?'Correct with a hint':'Correct'):'Correct answer');
    const key=add(block,'p','fb-answer',display(item,item.answer));
    window.ExamLayout?.answer(key,item);
    terms(add(block,'p','fb-why'),item.explanation);
    if(!right&&answer!==undefined) {
      const miss=add(block,'p','fb-picked','Your answer: '+display(item,answer));
      window.ExamLayout?.answer(miss,item);
    }
  }

  // This is an optional, separate question. It never calls the grading,
  // saving or navigation handlers for the original attempt.
  function step(host,q,{add,button,terms},label){
    const wrap=add(host,'details','repair-step');
    const caption=add(wrap,'summary','',label||'Try one quick check');
    const body=add(wrap,'div','repair-inner');
    const draw=question=>drawCheck(body,caption,question,{add,button,terms});
    if(!Number.isInteger(q.ref))return draw(q);
    // Incorrect answers and explanations are already on screen. Only
    // request the extra question if the learner chooses to practise.
    let loading=false;
    const open=async()=>{
      if(!wrap.open||loading)return;
      loading=true;
      body.replaceChildren();
      const status=add(body,'p','repair-note','Loading quick check…');
      status.setAttribute('role','status');
      let question;
      try{
        question=(await window.ChoiceChecks.load())[q.ref];
        if(!question)throw Error('Missing quick check');
      }catch{
        loading=false;
        status.textContent='Could not load this extra question. Your result is unchanged.';
        button(body,'small-btn','Try again',open);
        return;
      }
      wrap.ontoggle=null;
      body.replaceChildren();
      draw(question);
    };
    wrap.ontoggle=open;
  }

  function drawCheck(body,caption,q,{add,button,terms}){
    const prompt=add(body,'p','repair-prompt');
    if(terms)terms(prompt,q.prompt,q.listing===true);
    else if(window.ExamLayout)window.ExamLayout.render(prompt,q.prompt);
    else prompt.textContent=q.prompt;
    const long=q.options.some(option=>option.length>25);
    const choices=add(body,'div',long?'repair-choices repair-choices-long':'repair-choices');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label',q.prompt);
    const note=add(body,'div','repair-note');
    note.setAttribute('role','status');
    const controls=q.options.map((option,i)=>button(choices,'repair-option',option,()=>{
      if(controls[i].disabled)return;
      const right=i===q.key;
      for(const [j,el] of controls.entries()){
        el.disabled=true;
        if(j===i)el.classList.add('is-picked');
        if(j===q.key)el.classList.add('is-answer');
        else if(!right)el.classList.add('is-miss');
      }
      caption.textContent='Quick check complete';
      const key=add(note,'strong','fb-answer',(right?'Correct · ':'Correct answer · ')+q.options[q.key]);
      window.ExamLayout?.option(key,q.prompt);
      const reason=add(note,'p','fb-why');
      if(terms)terms(reason,q.why);
      else reason.textContent=q.why;
      focusFeedback(note);
    }));
    for(const option of controls)window.ExamLayout?.option(option,q.prompt);
  }

  function compare(block,item,answer,helpers){
    const {add}=helpers;
    const strip=add(block,'div','repair-compare');
    const digits=['binary','hex'].includes(item.format)&&answer.length===item.answer.length;
    if(digits){
      const positions=Array.from(answer,(_,i)=>i).filter(i=>answer[i]!==item.answer[i]);
      strip.setAttribute('role','group');
      strip.setAttribute('aria-label','Different digits from the left · '+positions.map(i=>i+1).join(', '));
    }
    for(const [label,value] of [['Correct answer',item.answer],['Your answer',answer]]){
      const cell=add(strip,'div','repair-value');
      add(cell,'span','',label);
      if(!digits){
        add(cell,'strong','',display(item,value));continue;
      }
      const word=add(cell,'strong','repair-word');
      for(const [i,digit] of Array.from(value).entries()){
        if(i&&i%4===0&&item.format==='binary'&&/\bBCD\b/.test(item.prompt))word.append(' ');
        if(answer[i]===item.answer[i])word.append(digit);
        else add(word,'mark','',digit);
      }
    }
  }

  function feedback(block,{id,index,item,answer,code},helpers){
    const {add,terms}=helpers;
    const q=exercise(id,index,code);
    if(!q)return false;
    block.classList.add('repair-feedback');
    if(answer!==undefined)compare(block,item,answer,helpers);
    else {
      const value=add(block,'strong','repair-answer fb-answer','Correct answer · '+display(item,item.answer));
      window.ExamLayout?.answer(value,item);
    }
    if(q.tip&&answer!==undefined)add(block,'p','repair-tip',q.tip);
    terms(add(block,'p','repair-working fb-why'),item.explanation);
    step(block,q,helpers,answer===undefined&&q.title?'Quick check · '+q.title:'');
    return true;
  }
  function revisit(host,id,index,code,helpers){
    const q=exercise(id,index,code);
    if(!q)return;
    step(host,q,helpers,q.title?'Quick check · '+q.title:'');
  }
  return Object.freeze({normalise,match,valid,exercise,display,compare,feedback,revisit,step,solution,focusFeedback});
})(/*CHAPTER_ONE_COACHING*/null);
