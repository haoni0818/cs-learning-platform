'use strict';

// Scheduling evidence belongs to the skill, not to a particular version of
// a student's homework. Only recorded, later checks can light these steps.
window.ReviewProgress = (() => {
  function node(parent,tag,cls,text) {
    const el=document.createElement(tag);
    el.className=cls;
    if(text!==undefined)el.textContent=text;
    parent.append(el);
    return el;
  }

  function steps(host,entry,when) {
    const bar=node(host,'div','review-steps');
    const count=entry.stage;
    const kept=count===3;
    const verified=entry.independent===3;
    const date=kept?'':when(entry.due);
    const label=kept ? verified?'3 checks without hints':'3 reviews passed' : count+' / 3 · '+(/^\d/.test(date)?'Next ':'')+date;
    const dots=node(bar,'span','review-dots');
    dots.setAttribute('aria-hidden','true');
    for(let i=0;i<3;i++)node(dots,'i',i<count?'is-lit':'');
    node(bar,'span',entry.status==='due'?'ready':'',label);
    if(kept)bar.classList.add('complete');
    return bar;
  }

  // A skill can contain different operations. A full history of stack
  // wins, for example, says nothing about the queue question just answered.
  function mastery(state,id,index,confirmed=false,exhausted=false) {
    const recall=window.GuestRecall;
    if(exhausted)return 'Correct · You’ve tried every example of this type. Repeats are for practice only.';
    if(recall.pendingCheck?.(state,id,index))
      return 'Correct today. A later check on a different question is still due.';
    const wins=recall.wins(state,id).filter(i=>recall.sameOperation?.(id,index,i)!==false);
    if(confirmed){
      const complete=wins.length===recall.target&&recall.currentMastery?.(state,id)===true;
      return (complete?'Mastered · ':'')+'You solved a new question without a hint.';
    }
    if(wins.length===recall.target){
      // The message promises that the whole skill will leave mixed practice.
      // A different question type may still need a later check.
      if(recall.currentMastery?.(state,id)===false)return;
      return 'Mastered · This skill leaves mixed practice. You can still choose it yourself.';
    }
    // A capped, mixed history may not include this answer. Do not imply
    // that it advanced the count when there is no recorded win for it.
    if(wins.includes(index))
      return 'Skill progress: '+wins.length+' of '+recall.target+' different questions correct first try, no hints';
  }

  function result(host,entry,{right,when,follow,used}) {
    const note=node(host,'div','review-evidence');
    if(right&&entry.independent===3) {
      note.classList.add('achieved');
      node(note,'strong','','Remembered on three different days');
    } else if(right&&entry.assisted) {
      node(note,'span','','Your answer counts. Try a new question without a hint next time.');
    } else if(right&&entry.stage<3) {
      node(note,'span','',used===false?'You recalled it without a hint.':'Review passed.');
    }
    steps(note,entry,when);
    if(follow)node(note,'small','','Homework unchanged');
  }

  // The button never sends anything. The student previews a new item
  // before choosing whether to copy a public link.
  function challenge(host,open,label='Challenge a friend') {
    const b=node(host,'button','peer-offer');
    b.type='button';
    b.setAttribute('aria-haspopup','dialog');
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d','M14 4h6v6M20 4 10 14M10 5H6q-2 0-2 2v11q0 2 2 2h11q2 0 2-2v-4');
    svg.append(path);b.append(svg);
    node(b,'span','',label);
    b.onclick=open;
  }
  return Object.freeze({steps,result,challenge,mastery});
})();
