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
      const prev=next[r.id];
      // A correction can close an older gap after a different question earned
      // a first try. Keep those wins and the date of the last independent
      // answer. Replaying a known answer must not postpone a week check.
      if(q.replay&&r.correct&&prev?.result==='first'&&prev.pending?.includes(r.index)){
        prev.pending=prev.pending.filter(i=>i!==r.index);
        continue;
      }
      const first=r.first&&!q.replay,result=first?'first':r.correct?'corrected':'retry';
      const progress=prev&&prev.day<=day?prev.step:0;
      const step=!first?0:progress&&prev.day<day&&prev.index!==r.index?2:Math.max(1,progress);
      next[r.id]={index:r.index,day,result,step,missed:!first||!!prev?.missed};
      if(first){
        const wins=prev?.result==='first'&&prev.day<=day?prev.wins||[prev.index]:[];
        next[r.id].wins=[...wins.filter(i=>i!==r.index),r.index].slice(-3);
      }
      if(!first)next[r.id].lastMiss=r.index;
      else if(prev?.lastMiss!==undefined)next[r.id].lastMiss=prev.lastMiss;
      if(next[r.id].missed){
        const pending=new Set(prev?.pending);
        // A second miss goes behind any other questions still waiting.
        pending.delete(r.index);
        if(!r.correct)pending.add(r.index);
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
  const mastered=row=>row?.wins?.length===3&&!row.pending?.length;
  const weekly=row=>row.step===2&&!row.pending?.length;
  const dueOn=row=>mastered(row)?Infinity:row.day+(weekly(row)?7:1);
  function status(row,day){
    if(!row)return 'New';
    if(row.pending?.length)return 'See Mistakes';
    if(mastered(row))return 'Mastered';
    if(row.result==='retry')return 'Retry';
    if(row.step===2&&row.day+7<=day)return 'Week check';
    if(row.step===2)return '2 days correct';
    if(row.day<day)return 'Ready';
    return row.result==='corrected'?'Corrected':'Check tomorrow';
  }
  function select(bank,rows,day){
    // Leave today's round alone. Tomorrow, open questions come first even
    // if the learner has since answered three other questions correctly.
    function priority(r){
      if(!r)return 3;
      if(r.pending?.length||r.result==='retry')return 0;
      return weekly(r)?2:1;
    }
    return bank.filter(t=>{
      const r=rows[t.id];
      return !r||dueOn(r)<=day;
    }).sort((a,b)=>priority(rows[a.id])-priority(rows[b.id])||
      (rows[a.id]?.day??0)-(rows[b.id]?.day??0)).slice(0,3);
  }
  function ready(state,day,course){
    const bank=course==='g12'?window.RecapG12:window.RecapG11;
    const rows=clean(state);
    const batch=select(bank.filter(t=>rows[t.id]),rows,day);
    if(!batch.length)return window.PersonalReview?.topicReview?.(state,day,rows)??null;
    const first=batch[0];
    const dates=batch.map(t=>dueOn(rows[t.id]));
    const signature=batch.map(t=>t.id+'.'+rows[t.id].day+'.'+rows[t.id].index).join('/');
    return {type:'topic',due:Math.min(...dates),item:{id:signature,topics:batch.map(t=>t.id)},
      name:(course==='g12'?'Paper 3':'Paper 2')+(batch.every(t=>weekly(rows[t.id]))?' · Week check':' · Topic review'),
      label:batch.length===1?'Revisit '+first.name:'Revisit '+batch.length+' topics'};
  }
  function outcome(before,after,items,day){
    const open=items.filter(t=>after[t.id]?.pending?.length);
    if(open.length){
      const count=open.reduce((n,t)=>n+after[t.id].pending.length,0);
      const [q]=open;
      return count===1?'Open Mistakes to retry '+q.topic+' · Q'+(after[q.id].pending[0]+1)+'.':
        'Open Mistakes to retry '+count+' questions.';
    }
    if(items.some(t=>mastered(after[t.id])))return 'Three different questions correct on the first try. Mastered topics leave suggestions.';
    const twice=items.filter(t=>after[t.id]?.step===2&&before[t.id]?.step===1);
    const kept=items.filter(t=>!t.replay&&after[t.id]?.step===2&&before[t.id]?.step===2&&before[t.id].day+7<=day);
    if(kept.length)return kept.length===1?'Correct a week later · '+kept[0].topic:
      'Correct a week later in '+kept.length+' topics.';
    if(twice.length)return twice.length===1?'First try on two days · '+twice[0].topic:
      'First try on two days in '+twice.length+' topics.';
    if(items.some(t=>after[t.id]?.result==='retry'))return 'Open Mistakes to retry the same question.';
    if(items.some(t=>after[t.id]?.step<2))return 'Try a different question tomorrow to check what stuck.';
    return 'Next check in a week.';
  }
  function questions(topics,rows,day){
    return topics.map(({id,name,items,start})=>{
      const row=rows[id];
      // A manual replay immediately after a miss still rotates. On a later
      // day, start with the oldest outstanding question, even in a new tab.
      const retry=row&&(row.day<day||row.result!=='retry')?row.pending?.[0]:undefined;
      const index=retry??(row?(row.index+1)%items.length:start??0);
      // Rotation can also land on an outstanding item. Only that exact
      // question has already shown its answer and still needs correction.
      const replay=row?.pending?.includes(index)===true;
      return {...items[index],choices:items[index].choices.slice(),topic:name,id,index,replay};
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
