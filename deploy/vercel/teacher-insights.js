'use strict';

// Count the latest submission per learner. Pending revisions replace their
// earlier score in the current cohort, without erasing the marking history.
function paperClassReview(rows,maxima){
  const questions=Object.entries(maxima).map(([id,max],i)=>({id,max,n:i+1,marks:0,below:0,blank:0,revised:0,gained:0}));
  const counts=new Map(),taskCounts=new Map();
  let returned=0,pending=0,invalid=0,compared=0,improved=0;
  function complete(v){
    const doc=v.feedback;
    return doc && doc.version===v.version && doc.items && Object.keys(doc.items).length===questions.length &&
      questions.every(({id,max})=>{
        const row=doc.items[id];
        return typeof v.answers[id]==='string' && Number.isInteger(row?.mark) && row.mark>=0 && row.mark<=max &&
          (!Object.hasOwn(row,'skill') || row.mark<max && Number.isInteger(row.skill) && row.skill>=0 && row.skill<24);
      });
  }
  for(const versions of rows.values()){
    const current=versions.at(-1);
    if(!current.feedback){pending++;continue;}
    if(!complete(current)){invalid++;continue;}
    returned++;
    const seen=new Set(),tasks=new Map();
    const previous=versions.slice(0,-1).reverse().find(complete);
    let change=0;
    for(const q of questions){
      const {mark,skill}=current.feedback.items[q.id];
      q.marks+=mark;
      if(mark<q.max)q.below++;
      if(!current.answers[q.id].trim())q.blank++;
      if(skill!==undefined){
        seen.add(skill);
        const task=window.PaperFocus.projection(q.id,skill);
        // A learner may need both directions of a conversion. Keep a generic
        // skill suggestion separate from a known operation at index zero.
        tasks.set(skill+'/'+task.source,task);
      }
      if(previous){
        const delta=mark-previous.feedback.items[q.id].mark;
        change+=delta;
        if(current.answers[q.id]!==previous.answers[q.id]){
          q.revised++;
          if(delta>0)q.gained++;
        }
      }
    }
    for(const id of seen)counts.set(id,(counts.get(id)||0)+1);
    for(const [key,task] of tasks){
      const existing=taskCounts.get(key);
      if(existing)existing.count++;
      else taskCounts.set(key,{...task,count:1});
    }
    if(previous){compared++;if(change>0)improved++;}
  }
  questions.sort((a,b)=>b.below-a.below || a.marks/a.max-b.marks/b.max || a.n-b.n);
  const skills=[...counts].map(([id,count])=>({id,count})).sort((a,b)=>b.count-a.count || a.id-b.id);
  const operations=[...taskCounts.values()].sort((a,b)=>b.count-a.count || a.id-b.id ||
    (a.source??Infinity)-(b.source??Infinity));
  return {returned,pending,invalid,compared,improved,questions,skills,operations};
}

function createPaperInsights({host,cloud,add,preview}){
  const names=window.PaperFocus.groups.flatMap(group=>group.skills);
  const learners=n=>n+(n===1?' learner':' learners');
  let previous='';
  function reset(){
    previous='';
    host.replaceChildren();
    host.open=false;
    host.hidden=true;
  }
  function render(rows){
    if(!rows.size)return reset();
    const data=paperClassReview(rows,cloud.paperMaxima);
    const key=JSON.stringify(data);
    if(key===previous)return;
    previous=key;
    const {returned,pending,invalid,compared,improved,questions,skills,operations}=data;
    const first=questions[0],top=skills[0];
    host.hidden=false;
    host.replaceChildren();
    const summary=add(host,'summary');
    add(summary,'strong','Class review · '+returned+' of '+rows.size+' returned');
    if(top)add(summary,'span',names[top.id]+' · '+learners(top.count));
    else if(returned)add(summary,'span',first.below?'Q'+first.n+' · '+first.below+' below full marks':'Full marks throughout');
    const body=add(host,'div');
    const status=['Latest submissions only',pending+' awaiting marks'];
    if(invalid)status.push(invalid+' invalid returns excluded');
    if(compared)status.push(improved+' of '+compared+' scored higher on resubmission');
    add(body,'p',status.join(' · '));
    if(!returned){
      add(body,'p','Return marks to see which questions to revisit.');
      return;
    }
    if(operations.length){
      add(body,'h3','Recommended practice');
      add(body,'p','Each learner counts once per task. Examples open in a new tab.');
      let links=add(body,'div');links.className='paper-skills';
      for(const [i,{id,source,label,count}] of operations.entries()){
        if(i===3){
          const more=add(body,'details');
          add(more,'summary','More tasks · '+(operations.length-i));
          links=add(more,'div');links.className='paper-skills';
        }
        // Only public skill and exercise indices belong on a shared display.
        const link=add(links,'a',label);
        add(link,'span',count+' ↗');
        link.href='./?v=99#skill/'+id+(source>0?'/'+source:'');
        link.target='_blank';
        link.rel='noopener noreferrer';
        link.setAttribute('aria-label',label+' · '+learners(count)+' · Open practice in a new tab');
      }
    }
    add(body,'h3','Questions to review');
    add(body,'p','Sorted by the number below full marks. Select a row to preview the question.');
    for(const q of questions){
      const row=add(body,'button');
      row.type='button';
      row.className='paper-result';
      row.setAttribute('data-assignment-item',String(q.n));
      row.setAttribute('aria-controls','paper-review');
      const [,series,paper,no]=q.id.split('_');
      const ref=add(row,'span');
      add(ref,'strong','Q'+q.n);
      add(ref,'small',series.toUpperCase()+'/'+paper+' · '+no.toUpperCase());
      const count=add(row,'span',q.below?q.below+' of '+returned+' below full marks':'All full marks');
      if(q.blank)add(count,'small',q.blank+' blank');
      if(q.revised)add(count,'small',q.gained+' of '+q.revised+' revised answers gained marks');
      const score=add(row,'span');
      const average=q.marks/returned;
      add(score,'span','Mean '+average.toFixed(1)+' / '+q.max);
      const meter=add(score,'meter');
      meter.max=q.max;
      meter.value=average;
      meter.setAttribute('aria-hidden','true');
      row.onclick=()=>preview(q.id,row);
    }
  }
  return {reset,render};
}
