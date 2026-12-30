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

  function mount(panel,course,key,back,returnLabel='‹ Worked answer',code=null,session=null,active=()=>true){
    if(code){
      if(course!=='g12'||key||typeof code.lesson!=='function')return;
    }else if(!W.focusOK(course,key))return;
    const tutor=add(panel,'section','wk-tutor');
    const top=add(tutor,'div','wk-bar');
    const live=()=>!session||(tutor.isConnected&&active());
    action(top,returnLabel,()=>{if(live())back();});
    add(top,'span','wk-kicker',course.toUpperCase()+' · PRIVATE PRACTICE');
    add(tutor,'h1','',code?code.title:W.focuses[course][key]);
    add(tutor,'p','wk-sub','Private practice stays here until you leave Weekly assignments or reload. It does not change your mark.');
    const area=add(tutor,'div','wk-box');
    const saved=session?.step;
    let n=saved?.seed??Math.floor(Math.random()*120);
    function begin(solo,resume){
      const seed=n++,task=code?code.lesson(seed,solo):lesson(key,seed,solo),steps=task.steps;
      function display(i,previous){
        // Rebuild methods from the same example. Never retain an entire
        // receipt, a DOM subtree or a callback into an earlier visit.
        const step=previous?{...previous}:{seed,solo,index:i,draft:'',tries:0};
        if(session)session.step=step;
        const current=()=>live()&&(!session||session.step===step);
        area.replaceChildren();
        const part=steps[i];
        add(area,'span','wk-kicker',solo?'TRY A FRESH QUESTION':'STEP '+(i+1)+' OF '+steps.length);
        if(!solo){
          const track=add(area,'div','wk-track');
          track.setAttribute('aria-hidden','true');
          steps.forEach((_,j)=>add(track,'span',j<i?'done':i===j?'current':''));
        }
        add(area,'p','wk-text wk-stem',task.prompt);
        if(!solo&&i){
          const done=add(area,'div','wk-history');
          for(const line of steps.slice(0,i))add(done,'p','wk-sub',line.method);
        }
        const input=field(area,part.question,'input',step.draft,80);
        input.oninput=()=>{if(current())step.draft=input.value.slice(0,80);};
        input.autocomplete='off';input.spellcheck=false;
        if(typeof part.value==='number'&&part.value>=0)input.inputMode=Number.isInteger(part.value)?'numeric':'decimal';
        if(part.unit)input.placeholder='Answer in '+part.unit;
        const announce=status(area),tips=add(area,'div'),bar=add(area,'div','wk-buttons');
        function message(text,error=false){
          step.text=text;step.error=error;announce(text,error);
        }
        const next=(label,run,primary=false)=>action(bar,label,()=>{if(current())run();},primary);
        let finished=false,helped=false;
        function reveal(){
          if(finished||helped)return;
          step.helped=helped=true;
          next(solo?'Show method':'Show this step',()=>finish(false));
        }
        function finish(correct){
          if(finished)return;
          step.correct=correct;finished=true;input.disabled=true;tips.replaceChildren();bar.replaceChildren();
          const mark=add(tips,'section',correct?'wk-notice':'wk-guide');
          if(solo){
            message(correct?(step.tries===1?'Correct on your first try.':'You corrected your answer.'):'Review the method, then try a new question.');
            for(const line of steps)add(mark,'p','',line.method);
            add(mark,'strong','','Answer · '+part.value+(part.unit?' '+part.unit:''));
            next('Try another question',()=>begin(true),true).focus();
            next('Practise step by step',()=>begin(false));
          }else{
            message(correct?'Correct.':'Use this step in the next calculation or trace.');
            add(mark,'strong','',part.method);
            const last=i===steps.length-1;
            next(last?'Try a fresh question →':'Next step',()=>last?begin(true):display(i+1),true).focus();
          }
        }
        function submit(){
          if(finished||!current())return;
          input.oninput();
          if(!input.value.trim()){message('Enter an answer first.',true);input.focus();return;}
          step.tries++;
          const result=check(part,input.value);
          if(result.ok){finish(true);return;}
          message(result.message,true);reveal();input.focus();
        }
        if(typeof step.correct==='boolean'){finish(step.correct);return;}
        next(solo?'Check answer':'Check step',submit,true);
        if(!solo)next('I need a hint',()=>{if(!finished){message(part.hint);reveal();input.focus();}});
        else next('Practise step by step',()=>begin(false));
        input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit();}};
        if(!solo){
          const zh=next('Hint in Chinese',()=>{message(part.zh);reveal();input.focus();});
          zh.lang='zh-CN';
        }
        if(step.helped)reveal();
        if(step.text)announce(step.text,step.error);
        input.focus();
      }
      display(resume?.index??(solo?steps.length-1:0),resume);
    }
    if(saved)action(top,'Start over',()=>{
      if(live()&&window.confirm('Start a new example and leave this practice attempt behind?'))begin(false);
    });
    begin(saved?.solo??false,saved);tutor.scrollIntoView({block:'start'});
  }
  return Object.freeze({mount,lesson,check});
})();
