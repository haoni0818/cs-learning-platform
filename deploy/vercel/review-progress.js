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
    entry=entry&&typeof entry==='object'?entry:{};
    // A damaged stage must not render as "5 / 3" or claim the checks
    // were kept; only a real 0-3 stage counts.
    const count=Number.isInteger(entry.stage)&&entry.stage>=0&&entry.stage<=3?entry.stage:0;
    const kept=count===3;
    const verified=entry.independent===3;
    const date=kept?'':String(when(entry.due)??'');
    const label=kept ? verified?'3 checks without hints':'3 reviews passed' : count+' / 3 · '+(/^\d/.test(date)?'Next ':'')+date;
    const dots=node(bar,'span','review-dots');
    dots.setAttribute('aria-hidden','true');
    for(let i=0;i<3;i++)node(dots,'i',i<count?'is-lit':'');
    node(bar,'span',entry.status==='due'?'ready':'',label);
    if(kept)bar.classList.add('complete');
    return bar;
  }

  function result(host,entry,{right,when,follow,used}) {
    entry=entry&&typeof entry==='object'?entry:{};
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
  return Object.freeze({steps,result,challenge});
})();
