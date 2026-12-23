'use strict';

window.StudioRemixView=(()=>{
  function heading(panel,api,title,back){
    const {add,button,exit,topics,skill,index}=api;
    const bar=add(panel,'div','case-bar remix-bar');
    button(bar,'exit',back,exit);
    add(bar,'strong','',title);
    const unit=topics[Math.floor(skill/4)]?.skills?.[skill%4];
    const original=unit?.items?.[index];
    if(!original){
      add(panel,'p','remix-note','This question is unavailable. Please choose another question.');
      return;
    }
    add(panel,'div','eyebrow remix-topic',unit.name);
    return original;
  }

  // The school host decides whether a private review channel is available.
  // A draft stays in this field until the author explicitly submits it.
  function suggestion(panel,{add,suggest,skill,index},original,getStyle){
    const section=add(panel,'details','remix-suggestion');
    add(section,'summary','','Suggest my own wording');
    const form=add(section,'form','');
    const label=add(form,'label','remix-label');
    add(label,'span','','Rewrite the question for your teacher');
    const input=add(label,'textarea','');
    input.rows=5;
    input.maxLength=360;
    input.autocomplete='off';
    input.spellcheck=false;
    const base=original.prompt.replace(/\s+/g,' ').trim();
    input.value=base;
    const range=add(form,'small','remix-range');
    add(form,'p','remix-note','Include all the facts in the question. Keep the answer unchanged. Leave out names, account codes, links and contact details. Your teacher must approve the wording before your classmates can see it.');
    const status=add(form,'p','remix-status');
    status.setAttribute('role','status');
    const submit=add(form,'button','secondary','Send for teacher review');
    submit.type='submit';
    input.oninput=()=>{
      range.textContent=input.value.length+' / 360';
      status.textContent='';
    };
    input.oninput();
    form.onsubmit=async event=>{
      event.preventDefault();
      if(submit.disabled||!form.isConnected)return;
      const text=input.value;
      if(text.length<12||text.length>360){
        status.textContent='Use 12 to 360 characters.';input.focus();return;
      }
      if(text!==text.trim()||/[\r\n]/.test(text)||!/[a-z]/i.test(text)){
        status.textContent='Use one line with letters and no spaces at either end.';input.focus();return;
      }
      if(text===base){
        status.textContent='Make a change before sending.';input.focus();return;
      }
      const style=getStyle();
      const recipe='2/'+skill+'/'+index+'/'+style;
      if(!window.ClassCloud?.validProposal?.(recipe,text)){
        status.textContent='Check the wording. Remove personal details, account codes and links before sending.';input.focus();return;
      }
      submit.disabled=true;input.readOnly=true;status.textContent='Sending…';
      let sent=false;
      try{sent=await suggest(text,style)===true;}catch{}
      if(!form.isConnected)return;
      if(sent){
        submit.hidden=true;status.classList.add('sent');
        status.textContent='Sent for teacher review.';
      }else{
        submit.disabled=false;input.readOnly=false;
        status.textContent='Could not send your suggestion. Your wording is still here. Try again.';
      }
    };
  }

  function edit(panel,api){
    const {topics,skill,index,share,add,button,terms,suggest}=api;
    const original=heading(panel,api,'Improve a question','‹ Back');
    if(!original)return;
    const source=add(panel,'section','remix-source');
    add(source,'strong','','Original question');
    terms(add(source,'p','remix-copy'),original.prompt);
    const picker=add(panel,'div','remix-picker');
    picker.setAttribute('role','group');
    picker.setAttribute('aria-label','Question style');
    let style=api.style===1?1:0;
    const choices=['Concise','Step by step'].map((title,i)=>button(picker,'',title,()=>{
      style=i;render();
    }));
    const revised=add(panel,'section','remix-revised');
    add(revised,'strong','','Your version');
    const text=add(revised,'p','remix-copy');
    text.setAttribute('aria-live','polite');
    const preview=button(panel,'primary','Preview changes',()=>share(style));
    function render(){
      const item=window.StudioRemix.make(topics,skill,index,style);
      choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',style===i));
      terms(text,item?.prompt||'This version is unavailable. Try the other style.');
      preview.disabled=!item?.prompt;
    }
    render();
    add(panel,'p','remix-note','The answer stays the same. The original question stays in the bank.');
    if(typeof suggest==='function')suggestion(panel,api,original,()=>style);
  }

  function play(panel,api){
    const {topics,skill,index,style,add,terms,check,finish,preview,custom}=api;
    const original=heading(panel,api,preview?'Your preview':'Question remix',preview?'‹ Edit':'‹ Back');
    if(!original)return;
    const version=window.StudioRemix.make(topics,skill,index,style);
    if(!version?.prompt){
      add(panel,'p','remix-note','This version is unavailable. Please choose another question.');
      return;
    }
    const item={...original,...version,answer:original.answer,unit:original.unit,format:original.format};
    if(typeof custom==='string'&&custom.trim())item.prompt=custom.trim();
    terms(add(panel,'h2','case-prompt remix-copy'),item.prompt);
    const form=add(panel,'form','remix-answer');
    const field=add(form,'label','field');
    const input=add(field,'input','');
    input.setAttribute('aria-label','Your answer');
    input.placeholder='Your answer';
    input.maxLength=32;
    input.autocomplete='off';input.autocapitalize='off';input.spellcheck=false;
    input.setAttribute('autocorrect','off');
    if(original.format==='binary')input.inputMode='numeric';
    if(original.unit)add(field,'span','',original.unit);
    const error=add(form,'p','error');
    error.setAttribute('role','alert');
    input.oninput=()=>{error.textContent='';};
    const hint=add(form,'details','remix-hint');
    add(hint,'summary','','Hint');
    terms(add(hint,'p','remix-copy'),item.hint);
    const submit=add(form,'button','primary','Check answer');
    submit.type='submit';
    form.onsubmit=event=>{
      event.preventDefault();
      if(!form.isConnected||submit.disabled)return;
      const raw=input.value;
      let correct;
      try{correct=check(original,raw);}
      catch(e){error.textContent=e.message;input.focus();return;}
      submit.disabled=true;
      form.remove();
      const block=add(panel,'div','feedback '+(correct?'yes':'no'));
      block.setAttribute('role','status');
      if(correct){
        add(block,'strong','','Correct');
        terms(add(block,'p','remix-copy'),item.explanation);
      }else{
        const coach=window.RepairCoach;
        const answer=coach.normalise(original,raw);
        const code=coach.match(skill,index,answer);
        coach.feedback(block,{id:skill,index,item,answer,code},api);
      }
      finish(correct,item,raw,add(panel,'div','remix-finish'));
    };
  }

  return Object.freeze({edit,play});
})();
