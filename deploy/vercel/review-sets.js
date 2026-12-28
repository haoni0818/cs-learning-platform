'use strict';

// Only the results of new questions belong in a learning profile. A teacher's
// suggestions are kept separately for the current signed-in tab.
window.ReviewSets=(()=>{
  // Keep the four G11 and five G12 review-code slots unchanged. An extra
  // question has its own topic progress and can be revisited from Mistakes.
  const extensions=()=>[...(window.RecapExtraG11||[]),...(window.RecapExtraG12||[])];
  const all=()=>[...window.RecapG11,...window.RecapG12,...extensions()];
  function followUp(results){
    const missed=results.filter(r=>!r.first);
    const bank=extensions();
    return (missed.length?missed:results).flatMap(({id,index})=>{
      const topic=bank.find(t=>t.id===id+'-extra');
      return topic?[{...topic,start:index%topic.items.length}]:[];
    });
  }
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
      if(result==='first'&&Array.isArray(row.wins)&&row.wins.length<=3&&
         new Set(row.wins).size===row.wins.length&&row.wins.includes(index)&&
         row.wins.every(i=>Number.isInteger(i)&&i>=0&&i<items.length))rows[id].wins=row.wins.slice();
      if(missed&&Number.isInteger(row.lastMiss)&&row.lastMiss>=0&&row.lastMiss<items.length){
        rows[id].lastMiss=row.lastMiss;
      }
      if(missed){
        // Older profiles only know the last miss. A first try on another
        // question cannot tell us whether that earlier one was corrected.
        const pending=new Set();
        if(Array.isArray(row.pending)&&row.pending.length<=items.length){
          for(const i of row.pending)if(Number.isInteger(i)&&i>=0&&i<items.length)pending.add(i);
        }else if(result==='first'&&rows[id].lastMiss!==undefined){
          pending.add(rows[id].lastMiss);
        }
        if(result==='retry')pending.add(index);
        else pending.delete(index);
        if(pending.size||rows[id].lastMiss!==undefined)rows[id].pending=[...pending];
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
      if(r.first){
        const wins=prev?.result==='first'&&prev.day<=day?prev.wins||[prev.index]:[];
        next[r.id].wins=[...wins.filter(i=>i!==r.index),r.index].slice(-3);
      }
      if(!r.first)next[r.id].lastMiss=r.index;
      else if(prev?.lastMiss!==undefined)next[r.id].lastMiss=prev.lastMiss;
      if(next[r.id].missed){
        const pending=new Set(prev?.pending);
        if(r.correct)pending.delete(r.index);
        else pending.add(r.index);
        next[r.id].pending=[...pending];
      }
    }
    return commit(state,next,save);
  }
  // An exact retry is a correction only. Keep the regular rotation, date
  // and first-try history, including a later result on another question.
  function retry(state,id,index,correct,save){
    const next=clean(state),row=own(next,id);
    if(typeof correct!=='boolean'||!row?.pending?.includes(index))return false;
    if(!correct)return true;
    row.pending=row.pending.filter(i=>i!==index);
    if(row.index===index)row.result='corrected';
    return commit(state,next,save);
  }
  function commit(state,next,save){
    const old=state.topicRounds;
    state.topicRounds=next;
    try{if(save())return true;}catch{}
    if(old===undefined)delete state.topicRounds;else state.topicRounds=old;
    return false;
  }
  function status(row,day){
    if(!row)return 'New';
    if(row.pending?.length)return 'See Mistakes';
    if(row.wins?.length===3)return 'Mastered';
    if(row.result==='retry')return 'Retry';
    if(row.step===2&&row.day+7<=day)return 'Week check';
    if(row.step===2)return '2 days correct';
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
    return bank.filter(t=>{
      const r=rows[t.id];
      return !r||r.result==='retry'||(r.wins?.length!==3&&r.day+(r.step===2?7:1)<=day);
    }).sort((a,b)=>priority(rows[a.id])-priority(rows[b.id])||
      (rows[a.id]?.day??0)-(rows[b.id]?.day??0)).slice(0,3);
  }
  function ready(state,day,course){
    const bank=course==='g12'?window.RecapG12:window.RecapG11;
    const rows=clean(state);
    const due=bank.filter(t=>{
      const row=rows[t.id];
      return row&&row.wins?.length!==3&&row.day+(row.step===2?7:1)<=day;
    });
    if(!due.length)return window.PersonalReview?.topicReview?.(state,day,rows)??null;
    const batch=select(due,rows,day);
    const first=batch[0];
    const dates=batch.map(t=>rows[t.id].day+(rows[t.id].step===2?7:1));
    const signature=batch.map(t=>t.id+'.'+rows[t.id].day+'.'+rows[t.id].index).join('/');
    return {type:'topic',due:Math.min(...dates),item:{id:signature,topics:batch.map(t=>t.id)},
      name:(course==='g12'?'Paper 3':'Paper 2')+(batch.every(t=>rows[t.id].step===2)?' · Week check':' · Topic review'),
      label:batch.length===1?'Revisit '+first.name:'Revisit '+batch.length+' topics'};
  }
  function outcome(before,after,items,day){
    if(items.some(t=>after[t.id]?.wins?.length===3))return 'Three different questions correct on the first try. Mastered topics leave suggestions.';
    const twice=items.filter(t=>after[t.id]?.step===2&&before[t.id]?.step===1);
    const kept=items.filter(t=>after[t.id]?.step===2&&before[t.id]?.step===2&&before[t.id].day+7<=day);
    if(kept.length)return kept.length===1?'Correct a week later · '+kept[0].topic:
      'Correct a week later in '+kept.length+' topics.';
    if(twice.length)return twice.length===1?'First try on two days · '+twice[0].topic:
      'First try on two days in '+twice.length+' topics.';
    if(items.some(t=>after[t.id]?.result==='retry'))return 'Open Mistakes to retry the same question.';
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
      .flatMap(({id,name:label,items})=>{
        const name=id.endsWith('-extra')?label+' · Extra practice':label;
        const {pending,lastMiss,index,result}=rows[id];
        if(pending?.length)return pending.map(i=>({id,name,index:i,question:items[i],correct:false}));
        const i=lastMiss??(result==='corrected'?index:undefined);
        return i===undefined?[]:[{id,name,index:i,question:items[i],correct:true}];
      })
      .sort((a,b)=>a.correct-b.correct);
  }
  return Object.freeze({all,clean,record,retry,questions,status,select,ready,outcome,misses,followUp});
})();
