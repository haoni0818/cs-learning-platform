'use strict';
// Worked-example layers (Phase 2): a new skill is taught before it is
// tested — full worked example first, then a completion example with
// the final step left blank, then independent practice with the
// example folded away. The scaffold level follows the same evidence
// states as the mastery map (unseen / completed / corrected /
// independent / delayed), so support fades exactly as evidence grows.
// Shared by school + public like mastery-map.js. Presentation only:
// no grading, scheduling or hint rules change, and viewing an example
// never counts as a hint on the question being answered. Examples are
// always a *different* item from the same skill, reusing the existing
// prompt/answer/explanation data — never the current question, whose
// answer must stay hidden until the learner attempts it.
window.WorkedExample=(()=>{
  const LEVELS={
    worked:{label:'Worked example',
      note:'Study this example first — then try the question below on your own.'},
    completion:{label:'Complete the example',
      note:'Fill in the final step yourself, then try the question below.'},
    independent:{label:'Worked example (optional)',
      note:'Try independently first — open this only if you get stuck.'},
  };
  // Evidence state (or mastery-map display key) -> scaffold level.
  // Unknown / unseen gets the full example: teach before testing.
  function levelFor(state){
    if(state==='independent'||state==='delayed'||state==='mastered')
      return 'independent';
    if(state==='completed'||state==='corrected'||state==='learning')
      return 'completion';
    return 'worked';
  }
  // First usable example from the same skill that is not the current
  // question. Different variants can still share a prompt or answer
  // (reversed operands, repeated codes), so those are excluded too:
  // an example must never reveal the answer being attempted. Returns
  // null when nothing safe remains, so callers show nothing.
  const norm=value=>String(value??'').trim().toLowerCase()
    .replace(/\s+/g,' ');
  function pickExample(items,excludeIndex){
    if(!Array.isArray(items))return null;
    const current=items[excludeIndex]||{};
    for(let i=0;i<items.length;i++){
      const item=items[i];
      if(i===excludeIndex||!item||typeof item.prompt!=='string'||
        !item.prompt.trim()||typeof item.explanation!=='string'||
        !item.explanation.trim())continue;
      if(norm(item.prompt)===norm(current.prompt))continue;
      if(current.answer!==undefined&&current.answer!==null&&
        norm(item.answer)===norm(current.answer))continue;
      return {index:i,item};
    }
    return null;
  }
  // Split an explanation into steps (lines, then sentences) so the
  // completion level can blank the final step. Conservative: decimal
  // points and abbreviations without a following space stay intact.
  function stepsOf(text){
    return String(text||'').split(/\n+/)
      .flatMap(line=>line.split(/(?<=[.!?])\s+(?=[A-Z0-9(])/))
      .map(step=>step.trim()).filter(Boolean);
  }
  // {shown, hidden} with the last step held back, or null when the
  // explanation is a single step (masking it would hide everything).
  function maskLastStep(text){
    const steps=stepsOf(text);
    if(steps.length<2)return null;
    return {shown:steps.slice(0,-1).join(' '),hidden:steps[steps.length-1]};
  }
  // Render one example card. `example` is {prompt, answer?, explanation}
  // (answer optional: notes examples carry it inside the text).
  // add(parent,tag,cls,value) and button(host,label,cls,fn) follow the
  // notes.js convention; terms(el,text) optionally renders rich text.
  function render(host,{level,example,add,button,terms,formatAnswer}={}){
    if(!host||!example||typeof example.prompt!=='string')return null;
    const meta=LEVELS[level]||LEVELS.worked;
    const text=(parent,tag,cls,value)=>{
      const el=add(parent,tag,cls,terms?undefined:value);
      if(terms)terms(el,value);
      return el;
    };
    const answerText=example.answer===undefined||example.answer===null?null:
      'Answer: '+(formatAnswer?formatAnswer(example):example.answer);
    const body=parent=>{
      text(parent,'p','we-prompt',example.prompt);
      if(answerText)add(parent,'p','we-answer',answerText);
      if(example.explanation)text(parent,'p','we-why',example.explanation);
    };
    if(level==='independent'){
      const card=add(host,'details','we-card we-independent');
      add(card,'summary','we-title',meta.label);
      add(card,'p','we-note',meta.note);
      body(card);
      return card;
    }
    const card=add(host,'section','we-card we-'+level);
    card.setAttribute('aria-label',meta.label);
    add(card,'h4','we-title',meta.label);
    add(card,'p','we-note',meta.note);
    if(level==='completion'){
      text(card,'p','we-prompt',example.prompt);
      const masked=maskLastStep(example.explanation);
      // Some explanations state the answer before the final sentence;
      // masking then gives the game away, so fold instead.
      const leaks=masked&&example.answer!==undefined&&
        example.answer!==null&&String(example.answer).trim()&&
        masked.shown.includes(String(example.answer).trim());
      if(masked&&!leaks){
        text(card,'p','we-why',masked.shown);
        add(card,'p','we-blank','Final step: ____________________');
        const input=add(card,'input','we-attempt');
        input.setAttribute('aria-label','Your final step for the example');
        input.placeholder='Write the final step…';
        const reveal=button(card,'Reveal final step','we-reveal',()=>{
          if(!input.value.trim()){input.focus();
            input.placeholder='Write something first — even a guess.';return;}
          const shown=text(card,'p','we-why we-revealed',masked.hidden);
          shown.setAttribute('tabindex','-1');
          if(answerText)add(card,'p','we-answer',answerText);
          input.disabled=true;reveal.remove();
          shown.focus({preventScroll:true});
        });
      }else{
        // Single-step explanation: fold it instead of masking all of it.
        const fold=add(card,'details','we-fold');
        add(fold,'summary','','Show the worked solution');
        if(answerText)add(fold,'p','we-answer',answerText);
        if(example.explanation)text(fold,'p','we-why',example.explanation);
      }
      return card;
    }
    body(card);
    return card;
  }
  return {LEVELS,levelFor,pickExample,stepsOf,maskLastStep,render};
})();
