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
    if(!Array.isArray(states)||!states.length)return 'unseen';
    const sorted=states.map(s=>RANK[s]??0).sort((a,b)=>a-b);
    const mid=sorted[Math.floor((sorted.length-1)/2)];
    return Object.keys(RANK).find(k=>RANK[k]===mid)||'unseen';
  }
  // A real miss opens (or resets) a review at stage zero. Use the
  // scheduler's validation once per map. Waiting and due both count, so
  // the calendar day used to distinguish them does not affect this set.
  function pendingReviews(state,recall){
    const ids=new Set();
    for(const row of recall?.queue?.(state,0)??[]){
      if(row.stage===0&&row.due!=null)ids.add(row.id);
      // The queue only shows the earliest check per skill. Its next
      // operation can still be at zero, even after the first one passed.
      else if(state.reviews?.[row.id]?.others&&
          recall.cleanReview?.(state,row.id)?.others?.some(other=>other.stage===0&&other.due!=null))
        ids.add(row.id);
    }
    return ids;
  }
  // Guest skill evidence, conservative like EvidenceSignal.classify:
  // passed alone (hint unknown) is only Completed; corrected misses are
  // Corrected; 3 distinct no-hint variants (skillWins/mastered) is
  // Independent; a kept review (stage 3) or independent passes on a
  // scheduled check is Delayed.
  function guestSkill(state,id,recall,checked=false,reviews){
    if(!state||typeof state!=='object')state={};
    const evidence=[];
    const active=state.reviews?.[id]&&recall?.cleanReview?.(state,id);
    const review=active??state.reviews?.[id];
    const misses=Array.isArray(state.skillMisses?.[id])?state.skillMisses[id].filter(m=>m&&typeof m==='object'):[];
    const wins=Array.isArray(state.skillWins?.[id])?state.skillWins[id]:[];
    const pending=recall?.pendingCheck?.(state,id);
    const pendingReview=(reviews??pendingReviews(state,recall)).has(id);
    if(state.passed?.[id])evidence.push({source:'practice',label:'Answered correctly in practice'});
    if(pendingReview)evidence.push({source:'check',label:'Scheduled review pending'});
    if(pending)evidence.push({source:'chapter',label:'Quick check missed · Independent review pending'});
    else if(checked)evidence.push({source:'chapter',label:'Attempted in a quick check'});
    if(misses.some(m=>m.corrected))evidence.push({source:'correction',label:'Missed, then corrected'});
    else if(misses.length)evidence.push({source:'practice',label:'Attempted, not yet corrected'});
    if(wins.length)evidence.push({source:'daily',label:wins.length+' different question'+(wins.length===1?'':'s')+' right without hints'});
    const tracks=active?.others?[active,...active.others]:null;
    if(tracks){
      const checked=tracks.filter(row=>row.independent>0).length;
      evidence.push({source:'check',label:checked+' of '+tracks.length+' skills recalled later without hints'});
    }else if(review?.independent>0)evidence.push({source:'check',label:'Passed '+review.independent+' scheduled independent check'+(review.independent===1?'':'s')});
    if(review&&review.stage>=3&&review.due==null)evidence.push({source:'check',label:'Kept after scheduled checks'});
    if(!evidence.length&&Number.isSafeInteger(state.tries?.[id])&&state.tries[id]>0)
      evidence.push({source:'practice',label:'Tried a practice question'});
    let result='unseen';
    if(evidence.length)result='completed';
    if(misses.some(m=>m.corrected))result='corrected';
    if(!pending&&!pendingReview){
      if(recall?.mastered?recall.mastered(state,id):wins.length>=3)result='independent';
      if(tracks?tracks.every(row=>row.independent>0):review?.independent>0)result='delayed';
    }
    return {id,state:result,evidence,...(pending?{pendingCheck:true}:{}),...(pendingReview?{pendingReview:true}:{})};
  }
  // Guest registry: every topic in GuestNetworks, chapter resolved with
  // the existing notesChapter mapping (exam topics carry examChapter).
  function buildGuest(state,topics,chapterOf,recall){
    const chapters=new Map(),checks=window.ChapterRound?.clean?.(state.chapterChecks);
    const reviews=pendingReviews(state,recall);
    topics.forEach((topic,i)=>{
      const chapter=chapterOf(i);
      const tried=checks?.[chapter]?.tried;
      const skills=topic.skills.map((skill,j)=>({
        ...guestSkill(state,4*i+j,recall,tried?.includes(4*i+j),reviews),name:skill.name}));
      const cards=(topic.cards||[]).map((card,j)=>10*i+j)
        .filter(id=>state.cards?.[id]!==undefined||state.cardReviews?.[id]);
      const known=cards.filter(id=>state.cards?.[id]).length;
      // Some imported topic titles include the chapter number. The map
      // already supplies it. Keep section numbers and the source title intact.
      const prefix=/^(?:Chapter |Ch )?(\d+)\s*·\s*(.+)$/i.exec(topic.name);
      const name=prefix&&Number(prefix[1])===chapter?prefix[2]:topic.name;
      const node={id:'guest-'+i,topicIndex:i,name,chapter,
        state:medianState(skills.map(s=>s.state)),skills,
        evidence:skills.flatMap(s=>s.evidence.map(e=>({...e,skill:s.name})))};
      // The median summarises progress, but it can hide an untried skill,
      // a hinted answer or an outstanding check. Each registered skill
      // needs its own independent evidence before the path can move on.
      const remaining=skills.filter(s=>RANK[s.state]<RANK.independent);
      if(remaining.length&&RANK[node.state]>=RANK.independent)node.state='completed';
      if(skills.length>1&&remaining.length===1){
        const skill=remaining[0];
        if(skill.name)node.skillHint=(skill.pendingCheck||skill.pendingReview?
          'Review pending · ':'Practise without hints · ')+skill.name;
      }
      // An answered question is enough to show learning even when most
      // skills are untouched.
      node.attempted=skills.filter(s=>s.state!=='unseen').length;
      if(node.attempted&&node.state==='unseen')node.displayState='completed';
      if(!node.attempted&&cards.length)node.cardsOnly=true;
      if(cards.length)node.evidence.push({source:'flashcards',
        label:known+' of '+cards.length+' flashcards recalled'});
      if(!chapters.has(chapter))chapters.set(chapter,{chapter,nodes:[]});
      chapters.get(chapter).nodes.push(node);
    });
    return finish(chapters);
  }
  // School registry: transfer topics (AS, string topics with proof-chain
  // stages) plus A2 Paper 3 sections from paper-filter metadata. A2
  // evidence joins from the attempts overview (per-question latest
  // graded score): paper-filter groups map question ids to sections.
  // Conservative like EvidenceSignal.classify — hint/first-try history
  // is unknown for these attempts, so A2 evidence caps at 'completed'
  // (Learning) and never claims independent/delayed mastery.
  function buildSchool(transfer,paperFilter,registry,attempts){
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
    const sectionOf=new Map();
    for(const group of paperFilter?.groups||[]){
      if(group.gid)sectionOf.set(group.gid,group.section);
      for(const source of group.sources||[])
        if(source.id)sectionOf.set(source.id,group.section);
    }
    const a2Evidence=new Map();
    // A failed or incomplete overview cannot establish that a section was
    // never attempted. Keep any valid evidence from a partial response.
    const questions=attempts?.questions;
    const valid=row=>typeof row?.question_id==='string'&&row.question_id.trim()&&
      Number.isSafeInteger(row.count)&&row.count>=0;
    const historyReady=Array.isArray(questions)&&questions.every(valid)&&
      (attempts.total===undefined||questions.reduce((sum,row)=>sum+row.count,0)===attempts.total);
    for(const row of Array.isArray(questions)?questions:[]){
      if(!valid(row))continue;
      const section=sectionOf.get(row.question_id);
      if(!section||!(row.count>0))continue;
      if(!a2Evidence.has(section))a2Evidence.set(section,[]);
      const graded=Number.isFinite(row.graded?.score)&&Number.isFinite(row.graded?.max_marks)&&row.graded;
      a2Evidence.get(section).push({source:'practice',
        label:'Attempted Paper 3 question'+(graded?
          ' · latest mark '+graded.score+'/'+graded.max_marks:'')});
    }
    for(const [chapter,data] of Object.entries(paperFilter?.chapters||{})){
      const n=Number(chapter);
      if(!chapters.has(n))chapters.set(n,{chapter:n,nodes:[]});
      for(const section of data.sections||[]){
        const evidence=a2Evidence.get(section.code)||[];
        chapters.get(n).nodes.push({id:'a2-'+section.code,name:section.code+' '+section.name,
          chapter:n,state:evidence.length?'completed':'unseen',skills:[],evidence,
          ...(evidence.length?{}:historyReady?{note:'Paper 3 section — no attempts yet'}:
            {historyUnavailable:true,note:'Paper 3 attempt history unavailable'})});
      }
    }
    return finish(chapters);
  }
  // Chapter titles match navigation.js (9618 Ch1-20).
  const CHAPTER_NAMES=['','Information representation','Communication','Hardware',
    'Processor fundamentals','System software','Security & privacy','Ethics & ownership',
    'Databases','Algorithm design','Data types & structures','Programming',
    'Software development','Data representation','Communication & Internet',
    'Hardware & virtual machines','System software','Security','Artificial intelligence',
    'Computational thinking','Further programming'];
  function finish(chapters){
    for(let chapter=1;chapter<=20;chapter++)
      if(!chapters.has(chapter))chapters.set(chapter,{chapter,nodes:[]});
    const list=[...chapters.values()].sort((a,b)=>a.chapter-b.chapter);
    const nodes=list.flatMap(c=>c.nodes);
    const counts={unseen:0,completed:0,corrected:0,independent:0,delayed:0};
    nodes.forEach(n=>counts[n.state]=(counts[n.state]||0)+1);
    const current=nodes.find(n=>RANK[n.state]<3)||null;
    return {chapters:list,nodes,counts,total:nodes.length,current};
  }
  // Keep both years browsable. Only the current pointer is scoped to the
  // active course. Older gaps follow the last chapter, never the next year.
  function guestCourse(model,from,resume){
    const advanced=from>=13;
    const course=model.nodes.filter(n=>(n.chapter>=13)===advanced);
    const pending=course.filter(n=>RANK[n.state]<RANK.independent);
    const saved=Number.isInteger(resume?.topic)&&pending.find(n=>n.topicIndex===resume.topic);
    const current=saved||pending.find(n=>n.chapter===resume?.chapter)||
      pending.find(n=>n.chapter>=from)||pending[0]||null;
    if(current)return {...model,current};
    const name=advanced?'A Level':'AS';
    return {...model,current,completionChapter:course.at(-1)?.chapter??from,
      completionLabel:course.length?name+' · All practice topics mastered':'No '+name+' practice topics yet'};
  }
  // Display collapses the five evidence states into three colours
  // (Aaron 2026-12-30): mastered = independent/delayed, learning =
  // completed/corrected, unseen = not started. Data keeps five states.
  const DISPLAY=[
    {key:'mastered',label:'Mastered',states:['independent','delayed']},
    {key:'learning',label:'Learning',states:['completed','corrected']},
    {key:'unseen',label:'Not started',states:['unseen']},
  ];
  // Per-chapter summary: counts per state plus display counts,
  // proven = mastered (the x in "x/y topics").
  function chapterSummary(entry){
    const counts={unseen:0,completed:0,corrected:0,independent:0,delayed:0};
    const nodes=Array.isArray(entry?.nodes)?entry.nodes:[];
    const display={mastered:0,learning:0,unseen:0};
    for(const n of nodes){
      const state=Object.hasOwn(counts,n?.state)?n.state:'unseen';
      counts[state]++;
      display[displayOf(n?.displayState??state).key]++;
    }
    return {chapter:entry?.chapter,name:CHAPTER_NAMES[entry?.chapter]||'',
      total:nodes.length,counts,display,
      proven:display.mastered};
  }
  // One continuous bar per chapter: colour runs are proportional to
  // topic counts per state, no segment lines. Grey = not started.
  function chapterBar(host,entry,{add,button,onPickChapter,current}={}){
    const sum=chapterSummary(entry);
    const row=add(host,'span','mm-row'+(current?' mm-row-current':''));
    const labelText='Ch '+sum.chapter+(sum.name?' · '+sum.name:'');
    // onPickChapter(chapter,true) probes whether that chapter view
    // exists on this surface (school: only Ch1-2 so far).
    const pickable=onPickChapter&&onPickChapter(sum.chapter,true)!==false;
    const label=pickable?button(row,'mm-row-label',labelText,()=>onPickChapter(sum.chapter))
      :add(row,'span','mm-row-label',labelText);
    label.title=labelText;
    const track=add(row,'span','mm-track');
    track.setAttribute('role','img');
    if((Array.isArray(entry?.nodes)?entry.nodes:[]).some(node=>node?.historyUnavailable)){
      track.setAttribute('aria-label',labelText+': attempt history unavailable');
      add(row,'span','mm-row-count','Unavailable');
      return {row,label};
    }
    track.setAttribute('aria-label',labelText+': '+sum.proven+' of '+sum.total+
      ' topics mastered'+(sum.total?', '+DISPLAY.filter(g=>sum.display[g.key])
      .map(g=>sum.display[g.key]+' '+g.label.toLowerCase()).join(', '):''));
    for(const group of DISPLAY){
      if(!sum.display[group.key])continue;
      const fill=add(track,'span','mm-fill mm-'+group.key);
      fill.style.width=(100*sum.display[group.key]/sum.total)+'%';
      fill.title=group.label+' '+sum.display[group.key];
    }
    if(!sum.total)add(track,'span','mm-fill mm-unseen').style.width='100%';
    add(row,'span','mm-row-count',sum.proven+'/'+sum.total+' mastered');
    return {row,label};
  }
  function legend(host,add){
    const row=add(host,'span','mm-legend');
    for(const group of DISPLAY){
      const item=add(row,'span','mm-legend-item');
      add(item,'span','mm-swatch mm-'+group.key);
      add(item,'span','',group.label);
    }
    return row;
  }
  const displayOf=state=>DISPLAY.find(g=>g.states.includes(state))||DISPLAY[2];
  // Phase 2: the system recommendation follows the path. The next
  // topic is the first node on the active course path that is not
  // Mastered yet. Browsing the full map remains independent. A finished
  // chapter rolls into the next chapter with topics; empty chapters
  // have no nodes and are skipped. Returns null when there is no
  // model, no topics, or everything is Mastered, so callers fall
  // back to their existing recommendation.
  function nextOnPath(model,{from=1,to=20,guestFrom}={}){
    if(!model||!Array.isArray(model.nodes))return null;
    const node=guestFrom!==undefined?guestCourse(model,guestFrom).current:
      model.nodes.find(n=>n.chapter>=from&&n.chapter<=to&&displayOf(n.state).key!=='mastered');
    // An unavailable Paper 3 overview is not evidence of an untouched topic.
    if(!node||node.historyUnavailable)return null;
    const entry=(model.chapters||[]).find(c=>c.chapter===node.chapter);
    const summary=entry?chapterSummary(entry):null;
    return {node,chapter:node.chapter,
      chapterName:CHAPTER_NAMES[node.chapter]||'',
      // Quick checks can change the prompt to Continue. Only the underlying
      // evidence can skip a topic or add to the mastered count.
      state:displayOf(node.displayState??node.state).key,
      proven:summary?summary.proven:0,total:summary?summary.total:0};
  }
  // Shared Today candidate for the path recommendation (kind
  // 'explore', the lowest Today priority, so Daily/homework/follow-up/
  // verification/cards always win the main card). The reason line is
  // the path context: chapter, topic position and map progress.
  // `open(node)` is the surface's existing topic-practice entry.
  function pathCandidate(model,open,range){
    const next=nextOnPath(model,range);
    if(!next)return null;
    const {node}=next;
    const progress=next.total?next.proven+'/'+next.total+' mastered':'';
    const action=next.state==='learning'?'Continue':range?.guestFrom>next.chapter?'Revisit':'Next';
    return {kind:'explore',id:'path-'+node.id,title:node.name,
      cta:next.state==='learning'?'Continue this topic':'Practise this topic',
      reason:action+' · Ch '+next.chapter+(progress?' · '+progress:''),
      verify:'Answer without hints to build mastery. A later check confirms it.',
      etaMinutes:5,pathNode:node,
      open:open?()=>open(node):undefined};
  }
  // Drilldown (Aaron 2026-12-30): chapter bar expands its topic list,
  // each topic shows its three-colour state, picking a topic starts
  // practising that topic via the surface's existing entry.
  function topicList(host,entry,{add,button,onPickTopic}={}){
    const list=add(host,'div','mm-topics');
    if(!entry.nodes.length){
      add(list,'p','mm-topics-empty','No topics in this chapter yet.');
      return list;
    }
    for(const node of entry.nodes){
      const group=node.historyUnavailable?{key:'unseen',label:'Unavailable'}:displayOf(node.displayState??node.state);
      const pickable=onPickTopic&&onPickTopic(node,true)!==false;
      const row=pickable?button(list,'mm-topic','',()=>onPickTopic(node))
        :add(list,'span','mm-topic');
      add(row,'span','mm-dot mm-'+group.key).setAttribute('aria-hidden','true');
      const detail=node.reviewSkill?'Review · '+node.reviewSkill:node.skillHint?node.skillHint:
        node.attempted?node.attempted+' of '+node.skills.length+' skills tried':
        node.cardsOnly?'No practice questions yet':'';
      const status=node.cardsOnly?'Cards only':group.label;
      const name=add(row,'span','mm-topic-name',node.name);
      if(detail)add(name,'small','mm-skill-count',detail);
      add(row,'span','mm-topic-state',status);
      if(pickable)add(row,'span','mm-topic-go',node.attempted!==undefined?'›':'Practise ›');
      row.setAttribute('aria-label',node.name+': '+status+(detail?'. '+detail:'')+
        (pickable?'. Start practising this topic':'')+(node.note?'. '+node.note:''));
      if(node.note)row.title=node.note;
    }
    return list;
  }
  function render(host,model,{add,button,onPickChapter,onPickTopic,onChapterCheck,openChapter}={}){
    const wrap=add(host,'div','mastery-map');
    const head=add(wrap,'div','mm-head');
    add(head,'h2','','Mastery map');
    const summaryText=()=>model.current?
      'Now: Ch '+model.current.chapter+' '+model.current.name:
      model.total?model.completionLabel||'All mastered':'No topics yet';
    const summary=add(head,'p','mm-summary',summaryText());
    if(onChapterCheck)summary.setAttribute('aria-live','polite');
    const list=add(wrap,'div','mm-list');
    const rows=new Map();
    for(let entry of model.chapters){
      const block=add(list,'div','mm-chapter');
      let topics=null,label=null;
      const toggle=()=>{
        if(topics){
          topics.remove();topics=null;
          label?.setAttribute('aria-expanded','false');label?.removeAttribute?.('aria-controls');
          return;
        }
        topics=topicList(block,entry,{add,button,onPickTopic});
        topics.id='mm-topics-'+entry.chapter;
        label?.setAttribute('aria-expanded','true');
        label?.setAttribute('aria-controls',topics.id);
        if(entry.nodes.length)onChapterCheck?.(topics,entry.chapter,refresh);
      };
      function draw(){
        const bar=chapterBar(block,entry,{add,button,
          onPickChapter:onPickTopic?(chapter,probe)=>probe?true:toggle():onPickChapter,
          current:model.current&&entry.chapter===model.current.chapter});
        rows.set(entry.chapter,bar.row);
        if(onPickTopic){
          label=bar.label;
          label?.setAttribute('aria-expanded','false');
        }
      }
      function refresh(next){
        const updated=next?.chapters?.find(c=>c.chapter===entry.chapter);
        if(!block.isConnected||!topics||!updated)return;
        // A miss can move the path back from a different chapter. Keep
        // its open topics in place while moving the highlight and heading.
        model=next;
        summary.textContent=summaryText();
        entry=updated;
        block.replaceChildren();topics=null;
        draw();toggle();
        for(const [chapter,row] of rows)
          row.classList.toggle('mm-row-current',chapter===model.current?.chapter);
        (topics.querySelector('.cc-start')||label)?.focus({preventScroll:true});
      }
      draw();
      if(openChapter===entry.chapter)toggle();
    }
    legend(wrap,add);
    return wrap;
  }
  // Homepage thumbnail: only the current chapter's bar, so the whole
  // syllabus never looms as one long grey total. Tap to open the map.
  function thumbnail(host,model,{add,button,onOpen}={}){
    const chapters=Array.isArray(model?.chapters)?model.chapters.filter(c=>c&&typeof c==='object'):[];
    const chapter=model?.current?.chapter??model?.completionChapter??20;
    const entry=chapters.find(c=>c.chapter===chapter)||chapters[0];
    const wrap=button(host,'mm-thumb','',()=>onOpen&&onOpen());
    add(wrap,'span','mm-thumb-title','Mastery map');
    if(entry)chapterBar(wrap,entry,{add,current:true});
    const name=model?.current?.name;
    if(model?.current)add(wrap,'span','mm-thumb-note',
      !name||name===CHAPTER_NAMES[chapter]?'View all chapters':
      'Now: '+name+' · tap for all chapters');
    else if(model?.completionLabel)add(wrap,'span','mm-thumb-note',model.completionLabel);
    const summary=chapterSummary(entry);
    wrap.setAttribute('aria-label','Open mastery map'+(entry?
      '. Chapter '+entry.chapter+', '+((Array.isArray(entry.nodes)?entry.nodes:[]).some(node=>node?.historyUnavailable)?
        'attempt history unavailable':summary.proven+' of '+summary.total+' topics mastered'):'')+
      (name?'. Now: '+name:model?.completionLabel?'. '+model.completionLabel:''));
    return wrap;
  }
  return {RANK,META,DISPLAY,CHAPTER_NAMES,medianState,guestSkill,buildGuest,guestCourse,buildSchool,chapterSummary,displayOf,nextOnPath,pathCandidate,topicList,render,thumbnail};
})();
