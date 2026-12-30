'use strict';
// Teacher follow-ups are single answers. Keep an unconfirmed submission in this
// dialog only. The task ID and request ID stay paired across retries.
window.QuickCheck=(()=>{
  let current,account=0;
  const add=(host,tag,cls='',value)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(value!=null)n.textContent=value;
    host.append(n);return n;
  };
  const icon=(host,name)=>add(host,'i','ti ti-'+name).setAttribute('aria-hidden','true');
  function button(host,cls,title,run){
    const b=add(host,'button',cls,title);
    b.type='button';b.onclick=run;return b;
  }
  function entry(host,task){
    if(!task?.id||task.status!=='pending')return null;
    const b=button(host,'qc-entry','',()=>open(task));
    b.setAttribute('aria-haspopup','dialog');
    const copy=add(b,'span','qc-intro');
    const tag=add(copy,'span','qc-tag');
    icon(tag,'school');tag.append('Teacher follow-up');
    add(copy,'strong','',task.label);
    add(copy,'small','','Chapter 1 · One question');
    const start=add(copy,'span','qc-start','Start check');
    icon(start,'arrow-right');
    const art=add(b,'img','qc-art');art.src='/ui/sprout.svg';art.alt='';
    return b;
  }
  function reset(){account++;current?.close(false);}
  function open(task){
    if(!task?.id||current||leaving||role!=='student')return;
    const id=String(task.id),path='/v1/quick-checks/'+encodeURIComponent(id);
    const trigger=document.activeElement;
    const dialog=add(document.body,'dialog','qc-check');
    dialog.setAttribute('aria-label','Teacher follow-up');
    const head=add(dialog,'div','qc-head');
    const tag=add(head,'div','qc-tag');icon(tag,'school');tag.append('Teacher follow-up');
    const x=button(head,'qc-close','',()=>close());
    icon(x,'x');x.setAttribute('aria-label','Close follow-up');
    const body=add(dialog,'div','qc-body');
    const note=add(dialog,'p','qc-note');note.setAttribute('role','status');
    const view=current={close,account};
    let question,request,busy=false,settled=false,checking=false;
    const live=()=>current===view&&dialog.open&&!leaving&&role==='student';
    function changed(){
      if(settled)return;
      settled=true;
      window.StudyPlan?.changed();
      window.dispatchEvent(new Event('quick-check-changed'));
    }
    function close(restore=true,progress=false){
      if(current!==view)return;
      current=null;
      window.removeEventListener('online',online);
      dialog.close();dialog.remove();
      question=request=null;
      if(!restore||leaving)return;
      if(location.hash==='#quick-check'){
        history.replaceState(history.state,'',location.pathname+location.search+(progress?'#progress':''));
      }
      if(!progress&&trigger?.isConnected)trigger.focus({preventScroll:true});
    }
    function online(){if(live()&&checking&&!busy)read();}
    function title(text){
      const h=add(body,'h2','',text);
      h.tabIndex=-1;h.focus({preventScroll:true});dialog.scrollTop=0;
    }
    function message(text){
      note.textContent=text;
      if(text)note.scrollIntoView({block:'nearest'});
    }
    function inactive(){
      question=request=null;
      body.replaceChildren();message('');
      title('This check is no longer available');
      add(body,'p','qc-detail','Your tasks have changed. Check Today for the latest work.');
      button(body,'qc-primary','Back to Today',()=>{close();window.StudyPlan.go('today');});
      changed();
    }
    function result(q,answer){
      question=request=null;
      body.replaceChildren();message('');
      title(q.label);
      add(body,'p','qc-prompt',q.prompt);
      const panel=add(body,'div',q.correct?'qc-result qc-ok':'qc-result');
      const verdict=add(panel,'strong');
      icon(verdict,q.correct?'circle-check':'bulb');
      verdict.append(q.correct?'Correct':'Not quite');
      if(answer)add(panel,'p','qc-given','Your answer · '+answer);
      add(panel,'p','qc-work',q.worked);
      add(body,'p','qc-detail','Your teacher can see the result. Your exam marks and check-in are unchanged.');
      button(body,'qc-primary','View Progress',()=>{
        close(true,true);
        window.SkillProgress.show(q.topic,'chapter');
      });
      changed();
    }
    function failed(){
      checking=true;
      body.replaceChildren();message('');
      title(request?'Checking your submission':'Could not load this check');
      add(body,'p','qc-detail',request?'Your answer may already be saved. Reconnect to check the result.':'Check your connection and try again.');
      button(body,'qc-primary',request?'Check status':'Try again',read);
    }
    // A second device may have answered or the teacher may have cancelled.
    // Resolve the original task before offering a replay. Never send a draft to a replacement.
    async function read(){
      if(!live()||busy)return;
      busy=true;checking=false;
      body.replaceChildren();message('Loading check…');
      try{
        const q=await api(path);
        if(!live())return;
        if(String(q.id)!==id||q.status==='cancelled')return inactive();
        if(q.status==='passed'||q.status==='missed')return result(q);
        if(q.status!=='pending'||!q.prompt)return failed();
        if(question&&question.prompt!==q.prompt)return inactive();
        question=q;
        renderForm();
      }catch(e){
        if(!live())return;
        if([401,403,404,409,410].includes(e.status))inactive();
        else failed();
      }finally{busy=false;}
    }
    function renderForm(){
      const q=question;
      body.replaceChildren();message('');
      title(q.label);
      add(body,'p','qc-prompt',q.prompt);
      const form=add(body,'form','qc-form');
      // IME composition Enter confirms the candidate; it must not submit.
      form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
      const label=add(form,'label','qc-label','Your answer');
      const row=add(label,'span','qc-field');
      const input=add(row,'input');
      input.required=true;input.maxLength=32;input.spellcheck=false;
      input.autocomplete='off';input.autocapitalize='off';input.setAttribute('autocorrect','off');
      if(q.format==='binary'||(q.format==='denary'&&q.unit!==2))input.inputMode='numeric';
      if(q.unit_label)add(row,'span','qc-unit',q.unit_label);
      const detail=add(form,'p','qc-detail','One attempt. Your teacher sees the result. Exam marks and check-ins stay unchanged.');
      detail.id='qc-detail';note.id='qc-note';
      input.setAttribute('aria-describedby','qc-detail qc-note');
      const send=add(form,'button','qc-primary',request?'Resend same answer':'Submit answer');
      send.type='submit';
      if(request){
        input.value=request.answer;input.readOnly=true;
        message('No result yet. You can resend this answer safely.');
      }else send.disabled=true;
      input.oninput=()=>{message('');send.disabled=busy||!input.value.trim();};
      form.onsubmit=async event=>{
        event.preventDefault();
        if(!live()||busy||send.disabled||!input.value.trim())return;
        request??={request_id:crypto.randomUUID(),answer:input.value.trim()};
        busy=true;input.readOnly=true;send.disabled=true;send.textContent='Submitting…';message('');
        try{
          const q=await api(path+'/answer','POST',request);
          if(!live())return;
          if(String(q.id)===id&&(q.status==='passed'||q.status==='missed'))return result(q,request.answer);
        }catch(e){
          if(!live())return;
          if([401,403,404,410].includes(e.status))return inactive();
          if(e.status===422){
            request=null;input.readOnly=false;send.disabled=false;send.textContent='Submit answer';
            input.focus();message(e.message&&!e.message.includes('[object')?e.message:'Check your answer format.');
            return;
          }
        }finally{
          busy=false;
          // A student can dismiss the dialog while the server saves the answer.
          // Refresh the queue on receipt, but never across an account change.
          if(current!==view&&account===view.account&&!leaving&&role==='student')changed();
        }
        if(live())read();
      };
    }
    dialog.oncancel=e=>{e.preventDefault();close();};
    dialog.onclose=()=>close();
    window.addEventListener('online',online);
    dialog.showModal();read();
  }
  return {entry,open,reset};
})();
