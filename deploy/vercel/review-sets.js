'use strict';

// Only the results of new questions belong in a learning profile. A teacher's
// suggestions are kept separately for the current signed-in tab.
window.ReviewSets=(()=>{
  const all=()=>[...window.RecapG11,...window.RecapG12];
  const validDay=n=>Number.isSafeInteger(n)&&n>=0&&n<3000000;
  const own=(o,k)=>o&&Object.hasOwn(o,k)?o[k]:undefined;
  function clean(state){
    const rows={},source=own(state,'topicRounds');
    if(!source||typeof source!=='object'||Array.isArray(source))return rows;
    for(const {id,items} of all()){
      const row=own(source,id);
      if(!row||!validDay(row.day)||!Number.isSafeInteger(row.index)||row.index<0||row.index>=items.length||
        !['first','corrected','retry'].includes(row.result)||![0,1,2].includes(row.step)||
        (row.result==='first')!==(row.step>0)||typeof row.missed!=='boolean'||
        (!row.missed&&row.result!=='first'))continue;
      const {index,day,result,step,missed}=row;
      rows[id]={index,day,result,step,missed};
      if(missed&&Number.isInteger(row.lastMiss)&&row.lastMiss>=0&&row.lastMiss<items.length){
        rows[id].lastMiss=row.lastMiss;
      }
    }
    return rows;
  }
  function record(state,items,results,day,save){
    if(!validDay(day)||!Array.isArray(results)||!results.length||results.length>3||
       items.length!==results.length||new Set(items.map(q=>q.id)).size!==items.length)return false;
    const next=clean(state);
    for(const [pos,q] of items.entries()){
      const r=results[pos],topic=all().find(t=>t.id===q.id);
      if(!topic||!r||q.id!==r.id||q.index!==r.index||!Number.isInteger(r.index)||
        !topic.items[r.index]||typeof r.first!=='boolean'||typeof r.correct!=='boolean'||(r.first&&!r.correct))return false;
      const prev=next[r.id],result=r.first?'first':r.correct?'corrected':'retry';
      const progress=prev&&prev.day<=day?prev.step:0;
      const step=!r.first?0:progress&&prev.day<day&&prev.index!==r.index?2:Math.max(1,progress);
      next[r.id]={index:r.index,day,result,step,missed:!r.first||!!prev?.missed};
      if(!r.first)next[r.id].lastMiss=r.index;
      else if(prev?.lastMiss!==undefined)next[r.id].lastMiss=prev.lastMiss;
    }
    const old=state.topicRounds;
    state.topicRounds=next;
    try{if(save())return true;}catch{}
    if(old===undefined)delete state.topicRounds;else state.topicRounds=old;
    return false;
  }
  function status(row,day){
    if(!row)return 'New';
    if(row.result==='retry')return 'Retry';
    if(row.step===2&&row.day+7<=day)return 'Week check';
    if(row.step===2)return 'Recalled twice';
    if(row.day<day)return 'Ready';
    return row.result==='corrected'?'Corrected':'Check tomorrow';
  }
  function select(bank,rows,day){
    // A fresh miss comes first. Move checks already passed today out of the
    // way, giving new topics a chance before extra practice.
    function priority(r){
      if(!r)return 3;
      if(r.result==='retry')return 0;
      if(r.day<day&&r.step<2)return 1;
      if(r.step===2&&r.day+7<=day)return 2;
      return r.step===2?5:4;
    }
    return bank.slice().sort((a,b)=>priority(rows[a.id])-priority(rows[b.id])||
      (rows[a.id]?.day??0)-(rows[b.id]?.day??0)).slice(0,3);
  }
  function ready(state,day,course){
    const bank=course==='g12'?window.RecapG12:window.RecapG11;
    const rows=clean(state);
    const due=bank.filter(t=>{
      const row=rows[t.id];
      return row&&row.day+(row.step===2?7:1)<=day;
    });
    if(!due.length)return null;
    const batch=select(due,rows,day);
    const first=batch[0];
    const dates=batch.map(t=>rows[t.id].day+(rows[t.id].step===2?7:1));
    const signature=batch.map(t=>t.id+'.'+rows[t.id].day+'.'+rows[t.id].index).join('/');
    return {type:'topic',due:Math.min(...dates),item:{id:signature,topics:batch.map(t=>t.id)},
      name:(course==='g12'?'Paper 3':'Paper 2')+(batch.every(t=>rows[t.id].step===2)?' · Week check':' · Topic review'),
      label:batch.length===1?'Revisit '+first.name:'Revisit '+batch.length+' topics'};
  }
  function outcome(before,after,items,day){
    const twice=items.filter(t=>after[t.id]?.step===2&&before[t.id]?.step===1);
    const kept=items.filter(t=>after[t.id]?.step===2&&before[t.id]?.step===2&&before[t.id].day+7<=day);
    if(kept.length)return kept.length===1?'Remembered a week later · '+kept[0].topic:
      'Remembered '+kept.length+' topics a week later.';
    if(twice.length)return twice.length===1?'Recalled twice · '+twice[0].topic:
      'Recalled twice · '+twice.length+' topics on different days.';
    if(items.some(t=>after[t.id]?.result==='retry'))return 'Find the explanation and a new question in Mistakes.';
    if(items.some(t=>after[t.id]?.step<2))return 'Try a different question tomorrow to check what stuck.';
    return 'Next check in a week.';
  }
  function questions(topics,rows){
    return topics.map(({id,name,items,start})=>{
      const index=rows[id]?(rows[id].index+1)%items.length:start??0;
      return {...items[index],choices:items[index].choices.slice(),topic:name,id,index};
    });
  }
  function misses(state){
    const rows=clean(state);
    return all().filter(t=>rows[t.id]?.missed)
      .map(t=>({id:t.id,name:t.name,correct:rows[t.id].result!=='retry',
        question:t.items[rows[t.id].lastMiss]}))
      .sort((a,b)=>a.correct-b.correct);
  }
  return Object.freeze({all,clean,record,questions,status,select,ready,outcome,misses});
})();
