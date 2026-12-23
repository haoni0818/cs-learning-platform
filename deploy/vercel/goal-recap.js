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
  function retry(detail,row,status,{check,record,offer}) {
    const form = add(detail,'form','recap-retry');
    form.autocomplete = 'off';
    const choice=row.item.format==='choice';
    let input;
    if(choice){
      input=window.GuestNetworks.choices(form,row.item,add).querySelector('input');
    }else{
      const field = add(form,'label','field');
      input = add(field,'input');
      input.placeholder = 'Try again';
      input.setAttribute('aria-label','Retry '+row.skill.name);
      input.maxLength = 32;
      input.spellcheck = false;
      input.autocapitalize = 'off';
      input.setAttribute('autocorrect','off');
      if (row.item.format==='binary') input.inputMode = 'numeric';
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
      if (right && saved) {
        status.className = 'was-fixed';
        status.textContent = 'Corrected';
        form.remove();
        note.textContent = 'Correct. Your score and review dates stay the same.';
        note.classList.add('is-fixed');
        offer?.(detail,row.id,row.index);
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

  function questions(body,options) {
    const {rows,terms,corrected,focus} = options;
    const caption = add(body,'div','recap-caption');
    add(caption,'strong','','Daily three');
    if (!rows?.length) {
      add(caption,'span','','Completed');
      add(body,'p','recap-note','Questions were not saved for this check-in.');
      return;
    }
    const score = rows.filter(row=>row.correct).length;
    add(caption,'span','','Original score · '+score+' / '+rows.length);
    const firstMiss = rows.findIndex(row=>!row.correct);
    rows.forEach((row,i) => {
      const {item,skill,correct} = row;
      const detail = add(body,'details','recap-row');
      detail.open = focus!=='card' && i===Math.max(0,firstMiss);
      const summary = add(detail,'summary');
      add(summary,'span','',skill.name);
      const fixed = !correct && corrected(row);
      const status = add(summary,'small',correct?'was-right':fixed?'was-fixed':'was-missed',
        correct?(row.hintUsed?'With hint':'Correct'):fixed?'Corrected':'Missed');
      if (skill.number) add(detail,'small','recap-note','Practice only · Homework unchanged');
      else if (row.scheduled) add(detail,'small','recap-note','Scheduled review');
      const prompt=add(detail,'div','recap-question');
      terms(add(prompt,'p','recap-prompt'),item.prompt);
      options.marks?.mount(prompt,{kind:skill.number?'follow':'practice',id:row.id,index:row.index},{compact:true,label:skill.name});
      if (!correct && !fixed) retry(detail,row,status,options);
      const solution = add(detail,'details','recap-solution');
      add(solution,'summary','','Solution');
      const box = add(solution,'div','worked');
      const unit = item.format==='denary' && item.unit && item.unit!=='denary' ? ' '+item.unit : '';
      add(box,'strong','',item.answer+unit);
      terms(add(box,'p'),item.explanation);
      solution.open = correct || fixed;
      if(correct||fixed)options.offer?.(detail,row.id,row.index);
    });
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
    const {date,card,daily,focus} = options;
    const from = document.activeElement;
    const dlg = add(document.body,'dialog','recap');
    const header = add(dlg,'div','recap-header');
    add(header,'h2','',date).id = 'recap-title';
    dlg.setAttribute('aria-labelledby','recap-title');
    const done = add(header,'button','small-btn','Done');
    done.type = 'button';
    done.autofocus = true;
    done.onclick = () => dlg.close();
    const body = add(dlg,'div','recap-body');
    if (card && focus==='card') flashcard(body,options);
    if (daily) questions(body,options);
    if (card && focus!=='card') flashcard(body,options);
    if (!daily && !card) add(body,'p','recap-note','No details were saved for this day.');
    dlg.onclose = () => {
      dlg.remove();
      options.closed?.();
      if (from?.isConnected) from.focus({preventScroll:true});
    };
    dlg.showModal();
  }
  return Object.freeze({open});
})();
