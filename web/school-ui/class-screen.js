'use strict';
// Only the authored lesson is copied into this surface. Never project the
// selected diagnostic, class counts, names, a live question or a learner reply.
window.ClassScreen=(()=>{
  let slide=null;
  const active=()=>!!slide?.open;
  function add(host,tag,style='',value){
    const elem=document.createElement(tag);
    elem.className=style;
    if(value!=null)elem.textContent=value;
    host.append(elem);return elem;
  }
  function control(host,style,label,action){
    const b=add(host,'button',style,label);
    b.type='button';b.onclick=action;return b;
  }
  function present(input,after){
    const {topic,lesson}=input&&typeof input==='object'?input:{};
    if(role!=='teacher'||leaving||active()||typeof lesson?.prompt!=='string'||!lesson.prompt||typeof lesson.solution!=='string'||!lesson.solution)return;
    const dlg=slide=add(document.body,'dialog','cscreen');
    dlg.setAttribute('aria-labelledby','cscreen-title');
    const activePage=add(dlg,'div','cscreen-page');
    const header=add(activePage,'header');
    const heading=add(header,'div','cscreen-heading');
    add(heading,'span','cscreen-course','CS 9618');
    add(heading,'span','cscreen-topic',window.StudyPlan.topicName(topic));
    const stop=control(header,'cscreen-stop','End',()=>pause());
    stop.setAttribute('aria-label','End presentation');
    const panel=add(activePage,'section','cscreen-panel');
    const content=add(panel,'div','cscreen-copy');
    const label=add(content,'div','cscreen-label','Class warm-up');
    const prompt=add(content,'h1','cscreen-question',lesson.prompt);
    prompt.id='cscreen-title';
    if(Array.isArray(lesson.options)&&lesson.options.length){
      const choices=add(content,'ol','cscreen-options');
      for(const opt of lesson.options.slice(0,10))add(choices,'li','',typeof opt==='string'?opt:String(opt??''));
    }else if(lesson.unit){
      add(content,'p','cscreen-unit','Expected format · '+String(lesson.unit));
    }
    const worked=add(content,'div','cscreen-work');
    worked.hidden=true;worked.setAttribute('role','status');
    const footer=add(activePage,'footer');
    const reveal=control(footer,'cscreen-primary','Show answer',()=>revealAnswer(worked.hidden));
    reveal.setAttribute('aria-expanded','false');
    reveal.setAttribute('aria-controls','cscreen-solution');
    worked.id='cscreen-solution';
    const rest=add(dlg,'div','cscreen-rest');rest.hidden=true;
    const note=add(rest,'section');
    add(note,'h2','','Presentation paused').id='cscreen-paused';
    add(note,'p','','Stop sharing your screen before returning to the teacher view.');
    const actions=add(note,'div','cscreen-actions');
    const resume=control(actions,'cscreen-primary','Resume',()=>pause(false));
    control(actions,'cscreen-exit','Return to teacher view',()=>dlg.close());
    function revealAnswer(show){
      if(!rest.hidden||show===!worked.hidden)return;
      activePage.classList.toggle('answered',show);
      reveal.setAttribute('aria-expanded',String(show));
      reveal.textContent=show?'Hide answer':'Show answer';
      worked.hidden=!show;worked.replaceChildren();
      label.hidden=show;
      if(show){
        add(worked,'strong','','Worked solution');
        add(worked,'p','',lesson.solution);
        if(worked.getBoundingClientRect().bottom>panel.getBoundingClientRect().bottom)
          worked.scrollIntoView({block:'nearest'});
      }else panel.scrollTop=0;
    }
    function pause(value=true){
      rest.hidden=!value;activePage.hidden=value;
      dlg.setAttribute('aria-labelledby',value?'cscreen-paused':'cscreen-title');
      (value?resume:reveal).focus({preventScroll:true});
    }
    // A projector may still be connected when Escape is pressed. Keep the
    // closed classroom view opaque until the teacher deliberately returns.
    dlg.addEventListener('cancel',e=>{e.preventDefault();pause();});
    dlg.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||!rest.hidden)return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();revealAnswer(e.key==='ArrowRight');
      }
    });
    dlg.onclose=()=>{
      dlg.remove();if(slide===dlg)slide=null;
      if(!leaving)after?.();
    };
    dlg.showModal();reveal.focus({preventScroll:true});
  }
  return {present,active};
})();
