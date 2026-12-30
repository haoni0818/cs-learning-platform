'use strict';

// A short practice check. No storage, network, grades or scheduling.
window.ChapterCheck=(()=>{
  const list=value=>Array.isArray(value)?value:[];
  const index=n=>Number.isSafeInteger(n)&&n>=0;
  const named=s=>typeof s==='string'&&s.trim().length>0;

  // Shuffle a private copy so ties rotate without relying on global randomness.
  function shuffle(rows,seed){
    let n=2166136261;
    for(const c of String(seed))n=Math.imul(n^c.charCodeAt(0),16777619);
    for(let i=rows.length-1;i>0;i--){
      n=(Math.imul(n,1664525)+1013904223)>>>0;
      const j=Math.floor(n/4294967296*(i+1));
      [rows[i],rows[j]]=[rows[j],rows[i]];
    }
  }

  function plan(input){
    const {items,chapter,limit=5,seed=0,exclude,seen,weak}=input||{};
    if(!index(chapter)||!chapter||!index(limit)||!limit)return [];
    const reserved=new Set(list(exclude)),used=new Set(list(seen)),needs=new Set(list(weak));
    const rows=list(items).filter(q=>q?.chapter===chapter&&named(q.topic)&&index(q.skill)&&
      index(q.variant)&&named(q.key)&&!reserved.has(q.key));
    if(!rows.length)return [];
    shuffle(rows,seed);

    // Minimum-cost matching. A greedy pick of a shared prompt can strand
    // another skill with no alternative, so allow earlier picks to move.
    // The bank assigns each skill to one topic. Skill and prompt each have
    // one slot. Fill the check, prefer fresh prompts, then topic breadth,
    // then weak skills. A priority outweighs all lower costs combined.
    const size=Math.min(limit,rows.length),weight=size+1;
    const start=[],end=[],topics=new Map(),skills=new Map(),keys=new Map();
    function edge(from,to,cost,slots=1){
      const reverse={from:to,to:from,cost:-cost,slots:0};
      const forward={from,to,cost,slots,reverse};
      reverse.reverse=forward;
      from.push(forward);to.push(reverse);
      return forward;
    }
    const choices=rows.map(q=>{
      if(!topics.has(q.topic)){
        const topic=[];
        topics.set(q.topic,topic);
        edge(start,topic,0);
        edge(start,topic,weight,size-1);
      }
      if(!skills.has(q.skill)){
        skills.set(q.skill,[]);
        edge(topics.get(q.topic),skills.get(q.skill),needs.has(q.skill)?0:1);
      }
      if(!keys.has(q.key)){
        keys.set(q.key,[]);
        edge(keys.get(q.key),end,used.has(q.key)?weight*weight:0);
      }
      return edge(skills.get(q.skill),keys.get(q.key),0);
    });
    for(let count=0;count<size;count++){
      const costs=new Map([[start,0]]),via=new Map(),queue=[start];
      for(const node of queue){
        for(const step of node){
          if(!step.slots)continue;
          const cost=costs.get(node)+step.cost;
          if(cost>=(costs.get(step.to)??Infinity))continue;
          costs.set(step.to,cost);via.set(step.to,step);
          queue.push(step.to);
        }
      }
      if(!via.has(end))break;
      for(let node=end;node!==start;){
        const step=via.get(node);
        step.slots--;step.reverse.slots++;
        node=step.from;
      }
    }
    return rows.filter((_,i)=>!choices[i].slots);
  }

  // Only explicit booleans count. Skipped items are not diagnosed as errors.
  function summary(plan,results){
    const rows=list(plan),answers=list(results),total=rows.length;
    const missed=new Set(),topics=new Set(),unanswered=new Set();
    let correct=0,answered=0;
    rows.forEach((q,i)=>{
      if(typeof answers[i]!=='boolean'){unanswered.add(q.skill);return;}
      answered++;
      if(answers[i])correct++;
      else{missed.add(q.skill);topics.add(q.topic);}
    });
    return {total,answered,correct,complete:total>0&&answered===total,
      missedSkills:[...missed],missedTopics:[...topics],unansweredSkills:[...unanswered]};
  }
  return Object.freeze({plan,summary});
})();
