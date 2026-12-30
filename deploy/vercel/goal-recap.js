'use strict';

window.GoalRecap = (() => {
  function add(parent,tag,cls='',text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text!==undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  // Only the outcome and an optional closed hint code leave this form.
  // Keep the first attempt and the review calendar unchanged.
  function retry(detail,row,status,{check,record,offer,draft},onFixed,onMiss) {
    const form = add(detail,'form','recap-retry');
    form.autocomplete = 'off';
    const choice=row.item.format==='choice';
    let input;
    if(choice){
      input=window.GuestNetworks.choices(form,row.item,add).querySelector('input');
    }else{
      window.ExamLayout?.working(form,row.item);
      const field = add(form,'label','field');
      input = add(field,'input');
      input.name = 'answer';
      input.placeholder = 'Try again';
      input.setAttribute('aria-label','Retry '+row.skill.name);
      input.maxLength = 32;
      input.spellcheck = false;
      input.autocapitalize = 'off';
      input.setAttribute('autocorrect','off');
      if (row.item.format==='binary') window.ExamLayout?.input(input,row.item.answer.length);
      if (row.item.unit) add(field,'span','',row.item.unit);
    }
    const submit=add(form,'button','primary','Check');
    submit.type='submit';
    if(choice){
      submit.disabled=true;
      form.onchange=()=>{submit.disabled=!form.querySelector('input:checked');note.textContent='';};
    }
    const note = add(detail,'p','recap-result');
    note.setAttribute('role','status');
    // Unsubmitted work is private to this tab. Share a draft only between
    // retries of the exact same question, never with a scored attempt.
    const ref=typeof draft==='function'?draft(row):draft;
    const clearDraft=ref&&window.PromptDraft?.bind(form,{
      ...ref,id:row.id,index:row.index,item:row.item,pos:0,submit
    });
    form.onsubmit = e => {
      e.preventDefault();
      if (!form.isConnected) return;
      let answer,right;
      try {
        answer=choice?window.GuestNetworks.read(form,row.item):input.value;
        right=check(row.item,answer);
      }
      catch (error) { note.textContent = error.message; input.focus(); return; }
      const coach = window.RepairCoach;
      const code = !choice && !right && coach && Number.isInteger(row.id)
        ? coach.match(row.id,row.index,coach.normalise(row.item,input.value)) : undefined;
      const saved = record(row,right,code);
      if (right && saved===true) {
        clearDraft?.();
        status.className = 'was-fixed';
        status.textContent = 'Corrected';
        form.remove();
        note.textContent = 'Correct. Your score and review dates stay the same.';
        note.classList.add('is-fixed');
        const worked=detail.querySelector('.recap-solution');
        if(worked)worked.open=true;
        offer?.(detail,row.id,row.index);
        if (onFixed) {
          onFixed(note);
          return;
        }
        note.tabIndex = -1;
        note.focus({preventScroll:true});
        return;
      }
      const reason=choice&&!right ? row.item.tips?.[row.item.options.indexOf(answer)] : undefined;
      if (saved) {
        status.className = 'was-missed';
        status.textContent = 'Missed';
        const tip = reason || (code && coach.exercise(row.id,row.index,code)?.tip);
        note.textContent = 'Not quite. '+(tip || row.item.hint || 'Try again or check the solution.');
        if(!choice&&!right)onMiss(code);
      } else {
        note.textContent = (right ? 'Correct.' : 'Not quite.')+(reason?' '+reason:'')+' Could not save this retry.';
      }
      if(choice){
        note.tabIndex=-1;
        note.focus({preventScroll:true});
        note.scrollIntoView({block:'nearest'});
      }else{
        input.focus();
        input.select();
      }
    };
  }

  function question(body,row,options,{fixed=false,expanded,onFixed}) {
    const {item,skill,correct} = row;
    const {terms} = options;
    const detail = add(body,onFixed?'article':'details','recap-row');
    if (!onFixed) detail.open = expanded;
    const summary = add(detail,onFixed?'div':'summary',onFixed?'recap-fix-skill':'');
    add(summary,'span','',skill.name);
    const status = add(summary,'small',correct?'was-right':fixed?'was-fixed':'was-missed',
      correct?(row.hintUsed?'With hint':'Correct'):fixed?'Corrected':'Missed');
    if (row.sourceDate) add(detail,'small','recap-note',row.sourceDate+(skill.number?' · Homework unchanged':''));
    else if (skill.number) add(detail,'small','recap-note','Practice only · Homework unchanged');
    else if (row.scheduled) add(detail,'small','recap-note','Scheduled review');
    const prompt=add(detail,'div','recap-question');
    terms(add(prompt,'p','recap-prompt'),item.prompt);
    options.marks?.mount(prompt,{kind:skill.number?'follow':'practice',id:row.id,index:row.index},{compact:true,label:skill.name});
    const pending=options.pending?.(row);
    if(pending){
      add(detail,'p','recap-note',pending.note+' Check your answer there to see the solution.');
      const go=add(detail,'button','small-btn',pending.label);
      go.type='button';
      go.onclick=()=>options.resume(pending);
      return prompt.querySelector('.recap-prompt');
    }
    if (!correct && !fixed) retry(detail,row,status,options,onFixed,refreshCheck);
    const solution = add(detail,'details','recap-solution');
    add(solution,'summary','','Solution');
    const box = add(solution,'div','worked');
    const unit = item.format==='denary' && item.unit && item.unit!=='denary' ? ' '+item.unit : '';
    const value=add(box,'strong','',item.answer+unit);
    window.ExamLayout?.answer(value,item);
    terms(add(box,'p'),item.explanation);
    let repair=correct?undefined:options.quickCheck?.(box,row);
    // Keep a completed check intact for the same mistake. A different
    // saved miss can change the exercise or restore the general one.
    function refreshCheck(code){
      if(!options.quickCheck||code===repair||item.check)return;
      const previous=box.querySelector('.repair-step');
      previous?.remove();
      repair=options.quickCheck(box,row);
      const next=box.querySelector('.repair-step');
      if(previous?.open&&next)next.open=true;
    }
    solution.open = correct || fixed;
    if(correct||fixed)options.offer?.(detail,row.id,row.index);
    return prompt.querySelector('.recap-prompt');
  }

  // Keep the original score immutable. Only successful, saved retries move
  // the counter, and only the learner's button changes the visible question.
  function corrections(body,options,missed,fixed,close) {
    const progress=add(body,'div','recap-fix-progress');
    const count=add(progress,'span');
    count.setAttribute('role','status');
    const meter=add(progress,'progress');
    meter.setAttribute('aria-hidden','true');
    meter.max=missed.length||1;
    meter.hidden=!missed.length;
    function update(){
      count.textContent=missed.length?fixed.size+' of '+missed.length+' corrected':'No questions to correct.';
      meter.value=fixed.size;
    }
    update();
    const panel=add(body,'div');
    const first=()=>missed.find(row=>!fixed.has(row));
    function action(next){
      const button=add(panel,'button','primary recap-next-fix',next?'Next missed question':options.backLabel||'Back to Today');
      button.type='button';
      button.onclick=()=>{
        if (!button.isConnected) return;
        if (next) show(next).focus({preventScroll:true});
        else close();
      };
      return button;
    }
    function show(row){
      panel.replaceChildren();
      if (!row) return action();
      const prompt=question(panel,row,options,{onFixed(note){
        fixed.add(row);
        update();
        const button=action(first());
        note.after(button);
        button.focus({preventScroll:true});
        button.scrollIntoView({block:'nearest'});
      }});
      prompt.tabIndex=-1;
      body.scrollTop=0;
      return prompt;
    }
    return show(first());
  }

  function questions(body,options,close) {
    const {rows,corrected,focus} = options;
    if(options.practice){
      const row=rows[0];
      if(corrected(row))return question(body,row,options,{fixed:true,expanded:true});
      return corrections(body,options,rows,new Set(),close);
    }
    if(options.fromWeek&&focus==='fix')return corrections(body,options,rows,new Set(),close);
    const caption = add(body,'div','recap-caption');
    add(caption,'strong','',rows?.length<3?'Daily practice':'Daily three');
    if (!rows?.length) {
      add(caption,'span','','Completed');
      add(body,'p','recap-note','Questions were not saved for this check-in.');
      return;
    }
    const score = rows.filter(row=>row.correct).length;
    add(caption,'span','','Original score · '+score+' / '+rows.length);
    const missed=rows.filter(row=>!row.correct);
    const fixed=new Set(missed.filter(row=>corrected(row)));
    if(focus==='fix')return corrections(body,options,missed,fixed,close);
    const first=missed.find(row=>!fixed.has(row))??missed[0]??rows[0];
    for(const row of rows)question(body,row,options,{fixed:fixed.has(row),expanded:focus!=='card'&&row===first});
  }

  function flashcard(body,{card,terms,focus,daily,marks}) {
    const detail = add(body,'details','recap-row recap-card');
    detail.open = focus==='card' || !daily;
    add(detail,'summary','','Flashcard · '+card.topic);
    const prompt=add(detail,'div','recap-question');
    terms(add(prompt,'p','recap-prompt'),card.front);
    marks?.mount(prompt,{kind:'card',id:card.id},{compact:true,label:card.topic});
    const answer = add(detail,'details','recap-solution');
    add(answer,'summary','','Answer');
    terms(add(answer,'p','worked'),card.back);
  }

  function open(options) {
    const {date,card,focus} = options;
    const daily=options.daily||options.practice;
    const from = document.activeElement;
    const fixing=focus==='fix'&&daily;
    const dlg = add(document.body,'dialog',fixing?'recap recap-fix':'recap');
    const header = add(dlg,'div','recap-header');
    add(header,'h2','',date).id = 'recap-title';
    dlg.setAttribute('aria-labelledby','recap-title');
    const done = add(header,'button','small-btn',fixing?'Close':'Done');
    done.type = 'button';
    done.autofocus = true;
    done.onclick = () => dlg.close();
    const body = add(dlg,'div','recap-body');
    if (card && focus==='card') flashcard(body,options);
    let resume;
    const initial=daily?questions(body,{...options,resume:pending=>{
      if(!dlg.open)return;
      resume=pending;
      dlg.close();
    }},done.onclick):null;
    if (card && focus!=='card' && !fixing) flashcard(body,options);
    if (!daily && !card) add(body,'p','recap-note','No details were saved for this day.');
    dlg.onclose = () => {
      dlg.remove();
      if(resume)return resume.go();
      options.closed?.();
      if (from?.isConnected) from.focus({preventScroll:true});
    };
    dlg.showModal();
    initial?.focus({preventScroll:true});
  }
  return Object.freeze({open});
})();
