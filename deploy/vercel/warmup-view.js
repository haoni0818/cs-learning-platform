'use strict';

// A public class example has no connection to homework versions or check-ins.
// A missed example can be corrected in the learner's own mistake book.
window.WarmupView=(()=>{
  function title(q){
    return q===6?'Reading positive values':q===7?'Reading negative values':window.WeekOne.items[q].topic;
  }
  function misses(state){
    const rows=[];
    for(let n=0;n<32;n++){
      const value=state.warmupMisses?.[n];
      if(typeof value==='boolean')rows.push({q:Math.floor(n/4),variant:n%4,corrected:value});
    }
    return rows.sort((a,b)=>Number(a.corrected)-Number(b.corrected));
  }
  function record(state,q,variant,right,save){
    const n=4*q+variant;
    const previous=state.warmupMisses;
    if(right&&typeof previous?.[n]!=='boolean')return null;
    if(previous?.[n]===right)return true;
    state.warmupMisses={...previous,[n]:right};
    try{if(save())return true;}catch{}
    if(previous)state.warmupMisses=previous;
    else delete state.warmupMisses;
    return false;
  }

  function render(host,{q,variant,state,save,marks,terms,add,button,check,close,change,back,skill,preview}){
    // Standalone skill examples have no homework ID, score or saved state.
    const items=skill?.items??window.Warmup.items[q];
    const item=items[variant];
    host.replaceChildren();
    const top=add(host,'div','warmup-head');
    add(top,'strong','',skill?'Quick practice':'Class warm-up');
    button(top,'small-btn',back,close);
    const question=add(host,'article','question');
    const header=add(question,'div','question-kicker');
    add(header,'span','eyebrow',(skill?.name??title(q))+' · Ex. '+(variant+1));
    if(!skill)marks.mount(header,{kind:'warmup',id:q,index:variant});
    const prompt=add(question,'h2');
    prompt.id='warmup-title';
    prompt.tabIndex=-1;
    terms(prompt,item.prompt);
    const form=add(question,'form');
    const field=add(form,'label','field');
    const input=add(field,'input');
    input.name='answer';input.autocomplete='off';input.spellcheck=false;
    input.autocapitalize='off';input.placeholder='Your answer';input.maxLength=32;
    input.setAttribute('aria-label','Your answer');
    if(item.format==='binary')input.inputMode='numeric';
    if(item.unit)add(field,'span','',item.unit);
    const error=add(form,'p','error');
    error.setAttribute('role','alert');
    const hint=add(form,'details');
    const tip=add(hint,'summary','','Hint');
    terms(add(hint,'p'),item.hint);
    let helped=false;
    const useHint=()=>{helped=true;tip.textContent='Hint used';};
    tip.onclick=()=>{if(!hint.open)useHint();};
    hint.ontoggle=()=>{if(hint.open)useHint();};
    add(form,'button','primary','Check answer').type='submit';
    const note=add(question,'p','warmup-note',skill?'Practice only · Your answer is not saved.':
      'Practice only · No score sent to your teacher.');
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.isConnected)return;
      let right;
      try{right=check(item,input.value);}
      catch(err){error.textContent=err.message;input.focus();return;}
      const result=skill?null:record(state,q,variant,right,save);
      const answer=window.RepairCoach.display(item,item.answer);
      form.remove();note.remove();
      const feedback=add(question,'div','feedback '+(right?'yes':'no'));
      feedback.setAttribute('role','status');
      add(feedback,'strong','',right?(helped?'Correct with a hint':'Correct'):'Answer · '+answer);
      terms(add(feedback,'p'),item.explanation);
      if(result!==null)add(feedback,'small','review-note',
        result?(right?'Corrected in Mistakes':'Saved to Mistakes'):'Practice only · Changes could not be saved.');
      const done=preview?null:button(question,'primary','Done',close);
      const more=button(question,preview?'primary':'exit','Try another example',()=>change((variant+1)%items.length));
      const next=done??more;
      next.focus({preventScroll:true});
      next.scrollIntoView({block:'nearest'});
    };
    prompt.focus({preventScroll:true});
    host.scrollTop=0;
  }
  return Object.freeze({render,title,misses});
})();
