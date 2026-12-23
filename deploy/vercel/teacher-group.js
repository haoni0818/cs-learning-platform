'use strict';

// One class question at a time. The sheet controller owns all grade data.
// Aliases are local to this view. Never use a display position to save a mark.
function createPaperGroup({add,marking,pack,id,rows,order,maxima,active,goToPaper}){
  const el=id=>document.getElementById(id);
  const list=el('paper-group-list'),actions=el('paper-group-actions');
  const menu=el('paper-question'),progress=el('paper-group-progress');
  const q=pack.find(q=>q.id===id),number=pack.indexOf(q)+1;
  const message=text=>add(list,'p',text);
  if(!q||!maxima||pack.length!==8||Object.keys(maxima).length!==8||
      pack.some(item=>maxima[item.id]!==item.marks)||order.length>7){
    message('Check the question list and class size before marking. Use By student to review a paper.');
    return;
  }
  const entries=[];
  let invalid=0;
  const returned=[...rows.values()].filter(history=>history.at(-1).feedback).length;
  for(const [i,code] of order.entries()){
    const v=rows.get(code)?.at(-1);
    if(!v)continue;
    if(v.feedback)continue;
    if(Object.keys(v.answers).length!==pack.length||pack.some(x=>typeof v.answers[x.id]!=='string')){
      invalid++;continue;
    }
    const entry=marking.groupEntry(code,v,pack,id);
    if(!entry){invalid++;continue;}
    entries.push({...entry,label:'Answer '+String.fromCharCode(65+i),slot:i+1,
      open:()=>{if(active())goToPaper(code);}});
  }
  if(invalid)message('Some answers could not be verified. Check those papers in By student.').className='wrong';
  if(!entries.length){
    if(returned)message('Marks already returned. Use By student to review or correct a returned mark.');
    return;
  }
  function button(host,text,action){
    const b=add(host,'button',text);b.type='button';b.onclick=action;return b;
  }
  const summary=add(progress,'strong');
  const meter=add(progress,'progress');
  meter.max=entries.length;meter.setAttribute('aria-label','Answers marked on this question');
  const controls=add(actions,'div');controls.className='pg-controls';
  const ai=add(controls,'div');ai.className='pg-ai';
  if(!window.ClassCloud?.assist){
    const help=add(controls,'details');help.className='pg-help';
    add(help,'summary','AI marking');
    add(help,'p','On the teacher computer, open CS Teacher AI.cmd, sign in and choose By question. You can check each answer before sending it to OpenAI.');
  }
  const save=button(controls,'Save drafts',saveDrafts);save.id='paper-group-save';
  const next=button(controls,'Next question',advance);next.id='paper-group-next';
  const review=button(controls,'Review papers',()=>{
    if(!active()||saving)return;
    const button=el('paper-by-student');
    button.click();button.scrollIntoView({block:'start'});
  });
  review.id='paper-group-review';
  const notice=add(actions,'p');notice.id='paper-group-notice';notice.setAttribute('role','status');
  const compare=add(actions,'p');compare.id='paper-group-consistency';compare.setAttribute('role','status');
  const names=window.PaperFocus?.groups||[];
  const clearRow=row=>row.mark===null&&!row.comment&&row.skill===undefined;
  let saving=false,report='',refreshAI;
  const editors=entries.map(entry=>{
    const card=add(list,'article');card.className='pg-card';
    const head=add(card,'div');head.className='pg-head';
    const label=add(head,'div');
    const title=add(label,'h3',entry.label);
    add(title,'span','v'+entry.version);
    const status=add(label,'small');
    const field=add(head,'label');
    const mark=add(field,'select');mark.className='pg-mark';
    mark.setAttribute('aria-label',entry.label+' · Mark out of '+q.marks);
    add(mark,'option','—').value='';
    for(let n=0;n<=q.marks;n++)add(mark,'option',String(n)).value=String(n);
    add(field,'span','/ '+q.marks);
    // Reduce incidental exposure during marking. The independent workstation
    // screen and manual check are still mandatory before any model request.
    const display=entry.answer.replace(/\bCS-[A-Z0-9]{8}\b/gi,'[code hidden]')
      .replace(/[^\s@]{1,80}@[^\s@]{1,180}\.[a-z]{2,24}\b/gi,'[email hidden]');
    const answer=add(card,'p',entry.answer.trim()?display:'No answer submitted.');
    answer.className='pg-answer'+(entry.answer.trim()?'':' pg-blank');
    if(entry.answer.length>500||entry.answer.split('\n').length>9)answer.tabIndex=0;
    const reuse=button(card,entry.changed?'':'Use previous mark · '+entry.previousMark+'/'+q.marks,()=>{
      if(!active()||saving||!entry.editable())return;
      report='';
      if(entry.reuse())mark.focus({preventScroll:true});
      refresh();
    });
    reuse.className='pg-reuse';
    const foot=add(card,'div');foot.className='pg-foot';
    const extra=add(foot,'details');extra.className='pg-feedback';
    const toggle=add(extra,'summary');
    const comment=add(add(extra,'label','Comment for student'),'textarea');
    comment.className='pg-comment';comment.rows=2;comment.maxLength=400;
    comment.placeholder='Give one next step. Leave out names.';
    comment.spellcheck=false;comment.autocomplete='off';
    const suggest=add(extra,'label','Daily practice');
    const skill=add(suggest,'select');skill.className='pg-skill';
    add(skill,'option','No recommendation').value='';
    for(const [i,group] of names.entries()){
      const section=add(skill,'optgroup');section.label=group.name;
      group.skills.forEach((name,j)=>{add(section,'option',name).value=String(i*4+j);});
    }
    const paper=button(foot,'Open paper',entry.open);
    paper.setAttribute('aria-label','Open paper for '+entry.label+' and show student code');
    const read=()=>{
      if(!active()||saving)return;
      const value=mark.value===''?null:Number(mark.value);
      const tagged=value!==null&&value<q.marks&&skill.value!=='';
      report='';
      entry.edit(value,comment.value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g,'').slice(0,400),
        tagged?Number(skill.value):undefined);
      refresh();
    };
    mark.onchange=skill.onchange=comment.oninput=read;
    return ()=>{
      const row=entry.items[id],editable=entry.editable();
      const pending=entry.status();
      const same=!entry.changed?'Unchanged':'';
      status.textContent=[same,pending].filter(Boolean).join(' · ');
      status.hidden=!status.textContent;
      status.className=(!editable||pending==='Save failed')&&!saving?'wrong':'';
      if(comment.value!==row.comment)comment.value=row.comment;
      mark.value=row.mark===null?'':String(row.mark);
      skill.value=row.skill===undefined?'':String(row.skill);
      suggest.hidden=row.mark===null||row.mark===q.marks;
      mark.disabled=comment.disabled=skill.disabled=saving||!editable;
      reuse.hidden=entry.changed||!editable||!clearRow(row);
      paper.disabled=reuse.disabled=saving;
      toggle.textContent=row.skill!==undefined?'Feedback · '+window.PaperFocus.name(row.skill):
        row.comment?'View feedback':'Add feedback';
      card.classList.toggle('pg-graded',row.mark!==null);
    };
  });

  function nextId(){
    const after=pack.slice(number).concat(pack.slice(0,number-1));
    return after.find(q=>entries.some(e=>e.editable()&&e.items[q.id].mark===null))?.id;
  }
  function advance(){
    const target=nextId();
    if(!active()||saving||!target)return;
    menu.value=target;menu.onchange();
    menu.focus({preventScroll:true});el('paper-modes').scrollIntoView({block:'start'});
  }
  const pending=()=>entries.filter(e=>e.editable()&&e.dirty());
  async function saveDrafts(){
    if(!active()||saving)return;
    const batch=pending();
    if(!batch.length||!window.confirm('Save '+batch.length+' private '+(batch.length===1?'draft':'drafts')+
      '? This includes edits on other questions in these papers. No marks will be returned.'))return;
    saving=true;
    let saved=0;
    try{
      for(const [i,entry] of batch.entries()){
        if(!active())return;
        report='Saving draft '+(i+1)+' of '+batch.length+'…';refresh();
        try{if(await entry.save())saved++;}catch{ /* Leave the draft available for review. */ }
      }
    }finally{
      saving=false;
      if(active()){
        report=saved===batch.length?'Saved '+saved+' private '+(saved===1?'draft.':'drafts.')+' No marks returned.':
          'Saved '+saved+' of '+batch.length+'. Check unsaved papers before trying again.';
        refresh();
      }
    }
  }
  function refresh(){
    if(!active())return;
    menu.disabled=saving;
    const marked=entries.filter(e=>e.items[id].mark!==null).length;
    summary.textContent=marked+' of '+entries.length+' marked';
    meter.value=marked;
    const pendingCount=pending().length;
    save.hidden=!saving&&!pendingCount;
    save.disabled=saving||!pendingCount;
    save.textContent=saving?'Saving…':'Save '+pendingCount+' '+(pendingCount===1?'draft':'drafts');
    next.hidden=saving||marked!==entries.length||!nextId();
    const ready=marked===entries.length&&!nextId()&&entries.every(e=>e.editable());
    review.hidden=saving||!ready;
    const hint=ready?'Review each paper before returning marks.':
      'Q'+number+' · Latest unreturned work. Answers may contain names.';
    notice.textContent=report||hint;
    // A discrepancy is a prompt for human review, never an automatic score.
    const scores=new Map();
    for(const entry of entries){
      const mark=entry.items[id].mark;
      if(!entry.answer.trim()||mark===null)continue;
      if(!scores.has(entry.answer))scores.set(entry.answer,new Map());
      scores.get(entry.answer).set(entry.label.slice(-1),mark);
    }
    const gaps=[...scores.values()].filter(m=>new Set(m.values()).size>1);
    compare.textContent=gaps.length?'Identical answers have different marks. Check '+
      gaps.map(m=>[...m.keys()].join(' and ')).join(', ')+'.':'';
    for(const draw of editors)draw();
    refreshAI?.();
  }
  refreshAI=window.PaperAssist?.mountGroup?.(ai,{question:{id,marks:q.marks},number,
    entries,active:()=>active()&&!saving,refresh});
  refresh();
  return {refresh};
}
