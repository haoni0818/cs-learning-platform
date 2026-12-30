'use strict';

// Practice begins only on the student's released receipt. The practice
// examples are separate from the teacher's assessment bank. No account,
// submission, student answer or class record is needed to run a lesson.
window.WeeklyPractice=(()=>{
  const W=window.Weekly,{add,action,field,status}=W;
  const {lesson}=window.WeeklyExamples;

  // Only a number with the expected unit or a short ordered trace is
  // accepted. Never evaluate expressions or execute submitted code.
  function check(part,raw){
    const text=raw.trim().replace(/[０-９Ａ-Ｚａ-ｚ，．（）－]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/^−/,'-');
    let value;
    if(typeof part.value==='number'){
      const parsed=text.match(/^(-?(?:\d+|\d{1,3}(?:,\d{3})+))(?:\.(\d{1,6}))?\s*([a-zA-Z]+)?$/);
      if(!parsed)return {message:'Enter a number. Put your calculation on paper.'};
      const unit=parsed[3];
      const normal=u=>u.toLowerCase().replace(/^(bit|byte|pixel|second)s$/,'$1');
      if(unit&&normal(unit)!==normal(part.unit)&&!(part.unit==='seconds'&&unit==='s'))
        return {message:part.unit?'Check the unit. Give your answer in '+part.unit+'.':'Enter the number only.'};
      value=Number(parsed[1].replaceAll(',','')+'.'+(parsed[2]||'0'));
    }else{
      const cleaned=text.replace(/^\(([^()]*)\)$/,'$1').trim();
      value=cleaned.split(/\s*,\s*|\s+/).join(', ').toLowerCase();
    }
    const matches=x=>value===(typeof x==='string'?x.toLowerCase():x);
    if(matches(part.value))return {ok:true};
    const traps=part.traps.filter(([x])=>matches(x));
    return {message:traps.length===1?traps[0][1]:part.hint};
  }

  function mount(panel,course,key,back,returnLabel='‹ Worked answer',code=null){
    if(code){
      if(course!=='g12'||key||typeof code.lesson!=='function')return;
    }else if(!W.focusOK(course,key))return;
    const tutor=add(panel,'section','wk-tutor');
    const top=add(tutor,'div','wk-bar');
    action(top,returnLabel,back);
    add(top,'span','wk-kicker',course.toUpperCase()+' · PRIVATE PRACTICE');
    add(tutor,'h1','',code?code.title:W.focuses[course][key]);
    add(tutor,'p','wk-sub','These answers stay on this page. They do not change your homework mark.');
    const area=add(tutor,'div','wk-box');
    let n=Math.floor(Math.random()*120);
    function begin(solo){
      const task=code?code.lesson(n++,solo):lesson(key,n++,solo),steps=task.steps;
      const history=[];
      function display(i){
        area.replaceChildren();
        const part=steps[i];
        add(area,'span','wk-kicker',solo?'TRY A FRESH QUESTION':'STEP '+(i+1)+' OF '+steps.length);
        if(!solo){
          const track=add(area,'div','wk-track');
          track.setAttribute('aria-hidden','true');
          steps.forEach((_,j)=>add(track,'span',j<i?'done':i===j?'current':''));
        }
        add(area,'p','wk-text wk-stem',task.prompt);
        if(history.length){
          const done=add(area,'div','wk-history');
          for(const line of history)add(done,'p','wk-sub',line);
        }
        const input=field(area,part.question,'input','',80);
        input.autocomplete='off';input.spellcheck=false;
        if(typeof part.value==='number'&&part.value>=0)input.inputMode=Number.isInteger(part.value)?'numeric':'decimal';
        if(part.unit)input.placeholder='Answer in '+part.unit;
        const message=status(area),tips=add(area,'div'),bar=add(area,'div','wk-buttons');
        let finished=false,helped=false,tries=0;
        function reveal(){
          if(finished||helped)return;
          helped=true;
          action(bar,solo?'Show method':'Show this step',()=>finish(false));
        }
        function finish(correct){
          if(finished)return;
          finished=true;input.disabled=true;tips.replaceChildren();bar.replaceChildren();
          const mark=add(tips,'section',correct?'wk-notice':'wk-guide');
          if(solo){
            message(correct?(tries===1?'Correct on your first try.':'You corrected your answer.'):'Review the method, then try a new question.');
            for(const line of steps)add(mark,'p','',line.method);
            add(mark,'strong','','Answer · '+part.value+(part.unit?' '+part.unit:''));
            action(bar,'Try another question',()=>begin(true),true).focus();
            action(bar,'Practise step by step',()=>begin(false));
          }else{
            message(correct?'Correct.':'Use this step in the next calculation or trace.');
            add(mark,'strong','',part.method);
            history.push(part.method);
            const last=i===steps.length-1;
            action(bar,last?'Try a fresh question →':'Next step',()=>last?begin(true):display(i+1),true).focus();
          }
        }
        function submit(){
          if(finished)return;
          if(!input.value.trim()){message('Enter an answer first.',true);input.focus();return;}
          tries++;
          const result=check(part,input.value);
          if(result.ok){finish(true);return;}
          message(result.message,true);reveal();input.focus();
        }
        action(bar,solo?'Check answer':'Check step',submit,true);
        if(!solo)action(bar,'I need a hint',()=>{if(!finished){message(part.hint);reveal();input.focus();}});
        else action(bar,'Practise step by step',()=>begin(false));
        input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit();}};
        if(!solo){
          const zh=action(bar,'Hint in Chinese',()=>{message(part.zh);reveal();input.focus();});
          zh.lang='zh-CN';
        }
        input.focus();
      }
      display(solo?steps.length-1:0);
    }
    begin(false);tutor.scrollIntoView({block:'start'});
  }
  return Object.freeze({mount,lesson,check});
})();
