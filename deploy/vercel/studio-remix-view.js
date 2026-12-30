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

  // Catch missing givens, not meaning. The author and teacher still need to
  // check that the wording asks the same question with the same answer.
  function givens(skill,base,text){
    if(skill===17||skill===18||skill===19){
      const channels=skill===19?'one':'two';
      const count=skill===19?'1':'2';
      const explicit=new RegExp('\\b(?:'+channels+'|'+count+')[ -]+channels?\\b','i');
      if(!explicit.test(text))return 'State the channel count explicitly ('+channels+' channel'+(skill===19?'':'s')+').';
      text=text.replace(explicit,'');
    }
    const values=s=>(s.replace(/\u2212/g,'-').match(/[+-]?\d+/g)||[]).sort().join(' ');
    if(values(base)!==values(text))return 'Keep the original numbers and signs. Write each value in digits.';
    if(skill===0){
      if(/kB\b/.test(base)){
        if(!/KiB\b/.test(text)||!/kB\b/.test(text))return 'Keep both units, KiB and kB.';
      }else if(!/\d\s*bytes\b/i.test(text)||!/\bKiB\b/.test(text)||/\bkB\b/.test(text)){
        return 'Keep the file size in bytes and ask for KiB.';
      }
    }
    if(skill===14&&base.includes('Ignore metadata, padding and compression.')){
      const unit=base.includes('in bytes.')?'bytes':'bits';
      const request=text.replace(/\d+\s*bits?\s*(?:per\s+|\/)pixel\b/i,'')
        .replace(/\beach pixel uses \d+ bits?\b/i,'');
      if(request===text||!/\bpixels?\b/i.test(text))return 'State the image dimensions and the bits per pixel.';
      const asksFor=request.toLowerCase().match(/\b(?:bits|bytes)\b/g);
      if(!asksFor||asksFor.some(value=>value!==unit))
        return 'Ask for the size of the pixel data in '+unit+'.';
      if(!/\b(?:ignore|exclude|without|no)\s+metadata,\s*padding,?\s+(?:and|or)\s+compression\b/i.test(text))
        return 'Keep the condition “Ignore metadata, padding and compression.”';
    }
    if(skill===20&&base.match(/\b[BW]+\b/)?.[0]!==text.match(/\b[BW]+\b/)?.[0])return 'Keep the original row of B and W pixels.';
    if(skill===8&&base.match(/\b[A-Z]\b/g)?.some(c=>!text.match(/\b[A-Z]\b/g)?.includes(c)))
      return 'Include both original capital letters.';
    return '';
  }

  // Keep private wording in this editor. The regular remix preview can save
  // a design, so the author checks custom wording in place instead.
  function suggestion(panel,api,original,getStyle,automatic,setStyle){
    const {add,button,terms,suggest,skill,index,initialWording,viewSubmissions}=api;
    const section=add(panel,'details','remix-suggestion');
    add(section,'summary','','Suggest my own wording');
    const form=add(section,'form','');
    form.autocomplete='off';
    const editor=add(form,'div','remix-editor');
    if(initialWording&&api.revisionNote)add(editor,'p','studio-revision-note',api.revisionNote);
    const label=add(editor,'label','remix-label');
    add(label,'span','',api.cloud?.previewStudent?'Rewrite the question for practice':'Rewrite the question for your teacher');
    const input=add(label,'textarea','');
    input.rows=5;
    input.maxLength=360;
    input.autocomplete='off';
    input.spellcheck=false;
    const base=original.prompt.replace(/\s+/g,' ').trim();
    const prior=typeof initialWording==='string'?initialWording.trim():'';
    const initial=prior||base;
    input.value=initial;
    const cache=api.drafts?.wording?.({skill,index,original:base,prior,revisionId:api.revisionId});
    const range=add(editor,'small','remix-range');
    add(editor,'p','remix-note','Keep all numbers, units and conditions in the question. Leave out names, account codes, links and contact details.');
    const preview=add(form,'section','remix-proof');
    preview.hidden=true;
    const status=add(form,'p','remix-status');
    status.setAttribute('role','status');
    let sending=false,reviewed=null;
    const showEditor=()=>{
      reviewed=null;
      preview.hidden=true;
      preview.replaceChildren();
      editor.hidden=false;
      status.textContent='';
    };
    section.ontoggle=()=>{
      automatic.hidden=section.open;
      if(!section.open&&reviewed&&!sending)showEditor();
    };
    if(prior)section.open=automatic.hidden=true;
    let ticket=null,edited=false,discard;
    function count(restored=false){
      const note=!ticket?'':!cache.saved?'Memory only · Reload loses edits':
        restored?'Draft restored':'Saved in this tab';
      range.textContent=(note?note+' · ':'')+input.value.length+' / 360';
      if(discard)discard.hidden=!ticket;
    }
    input.oninput=()=>{
      if(sending||!form.isConnected)return;
      edited=true;
      showEditor();
      if(cache){
        if(input.value===initial){
          cache.drop(cache.value);ticket=null;
        }else ticket=cache.write(input.value,getStyle());
      }
      count();
    };
    count();
    cache?.ready.then(()=>{
      if(!form.isConnected||sending||reviewed)return;
      if(edited){count();return;}
      ticket=cache.value;
      if(!ticket)return;
      input.value=ticket.text;
      setStyle(ticket.style);
      section.open=automatic.hidden=true;
      showEditor();
      count(true);
    });
    const comparable=s=>s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g,'');
    function issue(text,style){
      if(text.length<12||text.length>360)return 'Use 12 to 360 characters.';
      if(text!==text.trim()||/[\r\n]/.test(text)||!/[a-z]/i.test(text))
        return 'Use one line with letters and no spaces at either end.';
      if(comparable(text)===comparable(base))return 'Change the wording of the original question.';
      if(prior&&comparable(text)===comparable(prior))return 'Revise your previous wording before sending it again.';
      const recipe='2/'+skill+'/'+index+'/'+style;
      if(!window.ClassCloud?.validProposal?.(recipe,text))
        return 'Check the wording. Remove personal details, account codes and links.';
      return givens(skill,base,text);
    }
    function editAgain(message=''){
      showEditor();
      status.textContent=message;
      input.focus();
    }
    button(editor,'primary','Preview wording',()=>{
      if(sending||!section.open||!form.isConnected)return;
      const text=input.value,style=getStyle();
      const message=issue(text,style);
      if(message)return editAgain(message);
      const version=window.StudioRemix.make(api.topics,skill,index,style);
      if(!version)return editAgain('This question is unavailable. Choose another question.');
      showEditor();
      editor.hidden=true;preview.hidden=false;
      const card=add(preview,'div','remix-revised');
      const title=add(card,'strong','','Classmate preview');
      title.tabIndex=-1;
      terms(add(card,'p','remix-copy'),text);
      add(card,'strong','','Hint');
      terms(add(card,'p','remix-copy'),version.hint);
      const value=add(preview,'p','remix-key','Original answer · '+original.answer+' '+original.unit);
      window.ExamLayout?.answer(value,original);
      if(api.cloud?.previewStudent){
        add(preview,'p','remix-note','Test account · This wording stays in the editor. You can preview it here without sending it to your teacher.');
        button(preview,'lab-link','Edit wording',()=>editAgain());
        title.focus();
        return;
      }
      const confirm=add(preview,'label','remix-confirm');
      const box=add(confirm,'input','');
      box.type='checkbox';
      add(confirm,'span','','My question gives all the facts without the hint and still has this answer.');
      add(preview,'p','remix-note','This preview is private. Send it to your teacher for approval before classmates can see it.');
      const submit=add(preview,'button','primary','Send for teacher review');
      submit.type='submit';submit.disabled=true;
      const revise=button(preview,'lab-link','Edit wording',()=>{if(!sending)editAgain();});
      box.onchange=()=>{submit.disabled=sending||!box.checked;};
      reviewed={text,style,submit,revise,box};
      title.focus();
    });
    if(cache){
      discard=button(editor,'lab-link','Discard draft',()=>{
        if(!ticket||sending||!form.isConnected||!window.confirm('Discard your changes to this wording?'))return;
        input.value=initial;
        input.oninput();
        input.focus();
      });
      discard.hidden=true;
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      if(sending||!reviewed||!section.open||!form.isConnected)return;
      const {text,style,submit,revise,box}=reviewed;
      if(text!==input.value||style!==getStyle())return editAgain('Preview your updated wording first.');
      if(!box.checked||submit.disabled)return;
      const message=issue(text,style);
      if(message)return editAgain(message);
      sending=submit.disabled=revise.disabled=box.disabled=true;
      status.textContent='Sending…';
      let sent=false;
      try{sent=await suggest(text,style);}catch{}
      const delivered=sent===true||sent==='pending'||sent==='approved';
      if(delivered&&ticket?.text===text&&ticket.style===style)cache.drop(ticket);
      if(!form.isConnected)return;
      if(delivered){
        reviewed=null;
        editor.remove();preview.remove();
        status.classList.add('sent');
        status.textContent=sent==='pending'?'This wording is already waiting for teacher review.':
          sent==='approved'?'Your teacher has already approved this wording.':
          'Sent for teacher review. Classmates can only see approved questions.';
        if(typeof viewSubmissions==='function')button(form,'secondary','My questions',()=>viewSubmissions());
      }else{
        sending=submit.disabled=revise.disabled=box.disabled=false;
        status.textContent='Could not confirm delivery. Your wording is still here. Try again.';
      }
    };
    return ()=>{if(ticket&&!sending)input.oninput();};
  }

  function edit(panel,api){
    const {topics,skill,index,share,add,button,terms,suggest}=api;
    const original=heading(panel,api,'Improve a question','‹ Back');
    if(!original)return;
    const source=add(panel,'section','remix-source');
    add(source,'strong','','Original question');
    terms(add(source,'p','remix-copy'),original.prompt);
    const automatic=add(panel,'div','remix-auto');
    const picker=add(automatic,'div','remix-picker');
    picker.setAttribute('role','group');
    picker.setAttribute('aria-label','Question style');
    let style=api.style===1?1:0,styleChanged;
    const choices=['Concise','Step by step'].map((title,i)=>button(picker,'',title,()=>{
      style=i;render();styleChanged?.();
    }));
    const revised=add(automatic,'section','remix-revised');
    add(revised,'strong','','Your version');
    const text=add(revised,'p','remix-copy');
    text.setAttribute('aria-live','polite');
    const preview=button(automatic,'primary','Preview changes',()=>share(style));
    function render(){
      const item=window.StudioRemix.make(topics,skill,index,style);
      choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',style===i));
      terms(text,item?.prompt||'This version is unavailable. Try the other style.');
      preview.disabled=!item?.prompt;
    }
    render();
    add(automatic,'p','remix-note','The answer stays the same. The original question stays in the bank.');
    if(typeof suggest==='function')styleChanged=suggestion(panel,api,original,()=>style,automatic,i=>{style=i;render();});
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
    window.ExamLayout?.working(form,item);
    const field=add(form,'label','field');
    const input=add(field,'input','');
    input.setAttribute('aria-label','Your answer');
    input.placeholder='Your answer';
    input.maxLength=32;
    input.autocomplete='off';input.autocapitalize='off';input.spellcheck=false;
    input.setAttribute('autocorrect','off');
    if(original.format==='binary')window.ExamLayout?.input(input,original.answer.length);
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
      const coach=window.RepairCoach;
      const answer=correct?undefined:coach.normalise(original,raw);
      const code=correct?undefined:coach.match(skill,index,answer);
      if(correct||!coach.feedback(block,{id:skill,index,item,answer,code},api))
        coach.solution(block,item,{right:correct,answer},api);
      finish(correct,item,raw,add(panel,'div','remix-finish'));
      if(block.isConnected)coach.focusFeedback(block);
    };
  }

  return Object.freeze({edit,play});
})();
