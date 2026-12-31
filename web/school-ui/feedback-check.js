// One optional practice item inside the selected teacher review. A new
// publication is a different exercise, even if the mark did not change.
window.FeedbackCheck=(()=>{
  const path='/v1/feedback-check';
  let active=null,frame=0;
  function add(parent,tag,cls,copy){
    const child=document.createElement(tag);
    child.className=cls;
    if(copy!=null)child.textContent=copy;
    parent.append(child);
    return child;
  }
  function reset(){
    cancelAnimationFrame(frame);
    frame=0;
    active?.box.remove();
    active=null;
  }
  function live(s){
    return active===s&&!leaving&&s.box.isConnected&&s.view.row.revision===s.revision;
  }
  function watch(){
    if(!frame)frame=requestAnimationFrame(select);
  }
  function select(){
    frame=0;
    if(leaving||role!=='student'||el('study').hidden||el('desk').hidden||
        el('history-section').hidden)return reset();
    const pinned=history.state?.csHomework&&history.state.csAssigned===false&&
      location.hash==='#papers/'+current?history.state.csAttempt:null;
    const card=el('history').querySelector('article.selected-answer:not([hidden])');
    const view=studentCards.get(pinned||card?.dataset.attemptId);
    const row=view?.row;
    if(!row||row.question_id!==current||view.card.hidden||row.practice_only||!row.revision||
        !Number.isInteger(row.score)||row.score<0||row.score>=row.max_marks)return reset();
    if(active?.view===view&&active.revision===row.revision)return;
    reset();
    const box=document.createElement('details');
    box.className='fc-check';
    box.hidden=true;
    view.outcome.after(box);
    active={view,box,revision:row.revision,id:row.id};
    // P0-9 metrics funnel: expanding the teacher-feedback check is the
    // feedback_open step (once per feedback item; off by default).
    const owner=active;
    box.ontoggle=()=>{
      if(box.open&&!owner.feedbackOpened){
        owner.feedbackOpened=true;
        window.CSMetrics?.feedbackOpen();
      }
    };
    read(active);
  }
  async function read(s){
    try{
      const state=await api(path+'?'+new URLSearchParams({attempt_id:s.id,revision:s.revision}));
      if(live(s))render(s,state);
    }catch(e){
      if(!live(s))return;
      if(e.status===409||e.status===404){
        s.box.hidden=true;
        if(e.status===409)syncRows();
        return;
      }
      const hadFocus=s.box.contains(document.activeElement);
      s.box.replaceChildren();
      const retry=add(s.box,'summary','fc-title','Could not load practice. Try again');
      if(hadFocus&&document.activeElement===document.body)retry.focus({preventScroll:true});
      retry.onclick=event=>{
        event.preventDefault();
        if(s.reading)return;
        s.reading=true;
        read(s).finally(()=>{s.reading=false;});
      };
      s.box.hidden=false;
    }
  }
  function render(s,data,submitted=false){
    const {box}=s;
    // A malformed payload (missing skill, string options) must hide the
    // optional check instead of throwing inside the history render.
    if(!data||typeof data!=='object'||!data.skill||typeof data.skill!=='object'||
       typeof data.skill.label!=='string'||typeof data.stem!=='string'||
       (data.status!=='passed'&&data.status!=='exhausted'&&data.status!=='unavailable'&&
        (!Array.isArray(data.options)||!data.options.length||data.options.length>20||
         !data.options.every(o=>typeof o==='string')))){
      box.replaceChildren();box.hidden=true;return;
    }
    if(data.status==='unavailable'){
      box.replaceChildren();
      box.hidden=true;
      return;
    }
    const {skill,status}=data;
    const tries=Number.isInteger(data.tries)&&data.tries>=0?Math.min(3,data.tries):0;
    data={...data,tries,hint:typeof data.hint==='string'?data.hint:''};
    const complete=status==='passed'||status==='exhausted';
    const label=skill.related||!(typeof skill.part==='string'||Number.isFinite(skill.part))?'Related practice':'Part '+skill.part;
    const title=status==='passed'?(tries===1?'Correct on the first try':'Correct with a hint'):
      status==='exhausted'?'Review the solution':status==='retry'?'Try again':'Try a quick check';
    box.replaceChildren();
    box.dataset.status=status;
    const summary=add(box,'summary','fc-title');
    add(summary,'i','ti ti-'+(status==='passed'?'circle-check':'bulb')).ariaHidden='true';
    const heading=add(summary,'span','fc-head');
    add(heading,'b','',title);
    add(heading,'small','',label+' · '+skill.label);
    add(summary,'i','ti ti-chevron-down').ariaHidden='true';
    const body=add(box,'div','fc-body');
    add(body,'p','fc-stem',data.stem);
    if(complete){
      add(body,'strong','fc-solution',typeof data.correct_answer==='string'?data.correct_answer:'');
      add(body,'p','fc-why',typeof data.explanation==='string'?data.explanation:'');
      add(body,'small','fc-note','Practice only. Your mark is unchanged.');
    }else{
      choices(s,data,body);
    }
    box.hidden=false;
    // Preserve the learner's fold state on slow replies. Only a deliberate
    // submit that still owns focus may move keyboard focus within the item.
    if(submitted&&box.open)summary.focus({preventScroll:true});
  }
  function choices(s,data,body){
    const form=add(body,'form','fc-form');
    form.autocomplete='off';
    const list=add(form,'fieldset','fc-options');
    list.setAttribute('aria-label','Choose one answer');
    for(const [i,option] of data.options.entries()){
      const label=add(list,'label','fc-option');
      const radio=add(label,'input','fc-radio');
      radio.type='radio';
      radio.name='choice';
      radio.value=String(i+1);
      add(label,'span','',option);
      if(String(i+1)===s.previous&&data.status==='retry'){
        label.classList.add('fc-missed');
        add(label,'i','ti ti-x').ariaHidden='true';
        radio.setAttribute('aria-label',option+' · Previous choice, incorrect');
      }
    }
    const note=add(form,'p','fc-message');
    note.setAttribute('role','status');
    if(data.tries)note.textContent=data.hint?'Hint · '+data.hint:'Try another answer.';
    const bottom=add(form,'div','fc-bottom');
    add(bottom,'small','fc-note',data.tries?'Try '+(data.tries+1)+' of 3 · No mark change':'Optional · No mark change');
    const check=add(bottom,'button','fc-submit','Check');
    check.type='submit';
    check.disabled=true;
    let pending=null,busy=false;
    list.onchange=()=>{
      const repeat=s.previous===list.querySelector('input:checked')?.value;
      check.disabled=repeat;
      note.textContent=repeat?'That was your last choice. Try a different one.':
        data.tries?(data.hint?'Hint · '+data.hint:'Try another answer.'):'';
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      if(busy||!live(s))return;
      if(!s.correctionStarted){
        s.correctionStarted=true;
        window.CSMetrics?.correctionStart();
      }
      const answer=list.querySelector('input:checked')?.value;
      if(!answer)return;
      busy=true;
      pending??={attempt_id:s.id,revision:s.revision,answer,token:data.token,request_id:crypto.randomUUID()};
      const focused=form.contains(document.activeElement);
      list.disabled=check.disabled=true;
      check.textContent='Checking…';
      try{
        const next=await api(path,'POST',pending);
        if(!live(s))return;
        if(!next||typeof next!=='object'||Array.isArray(next)||
           !['passed','retry','exhausted','unavailable'].includes(next.status)){
          // A malformed success is not a lost response: unlock so the
          // student can change the answer instead of retrying forever.
          pending=null;busy=false;
          list.disabled=false;check.disabled=false;
          check.textContent='Check';
          note.textContent='That answer could not be checked. Choose again.';
          return;
        }
        if(next.status==='passed'&&!s.correctionCompleted){
          s.correctionCompleted=true;
          window.CSMetrics?.correctionComplete();
        }
        s.previous=next.status==='retry'&&next.tries===data.tries+1?answer:null;
        const ownFocus=focused&&document.hasFocus()&&
          (document.activeElement===document.body||form.contains(document.activeElement));
        render(s,next,ownFocus);
        window.Insights?.refresh();
      }catch(e){
        if(!live(s))return;
        if(e.status===409||e.status===404){
          note.textContent='Checking the latest feedback…';
          await read(s);
          window.Insights?.refresh();
          return;
        }
        if(e.status>=400&&e.status<500&&e.status!==408&&e.status!==429){
          // A deterministic rejection will fail identically on retry: unlock
          // the choices and drop the pending request so the student can
          // change their answer instead of being pinned to Retry.
          pending=null;busy=false;
          list.disabled=false;check.disabled=false;
          check.textContent='Check';
          if(document.activeElement===document.body)check.focus({preventScroll:true});
          note.textContent=e.message&&!e.message.includes('object Object')?
            e.message:'That answer could not be checked. Choose again.';
          return;
        }
        // A lost response may already have consumed this try. Reuse the
        // same request and keep its selected answer locked until confirmed.
        busy=false;
        check.disabled=false;
        check.textContent='Retry';
        if(document.activeElement===document.body)check.focus({preventScroll:true});
        note.textContent='No confirmation yet. Retry to check this choice.';
      }
    };
  }
  return {watch,reset};
})();
