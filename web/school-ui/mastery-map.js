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
  function nodeButton(doc,add,button,node,onPick){
    const holder=doc.createElement('div');
    const b=button(holder,'mm-node mm-'+node.state,'',()=>onPick&&onPick(node));
    b.dataset.node=node.id;b.dataset.state=node.state;
    const icon=add(b,'span','mm-icon',META[node.state].icon);
    icon.setAttribute('aria-hidden','true');
    add(b,'span','mm-name',node.name);
    b.setAttribute('aria-label',node.name+'. '+META[node.state].label);
    return b;
  }
  // Full vertical path. Chapter headings are in-map anchors (the old
  // chapter tabs demoted); picking a node shows its evidence makeup.
  function render(host,model,{add,button,onPickChapter}={}){
    const doc=host.ownerDocument;
    const wrap=add(host,'div','mastery-map');
    const head=add(wrap,'div','mm-head');
    add(head,'h2','','Mastery map');
    add(head,'p','mm-summary',model.counts.delayed+' ◆ · '+model.counts.independent+
      ' ● · '+model.counts.corrected+' ◐ of '+model.total+' topics'+
      (model.current?' · Now: '+model.current.name:''));
    const detail=add(wrap,'div','mm-detail');
    detail.setAttribute('aria-live','polite');
    const show=node=>{
      detail.replaceChildren();
      add(detail,'strong','',node.name+' — '+META[node.state].label);
      if(node.note)add(detail,'p','',node.note);
      if(!node.evidence.length)add(detail,'p','','No evidence yet. Practice, homework, flashcards and checks all light this node.');
      const list=add(detail,'ul','mm-evidence');
      node.evidence.slice(0,12).forEach(e=>add(list,'li','',e.label+(e.skill?' ('+e.skill+')':'')));
      if(node.evidence.length>12)add(detail,'p','','+'+(node.evidence.length-12)+' more');
      detail.scrollIntoView?.({block:'nearest',behavior:'smooth'});
    };
    for(const {chapter,nodes} of model.chapters){
      const section=add(wrap,'section','mm-chapter');
      section.id='mm-chapter-'+chapter;
      const title=onPickChapter&&onPickChapter(chapter,true)
        ?button(section,'mm-chapter-title','Chapter '+chapter,()=>onPickChapter(chapter))
        :add(section,'h3','mm-chapter-title','Chapter '+chapter);
      title.setAttribute('aria-label','Chapter '+chapter+', '+
        nodes.filter(n=>RANK[n.state]>=3).length+' of '+nodes.length+' independent or better');
      const path=add(section,'div','mm-path');
      nodes.forEach(node=>path.append(nodeButton(doc,add,button,node,show)));
    }
    if(model.current)show(model.current);
    return wrap;
  }
  // Homepage thumbnail: whole-path progress + current position.
  function thumbnail(host,model,{add,button,onOpen}={}){
    const wrap=button(host,'mm-thumb','',()=>onOpen&&onOpen());
    add(wrap,'span','mm-thumb-title','Mastery map');
    const bar=add(wrap,'span','mm-bar');
    for(const state of ['delayed','independent','corrected','completed']){
      if(!model.counts[state])continue;
      const seg=add(bar,'span','mm-seg mm-'+state);
      seg.style.width=(100*model.counts[state]/Math.max(1,model.total))+'%';
    }
    add(wrap,'span','mm-thumb-note',(model.counts.delayed+model.counts.independent)+
      ' of '+model.total+' topics independent or better'+
      (model.current?' · Now: '+model.current.name:''));
    wrap.setAttribute('aria-label','Open mastery map. '+(model.counts.delayed+model.counts.independent)+' of '+model.total+' topics independent or better'+(model.current?'. Now: '+model.current.name:''));
    return wrap;
  }
  return {RANK,META,medianState,guestSkill,buildGuest,buildSchool,render,thumbnail};
})();
