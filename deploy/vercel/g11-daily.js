'use strict';

// A daily lesson is a view of the current G11 plan. It never changes the
// selected practice chapter, scores, review dates or the check-in calendar.
window.G11Daily=(()=>{
  // Existing practice IDs. For each lesson, the first three eligible skills
  // are preferred. Later choices cover mastered skills and waiting reviews.
  const lessons={
    1:[
      ['Numbers and units',0,1,2,3],
      ['Complements and overflow',5,7,4,6],
      ['Images',12,13,14,15],
      ['Sound sampling',16,17,19,18],
      ['Compression and encoding',20,9,22,10,21,23,8,11]
    ],
    2:[
      ['Networks and clients',24,28,26,25,29,30],
      ['Topologies and devices',32,33,38,34,36,37],
      ['Transmission and collisions',40,41,44,42,45,46],
      ['Addressing and DNS',48,49,57,50],
      ['Cloud and the web',52,56,58,53,54]
    ],
    3:[
      ['Memory and storage',96,97,100,98],
      ['Storage and output',101,102,105,100],
      ['Input and control',104,109,110,106,108],
      ['Logic gates',112,114,116,113],
      ['Logic circuits',117,118,113,116]
    ],
    4:[
      ['CPU and registers',120,121,122],
      ['Buses and ports',124,126,121,125],
      ['Fetch cycle',128,129,120,122],
      ['Interrupts',130,122,128,121],
      ['Register transfers',129,121,124,125]
    ]
  };
  const media=[
    ['Bitmap size',12,14,15,13],
    ['Sample rate and resolution',16,17,19,18],
    ['Run-length encoding',20,21,23,22],
    ['Audio file size',18,19,17,16],
    ['Compression and file size',22,23,14,13,20]
  ];
  const assembly=[
    ['Addressing modes',133,134,136,132],
    ['Tracing instructions',137,138,133,136],
    ['Shifts and masks',140,141,142],
    ['Two-pass assembly',132,136,137,134],
    ['Tracing bit operations',142,138,140,141]
  ];
  // Skill positions within a chapter's exam deck, one per completed
  // lesson. Keep CPU and assembly, database design and SQL, and ADTs and
  // files in their own weeks. A blank slot keeps the original lesson.
  const examLessons={4:{3:0},8:[0,1,2],10:[2]};
  const laterLessons={4:{0:1,2:2,4:3},8:{2:3},10:[0,1]};

  function current(state,today,signedIn){
    if(!signedIn||!window.ClassCloud||window.ClassCloud.g12)return null;
    const plan=window.G11Plan?.current(today);
    if(!plan||!Number.isInteger(plan.chapter)||plan.chapter<1||plan.chapter>12||
        !Number.isInteger(plan.start)||!Number.isInteger(plan.end)||today<plan.start||today>plan.end)return null;
    // Persisted key 3 belongs to G12. AS Chapter 3 starts at key 4.
    const chapter=plan.chapter,key=chapter<3?chapter:chapter+1;
    const net=window.GuestNetworks;
    if(!net.labelFor(key))return null;
    const scope={...state,chapter:key===1?undefined:key};
    const monday=today-(today+3)%7;
    // Count previous complete school days once. A late start still gets
    // lesson one. Completing either half today must not advance the other.
    const start=Math.max(plan.start,monday);
    const step=new Set((state.days||[]).filter(d=>Number.isInteger(d)&&d>=start&&d<today&&
      Number.isInteger(state.goalCards?.[d]))).size;
    const local=id=>Number.isInteger(id)&&id>=0&&net.inChapter(scope,Math.floor(id/4))&&
      (id<24||net.skills.includes(id));
    const series=chapter===1&&plan.week===2?media:chapter===4&&plan.week===6?assembly:lessons[chapter];
    const custom=plan.daily?.[step],row=series?.[step];
    let ids=Array.isArray(custom)?[...new Set(custom.filter(local))]:[];
    let name='';
    if(!ids.length&&row){
      name=row[0];
      ids=row.slice(1).filter(local);
    }
    if(!ids.length&&!row&&step<5){
      // Later chapters have variable topic counts. Rotate short sets across
      // the registered topics rather than hard-coding offsets into the bank.
      const course=net.course?.(key);
      if(course&&course.end>course.first){
        // Databases moves from normalisation to SQL. Data structures moves
        // from ADTs to file handling. The two weeks use different topic sets.
        const split=(chapter===8||chapter===10)&&course.end-course.first>=5;
        const later=split&&(chapter===8?plan.week===11:plan.week===14);
        const first=course.first+(later?3:0),count=split&&!later?3:course.end-first;
        const topic=first+step%count,other=first+(step+1)%count;
        const shift=Math.floor(step/count);
        ids=[topic*4+shift%3,topic*4+(shift+1)%3,other*4+(shift+2)%3,topic*4+(shift+2)%3].filter(local);
        name=net.topics[topic-6]?.name||'';
      }
    }
    const points=net.examSkills?.(chapter)||[];
    const later=chapter===4&&plan.week===6||chapter===8&&plan.week===11||chapter===10&&plan.week===14;
    const order=later?laterLessons[chapter]:examLessons[chapter];
    const pointAt=s=>points[order?order[s]:s];
    const weekPoints=order?Object.values(order).map(n=>points[n]).filter(Number.isInteger):points;
    const point=pointAt(step);
    const include=step<5&&!custom?.length&&Number.isInteger(point)&&!ids.includes(point);
    if(include)ids.splice(2,0,point);
    const previous=pointAt(step-1);
    const reviewed=Number.isInteger(previous)&&(state.days||[]).some(d=>d>=start&&d<today&&
      Array.isArray(state.logs?.[d])&&state.logs[d].some(r=>r?.id===previous));
    return {scope,ids,chapter,week:plan.week,step,weekPoints,point:include?point:undefined,recap:reviewed?previous:undefined,
      label:'Ch. '+chapter+(name?' · '+name:'')};
  }

  function mix(plan,today,pool,due,skip){
    const {scope,ids}=plan;
    // Start with the same due and teacher reservations as an ordinary day.
    // A card already seen today should not give away a fresh daily question.
    const card=scope.goalCards?.[today];
    const preferred=ids.filter(id=>pool.includes(id)&&
      (!Number.isInteger(card)||!window.GoalCard.cardsFor(id).includes(card)));
    const recall=window.GuestRecall;
    const ordinary=preferred.filter(id=>id!==plan.point);
    let first=recall.mix(scope,ordinary,today,due,skip);
    if(due.length<3&&preferred.includes(plan.point)&&!first.includes(plan.point)){
      const trial=recall.mix(scope,[plan.point],today,first.slice(0,2),skip);
      if(trial.includes(plan.point))first=trial;
    }
    // Do not borrow another week's exam points if the lesson runs short.
    const fallback=pool.filter(id=>!window.GuestNetworks.topics[Math.floor(id/4)-6]?.examChapter||
      plan.weekPoints?.includes(id)&&!window.GoalCard.cardsFor(id).includes(card));
    return recall.mix(scope,fallback,today,first,skip);
  }

  function card(plan,today,topics,pending){
    const {scope,ids}=plan,planner=window.GoalCard;
    const standard=planner.pick(scope,today,topics,pending);
    // A known card is due again the very next day. Keep urgent, Again and
    // related mistake cards ahead of the lesson. The full deck still offers
    // every scheduled card, including those just rated Got it yesterday.
    const recentKnown=standard.reason==='Due for review'&&
      window.GuestCards.entry(scope,standard.id)?.due>today-7;
    if(!ids.length||standard.reason!=='New card'&&!recentKnown)return standard;
    // Revisit a point the student actually attempted on a previous day.
    // Other cards in a shared deck may belong to next week's lesson.
    if(Number.isInteger(plan.recap)&&!pending.includes(plan.recap)){
      const [id]=planner.cardsFor(plan.recap);
      if(id!==undefined&&typeof scope.cards?.[id]!=='boolean')return {id,reason:'From your last lesson'};
    }
    const focus=new Set(ids.filter(id=>id!==plan.point).map(id=>Math.floor(id/4)));
    const deck=topics.map((t,i)=>focus.has(i)?t:{cards:[]});
    const pick=planner.pick(scope,today,deck,pending);
    if(pick.reason==='Recall practice'||pick.id==null)return standard;
    const follow=window.GuestFollowUp.rows(scope,today);
    for(const id of pending){
      const skill=Number.isInteger(id)?id:follow.find(r=>r.id===id)?.skill;
      if(planner.cardsFor(skill).includes(pick.id)||skill===6&&pick.id===10)return standard;
    }
    return pick;
  }
  // The practice selector can be in another chapter. Describe the questions
  // already picked for Daily, without drawing a new set or guessing an answer.
  function describe(state,today,round,skillFor){
    const plan=current(state,today,true);
    if(!plan||state.days?.includes(today))return '';
    const paused=state.sessions?.daily?.day===today?state.sessions.daily:null;
    const ids=paused?.ids??round?.ids;
    if(!ids?.length)return '';
    const n=paused?.results?.length||0;
    if(n>=ids.length)return '';
    const prefix=paused?n+' of '+ids.length+' answered · ':'';
    if(paused&&n>paused.pos)return prefix+'Review your feedback';
    const left=ids.slice(n);
    // A teacher follow-up or a due check can occupy most of the round.
    // Only name a lesson if it describes the majority of remaining work.
    if(left.filter(id=>plan.ids.includes(id)).length>left.length/2&&plan.label.includes(' · '))
      return prefix+plan.label;
    const skill=skillFor(left[0]);
    return skill?.name?prefix+(paused?'Next':left.length>1?'Start with':'Focus')+' · '+skill.name:'';
  }
  return Object.freeze({current,mix,card,describe});
})();
