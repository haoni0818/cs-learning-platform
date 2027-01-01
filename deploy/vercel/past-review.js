'use strict';

// Only corrected mistakes need extra storage. A partial score is itself a
// pending retry. Full marks without a prior miss never create a review.
window.PastReview=(()=>{
  const gaps=[1,3,7];
  function create(state,day){
    function status(id){
      const pair=state.pastScores?.[id];
      if(!pair)return null;
      if(pair[0]<pair[1])return {key:'retry',label:'Retry',order:1};
      const review=state.pastReviews?.[id];
      if(!review)return null;
      const [stage,due]=review;
      if(stage===gaps.length)return {key:'mastered',label:'Mastered',order:3};
      const remaining=due-day();
      const next=remaining<=0?'Due now':remaining===1?'Tomorrow':'In '+remaining+' days';
      return {key:remaining<=0?'due':'learning',label:next+' · '+stage+'/3 reviews',
        order:remaining<=0?0:2,due};
    }
    function counts(){
      const result={retry:0,due:0,learning:0,mastered:0};
      for(const id of Object.keys(state.pastScores||{})){
        const item=status(id);
        if(item)result[item.key]++;
      }
      return {...result,ready:result.due+result.retry,total:result.due+result.retry+result.learning+result.mastered};
    }
    function record(id,score,max,result,meta,save,historical=false){
      const {pastScores,pastFocus,pastReviews}=state;
      const old=pastScores?.[id],today=day();
      const reviews={...pastReviews};
      const previous=reviews[id];
      if(score<max||old?.[1]!==max)delete reviews[id];
      else if(old[0]<max)reviews[id]=[0,today+gaps[0]];
      else if(!historical&&previous&&previous[0]<gaps.length&&previous[1]<=today){
        const stage=previous[0]+1;
        reviews[id]=[stage,stage===gaps.length?0:today+gaps[stage]];
      }
      state.pastScores={...pastScores,[id]:[score,max]};
      if(Object.keys(reviews).length)state.pastReviews=reviews;
      else delete state.pastReviews;
      let saved=false;
      try{
        const skill=window.PersonalReview?.note(state,id,today,score,max,meta,result);
        saved=save();
        return saved?(skill||true):false;
      }finally{
        if(!saved){
          for(const [key,value] of Object.entries({pastScores,pastFocus,pastReviews})){
            if(value===undefined)delete state[key];
            else state[key]=value;
          }
        }
      }
    }
    return {status,counts,record};
  }

  // Latest marks, not attempt history. Multi-chapter questions count once
  // in each tagged chapter, including full marks in each denominator.
  function chapters(questions,scores){
    const rows=new Map();
    for(const q of questions){
      if(q.locked||!scores.has(q.id))continue;
      for(const chapter of new Set(q.chapters)){
        if(!rows.has(chapter))rows.set(chapter,{chapter,missed:0,total:0});
        const row=rows.get(chapter);
        row.total++;
        if(scores.get(q.id)<q.marks)row.missed++;
      }
    }
    return [...rows.values()].filter(r=>r.missed).sort((a,b)=>
      b.missed/b.total-a.missed/a.total||b.missed-a.missed||a.chapter-b.chapter);
  }
  return Object.freeze({create,chapters});
})();
