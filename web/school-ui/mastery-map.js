'use strict';
// Mastery map phase 1 (read-only): one path across 9618, nodes lit by
// evidence from every surface. Shared by school + public like
// evidence-signal.js. Aggregation only — no storage changes, no new
// grading rules. State language reuses EvidenceSignal's four signals
// plus 'unseen' for no evidence yet.
window.MasteryMap=(()=>{
  const RANK={unseen:0,completed:1,corrected:2,independent:3,delayed:4};
  const META={
    unseen:{icon:'○',label:'Not started'},
    completed:{icon:'○',label:'Completed'},
    corrected:{icon:'◐',label:'Corrected'},
    independent:{icon:'●',label:'Correct first try'},
    delayed:{icon:'◆',label:'Still correct later'},
  };
  const fromState=s=>window.EvidenceSignal?window.EvidenceSignal.fromState(s):'completed';
  // Node state is the median skill state: one strong skill cannot light
  // a whole topic, one weak skill cannot hide the rest.
  function medianState(states){
    if(!states.length)return 'unseen';
    const sorted=states.map(s=>RANK[s]??0).sort((a,b)=>a-b);
    const mid=sorted[Math.floor((sorted.length-1)/2)];
    return Object.keys(RANK).find(k=>RANK[k]===mid)||'unseen';
  }
  // Guest skill evidence, conservative like EvidenceSignal.classify:
  // passed alone (hint unknown) is only Completed; corrected misses are
  // Corrected; 3 distinct no-hint variants (skillWins/mastered) is
  // Independent; a kept review (stage 3) or independent passes on a
  // scheduled check is Delayed.
  function guestSkill(state,id,recall){
    const evidence=[];
    const review=state.reviews?.[id];
    const misses=Array.isArray(state.skillMisses?.[id])?state.skillMisses[id].filter(m=>m&&typeof m==='object'):[];
    const wins=Array.isArray(state.skillWins?.[id])?state.skillWins[id]:[];
    if(state.passed?.[id])evidence.push({source:'practice',label:'Answered correctly in practice'});
    if(misses.some(m=>m.corrected))evidence.push({source:'correction',label:'Missed, then corrected'});
    else if(misses.length)evidence.push({source:'practice',label:'Attempted, not yet corrected'});
    if(wins.length)evidence.push({source:'daily',label:wins.length+' different question'+(wins.length===1?'':'s')+' right without hints'});
    if(review?.independent>0)evidence.push({source:'check',label:'Passed '+review.independent+' scheduled independent check'+(review.independent===1?'':'s')});
    if(review&&review.stage>=3&&review.due==null)evidence.push({source:'check',label:'Kept after scheduled checks'});
    let result='unseen';
    if(evidence.length)result='completed';
    if(misses.some(m=>m.corrected))result='corrected';
    if(recall?.mastered?recall.mastered(state,id):wins.length>=3)result='independent';
    if(review?.independent>0)result='delayed';
    return {id,state:result,evidence};
  }
  // Guest registry: every topic in GuestNetworks, chapter resolved with
  // the existing notesChapter mapping (exam topics carry examChapter).
  function buildGuest(state,topics,chapterOf,recall){
    const chapters=new Map();
    topics.forEach((topic,i)=>{
      const chapter=chapterOf(i);
      const skills=topic.skills.map((skill,j)=>({
        ...guestSkill(state,4*i+j,recall),name:skill.name}));
      const cards=(topic.cards||[]).map((card,j)=>10*i+j)
        .filter(id=>state.cards?.[id]!==undefined||state.cardReviews?.[id]);
      const known=cards.filter(id=>state.cards?.[id]).length;
      const node={id:'guest-'+i,topicIndex:i,name:topic.name,chapter,
        state:medianState(skills.map(s=>s.state)),skills,
        evidence:skills.flatMap(s=>s.evidence.map(e=>({...e,skill:s.name})))};
      if(cards.length)node.evidence.push({source:'flashcards',
        label:known+' of '+cards.length+' flashcards recalled'});
      if(!chapters.has(chapter))chapters.set(chapter,{chapter,nodes:[]});
      chapters.get(chapter).nodes.push(node);
    });
    return finish(chapters);
  }
  // School registry: transfer topics (AS, string topics with proof-chain
  // stages) plus A2 Paper 3 sections from paper-filter metadata, which
  // have no student evidence source yet and therefore read unseen.
  function buildSchool(transfer,paperFilter,registry){
    const chapters=new Map();
    for(const topic of transfer?.topics||[]){
      const chain=topic.chain||topic.history||[];
      const evidence=chain.map(row=>({source:row.source||'homework',
        label:(row.passed?'Passed':'Attempted')+' '+(row.question_id||'question')+
          (row.first?' first try':'')}));
      const node={id:'school-'+topic.topic,name:topic.topic,chapter:topic.chapter,
        state:!topic.stage||topic.stage==='history'?'unseen':
          topic.stage==='retry'||topic.stage==='pending'?'completed':fromState(topic.stage),
        skills:[],evidence};
      if(!chapters.has(topic.chapter))chapters.set(topic.chapter,{chapter:topic.chapter,nodes:[]});
      chapters.get(topic.chapter).nodes.push(node);
    }
    // Full AS registry from /v1/study-links so untouched topics still
    // appear on the path as unseen.
    const seen=new Set([...chapters.values()].flatMap(c=>c.nodes.map(n=>n.name)));
    for(const [topic,refs] of Object.entries(registry||{})){
      const chapter=refs?.[0]?.chapter;
      if(!chapter||seen.has(topic))continue;
      if(!chapters.has(chapter))chapters.set(chapter,{chapter,nodes:[]});
      chapters.get(chapter).nodes.push({id:'school-'+topic,name:topic,chapter,
        state:'unseen',skills:[],evidence:[]});
    }
    for(const [chapter,data] of Object.entries(paperFilter?.chapters||{})){
      const n=Number(chapter);
      if(!chapters.has(n))chapters.set(n,{chapter:n,nodes:[]});
      for(const section of data.sections||[])
        chapters.get(n).nodes.push({id:'a2-'+section.code,name:section.code+' '+section.name,
          chapter:n,state:'unseen',skills:[],evidence:[],
          note:'Paper 3 section — evidence joins when A2 checks are tracked'});
    }
    return finish(chapters);
  }
  function finish(chapters){
    const list=[...chapters.values()].sort((a,b)=>a.chapter-b.chapter);
    const nodes=list.flatMap(c=>c.nodes);
    const counts={unseen:0,completed:0,corrected:0,independent:0,delayed:0};
    nodes.forEach(n=>counts[n.state]++);
    const current=nodes.find(n=>RANK[n.state]<3)||null;
    return {chapters:list,nodes,counts,total:nodes.length,current};
  }
  const ORDER=['delayed','independent','corrected','completed','unseen'];
  // One segmented bar: one segment per topic, left to right in path
  // order, coloured by evidence state; grey = not started. Chapters
  // are groups with a tick label underneath. No text list.
  function bar(host,model,{add,button,onPick,onPickChapter}={}){
    const wrap=add(host,'div','mm-bar-wrap');
    const track=add(wrap,'div','mm-track');
    if(!onPick){track.setAttribute('role','img');
      track.setAttribute('aria-label',model.total+' topics: '+ORDER.filter(s=>model.counts[s])
        .map(s=>model.counts[s]+' '+META[s].label.toLowerCase()).join(', '));}
    const labels=add(wrap,'div','mm-chapters');
    let seen=0;
    for(const {chapter,nodes} of model.chapters){
      const group=add(track,'div','mm-group');
      group.style.flex=nodes.length+' 1 0';
      for(const node of nodes){
        const seg=onPick?button(group,'mm-seg mm-'+node.state,'',()=>onPick(node))
          :add(group,'span','mm-seg mm-'+node.state);
        seg.title='Ch '+chapter+' · '+node.name+' — '+META[node.state].label;
        if(model.current&&node.id===model.current.id)seg.classList.add('mm-current');
        if(onPick)seg.setAttribute('aria-label',seg.title);
      }
      if(chapter===1||chapter%5===0){
        const label=onPickChapter?button(labels,'mm-chapter-label','Ch '+chapter,()=>onPickChapter(chapter))
          :add(labels,'span','mm-chapter-label','Ch '+chapter);
        label.style.left=(100*seen/Math.max(1,model.total))+'%';
      }
      seen+=nodes.length;
    }
    return wrap;
  }
  function legend(host,model,add){
    const row=add(host,'span','mm-legend');
    for(const state of ORDER){
      const item=add(row,'span','mm-legend-item');
      add(item,'span','mm-swatch mm-'+state);
      add(item,'span','',META[state].label+' '+model.counts[state]);
      item.title=META[state].label;
    }
    add(row,'span','mm-legend-total','of '+model.total+' topics');
    return row;
  }
  function render(host,model,{add,button,onPickChapter}={}){
    const wrap=add(host,'div','mastery-map');
    const head=add(wrap,'div','mm-head');
    add(head,'h2','','Mastery map');
    add(head,'p','mm-summary',model.total+' topics'+
      (model.current?' · Now: Ch '+model.current.chapter+' '+model.current.name:model.total?' · All independent or better':''));
    const detail=add(wrap,'p','mm-detail-line');
    detail.setAttribute('aria-live','polite');
    const show=node=>{detail.textContent='Ch '+node.chapter+' · '+node.name+' — '+META[node.state].label+(node.note?' · '+node.note:'');};
    bar(wrap,model,{add,button,onPick:show,onPickChapter});
    legend(wrap,model,add);
    wrap.append(detail);
    if(model.current)show(model.current);
    return wrap;
  }
  // Homepage thumbnail: the same bar, tap to open the map.
  function thumbnail(host,model,{add,button,onOpen}={}){
    const wrap=button(host,'mm-thumb','',()=>onOpen&&onOpen());
    add(wrap,'span','mm-thumb-title','Mastery map · '+model.total+' topics');
    bar(wrap,model,{add});
    legend(wrap,model,add);
    if(model.current)add(wrap,'span','mm-thumb-note','Now: Ch '+model.current.chapter+' '+model.current.name);
    wrap.setAttribute('aria-label','Open mastery map. '+model.total+' topics, '+
      (model.counts.delayed+model.counts.independent)+' independent or better'+
      (model.current?'. Now: '+model.current.name:''));
    return wrap;
  }
  return {RANK,META,medianState,guestSkill,buildGuest,buildSchool,render,thumbnail};
})();
