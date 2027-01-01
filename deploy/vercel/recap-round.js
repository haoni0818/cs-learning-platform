'use strict';

window.RecapRound=(()=>{
  function mount(panel,{add,button,items,exit,finish,title,share,outcome,onCompleteActions,backLabel='Back to review',correction=false}){
    panel.replaceChildren();
    const root=add(panel,'div','recap-round');
    let closed=false,completed=false;
    const active=()=>!closed&&root.isConnected&&panel.contains(root);
    function leave(){
      if(!active())return;
      closed=true;
      exit();
    }
    const bar=add(root,'div','case-bar');
    const back=button(bar,'exit',backLabel==='Back to review'?'‹ Review':'‹ '+backLabel.replace(/^Back to /,''),leave);
    add(bar,'strong','',title);
    if(!items.length){
      add(root,'p','case-stats','No questions available for this round.');
      return;
    }
    const results=items.map(({id,index})=>({id,index,first:false,correct:false}));
    const copyResults=()=>results.map(r=>({...r}));
    const missed=[];
    const progress=add(root,'div','case-progress');
    progress.setAttribute('aria-hidden','true');
    const segments=items.map(()=>add(progress,'i',''));
    const stage=add(root,'div','case-stage');

    function offerShare(){
      const area=add(stage,'div','recap-round-share');
      const status=add(area,'p','recap-share-status','Optional · Share today’s date, topics and results (first try, corrected or retry). No answers or history.');
      status.setAttribute('role','status');
      const consent=add(area,'label','recap-share-name');
      const named=add(consent,'input');
      named.type='checkbox';named.checked=false;named.autocomplete='off';
      add(consent,'span','','Show my student code next to these topics in my teacher’s report for 7 days. Leave unchecked for class totals only.');
      const send=button(area,'recap-share-button','Share with teacher',async()=>{
        if(!active()||send.disabled)return;
        const includeCode=named.checked===true;
        send.disabled=named.disabled=true;
        send.textContent='Sharing…';
        try{
          await share(copyResults(),includeCode);
        }catch(error){
          if(!active())return;
          if(error?.code==='round-closed'){
            consent.remove();send.remove();
            status.textContent='Sharing closed at midnight in Shanghai. Your practice result is saved.';
            return;
          }
          status.textContent='Could not confirm delivery. You can leave or resend just this round’s topics and results.';
          send.textContent='Try sharing again';
          send.disabled=named.disabled=false;
          return;
        }
        if(!active())return;
        consent.remove();send.remove();
        status.textContent='Shared with your teacher. '+(includeCode?'Your code is visible for these topics.':'Class totals only.');
      });
    }

    function summary(){
      completed=true;
      back.hidden=true;
      let saved=false;
      try{saved=finish(copyResults())===true;}catch{}
      if(!active())return;
      const block=add(stage,'section','recap-round-summary');
      add(block,'h3','','Round complete');
      if(!correction){
        const counts=add(block,'div','recap-round-counts');
        const first=results.filter(r=>r.first).length;
        const retry=results.filter(r=>!r.correct).length;
        for(const [label,n] of [['First try',first],['Corrected',items.length-first-retry],['Retry',retry]]){
          const cell=add(counts,'div','');
          add(cell,'strong','',String(n));
          add(cell,'span','',label);
        }
      }
      if(!saved){
        const warning=add(block,'p','error','Could not save this round on this device.');
        warning.setAttribute('role','status');
      }else if(typeof outcome==='function'){
        let message;
        try{message=outcome();}catch{}
        if(typeof message==='string'&&message.trim())add(block,'p','recap-round-outcome',message.trim());
      }
      button(stage,'primary',backLabel,leave);
      if(saved&&!correction)onCompleteActions?.(stage,copyResults());
      if(!correction&&saved&&typeof share==='function')offerShare();
    }

    function show(position,retry=false){
      if(!active()||completed)return;
      stage.replaceChildren();
      const slot=retry?missed[position]:position;
      const item=items[slot];
      const total=retry?missed.length:items.length;
      const meta=add(stage,'div','case-meta');
      add(meta,'span','eyebrow',item.topic);
      add(meta,'span','',(retry?'Retry ':'')+(position+1)+' of '+total);
      segments[slot].className='current';
      const prompt=add(stage,'h2','case-prompt',item.prompt);
      window.ExamLayout?.preview(prompt);
      prompt.tabIndex=-1;
      if(item.code){
        if(window.ExamLayout)window.ExamLayout.example(stage,item.code,add);
        else add(stage,'pre','recap-round-code',item.code);
      }
      const hint=retry?add(stage,'div','recap-round-tip'):null;
      if(hint){
        add(hint,'strong','','Tip');
        add(hint,'span','',item.tip);
      }
      const form=add(stage,'form','case-form');
      const group=add(form,'fieldset','case-choices');
      add(group,'legend','exam-legend','Tick (✓) one box.');
      const options=add(group,'div','case-options');
      // Rotate every answer on the second attempt. Keep the original indices
      // for scoring, even when several items cover the same topic.
      const order=retry?(slot%2?[2,0,1]:[1,2,0]):[0,1,2];
      const radios=order.map((choice,i)=>{
        const label=add(options,'label','case-option');
        const radio=add(label,'input','');
        radio.type='radio';
        radio.name='answer';
        radio.value=String(i);
        radio.required=true;
        radio.onchange=()=>{if(radio.checked)check.disabled=false;};
        add(label,'span','case-token exam-tick').setAttribute('aria-hidden','true');
        const text=add(label,'span','case-choice-text',item.choices[choice]);
        window.ExamLayout?.option(text,item.prompt);
        return radio;
      });
      const check=add(form,'button','primary','Check answer');
      check.type='submit';
      check.disabled=true;
      form.onsubmit=event=>{
        event.preventDefault();
        if(!active()||completed||!form.isConnected||check.disabled)return;
        const selected=order[radios.findIndex(r=>r.checked)];
        if(selected===undefined)return;
        check.disabled=true;
        const correct=selected===item.answer;
        const result=results[slot];
        result.correct=correct;
        if(!retry){
          result.first=correct&&!correction;
          if(!correct)missed.push(slot);
        }
        segments[slot].className=correct?'lit':'missed';
        hint?.remove();
        form.remove();
        const feedback=add(stage,'div','feedback '+(correct?'yes':'no'));
        feedback.tabIndex=-1;
        add(feedback,'strong','',correct?(retry?'Corrected':'Correct'):(retry?'Keep practising':'Try again at the end'));
        const key=add(feedback,'p','recap-round-answer fb-answer',(correct?'':'Correct answer · ')+item.choices[item.answer]);
        window.ExamLayout?.option(key,item.prompt);
        add(feedback,'p','recap-round-why fb-why',item.why);
        if(!correct){
          const pick=add(feedback,'p','recap-round-pick','You chose · '+item.choices[selected]);
          window.ExamLayout?.option(pick,item.prompt);
        }
        const next=position+1<total;
        if(next||(!retry&&missed.length)){
          const advance=button(stage,'primary',next?'Next question':'Retry missed questions',()=>{
            if(!advance.isConnected||advance.disabled)return;
            advance.disabled=true;
            if(next)show(position+1,retry);
            else show(0,true);
          });
        }else summary();
        if(active()){
          feedback.focus({preventScroll:true});
          feedback.scrollIntoView?.({block:'nearest'});
        }
      };
      prompt.focus();
    }
    show(0);
  }
  return Object.freeze({mount});
})();
