'use strict';
// Browser-local revision. Only homework stores responses, limited to validated fields.
(()=>{
  const app=document.querySelector('#app'),storage=document.querySelector('#storage');
  const reset=document.querySelector('#clear'),confirm=document.querySelector('#confirm');
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  const key='cs-guest-ch1-v1';
  const fresh=()=>({days:[],passed:{},cards:{},cardReviews:{},tries:{},sessions:{},reviews:{},recent:{},logs:{}});
  let profiles=window.LocalProfiles;
  let homeworkOpen=false;
  let state=fresh(),topics,mode='skills',session,slot,persistent=true;
  let dailyReview,reviewList,fromGoalReview=false;
  let earnedNow=null;
  const day=()=>Math.floor((Date.now()+8*3600000)/86400000);
  const recall=window.GuestRecall;
  const mastered=id=>recall.mastered(state,id);
  const add=(parent,tag,cls='',value)=>{
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(value!=null)e.textContent=value;
    parent.append(e);return e;
  };
  function button(host,cls,caption,act){
    const b=add(host,'button',cls,caption);b.type='button';b.onclick=act;return b;
  }
  function art(host,file){
    const img=add(host,'img');img.alt='';img.src=window.GuestArt?.[file]||'/'+file+'.svg';return img;
  }
  function count(k,i){
    const cards=k==='cards';
    return topics[i][cards?'cards':'skills'].filter((_,j)=>state[k][(cards?10:4)*i+j]).length;
  }
  function save(){
    if(!persistent)return false;
    const saved=profiles.save(state);
    if(saved&&session?.catchUp)window.WeeklyGoal?.pause?.(session,state);
    return saved;
  }
  const marks=()=>window.SavedShelf.controls(state,save,message=>profiles.alert(message));
  const cases=window.CasePractice;
  const labs=window.CSLab;
  const studio=window.QuestionStudio;
  const studioViews=new WeakMap();
  const review=window.TopicReview;
  const coach=window.RepairCoach;
  const networks=window.GuestNetworks;
  const currentTopic=i=>networks.inChapter(state,i);
  const inCourse=(scope,id)=>networks.inChapter(scope,Number.isInteger(id)?Math.floor(id/4):0);
  const currentSkill=id=>inCourse(state,id);
  const currentCard=id=>currentTopic(Math.floor(id/10));
  const savedItems=()=>window.StudyMarks.list(state);
  let savedFilter='all';
  const savedRef=(id,index)=>({kind:Number.isInteger(id)?'practice':'follow',id,index});
  // The board starts with example 1. Start homework practice on another
  // example and rotate locally, without adding any data to the submission.
  const nextExamples=new Map();
  const teacherPicks=new WeakMap();
  const personalPicks=new WeakMap();
  function dailyFocus(){
    // The precise week and question stay in memory. A resumed check still
    // needs the same no-example rule and the same end-of-round feedback.
    return personalPicks.get(session)??(Number.isInteger(session.weeklySkill)
      ?{id:session.weeklySkill,reason:'Homework review'}:null);
  }
  // Typed answers stay in this tab. Saved profiles contain only question
  // references and outcomes, which are enough to review after a reload.
  const dailyAnswers=new WeakMap();
  let previewOnly=false;
  const skillPath=()=>location.hash.startsWith('#skill');
  const boardPath=()=>location.hash.startsWith('#topic');
  const reviewCourse=()=> (profiles.cloud?window.ClassCloud.g12:state.chapter===3)?'g12':'g11';
  const sceneProgress=()=>window.StudyScenes.progress(state,day());
  function rememberScenes(before){
    const after=sceneProgress();
    if(after.record)state.scenes=after.record;
    if(!before)return;
    const earned=after.earned.find(id=>!before.earned.includes(id));
    if(earned)earnedNow=earned;
  }
  function chooseScene(id,seen){
    const view=sceneProgress();
    if(!view.earned.includes(id))return false;
    if(!view.record)return id==='meadow';
    const original=state.scenes;
    state.scenes={...view.record,choice:id,
      seen:seen?view.earned.filter(k=>k!=='meadow'):[...new Set([...view.record.seen,id])]};
    if(!save()){state.scenes=original;return false;}
    const banner=app.querySelector('.tt-card');
    if(banner&&banner.dataset.scene!==id){
      banner.dataset.scene=id;

    }
    const link=app.querySelector('.scene-open');
    if(link)window.StudyScenes.label(link,sceneProgress());
    return true;
  }
  const pendingTopic=()=>{
    const p=window.TopicPlan.pending(state,topics,day());
    return p&&currentTopic(p.topic)?p:null;
  };
  const nextTopic=()=>pendingTopic()||window.TopicPlan.closest(state,topics,day());
  function practiseTopic(){
    const plan=nextTopic();
    if(!plan)return home();
    if(plan.resume)return start(plan.key,plan.topic);
    if(state.sessions.focus&&!pendingTopic())return start('skills-'+plan.topic,plan.topic);
    rebuildSession('focus',plan.remaining,plan.name);
  }
  function openScenes(){
    const view=sceneProgress();
    if(view.fresh.length)chooseScene(view.choice,true);
    const plan=view.earned.includes('coast')?pendingTopic():nextTopic();
    if(plan&&!plan.resume&&plan.remaining.length<=2)plan.targets=plan.remaining.map(id=>skillFor(id).name);
    window.StudyScenes.open({view,plan,add,button,art,
      save:id=>chooseScene(id,true),start:practiseTopic});
  }
  function sceneAccess(host){
    const entry=button(host,'scene-open','',openScenes);
    window.StudyScenes.label(entry,sceneProgress());
  }
  function rewardPicture(host,fallback){
    const id=earnedNow;
    earnedNow=null;
    if(!id||!sceneProgress().fresh.includes(id))return art(host,fallback);
    const tile=add(host,'div','scene-award');
    tile.dataset.scene=id;
    art(add(tile,'span','scene-picture'),id);
    add(tile,'strong','',window.StudyScenes.titles[id]);
    const reason=id==='coast'?'Topic complete':id==='grove'?'3 study days in total':'7 study days in total';
    const note=add(tile,'small','',reason+' · Unlocked');
    note.setAttribute('role','status');
    const apply=button(tile,'small-btn','Use scene',()=>{
      if(!chooseScene(id,false)){
        note.textContent='Could not save scene.';return;
      }
      note.textContent='Selected for Today';
      apply.textContent='In use';
      apply.disabled=true;
    });
  }
  function clear(){
    stopDailyClock();
    dailyReview=reviewList=null;
    window.StudyReminders?.stop();
    window.WeeklyGoal?.stop();
    window.PastPapers?.stop();
    window.NetworkExplain.stop();
    window.G12Recall?.stop();
    window.WeeklyStudent?.stop();
    window.G12Homework?.stop();
    window.PaperCardShelf?.stop();
    window.P3Round?.stop();
    refreshPapers=refreshWeeks=homePaper=null;
    document.querySelector('dialog.warmup-panel[open]')?.close();
    window.LabMedia.stop();
    window.OOPPractice?.stop();
    app.replaceChildren();app.focus({preventScroll:true});window.scrollTo(0,0);
  }
  function read(){
    earnedNow=null;
    try{
      const data=JSON.parse(profiles.read());
      if(!profiles.cloud&&recall.needsBank(data)){
        profiles.alert('This profile uses newer questions. Load the latest version to keep your progress.',true);
        return false;
      }
      if(data&&Array.isArray(data.days)&&['passed','cards','tries','sessions'].every(k=>data[k]&&typeof data[k]==='object'&&!Array.isArray(data[k]))){
        state=data;
        if(!Number.isInteger(state.chapter)||state.chapter<2||!networks.labelFor(state.chapter))delete state.chapter;
        if(!state.recent||typeof state.recent!=='object')state.recent={};
        if(!state.logs||typeof state.logs!=='object')state.logs={};
        state.goalCards=window.GuestCards.calendar(state,day());
        rememberScenes();
        trimRecaps();
      }
      else if(data!==null)throw Error();
    }catch{
      persistent=false;
      profiles.alert('Unable to read this profile. Changes will not overwrite saved work.');
    }
  }
  reset.onclick=()=>confirm.showModal();
  confirm.onclose=()=>{
    if(confirm.returnValue==='reset'){
      earnedNow=null;
      const original=state;
      state=fresh();
      if(original.homework)state.homework=original.homework;
      if(original.ratings)state.ratings=original.ratings;
      const {mine}=window.StudioLog.list(original);
      if(mine.length)state.studio={mine};
      if(original.marks)state.marks=original.marks;
      if(persistent&&!save())state=original;
      else{window.PromptDraft?.clear();pythonWorkspace()?.reset();}
      home();
    }
  };
  let renderedDay;
  // Do not reconstruct questions from
  // aggregate scores saved by older releases or store any text a guest typed.
  function trimRecaps(){
    const today=day();
    for(const d of Object.keys(state.logs)){
      if(+d<today-6||+d>today)delete state.logs[d];
    }
  }
  function recapRows(d){
    const log=state.logs[d];
    if(!Array.isArray(log)||!log.length||log.length>3||(log.length<3&&log[0]?.total!==log.length))return null;
    const rows=log.map(r=>{
      if(!Number.isInteger(r?.index)||typeof r.correct!=='boolean')return null;
      const skill=skillFor(r.id),item=skill?.items[r.index];
      return item?{...r,skill,item}:null;
    });
    return rows.every(Boolean)?rows:null;
  }
  const cardDays=()=>Object.keys(state.goalCards||{}).map(Number);
  function corrected({id,index}){
    const entries=Number.isInteger(id)?state.skillMisses?.[id]:reviewFor(id)?.misses;
    return !!entries?.find(m=>m.index===index)?.corrected;
  }
  function retryDraft(d){
    return {profile:profileKey(),day:day(),slot:'correction',run:'retry-'+d};
  }
  function saveCorrection({id,index},right,code,origin){
    // Update this exact miss only. Neither the learner's first result nor
    // the calendar or unaided wins should change during a correction.
    const field=Number.isInteger(id)?'skillMisses':'followUps';
    const original=state[field];
    state[field]={...original};
    if(Number.isInteger(id)){
      if(!state.skillMisses[id]?.some(m=>m.index===index))recall.remember(state,id,index,false,origin);
      recall.remember(state,id,index,right,origin,code,day());
    }else if(!window.GuestFollowUp.record(state,id,index,day(),right,false)){
      state[field]=original;return false;
    }
    if(save())return true;
    state[field]=original;return false;
  }
  function openDay(d,focus='week',{fromResults=false,onReturn,round}={}){
    const owner=state;
    const date=round?'Missed questions':d===day()?'Today':new Date(d*86400000).toLocaleDateString('en-GB',{
      weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
    const id=state.goalCards?.[d];
    const card=concept(id)?{...concept(id),topic:cardTopic(id).name,id}:null;
    const rows=round||recapRows(d),daily=!!round||state.days.includes(d);
    let retried=false;
    // P0-9 metrics funnel (off by default): opening the Daily recap is
    // feedback_open; the first retry submit is correction_start and the
    // first successful retry correction_complete (once per recap open).
    if(rows)window.CSMetrics?.feedbackOpen();
    let correctionStarted=false,correctionCompleted=false;
    const origin=[...app.querySelectorAll('.goal-day')].indexOf(document.activeElement);
    const fromRevision=document.activeElement?.classList?.contains('rev-recap');
    function record(row,correct,code){
      if(owner!==state||round&&(day()!==d||!pendingCorrection(row.id,row.index)))return false;
      if(!saveCorrection(row,correct,code,1))return false;
      retried=true;
      if(!correctionStarted){correctionStarted=true;window.CSMetrics?.correctionStart();}
      if(correct&&!correctionCompleted){correctionCompleted=true;window.CSMetrics?.correctionComplete();}
      return true;
    }
    const before=state.marks;
    window.GoalRecap.open({date,rows,card,daily,focus,terms,check,corrected,record,offer:offerChallenge,
      pending:row=>pendingPrompt(row),
      fromWeek:!!round,backLabel:round?'Back to History':fromResults?'Back to results':undefined,
      draft:round?row=>retryDraft(row.sourceDay):retryDraft(d),
      quickCheck:recapCheck,
      marks:marks(),closed:()=>{
        if(fromResults)return onReturn?.();
        if((!retried&&before===state.marks)||!app.querySelector('.tabs'))return;
        const y=window.scrollY;
        home();window.scrollTo(0,y);
        if(onReturn)return onReturn();
        const opener=fromRevision?app.querySelector('.rev-recap'):focus==='week'?app.querySelectorAll('.goal-day')[origin]:
          app.querySelector('.goal-link[data-goal='+(focus==='card'?'card':'daily')+']')||app.querySelector('.tt-cta');
        if(fromRevision&&opener)opener.closest('details').open=true;
        opener?.focus({preventScroll:true});
      }});
  }
  // Reopen the exact chapter even if Today recommends a newer lesson.
  function resumeCheck(chapter){
    const owner=state,host=add(app,'div','cc-resume-host');
    const mounted=window.ChapterRound.mount(host,{
      chapter,topics,state,add,button,save,day,terms,networks,coach,check:matches,
      profile:profileKey,review:returnToBook,pending:pendingOutsideCheck,
      daily:d=>state.sessions.daily?.day===d?state.sessions.daily:state.days.includes(d)?null:skillPlan(d,false),
      resume:()=>{
        if(!host.isConnected||owner!==state)return;
        const y=window.scrollY;
        home();window.scrollTo(0,y);
        app.querySelector('.cc-continue,.mm-thumb')?.focus({preventScroll:true});
      }
    });
    if(!mounted)home();
  }
  function continuation(today){
    const pending=window.StudyResume?.find(state,topics,today);
    if(!pending)return null;
    const owner=state;
    function go(){
      if(owner!==state||today!==day())return home();
      if(pending.kind==='practice'){
        if(!state.sessions[pending.key])return home();
        return start(pending.key,pending.topic);
      }
      return resumeCheck(pending.chapter);
    }
    const other=pending.kind==='practice'&&!currentTopic(pending.topic);
    return {...pending,go,label:other?'Continue Ch '+pending.chapter+' · '+pending.name:pending.label};
  }
  function pendingCorrection(id,index){
    const entries=Number.isInteger(id)?state.skillMisses?.[id]:reviewFor(id)?.misses;
    const miss=Array.isArray(entries)&&entries.find(m=>m?.index===index);
    if(!miss||miss.corrected!==false||Number.isInteger(id)&&!(miss.via&1))return false;
    return !heldPrompt(state.sessions,{id,index},day(),skillFor,true,state.reviews,openChecks(day()));
  }
  function openWeek(){
    const today=day();
    if(renderedDay!==today)home();
    const upcoming=followRows().concat(reviewRows())
      .filter(row=>sameReviewYear(row.id)&&row.status!=='kept')
      .map(row=>({name:reviewName(row.id),due:row.due}))
      .sort((a,b)=>a.due-b.due);
    const owner=state;
    // The signed-in calendar starts on Monday, but History retains seven
    // dates. Keep it underneath the recap so Escape returns to the same day.
    const inspect=(d,round)=>{
      if(!week.open||state!==owner)return;
      if(day()!==today){week.close();return home();}
      openDay(d,round?'fix':'week',{round,onReturn(){
        // Only a saved correction or bookmark rebuilds Today. Refresh its
        // suggestions and return focus to this date in the new dialog.
        if(!week.open||state!==owner)return;
        week.close();
        app.querySelector('.open-week')?.focus({preventScroll:true});
        const updated=openWeek();
        const target=round?updated.querySelector('.insight-retry')||updated.querySelector('.insight-head button'):
          updated.querySelector('[data-day="'+d+'"]');
        target?.focus({preventScroll:true});
      }});
    };
    const week=window.WeekInsight.open({state,today,topics,upcoming,review:backToMistakes,suggestion:dailyReview?.(),
      inspect,corrected,pending:pendingCorrection,retry:batch=>{
        if(!week.open||state!==owner)return;
        if(day()!==today){week.close();return home();}
        const round=[];
        for(const {day:d,id,index} of batch){
          const row=recapRows(d)?.find(r=>r.id===id&&r.index===index);
          if(!row||row.correct||!pendingCorrection(id,index))continue;
          const sourceDate=new Date(d*86400000).toLocaleDateString('en-GB',{
            weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
          round.push({...row,sourceDate,sourceDay:d});
        }
        if(round.length)inspect(today,round);
      },
      resume:continuation(today),
      daily:state.sessions.daily||skillPlan(today,false).ids.length?
        ()=>today===day()&&!state.days.includes(today)?start('daily'):home():null,
      change:choosePractice,
      card:todayCard(today).done?null:()=>today===day()&&!todayCard(today).done?startGoalCard():home(),
      practice:i=>{if(Number.isInteger(i)&&topics[i])start('skills-'+i,i);},
    });
    return week;
  }
  function offerChallenge(host,id,index,label){
    // Homework follow-up keys are deliberately never converted to practice
    // IDs. Only an alternate question from the public practice bank can leave.
    if(!Number.isInteger(id)||!window.PeerQuestion.options(topics,id,index).length)return;
    window.ReviewProgress.challenge(host,()=>window.ChallengePicker.open({
      topics,skill:id,exclude:index,terms,
    }),label);
  }
  function leaveChallenge(){
    try{history.replaceState(history.state,'','#today');}catch{}
    mode='skills';home();
  }
  // Homework opens another example over the submitted solution. A public
  // class URL opens the exact same exercise as a standalone student page.
  function warmup(q,variant=0,source='homework',skill=null,revision=null){
    const standalone=source==='link';
    const preview=standalone&&!!skill;
    const parent=standalone?app:document.body;
    if(standalone){clear();session=null;reset.hidden=true;homeworkOpen=false;}
    const panel=add(parent,standalone?'section':'dialog','lesson warmup-panel');
    const view=window.WarmupView;
    const before=standalone?null:[state.marks,state.warmupMisses];
    const current=state,from=document.activeElement;
    let editing=false;
    const handoff=source==='feedback'&&revision?{
      number:revision.number,
      onEdit:()=>{
        if(!panel.open||state!==current||!from?.isConnected)return;
        editing=true;
        panel.close();
      }
    }:undefined;
    const close=preview?()=>{
      history.replaceState(null,'','#today');
      route();
    }:standalone?leaveChallenge:()=>panel.close();
    const back=standalone?'Today':source==='saved'?'Back to Saved':source==='mistakes'?'Back to Mistakes':
      source==='feedback'?'Back to feedback':'Back to homework';
    const render=v=>{
      if(!preview)nextExamples.set(skill?'skill/'+q:q,(v+1)%(skill?.items.length??4));
      view.render(panel,{q,skill,preview,variant:v,add,button,marks:skill?null:marks(),terms,state,save,check,close,back,revision:handoff,
        change:next=>{
          if(standalone&&!preview){
            const hash=new URL(window.Warmup.url(q,next)).hash;
            try{history.replaceState(history.state,'',hash);}catch{}
          }
          if(standalone)window.scrollTo(0,0);
          render(next);
        }});
    };
    if(!standalone){
      panel.setAttribute('aria-labelledby','warmup-title');
      panel.onclose=()=>{
        panel.remove();
        if(state!==current||!from?.isConnected)return;
        if(editing){revision.onEdit();return;}
        if(source==='homework'||source==='feedback'||(before[0]===state.marks&&before[1]===state.warmupMisses)){
          from.focus({preventScroll:true});return;
        }
        const y=window.scrollY;
        home();window.scrollTo(0,y);
        app.querySelector('.tabs [aria-pressed=true]')?.focus({preventScroll:true});
      };
      panel.showModal();
    }
    render(variant);
  }
  function openWarmup(preview=false){
    if(preview){
      const match=/^#skill\/(0|[1-9]\d?)(?:\/(0|[1-9]\d?))?$/.exec(location.hash);
      document.title='Quick practice · CS Learning';
      if(match){
        const id=Number(match[1]);
        const bank=id<24||networks.skills.includes(id)?skillFor(id):null;
        const source=match[2]===undefined?undefined:Number(match[2]);
        const skill=window.PaperFocus.projectedSkill(id,source,bank);
        if(skill?.items.length)return warmup(id,0,'link',skill);
      }
    }
    const ref=!preview&&window.Warmup.parse(location.hash);
    if(ref)return warmup(ref.q,ref.variant,'link');
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    const notice=add(app,'section','lesson challenge-unavailable');
    add(notice,'h2','','This warm-up is unavailable');
    add(notice,'p','','Scan the code on the class board again.');
    button(notice,'primary','Go to Today',()=>{history.replaceState(null,'','#today');route();});
  }
  function openChallenge(){
    homeworkOpen=false;
    const row=window.PeerQuestion.parse(topics,location.hash);
    if(!row){
      clear();session=null;reset.hidden=true;
      const notice=add(app,'section','lesson challenge-unavailable');
      add(notice,'h2','','This challenge is unavailable');
      add(notice,'p','','Check that you have the full link or ask for another question.');
      button(notice,'primary','Go to Today',leaveChallenge);
      return;
    }
    const pending=pendingPrompt({id:row.skill,index:row.index});
    if(pending){
      clear();session=null;reset.hidden=true;
      const notice=add(app,'section','lesson challenge-unavailable');
      add(notice,'h2','','You already have this question');
      add(notice,'p','',pending.note+' You can open the challenge after checking your answer.');
      button(notice,'primary',pending.label,pending.go);
      button(notice,'exit','Back to Today',leaveChallenge);
      return;
    }
    // This view is disposable. Opening a link cannot replace a paused
    // activity, grade a task, or consume the first account import.
    slot='challenge';
    session={day:day(),title:'Friend challenge',ids:[row.skill],pos:0,results:[],
      item:row.index,optional:true,peerHint:row.hint};
    show();
  }
  // These small illustrations are local and selectable by topic, never by user input.
  const sketches=[
    'M5 9h9v14H5zM18 9h9v14h-9zM8 14l2-2v8M21 13q2-2 3 0v6q-1 2-3 0z',
    'M4 11h10M9 6v10M18 21h10M24 6L8 26',
    'M4 25L11 7l7 18M7 19h8M21 15q7-3 7 3v7m0-6c-9-1-9 10 0 5',
    'M4 6h24v20H4zM4 22l8-9 6 7 4-5 6 7M22 10a1.4 1.4 0 1 0 .01 0',
    'M4 13v6M8 9v14M12 5v22M16 11v10M20 7v18M24 10v12M28 14v4',
    'M5 6v20M27 6v20M8 16h5m-4-4 4 4-4 4M24 16h-5m4-4-4 4 4 4',
  ];
  function sketch(host,i){
    const ns='http://www.w3.org/2000/svg',tile=add(host,'span','tile');
    tile.dataset.colour=i%3;tile.setAttribute('aria-hidden','true');
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 32 32');
    path.setAttribute('d',sketches[i]||networks.sketches[i-6]||sketches[i%sketches.length]);svg.append(path);tile.append(svg);
  }
  const cardTopic=id=>topics[Math.floor(id/10)];
  const concept=id=>cardTopic(id)?.cards[id%10];
  const reviewDates=ids=>ids.map(id=>window.GuestCards.entry(state,id)?.due).filter(Number.isInteger);
  const nextDate=due=>due===day()+1?'tomorrow':when(due);
  // Previous releases stored only ratings. Offer an unresolved "Again"
  // for revision without inventing a date for it or for old successes.
  function cardPlan(today,optional=false){
    // Only the optional Today and Your week round can cross chapters.
    // The deck toolbar and undated Again ratings stay in the selected chapter.
    if(optional&&(!state.days.includes(today)||!concept(state.goalCards?.[today])||
        (reviewCourse()==='g12')!==(state.chapter===3)))return {ready:[],paused:null,apply:null};
    const rows=window.GuestCards.queue(state,today);
    const due=rows.filter(r=>r.status==='due').map(r=>r.id);
    const eligible=id=>currentCard(id)||optional&&
      networks.inChapter({chapter:3},Math.floor(id/10))===(state.chapter===3)&&!!window.GuestCards.entry(state,id);
    const earlier=Object.keys(state.cards).map(Number).filter(id=>Number.isInteger(id)&&id>=0&&concept(id)&&
      state.cards[id]===false&&!window.GuestCards.entry(state,id));
    const ready=due.filter(eligible).concat(earlier.filter(currentCard));
    const paused=window.GoalCard.resume(state,today,topics,ready,eligible);
    // There is only one saved review slot. An unfinished round outside this
    // view still owns it, unless all its cards have been rated elsewhere.
    const blocked=!paused&&!!window.GoalCard.resume(state,today,topics,due.concat(earlier),()=>true);
    const apply=window.GoalCard.application(state,topics);
    const otherApply=!optional&&!apply&&window.GoalCard.application(state,topics,{acrossChapters:true});
    return {ready:optional&&blocked?[]:ready,paused,apply,otherApply,blocked,
      next:rows.find(r=>r.status==='waiting'&&currentCard(r.id))?.due};
  }
  function reviewCards(){
    if(day()!==renderedDay)return home();
    const {ready,paused,blocked}=cardPlan(renderedDay,fromGoalReview);
    if(blocked)return home();
    if(paused){
      state.sessions.cardReview=paused;
      return start('cardReview');
    }
    if(!ready.length)return home();
    rebuildSession('cardReview',ready.slice(0,4),'Card review',[],true);
  }
  function openTab(id){
    mode=id;
    const dest=id==='cards'?'#flashcards':id==='mistakes'?'#mistakes':id==='saved'?'#saved':'#practice';
    // Do not add a history entry for each tab or change a file's pathname.
    const entry=profiles.cloud&&profiles.peek?.()==null
      ?{...history.state,browseChapter:state.chapter||1}:history.state;
    try{history.replaceState(entry,'',dest);}catch{}
  }
  function choosePractice(topic){
    openTab('skills');home();
    const unit=Number.isInteger(topic)&&app.querySelector('.grid .unit[data-topic="'+topic+'"]');
    if(!unit)return app.querySelector('.grid .unit')?.focus();
    unit.focus({preventScroll:true});
    unit.scrollIntoView({block:'center',behavior:'instant'});
  }
  // Existing topic-practice entry, shared by the mastery-map
  // drilldown and the Today path recommendation.
  function openPathTopic(node){
    const key=node.chapter>=13?3:node.chapter===1?1:node.chapter===2?2:node.chapter+1;
    if(key===1)delete state.chapter;else state.chapter=key;
    try{history.replaceState(null,'','#today');}catch{}
    const topic=node.topicIndex,ordinary='skills-'+topic;
    // Opening the same topic from the path must not start a parallel
    // session that hides the learner's focus round and its hint history.
    const slot=window.StudyResume?.topicKey(state,topics,topic,day())??
      (pendingTopic()?.topic===topic&&!state.sessions[ordinary]?'focus':ordinary);
    start(slot,topic);
  }
  const pastMisses=()=>Object.values(state.pastScores||{}).filter(([score,max])=>score<max).length;
  function openBank(focusId=null,from='today'){
    clear();session=null;homeworkOpen=true;reset.hidden=true;
    document.title='Past papers · CS Learning';
    const path=id=>'#past-papers'+(id?'/'+id:'');
    const entry={bankFrom:from,bankChapter:state.chapter||1};
    const routeTo=id=>{
      if(id&&!/^9618_[sw]\d{2}_[1-4][1-3]_q[1-9]\d?$/.test(id))return;
      try{history.replaceState(entry,'',path(id));}catch{}
    };
    routeTo(focusId);
    if(!profiles.cloud){
      const panel=add(app,'section','hw-panel');
      add(panel,'h1','','Past papers');
      add(panel,'p','','Sign in with your class account to practise Papers 1–4 and check your answers.');
      // The guest bundle has no class sign-in; its profile button only opens
      // local profiles, so guests never see a misleading sign-in button.
      if(window.ClassCloud)button(panel,'primary','Sign in to open past papers',()=>document.getElementById('profile').click());
      teacherEntry(panel);
      button(panel,'exit','‹ Today',backToToday);
      return;
    }
    window.PastPapers.mount(app,{
      course:window.ClassCloud.g12?'g12':'g11',teacher:false,focusId,
      history:state.pastScores||{},retryOnly:from==='mistakes',onQuestion:routeTo,
      homework:window.ClassCloud.g12?null:id=>openPapers(false,null,null,id),
      back(){
        if(from==='mistakes')return backToMistakes();
        if(from==='today')return backToToday();
        openTab('skills');home();
        app.querySelector('.past-entry')?.focus();
      },
      save(id,score,max,result=null,meta=null){
        if(!persistent||!profiles.cloud||!Number.isInteger(score)||score<0||
            !Number.isInteger(max)||max<1||max>75||score>max||
            !/^9618_(?:[sw]2[1-5]|s26)_[1-4][1-3]_q[1-9]\d?$/.test(id))return false;
        const before=state.pastScores,focus=state.pastFocus;
        state.pastScores={...before,[id]:[score,max]};
        const skill=window.PersonalReview?.note(state,id,day(),score,max,meta,result);
        if(save())return skill||true;
        state.pastScores=before;
        state.pastFocus=focus;
        return false;
      }
    });
  }
  function teacherEntry(panel){
    // teacher.html only exists in the class build; the guest bundle has no
    // ClassCloud, so guests never see a dead link.
    if(!window.ClassCloud)return;
    const a=add(panel,'a','exit','Teacher sign in');
    a.href='teacher.html';
  }
  function bankLink(host,from){
    if(!window.PastPapers||!window.ClassCloud?.pastPapers)return;
    const b=button(host,'past-entry','',()=>openBank(null,from));
    add(b,'strong','','Past papers');
    add(b,'span','',from==='mistakes'?pastMisses()+' to revisit':'Papers 1–4 · 970 questions');
  }
  function openReview(topic,followUp){
    const fromToday=!!followUp||location.hash==='#review'&&history.state?.fromToday===true;
    const fromBook=!fromToday&&(!!topic||location.hash==='#review'&&history.state?.fromBook===true);
    const exit=()=>{
      if(fromToday){
        backToToday();
        const next=app.querySelector('.goal-extra:not([hidden])')||app.querySelector('.tt-next-item')||app.querySelector('.tt-cta')||app.querySelector('.goal-link');
        next?.focus({preventScroll:true});return;
      }
      try{history.replaceState(null,'',fromBook?'#mistakes':'#practice');}catch{}
      openTab(fromBook?'mistakes':'skills');home();
      const source=fromBook?app.querySelector('.topic-misses summary'):app.querySelector('.topic-entry');
      if(source){
        source.scrollIntoView({block:'center'});
        source.focus({preventScroll:true});
      }else revealBook();
    };
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    document.title='Topic review · CS Learning';
    try{history.replaceState({fromBook,fromToday},'','#review');}catch{}
    review.mount(app,{state,add,button,save,day,exit,fromBook,topic,fromToday,followUp,
      cloud:profiles.cloud?window.ClassCloud:null});
  }
  // Leaving the round to propose a change must not finish the round twice.
  // Keep the existing DOM, including the rating receipt and question picker.
  function studioFromRound(target){
    const page={nodes:[...app.childNodes],session,slot,hash:location.hash,history:history.state,
      focus:document.activeElement,y:window.scrollY};
    openStudio(target,'skills',false,()=>{
      session=page.session;slot=page.slot;
      app.replaceChildren(...page.nodes);
      try{history.replaceState(page.history,'',page.hash||location.pathname+location.search);}catch{}
      const recommendation=app.querySelector('[data-recommend]');
      if(recommendation&&window.StudioLog.list(state).plays.some(p=>p.id.endsWith('@'+recommendation.dataset.recommend))){
        recommendation.closest('.studio-recommend')?.remove();
      }
      page.focus?.focus({preventScroll:true});window.scrollTo(0,page.y);
    });
  }
  function openStudio(target='#studio',source='skills',restore=false,returnRound){
    const fromList=['mistakes','saved','feed'].includes(source)&&target.startsWith('#studio/try/');
    if(!fromList&&!(source==='mine'&&target.startsWith('#studio/class/')))source='skills';
    const remember=result=>{
      try{history.replaceState({studioPage:target,studioSource:source,studioResult:result},'',target);}catch{}
    };
    const exit=()=>{
      if(source==='feed'||source==='mine')return openStudio('#studio/'+source,'skills',false,returnRound);
      if(returnRound)return returnRound();
      try{history.replaceState(null,'');}catch{}
      openTab(source);home();
      const item=source==='mistakes'?[...app.querySelectorAll('[data-retry-studio]')].find(
        row=>target==='#studio/try/'+row.dataset.retryStudio):null;
      if(item){
        item.closest('details').open=true;
        item.scrollIntoView({block:'center'});
      }else revealBook();
      const tile=source==='skills'?app.querySelector('[data-studio]'):null;
      (item||tile||app.querySelector('.tabs [aria-pressed=true]'))?.focus({preventScroll:true});
    };
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    document.title='Studio · CS Learning';
    remember(false);
    const drafts=window.StudioDrafts.drafts((profiles.cloud?'account:':'guest:')+profiles.id);
    const open=(next,from,view)=>openStudio(next,from,view,returnRound);
    const profile=state;
    studio.mount(app,{target,source,restore,remember,open,exit,drafts,add,button,sketch,returnRound,
      view:studioViews.get(profile),rememberView:view=>studioViews.set(profile,view),
      marks:marks(),state,day,persistent,topics,terms,check,cloud:profiles.cloud&&!window.ClassCloud?.g12?window.ClassCloud:null,
      save:()=>!persistent||save()});
  }
  function openLab(id,source='skills',view,initial){
    if(!['saved','mistakes','today'].includes(source)||!Number.isInteger(id))source='skills';
    const target=labs.slug(id);
    if(!target)return;
    function remember(labView){
      try{history.replaceState({labFrom:source,labView,labTarget:target},'',target);}catch{}
    }
    const exit=()=>{
      if(source==='today')return backToToday();
      try{history.replaceState(null,'');}catch{}
      openTab(source);home();
      const row=source==='mistakes'?app.querySelector('[data-retry-lab="'+id+'"]'):null;
      const tile=source==='skills'?app.querySelector('[data-lab="menu"]'):null;
      if(row){
        row.closest('details').open=true;
        row.scrollIntoView({block:'center'});
      }else revealBook();
      (row||tile||app.querySelector('.tabs [aria-pressed=true]'))?.focus({preventScroll:true});
    };
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    document.title='CS Lab · CS Learning';
    remember(view);
    labs.render(app,{state,id,source,open:openLab,exit,view,initial,remember,add,button,marks:marks(),day,persistent,
      save:()=>!persistent||save()});
  }
  function openCase(kind,id,source=mode,restore=false){
    if(!['skills','saved','mistakes','today'].includes(source))source='skills';
    const number=id??cases.next(state,kind,day())??0;
    const target=cases.hash(kind,number);
    if(!target)return;
    const launch=(name,index)=>openCase(name,index,source);
    const exit=()=>{
      if(source==='today')return backToToday();
      try{history.replaceState(null,'');}catch{}
      openTab(source);home();
      const tile=source==='skills'?app.querySelector('[data-case="'+kind+'"]'):null;
      const row=source==='mistakes'?app.querySelector('[data-retry-case="'+kind[0]+number+'"]'):null;
      if(row)row.closest('details').open=true;
      const focus=row||tile||app.querySelector('.tabs [aria-pressed=true]');
      if(row)row.scrollIntoView({block:'center'});else revealBook();
      focus?.focus({preventScroll:true});
    };
    try{history.replaceState({caseFrom:source},'',target);}catch{}
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    // Only remember which view to restore in this history entry. A reload
    // reads the active profile's score and the public explanation.
    const showResult=()=>{
      try{history.replaceState({caseFrom:source,caseDone:target},'');}catch{}
    };
    cases.render(app,{state,mode:kind,id:number,source,exit,launch,marks:marks(),terms,day,persistent,restore,showResult,
      save:()=>!persistent||save()});
  }
  function resumeApplication(host,run){
    const id=run.ids[0],chapter=networks.notesChapter(null,Math.floor(id/4));
    const action=run.results.length?'View feedback':'Resume question';
    button(host,'deck-resume',action+' · Ch. '+chapter+' · '+skillFor(id).name,()=>{
      if(state.sessions.apply===run)return start('apply');
    });
  }
  function cardToolbar(plan){
    const {paused,apply,otherApply}=plan;
    const ids=plan.blocked?[]:plan.ready.slice(0,4);
    const remaining=paused?paused.ids.length-paused.pos:ids.length;
    const strip=add(app,'div','deck-bar');
    if(plan.blocked){
      add(strip,'p','','A card review is paused in another chapter. You can still open any deck.');
      if(!apply&&!otherApply)return;
    }
    if(otherApply&&!remaining)return resumeApplication(strip,otherApply);
    if(!remaining&&!apply){
      add(strip,'p','',plan.next?'Next review '+nextDate(plan.next)+'. You can revisit any deck now.':
        'Recall the idea, flip the card, then rate your memory.');
      return;
    }
    const hint=add(strip,'div');
    if(remaining){
      add(hint,'strong','',paused?'Resume '+trackName(Math.floor(paused.ids[0]/10)*4)+' review':plan.ready.length+(plan.ready.length===1?' card ready':' cards ready'));
      add(hint,'small','',paused?remaining+(remaining===1?' card left':' cards left'):'One short round · '+ids.length+(ids.length===1?' card':' cards'));
      button(strip,'small-btn',paused?'Continue':'Review cards',reviewCards);
    }
    if(otherApply)return resumeApplication(strip,otherApply);
    if(!apply)return;
    const skill=skillFor(apply.ids[0]).name,marked=apply.results.length>0;
    const resume=()=>start('apply');
    if(remaining){
      button(strip,'deck-resume',(marked?'View feedback':'Resume question')+' · '+skill,resume);
    }else{
      add(hint,'strong','',marked?'Question feedback':'Finish your '+trackName(apply.ids[0])+' question');
      add(hint,'small','',skill);
      button(strip,'small-btn',marked?'View feedback':'Resume',resume);
    }
  }
  // Display programming as a separate strand without changing chapter
  // numbers, saved topic indices or the order of existing Paper 3 skills.
  function topicList(container,render){
    const indices=topics.map((_,i)=>i).filter(currentTopic);
    if(state.chapter!==3||!indices.some(networks.isProgramming)){
      indices.forEach(i=>render(topics[i],i));
      return;
    }
    container.classList.add('g12-units');
    for(const [name,programming] of [['Programming',true],['Paper 3',false]]){
      add(container,'h2','strand',name);
      for(const i of indices)if(networks.isProgramming(i)===programming)render(topics[i],i);
      if(programming&&mode==='skills')reviewList=window.G12Recall?.shelf(container,{add,button,state,save,today:day,
        changed:()=>dailyReview?.()});
    }
  }
  function decks(plan){
    cardToolbar(plan);
    // Confusable pairs sit with the flashcards they complement, not after
    // the home main card. Practice only: no schedule or evidence change.
    window.Confusable?.entry(app,{onOpen:()=>{location.hash='#confusable';}});
    // Calibration is shown as counts, never a percentage, and only once
    // there are enough "Sure" picks for the comparison to mean anything.
    const sure=window.GuestCards.calibration(state)?.sure;
    if(sure&&sure[0]>=10)add(app,'p','calibration-note',
      'When you said “Sure” before flipping, you recalled '+sure[1]+' of '+sure[0]+' cards.');
    if(state.chapter===3&&profiles.cloud&&window.ClassCloud?.g12){
      window.P3Round?.mount(app,{state,save,today:day});
      window.PaperCardShelf?.mount(app,{add,button,state,save,today:day});
    }
    const grid=add(app,'section','decks');
    grid.setAttribute('aria-label','Flashcard decks');
    topicList(grid,(topic,i)=>{
      const k='cards-'+i;
      const total=topic.cards.length,known=count('cards',i);
      const ready=plan.ready.filter(id=>Math.floor(id/10)===i).length;
      const b=button(grid,'deck','',()=>start(k,i));
      sketch(b,i);
      const detail=add(b,'span','detail');
      add(detail,'strong','',topic.name);
      add(detail,'span','deck-info',known+' of '+total+' recalled');
      const session=state.sessions[k];
      if(session||ready)add(b,'span','deck-state',session?'Resume':ready+' ready');
      else add(b,'span','arrow','›').setAttribute('aria-hidden','true');
    });
  }
  function linkNotes(topic){
    const notes=document.querySelector('[data-core-recall]');
    if(notes)notes.hash='#ch'+networks.notesChapter(state.chapter,topic);
  }
  // Keep either face and any written attempt only in this document.
  // Replacing a round releases its controls. Saved, Mistakes and make-ups
  // are one-off visits, so they never carry a private answer back in.
  const goalFaces=new WeakMap();
  function flashcard(panel,id){
    const card=concept(id);
    linkNotes(Math.floor(id/10));
    const round=session,key=slot,pos=round.pos,owner=profileKey(),opened=day();
    const daily=key==='cardGoal'||key==='cardReview';
    const resumable=daily||key.startsWith('cards-');
    const prior=state.cardReviews?.[id];
    function live(today){
      if(session!==round||slot!==key||round.pos!==pos||round.ids[pos]!==id)return false;
      // A deck may span days. Its current face must still be fresh today.
      if(opened===today&&(!daily||round.day===today)&&(!resumable||state.sessions[key]===round)&&
          prior===state.cardReviews?.[id]&&owner===profileKey()&&
          (!profiles.cloud||profiles.id===window.ClassCloud?.code))return true;
      goalFaces.delete(round);
      home();return false;
    }
    if(!live(opened))return;
    const saved=resumable&&goalFaces.get(round);
    if(saved&&saved.id===id&&saved.pos===pos&&saved.key===key&&saved.owner===owner&&
        saved.opened===opened&&saved.prior===prior){
      const view=saved.article;
      panel.append(view);
      // Saved may have changed on another screen while this card was open.
      view.querySelector('.save-mark')?.remove();
      marks().mount(view.querySelector('.memory-top'),{kind:'card',id},{compact:true});
      const active=view.querySelector('.memory-back p,textarea,.confidence-row button');
      active?.focus({preventScroll:true});
      view.querySelector('.rate-prompt + .pair')?.scrollIntoView({block:'nearest'});
      return;
    }
    const article=add(panel,'article','memory');
    if(resumable)goalFaces.set(round,{id,pos,key,owner,opened,prior,article});
    article.dataset.colour=Math.floor(id/10)%3;
    const top=add(article,'div','memory-top');
    const subject=add(top,'div','memory-subject');
    sketch(subject,Math.floor(id/10));
    add(subject,'span','',cardTopic(id).name);
    marks().mount(top,{kind:'card',id},{compact:true});
    const prompt=add(article,'h2');
    terms(prompt,card.front);
    const turn=add(article,'div','memory-turn');
    const help=add(turn,'p','',session.catchUp?'Review this card, then answer three questions.':'Think of your answer first.');
    // High-value cards (due, or marked Again last time) require a written
    // attempt before the confidence pick. The attempt stays in this tab:
    // it is never saved, sent or marked, and it never changes scheduling.
    const forced=window.GuestCards.forcedOutput?.(state,id,day(),card);
    let attempt='',cantRecall=false,outputBox=null;
    if(forced){
      help.textContent=forced.reason==='due'
        ?'This card is due for review. Write your answer before you flip it.'
        :'You marked this Again last time. Write your answer before you flip it.';
      const label=add(turn,'label','output-label','Your answer — key words are enough');
      label.htmlFor='recall-output';
      outputBox=add(turn,'textarea','output-box');
      outputBox.id='recall-output';outputBox.rows=3;outputBox.maxLength=500;
      outputBox.autocomplete='off';
      outputBox.placeholder='Type what you remember. It is not saved or marked.';
      outputBox.setAttribute('aria-describedby','recall-front recall-first');
    }
    const ask=add(turn,'p','confidence-prompt','How sure are you? Pick one to see the answer.');
    ask.id='recall-confidence';
    const choices=add(turn,'div','pair confidence-row');
    let confidence=null;
    for(const [level,text] of [['guess','Guess'],['unsure','Unsure'],['sure','Sure']]){
      const choice=button(choices,'secondary',text,()=>{confidence=level;reveal();});
      choice.setAttribute('aria-describedby','recall-front recall-first recall-confidence');
      if(forced)choice.disabled=true;
    }
    if(forced){
      const note=add(turn,'p','output-note','Write something first, then pick how sure you are.');
      note.setAttribute('role','status');
      outputBox.oninput=()=>{
        attempt=outputBox.value;
        const produced=window.GuestCards.checkOutput(card,attempt).produced;
        for(const choice of choices.children)choice.disabled=!produced;
        note.textContent=produced?'Now pick how sure you are.':'Answer in your own words. A short answer is fine.';
      };
      // Honest no-recall is a decision, not a passive flip: it reveals as
      // a Guess so the confidence tally stays truthful.
      button(turn,'output-escape','I can’t recall it yet',()=>{
        cantRecall=true;confidence='guess';reveal();
      });
    }
    function reveal(){
      if(!turn.isConnected||!live(day()))return;
      turn.replaceChildren();article.classList.add('turned');
      const back=add(turn,'div','memory-back');
      const answer=add(back,'p');
      terms(answer,card.back);
      answer.tabIndex=-1;
      if(forced&&cantRecall){
        add(turn,'p','output-feedback','No attempt this time — read the answer, then rate honestly.');
      }else if(forced&&attempt.trim()){
        const matched=window.GuestCards.checkOutput(card,attempt).matched;
        add(turn,'p','output-feedback',matched.length
          ?'Your attempt included: '+matched.join(', ')+'.'
          :'No key terms matched your attempt — that does not make it wrong. Compare it with the answer.');
        add(turn,'p','output-attempt','You wrote: “'+attempt.trim().slice(0,200)+'”');
      }
      add(turn,'p','rate-prompt','Did you remember it?');
      const row=add(turn,'div','pair');
      for(const [known,text] of [[false,'Again'],[true,'Got it']]){
        button(row,known?'primary':'secondary',text,()=>{
          if(!row.isConnected)return;
          const today=day();
          if(!live(today))return;
          if(session.catchUp&&(session.day!==today||session.catchUp.account!==window.ClassCloud?.code))return home();
          if(!rateCard(id,known,confidence,today)){
            row.replaceChildren();add(row,'p','error','Check the date on this device before rating.');
            return;
          }
          goalFaces.delete(round);
          session.results.push(known);
          if(slot==='saved'){save();return backToSaved();}
          advance();
        });
      }
      answer.focus({preventScroll:true});
      row.scrollIntoView({block:'nearest'});
    }
    prompt.id='recall-front';
    help.id='recall-first';
    (outputBox||choices.children[0]).focus({preventScroll:true});
  }
  function rateCard(id,known,confidence,today=day()){
    const missedBefore=state.cards[id]===false;
    const prior=sceneProgress();
    if(!window.GuestCards.record(state,id,today,known))return false;
    goalFaces.delete(state.sessions.cardGoal);
    if(confidence)window.GuestCards.recordConfidence(state,confidence,known);
    state.goalCards=window.GuestCards.calendar(state,today);
    rememberScenes(prior);
    if(!known||missedBefore){
      state.cardMisses??={};
      state.cardMisses[id]=true;
    }
    return true;
  }
  // Explicit concept → application links. Some cards have no equivalent
  // numerical task. Never assume the card number is a skill index.
  const transfer=new Map([
    [0,0],[1,1],[2,2],[3,3],                   // Storage, binary, hex, BCD
    [10,4],[11,6],[12,5],[13,7],               // Sign and overflow
    [20,8],[22,10],                            // ASCII letters, UTF-8
    [30,12],[31,14],[33,13],                   // Depth, bitmap header, vectors
    [40,16],[41,17],[42,16],[43,18],           // Samples and channels
    [50,22],[51,21],[52,20],                   // Dictionary and RLE
    ...networks.links
  ]);
  function cardFinish(end,ids,missed){
    const recalled=ids.length-missed.length;
    add(end,'h2','',missed.length?'Round complete':'All recalled');
    const dates=reviewDates(ids);
    const whenNext=dates.length?' · Next review '+nextDate(Math.min(...dates)):'';
    add(end,'p','',recalled+' of '+ids.length+' recalled'+whenNext);
    const candidates=ids.filter(id=>transfer.has(id)).map(id=>transfer.get(id));
    const pending=window.GoalCard.application(state,topics)?.ids[0];
    // An application has one chapter-specific slot. Keep a paused question
    // from another chapter and avoid starting one the current deck can't resume.
    const active=state.sessions.apply?[]:candidates.filter(id=>!mastered(id)&&(slot!=='cardReview'||currentSkill(id))&&
      window.GoalCard.applicationIndex(state,id,day(),topics[Math.floor(id/4)]?.skills[id%4]?.items)!==null);
    const target=pending??active.find(id=>!state.passed[id])??active[0];
    let action=false;
    if(missed.length){
      button(end,'primary','Review '+missed.length+(missed.length===1?' card':' cards'),()=>{
        rebuildSession(slot,missed,'Review',[],true);
      });
      action=true;
    }else if(target!==undefined&&(pending===undefined||candidates.includes(pending))){
      const id=pending??target;
      add(end,'div','try-hint',skillFor(id).name+' · Instant feedback');
      button(end,'primary',pending===undefined?'Try one question':'Resume question',()=>{
        if(pending!==undefined)return start('apply');
        rebuildSession('apply',[id],'Apply it');
      });
      action=true;
    }
    const fromBook=slot==='cardMistake';
    button(end,action?'exit':'primary',fromBook?'Back to mistakes':fromGoalReview?'Back to today':'Back to flashcards',
      fromBook?backToMistakes:fromGoalReview?backToToday:backToDeck);
  }
  // A saved application can be resumed from another tab. Return to the
  // current entry point without persisting navigation in a learner profile.
  function applyingFromMistakes(){
    return slot==='apply'&&!fromGoalReview&&mode==='mistakes';
  }
  function backToDeck(){
    openTab('cards');home();
    const target=app.querySelector('.deck-bar')||app.querySelector('.decks');
    target?.scrollIntoView({block:'nearest'});
  }
  const assignment=window.WeekOne;
  // Numeric IDs remain the original practice bank. String IDs refer to
  // separate follow-ups, so a recap never substitutes a similar skill.
  const followSkills=new Map(assignment.items.map((item,i)=>[item.id,{
    number:i+1,name:'Homework Q'+(i+1)+' · '+item.topic,items:window.GuestTransfer.items[item.id],
  }]));
  const followRows=()=>window.GuestFollowUp.rows(state,day());
  const deadline='2026-12-30T23:59:59.999+08:00';
  const assignmentState=()=>state.homework?.id===assignment.id?state.homework:null;
  const homeworkVersions=()=>assignmentState()?.versions||[];
  const latestVersion=()=>homeworkVersions().at(-1);
  const codePrompts=new Set(networks.topics.filter((topic,i)=>networks.isProgramming(i+6)||i===27||i===28).flatMap(topic=>
    topic.skills.flatMap(s=>s.items.flatMap(q=>[q.prompt,q.check?.prompt]))).filter(Boolean));
  function terms(owner,txt,listing=false){
    if((listing===true||codePrompts.has(txt))&&txt.includes('\n')){
      const first=txt.indexOf('\n');
      window.TermHelp.render(owner,txt.slice(0,first));
      const block=add(owner,'code','review-code');
      for(const line of txt.slice(first+1).split('\n'))add(block,'span','',line);
      return;
    }
    window.ExamLayout.render(owner,txt,window.TermHelp.render);
    // A glossary button must stay with its value, even on a narrow screen.
    for(const unit of owner.querySelectorAll('.term-help-word')){
      const before=unit.previousSibling;
      if(before?.nodeType!==Node.TEXT_NODE)continue;
      const after=unit.nextSibling;
      if(before.data.endsWith('(')&&after?.nodeType===Node.TEXT_NODE&&after.data.startsWith(')')){
        const start=before.splitText(before.length-1);
        after.splitText(/^[)][.,!?]?/.exec(after.data)[0].length);
        const group=document.createElement('span');
        group.className='question-quantity';
        start.replaceWith(group);group.append(start,unit,after);
        continue;
      }
      if(!/^(kHz|Hz|ms|KiB|MiB|kB|MB)$/.test(unit.textContent))continue;
      const value=before.data.match(/\b\d{1,6}(?:\.\d+)?[ \t]*$/);
      if(!value)continue;
      const text=before.splitText(value.index);
      const quantity=document.createElement('span');
      quantity.className='question-quantity';
      text.replaceWith(quantity);quantity.append(text,unit);
    }
  }
  function exportHomework(){
    const profile=profiles.id;
    try{
      // Read the committed receipt. Never export a draft, free text, the
      // answer key, scores, local practice history or other profiles.
      const stored=JSON.parse(profiles.peek());
      const h=stored?.homework;
      if(!profile||h?.id!==assignment.id||!h.versions?.length||
         JSON.stringify(h.versions)!==JSON.stringify(homeworkVersions()))throw Error();
      const versions=h.versions.map((row,i)=>{
        const {submitted,version}=row;
        if(version!==i+1||new Date(submitted).toISOString()!==submitted)throw Error();
        const answers={};
        for(const q of assignment.items){
          const a=row.answers[q.id];
          if(typeof a!=='string'||assignment.validate(q.id,a))throw Error();
          answers[q.id]=a;
        }
        return {version,submitted,answers};
      });
      const record={format:'cs-learning-homework-v1',assignment:assignment.id,profile,versions};
      const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
      const a=add(document.body,'a');
      a.href=url;a.download=profile+'-week-01-v'+versions.length+'.json';a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      return true;
    }catch{
      profiles.alert('Could not verify the stored submission. Reload this profile and try again.');
      return false;
    }
  }
  function openHomework(target){
    if(window.ClassCloud?.g12)return openG12();
    const openItem=typeof target==='string'&&assignment.items.some(item=>item.id===target)?target:undefined;
    const fromGuide=guideStep();
    clear();reset.hidden=true;homeworkOpen=true;session=null;
    if(location.hash!=='#short-answers'){
      try{history.pushState({source:mode},'','#short-answers');}catch{}
    }
    window.GuestHomework.mount(app,{state,save,day,terms,deadline,profile:profiles.id,download:exportHomework,
      account:profiles.cloud?profiles:null,marks:marks(),openItem,warmup:q=>warmup(q,nextExamples.get(q)??1),
      backLabel:openItem?'Back to Saved':undefined,
      home:()=>{
        if(openItem)return backToSaved();
        if(fromGuide)history.replaceState(history.state,'','#today');
        else openTab(mode);
        home();
      },
      openMistakes:()=>{openTab('mistakes');home();revealBook();}
    });
  }
  const paperIndex=id=>assignment.items.findIndex(item=>('9618_'+item.id).startsWith(id+'_'));
  function relatedPaperPractice(id,version,target,revision){
    const planner=window.PaperFocus;
    const walkthrough=planner?.walkthrough(id,target);
    if(target!==undefined&&walkthrough===undefined){
      if(!window.PaperFocus.name(target))return false;
      const skill=skillFor(target);
      // A quick check should not reveal a paused prompt or the variant
      // that the daily rotation would give this learner next.
      const reserved=new Set([state.recent[target],window.GuestRecall.pick(state,target,day(),skill.items.length)]);
      reserved.add(planner.example(state,target,day(),skill.items.length,id));
      for(const round of Object.values(state.sessions)){
        if(!round||round.cards)continue;
        if(round.ids?.[round.pos]===target)reserved.add(round.item);
        reserved.add(round.variants?.[target]);
      }
      const items=skill.items.filter((_,i)=>!reserved.has(i)&&planner.matches(id,target,i));
      if(!items.length)return false;
      const index=(nextExamples.get('skill/'+target)??0)%items.length;
      const indices=items.map(item=>skill.items.indexOf(item));
      return warmup(target,index,'feedback',{name:planner.label(id,target),items,indices},revision);
    }
    const q=walkthrough??paperIndex(id);
    if(q<0||!window.Warmup?.items[q])return false;
    warmup(q,nextExamples.get(q)??1,'feedback',null,revision);
  }
  let paperDraft=null;
  function paperDraftFor({version,gaps}){
    const draft=paperDraft;
    if(!draft||draft.owner!==profiles||draft.profile!==profiles.id||draft.version!==version||
      gaps?.length!==draft.ids.length||gaps.some(g=>!draft.ids.includes(g.id)))return null;
    return draft;
  }
  // The signed-in class owns the assignment. Choosing a study track only
  // changes practice. Remember the return view without writing a profile.
  function enterHomework(target,book){
    if(location.hash===target)return;
    const entry=profiles.cloud?{homeworkChapter:state.chapter||1,fromMistakes:!!book}:null;
    try{history.pushState(entry,'',target);}catch{}
  }
  function leaveHomework(book){
    const chapter=profiles.cloud&&history.state?.homeworkChapter;
    if(chapter>=2&&networks.labelFor(chapter))state.chapter=chapter;
    else if(chapter===1)delete state.chapter;
    if(book||profiles.cloud&&history.state?.fromMistakes){
      history.replaceState(null,'','#mistakes');return backToMistakes();
    }
    mode='skills';
    const hash=state.chapter?networks.hashFor(state.chapter):window.ClassCloud?.g12?'#chapter-1':'#today';
    try{history.replaceState(null,'',hash);}catch{}
    home();
  }
  function openPapers(local=false,focus=null,resume=null,initialQuestion=null){
    if(!local&&window.ClassCloud?.g12)return openG12();
    clear();reset.hidden=true;homeworkOpen=true;session=null;
    const target=local?'#paper-file':'#homework';
    enterHomework(target,focus);
    document.title='Homework · CS Learning';
    const back=()=>leaveHomework(focus);
    const classGate=!local&&!profiles.cloud&&!!window.G12Homework&&!!window.ClassCloud;
    if(!local&&!profiles.cloud){
      const panel=add(app,'section','hw-week');
      button(panel,'exit','‹ Today',back);
      const box=add(panel,'div','hw-panel paper-gate');
      if(classGate)document.title='Homework · CS Learning';
      add(box,'div','eyebrow',classGate?'Week 1':'G11 · Week 1');
      add(box,'h1','',classGate?'Class homework':'Original past papers');
      if(classGate){
        const list=add(box,'ul','paper-classes');
        for(const [grade,title,total,amount] of [['G11','Original past papers',52,8],['G12','Library systems',30,6]]){
          const row=add(list,'li','');
          add(row,'strong','',grade);
          const info=add(row,'span','',title);
          add(info,'small','',amount+' questions');
          add(row,'span','paper-total',total+' marks');
        }
      }else add(box,'p','','8 full questions · 52 marks');
      if(window.ClassCloud){
        add(box,'p','','Your student code opens the right assignment for your class.');
        button(box,'primary','Sign in to open homework',()=>document.getElementById('profile').click());
        if(classGate)window.AnswerEditors?.credit(box,'Notes and answer tools');
      }
      if(!classGate)button(box,'exit','Open a G11 paper file from your teacher',()=>openPapers(true));
    }else{
      const owner=profiles,profile=profiles.id;
      window.PaperPack.render(app,{add,button,back,profile,storageKey:profileKey(),resume,initialQuestion,
        cloud:local?null:window.ClassCloud.paperWork(),focus,practise:relatedPaperPractice,
        progress:info=>{
          if(!local&&profiles===owner&&profile===profiles.id)paperDraft=info?{...info,owner,profile}:null;
        },
        recall:(panel,{skill,stamp,id})=>paperCheck(panel,skill,Math.floor((Date.parse(stamp)+28800000)/86400000),'paper',id)});
    }
    if(!local&&profiles.cloud&&!focus)window.WeeklyStudent?.entry(app,()=>{
      if(window.PaperPack.prepareLeave())openWeekly();
    });
    if(!local){
      const old=add(app,'details','paper-legacy');
      add(old,'summary','',classGate?'Paper files & earlier work':'Earlier short answers');
      if(classGate)button(old,'exit','Open a G11 paper file from your teacher',()=>openPapers(true));
      add(old,'p','','The original eight short exercises have a separate history. They do not count towards the full papers.');
      button(old,'exit','View short exercises and submissions',()=>{
        if(window.PaperPack.prepareLeave())openHomework();
      });
    }
  }
  let refreshPapers=null,refreshWeeks=null,homePaper=null;
  function offerExample(host,q,options){
    if(!profiles.cloud||!window.ClassCloud?.g12)return;
    return window.G12Recall?.offer(host,q,{...options,state,save,today:day,add,button});
  }
  function openG12(focus=null){
    clear();reset.hidden=true;homeworkOpen=true;session=null;
    enterHomework('#g12-homework',focus?.book);
    if(!focus&&(history.state?.fromMistakes||history.state?.g12FromMistakes)&&window.ClassCloud?.g12){
      focus={book:true};
    }
    document.title='Homework · CS Learning';
    window.G12Homework.mount(app,{add,button,focus,pythonProgress:pythonWorkspace(),example:offerExample,back:()=>leaveHomework(focus?.book)});
    if(profiles.cloud&&!focus)window.WeeklyStudent?.entry(app,async()=>{
      if(await window.G12Homework.prepareLeave()&&window.G12Homework.active)openWeekly();
    });
  }
  function openWeekly(key=null,check=null){
    clear();reset.hidden=true;homeworkOpen=true;session=null;
    const grade=window.ClassCloud.g12?'g12':'g11';
    const routeFor=id=>id?'#weekly/'+grade+'/'+id:'#weekly';
    if(key!=='wrong-class')enterHomework(routeFor(key),false);
    document.title='Weekly assignments · CS Learning';
    window.WeeklyStudent.mount(app,()=>leaveHomework(false),key,check,id=>{
      if(homeworkOpen&&location.hash.startsWith('#weekly')&&location.hash!==routeFor(id))
        history.replaceState(history.state,'',routeFor(id));
    },{pythonProgress:pythonWorkspace(),openPython,
      dailyEvidence:(course,key,after)=>window.WeeklyDaily?.evidence?.(course,key,state,after,day())});
  }
  function homeworkEntry(refreshPlan,focus){
    const signed=profiles.cloud&&window.WeeklyStudent?.today;
    const holder=signed?add(app,'div','wk-home'):app;
    if(window.G12Homework&&(window.ClassCloud?.g12||!profiles.cloud&&state.chapter===3)){
      const page=homePaper={};
      refreshPapers=window.G12Homework.tile(holder,{add,button,open:openG12,onOverview(summary){
        if(page!==homePaper||page.starting||!profiles.cloud||!window.ClassCloud.g12)return;
        page.summary=summary;
        // Open homework (not yet submitted, or a draft is waiting)
        // joins the Today planner; submitted work does not.
        refreshPlan?.('week1',summary&&(!summary.version||summary.editing)?
          {kind:'homework',id:'g12-week1',title:'G12 homework · Week 1',
            cta:summary.editing?'Continue homework':'Start homework',
            open:()=>openG12()}:null);
      }});
      if(signed)refreshWeeks=window.WeeklyStudent.today(holder,openWeekly,
        c=>refreshPlan?.('weekly',c));
      return;
    }
    const week=signed&&window.G11Plan?.current(day());
    const later=week&&week.week>1;
    const revision=()=>{
      if(!window.G11Revision)return;
      const owner=state,today=day();
      window.G11Revision.student(holder,state,today,id=>openBank(id),{focus,recapRows,review:d=>{
        if(owner!==state||!holder.isConnected)return;
        if(day()!==today||!state.days.includes(d)||!recapRows(d))return home();
        openDay(d,'daily');
      }});
    };
    if(later){
      refreshWeeks=window.WeeklyStudent.today(holder,openWeekly,
        c=>refreshPlan?.('weekly',c));
      revision();
    }
    const archive=later&&add(holder,'details','rev-week');
    if(archive)add(archive,'summary','','Week 1 · Earlier homework');
    const row=add(archive||holder,'section','week-entry');
    const info=add(row,'div','week-info');
    const title=add(info,'div','week-label');
    add(title,'strong','','G11 homework · Week 1');
    const badge=add(title,'span','week-ok','52 marks');
    add(info,'h2','',week?'Chapter 1 · Information representation':'Original past papers');
    const line=add(info,'p','','8 full questions · 9618 Paper 1');
    let resume='draft';
    const action=button(row,'small-btn','Open homework →',()=>openPapers(false,null,resume));
    if(!profiles.cloud||!window.ClassCloud?.paperStatus)return;
    if(signed&&!later){
      revision();
      refreshWeeks=window.WeeklyStudent.today(holder,openWeekly,
        c=>refreshPlan?.('weekly',c));
    }
    const due=window.WeekOneStudent?.due;
    const reminder=due&&add(info,'p','week-due-note',due);
    const page=homePaper={};
    const labels=(status,message,cta,attention=false)=>{
      badge.textContent=status;line.textContent=message;action.textContent=cta+' →';
      if(reminder)reminder.hidden=!attention&&!!page.summary?.version;
      row.classList.toggle('week-draft',attention);
      if(archive)archive.querySelector('summary').textContent='Week 1 · '+status;
    };
    function present(summary){
      const local=window.PaperPack.draftInfo(profiles.id,profileKey(),Object.keys(window.ClassCloud.paperMaxima));
      resume=null;
      // Report open homework to the Today planner (see home()); a
      // submitted version awaiting marks/feedback is not a candidate.
      const report=open=>refreshPlan?.('week1',open&&!archive?
        {kind:'homework',id:'g11-week1',title:'G11 homework · Week 1',
          cta:open,open:()=>openPapers(false,null,resume)}:null);
      if(!summary){
        report(null);
        labels('Check status',local?.question?'Draft on this device · Receipt unavailable':'Could not verify your submission.','Check homework',true);
        return;
      }
      const {version,total,gaps,received}=summary;
      if(local?.unavailable){
        report(null);
        labels('Check draft',(version?'V'+version+' received · ':'')+'Local draft unavailable','Open homework',true);
        return;
      }
      if(local){
        if(version>=10){
          report(null);
          labels('Limit reached','V10 received · Local edits not submitted','View versions',true);
          return;
        }
        resume='draft';
        if(local.base!==version){
          report(null);
          labels('Check draft',(version?'V'+version+' received · ':'')+'Compare with this device','Review draft',true);
          return;
        }
        const draft=paperDraftFor(summary);
        if(draft)resume=version;
        const next=draft?draft.resume==null?'Review draft':'Continue · Q'+(draft.resume+1):'Continue · Q'+local.question;
        const progress=draft?draft.edited.length+' of '+gaps.length+' revised':'Draft on this device';
        labels(version?'V'+(version+1)+' not submitted':'Not submitted',version?'V'+version+' received · '+progress:
          'Draft on this device · '+local.answered+' of 8 started',next,true);
        report('Continue homework');
        return;
      }
      if(summary.draftVersion===version+1&&version<10){
        resume='draft';
        labels(version?'V'+(version+1)+' not submitted':'Not submitted',
          (version?'V'+version+' received · ':'')+'Private account draft','Continue draft',true);
        report('Continue homework');
        return;
      }
      if(!version){
        labels('52 marks','8 full questions · 9618 Paper 1','Open homework');
        report('Start homework');return;
      }
      report(null);
      const time=window.WeekOneStudent?.receipt(received)||'Received · '+(window.PaperPack.receivedAt(received)||'Awaiting feedback');
      const result=!gaps?'':gaps.length?' · '+gaps.length+' to review':' · Full marks';
      labels(gaps?total+' / 52':'Submitted','V'+version+' · '+time+result,gaps?'View feedback':'View submission');
    }
    const update=refreshPapers=async(fresh=false)=>{
      if(!row.isConnected)return;
      if(page.pending&&!fresh)return;
      const pending=page.pending=window.ClassCloud.paperStatus(fresh===true);
      try{
        const summary=await pending;
        if(!row.isConnected||homePaper!==page||pending!==page.pending)return;
        page.summary=summary;
        present(summary);
      }catch{
        if(!row.isConnected||homePaper!==page||pending!==page.pending)return;
        page.summary=null;present(null);
      }finally{
        if(page.pending===pending){
          page.pending=null;
          // present() already reported the homework candidate.
        }
      }
    };
    update();
  }
  // Keep lesson evidence separate from the grade. A dated attempt can only
  // describe this skill, never the student's performance on a whole paper.
  function paperCheck(host,skill,returnedDay,place,paper,number){
    const programming=window.ClassCloud?.g12&&skill>=84&&skill<96;
    const topic=programming?skillFor(skill)?.name:window.PaperFocus.label(paper,skill);
    if(!profiles.cloud||!topic)return;
    const today=day(),report=programming&&number?
      window.G12Focus.evidence(state,skill,returnedDay,today,number):
      window.PaperFocus.recall(state,skill,returnedDay,today,paper);
    if(!report||(!report.day&&(place!=='paper'||today!==returnedDay))||place==='finish'&&report.day!==today)return;
    const name=programming&&Number.isInteger(report.operation)?
      window.GuestNetworks?.choiceLabel?.(skill,report.operation)||topic:topic;
    const {status}=report;
    // The dated report checks the operation and allows one row per skill.
    // A retry changes only that Daily item's label, never its original result.
    const missed=status==='miss'&&state.logs[report.day].find(r=>r.id===skill);
    const retry=missed&&state.skillMisses?.[skill]?.find(m=>m.index===missed.index);
    const fixed=retry?.corrected===true&&(retry.via&1)!==0;
    const date=report.day===today?'Today':report.day===today-1?'Yesterday':
      new Date(report.day*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
    const label={
      none:'Daily checks count from tomorrow.',
      miss:fixed?'Daily question corrected on retry':'Try again from memory',helped:'Correct with a hint',
      unknown:'Correct · Hint use unknown',independent:'Correct without a hint',
      retained:'You solved two examples on different days without hints.'
    }[status];
    const good=status==='independent'||status==='retained';
    const box=add(host,'div','paper-check check-'+place+(good?' checked':''));
    if(place==='book'){
      add(box,'span','',(programming?'Daily three · ':'')+name+' · '+label);
      return report;
    }
    const title=place==='finish'?name:'Daily three · '+name;
    add(box,'strong','',title);
    add(box,'span','',!report.day||place==='finish'||status==='retained'||fixed?label:date+' · '+label);
  }
  function paperMistakes(wrap,total,other){
    // Quick examples are on the device. Only the signed-in course's
    // feedback and class cards have remote lookups.
    const reports=new Map();
    total.setAttribute('role','status');
    const report=key=>(visible,count)=>{
      reports.set(key,{visible,count});
      if(key==='examples'||key==='network')dailyReview?.();
      const groups=[...reports.values()];
      total.textContent=(other+groups.reduce((n,r)=>n+r.count,0))+' to revisit';
      const empty=wrap.querySelector('.empty-book');
      if(empty)empty.hidden=groups.length<(profiles.cloud&&window.ClassCloud?.g12&&window.P3Round?5:4)||groups.some(r=>r.visible);
    };
    const refreshNetwork=window.NetworkExplain.mistakes(wrap,{state,save,today:day,add,button,report:report('network'),
      returnFocus:()=>app.querySelector('[data-tab="mistakes"]')?.focus({preventScroll:true})});
    const reportQuick=report('examples');
    const refreshQuick=window.G12Recall?.mistakes(wrap,{state,save,today:day,add,button,
      report:reportQuick,returnFocus:()=>app.querySelector('[data-tab="mistakes"]')?.focus({preventScroll:true})});
    if(!refreshQuick)reportQuick(false,0);
    reviewList=state.chapter===2?refreshNetwork:refreshQuick;
    if(profiles.cloud&&window.ClassCloud?.g12){
      const entry=refreshPapers;
      const refresh=window.G12Homework.mistakes(wrap,{add,button,open:openG12,total,other,report:report('work'),
        practice:(row,data,q)=>{
          const skill=window.G12Focus.recent(data,q,state,day());
          const number=window.G12Week.items.findIndex(item=>item.id===q.id)+1;
          const report=skill!==null&&paperCheck(row,skill,data.returnedDay,'book',undefined,number);
          if(!Number.isInteger(report?.operation)){
            offerExample(row,q,{refresh:refreshQuick,review:()=>openG12({id:q.id,version:data.version,book:true})});
            return;
          }
          const owner=window.ClassCloud.code,profile=state,date=day();
          const choices=()=>window.G12Focus.examples(state,skill,number,report,date,skillFor(skill).items);
          if(!choices().length)return;
          const line=add(row,'div','recall-link');
          const start=button(line,'','Practise this skill',()=>{
            if(!start.isConnected||state!==profile||window.ClassCloud?.code!==owner||date!==day())return;
            const items=choices();
            if(!items.length){start.hidden=true;return;}
            const index=(nextExamples.get('skill/'+skill)??0)%items.length;
            warmup(skill,index,'mistakes',{items,dailyExample:true});
          });
          start.setAttribute('aria-haspopup','dialog');
          start.setAttribute('aria-label','Practise '+(window.GuestNetworks.choiceLabel?.(skill,report.operation)||skillFor(skill).name)+' for Q'+number);
        }});
      window.P3Round?.mount(wrap,{state,save,today:day,report:report('round')});
      const reportCards=report('cards');
      if(window.PaperCardShelf)window.PaperCardShelf.mount(wrap,{add,button,state,save,today:day,
        when,report:reportCards,returnFocus:()=>app.querySelector('[data-tab="mistakes"]')?.focus({preventScroll:true})});
      else reportCards(false,0);
      refreshPapers=()=>{entry?.();refresh();};
      return;
    }
    report('cards')(false,0);
    const reportWork=report('work');
    if(!profiles.cloud||!window.ClassCloud?.paperStatus){
      reportWork(false,0);
      return;
    }
    const group=add(wrap,'details','book-group paper-misses');
    group.hidden=true;
    const updateEntry=refreshPapers;
    let last='';
    const update=refreshPapers=async(fresh=false)=>{
      updateEntry?.(fresh);
      if(!group.isConnected)return;
      try{
        const {version,gaps=[],returnedDay}=await window.ClassCloud.paperStatus();
        if(!group.isConnected||refreshPapers!==update)return;
        const draft=paperDraftFor({version,gaps});
        const key=JSON.stringify([version,gaps,returnedDay,draft?.edited]);
        if(last===key)return;
        last=key;
        reportWork(gaps.length>0,gaps.length);
        group.replaceChildren();group.hidden=!gaps.length;
        if(!gaps.length)return;
        group.open=true;
        add(group,'summary','','Original papers · '+gaps.length+' to review');
        for(const {id,mark,max,skill} of gaps){
          const q=paperIndex(id);
          const row=add(group,'article','mistake');
          const line=add(row,'div','book-line'),copy=add(line,'div');
          const [,series,paper]=id.split('_');
          add(copy,'strong','',(q<0?'Paper':'Question '+(q+1))+' · '+mark+' / '+max);
          add(copy,'span','book-date',(series[0]==='s'?'Jun':'Nov')+' 20'+series.slice(1)+' · Paper '+paper+' · V'+version+
            (draft?.edited.includes(id)?' · Draft edited':''));
          const go=button(line,'small-btn','Review',()=>openPapers(false,{version,id}));
          go.setAttribute('aria-label','Review feedback for question '+(q+1)+', version '+version);
          paperCheck(row,skill,returnedDay,'book',id);
        }
      }catch{
        if(group.isConnected&&!last){
          reportWork(true,0);
          group.hidden=false;
          group.replaceChildren();
          add(group,'summary','','Paper feedback unavailable');
          button(group,'small-btn','Open homework',()=>openPapers());
        }
      }
    };
    update();
  }
  function homeworkIssues(){
    const versions=homeworkVersions(),last=latestVersion();
    if(!last)return [];
    return followRows().map(follow=>{
      const item=assignment.items[follow.number-1];
      const failed=versions.filter(v=>!assignment.check(item.id,v.answers[item.id]));
      const retried=state.hwRetry?.[item.id];
      const practised=!!(retried?.correct&&retried.version===last.version);
      return {item,last,failed:failed.at(-1),correct:follow.corrected,practised,follow};
    });
  }
  const needsWork=r=>!r.correct||r.follow.status!=='kept'||r.follow.misses.some(m=>!m.corrected);
  function retryHomework(item,version){
    clear();session=null;reset.hidden=true;
    const panel=add(app,'section','lesson');
    button(panel,'exit','‹ Mistakes',()=>returnToBook(item.id));
    const area=add(panel,'article','question');
    add(area,'div','eyebrow','Homework Q'+skillFor(item.id).number+' · Original question');
    terms(add(area,'h2'),item.prompt);
    add(area,'p','review-context',item.source);
    const form=add(area,'form');
    const field=add(form,'label','field');
    const a=add(field,'input');a.maxLength=32;a.autocomplete='off';
    a.setAttribute('aria-label','Your answer');a.spellcheck=false;
    if(/^\d+ bits$/.test(item.format))window.ExamLayout.input(a,item.answer.length);
    add(field,'span','',item.format);
    const error=add(form,'p','error');error.setAttribute('role','status');
    add(form,'button','primary','Check answer').type='submit';
    form.onsubmit=e=>{
      e.preventDefault();
      const msg=assignment.validate(item.id,a.value);
      if(msg){error.textContent=msg;a.focus();return;}
      const correct=assignment.check(item.id,a.value);
      state.hwRetry??={};
      state.hwRetry[item.id]={version,correct,day:day()};save();
      form.remove();
      const result=add(area,'div','feedback '+(correct?'yes':'no'));
      coach.solution(result,item,{right:correct,answer:a.value},{add,terms});
      add(area,'p','unchanged','Your submitted answers are unchanged. Edit homework to submit a correction.');
      button(area,'primary','Back to mistakes',()=>returnToBook(item.id));
      button(area,'exit','Open homework',openHomework);
      coach.focusFeedback(result);
    };
  }
  function revealBook(){
    const tabs=app.querySelector('.head');
    if(tabs)tabs.scrollIntoView({block:'start'});
  }
  function backToMistakes(){
    openTab('mistakes');home();revealBook();
  }
  function missedCards(){
    const list=[];
    topics.forEach((t,i)=>t.cards.forEach((c,k)=>{
      const id=10*i+k;
      if(state.cards[id]===false||state.cardMisses?.[id]!=null)list.push(id);
    }));
    return list;
  }
  function personalIssues(wrap,work,cards){
    const cleared=work.filter(r=>r.correct).length;
    const learned=cards.filter(id=>state.cards[id]).length;
    if(work.length){
      const group=add(wrap,'details','book-group');
      group.open=work.some(r=>!r.correct||r.follow.status==='due'||r.follow.misses.some(m=>!m.corrected));
      add(group,'summary','','Homework · '+(work.length-cleared)+' to correct'+(cleared?' · '+cleared+' corrected':''));
      add(group,'p','book-tip','Daily three revisits one homework skill at a time. Reviews and retries leave submitted answers unchanged.');
      for(const {item,last,failed,correct,practised,follow} of work){
        const row=add(group,'article','mistake');
        row.dataset.skill=item.id;
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','','Q'+follow.number+' · '+item.topic);
        add(copy,'span','book-date',correct?'Corrected in V'+last.version:
          practised?'Correct in practice · V'+last.version+' unchanged':'Missed in V'+last.version);
        const due=follow.status==='due';
        window.ReviewProgress.steps(copy,follow,when);
        const retry=()=>retryHomework(item,last.version);
        if(due)button(line,'small-btn','Review',()=>rebuildSession('single',[item.id],'Homework review',[item.id]));
        else button(line,'small-btn','Retry',retry);
        const review=add(row,'details');
        add(review,'summary','','Original question · V'+failed.version);
        add(review,'p','',item.source);
        terms(add(review,'p'),item.prompt);
        add(review,'p','', 'Your answer · '+failed.answers[item.id]+'   /   Correct · '+item.answer);
        add(review,'p','solution',item.explanation);
        if(due)button(review,'small-btn','Retry original',retry);
        if(follow.misses.length){
          const fixed=follow.misses.filter(m=>m.corrected).length;
          const label='Practice · '+(fixed===follow.misses.length?fixed+' corrected':(follow.misses.length-fixed)+' to retry');
          missedExamples(row,item.id,follow.misses,label);
        }
      }
    }
    if(cards.length){
      // Several remembered cards can lead to one skill. Keep a single
      // continuation visible even when the recalled cards are folded.
      const apply=window.GoalCard.application(state,topics,{acrossChapters:true});
      if(apply&&cards.some(id=>transfer.get(id)===apply.ids[0]))resumeApplication(wrap,apply);
      const group=add(wrap,'details','book-group');
      group.open=learned<cards.length&&!work.some(r=>!r.correct);
      add(group,'summary','','Flashcards · '+(cards.length-learned)+' to recall'+(learned?' · '+learned+' recalled':''));
      add(group,'p','book-tip','Cards you rated Again. Your self-ratings stay separate from marks.');
      for(const id of cards.sort((a,b)=>Number(!!state.cards[a])-Number(!!state.cards[b]))){
        const row=add(group,'article','mistake memory-miss');
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','',concept(id).front);
        const due=window.GuestCards.entry(state,id)?.due;
        add(copy,'span','book-date',cardTopic(id).name+' · '+(state.cards[id]?'Recalled · ':'')+(due?when(due):'Review'));
        button(line,'small-btn','Recall',()=>rebuildSession('cardMistake',[id],'Flashcard',[],true));
      }
    }
  }
  function lineIcon(owner,shape){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','line-icon');
    path.setAttribute('d',shape==='check'?'M4 12L9.4 17.5 20 6.5':shape==='retry'?
      'M4 10a8 8 0 1 1 1 7M4 4v6h6':'M4 12H20M13 5L20 12 13 19');
    svg.append(path);owner.append(svg);
  }
  // A memory check counts for honest effort, including Again. Merely
  // flipping a card never satisfies a goal or changes an exercise mark.
  const plannedDay=today=>window.G11Daily?.current(state,today,profiles.cloud);
  function todayCard(today){
    const rated=state.goalCards?.[today];
    if(concept(rated))return {id:rated,done:true};
    const planned=plannedDay(today),paused=state.sessions.cardGoal;
    if(paused?.day===today&&concept(paused.ids[0])&&(planned||currentCard(paused.ids[0])))return {id:paused.ids[0],done:false,reason:'Continue'};
    const daily=state.sessions.daily;
    const pending=state.days.includes(today)?[]:daily?.day===today?
      daily.ids.slice(daily.results.length):skillPlan(today,false).ids;
    const pick=planned?window.G11Daily.card(planned,today,topics,pending):window.GoalCard.pick(state,today,topics,pending);
    return {...pick,done:false};
  }
  function startGoalCard(){
    const today=day();
    if(renderedDay!==today)return home();
    const {id,done}=todayCard(today);
    if(done)return home();
    const paused=state.sessions.cardGoal;
    if(paused?.day===today&&paused.cards&&paused.ids.length===1&&paused.ids[0]===id&&
        paused.pos===0&&!paused.results.length)return start('cardGoal');
    rebuildSession('cardGoal',[id],'One flashcard',[],true);
  }
  function backToToday(){
    try{history.replaceState(null,'','#today');}catch{}
    mode='skills';home();
  }
  function nextReviewCheck(today){
    // Keep the same course and eligibility as the Today review. Urgency
    // helps choose what to do now, but the next date is chronological.
    const waiting=followRows().concat(reviewRows()).filter(r=>
      r.status==='waiting'&&Number.isSafeInteger(r.due)&&r.due>today);
    const rows=personalDue(today,waiting).sort((a,b)=>a.due-b.due);
    for(const {id,due} of rows){
      const skill=skillFor(id);
      if(!skill?.name||!skill.items?.length)continue;
      const ref=state.reviews?.[id]?.sourceItem;
      const name=Number.isInteger(ref)&&window.PaperFocus?.variantLabel?.(id,ref)||skill.name;
      return {day:today,due,name};
    }
    return null;
  }
  function reviewChoice(today){
    const rows=personalDue(today);
    const active=rows[0];
    if(active?.slot){
      const run=state.sessions[active.slot];
      return {type:'verification',label:'Resume check',name:reviewName(active.id),
        item:{day:today,id:active.id,index:run.item,slot:active.slot}};
    }
    const skills=reviewBatch(rows,today);
    return window.NextReview.pick({state,today,current:currentSkill,scheduled:sameReviewYear,
      skills,deck:cardPlan(today,true),course:reviewCourse(),
      skillName:reviewName,cardName:id=>cardTopic(id).name});
  }
  function reviewBatch(rows,today){
    return dueSet(rows.filter(r=>!openPracticeSlot(r.id,today)),3).due;
  }
  // Both launchers use the same validated item, even when the weekly
  // summary was opened from a different tab. Never open a stale suggestion.
  function optionalReview(copy,today,daily){
    const link=button(copy,'goal-extra','',()=>launch(choice));
    const words=add(link,'span','goal-words');
    const reason=add(words,'small');
    const label=add(words,'strong');
    lineIcon(add(link,'span','goal-arrow'),'next');
    let choice;
    function refresh(){
      if(!link.isConnected||today!==day())return;
      choice=reviewChoice(today);
      // Today lists cards and due checks. Keep the shortcuts in the weekly
      // summary and leave unfinished question batches reachable.
      link.hidden=!choice||!!window.TodayTask&&(choice.type==='cards'||choice.type==='verification'||
        choice.type==='scheduled'&&!state.sessions.scheduled);
      if(!choice){
        delete link.dataset.review;
        link.removeAttribute('aria-haspopup');
        return;
      }
      reason.textContent='Optional · '+choice.name;
      label.textContent=choice.label;
      link.dataset.review=choice.type;
      if(['example','network'].includes(choice.type))link.setAttribute('aria-haspopup','dialog');
      else link.removeAttribute('aria-haspopup');
      const target=choice;
      return {label:target.label,note:'Optional · '+target.name,go:()=>launch(target)};
    }
    function launch(prior){
      if(!link.isConnected||document.querySelector('dialog[open]'))return;
      if(today!==day())return home();
      refresh();
      if(!choice||choice.type!==prior?.type||choice.name!==prior.name||choice.label!==prior.label||
          choice.item?.id!==prior.item?.id||choice.item?.index!==prior.item?.index||
          choice.item?.day!==prior.item?.day||choice.item?.slot!==prior.item?.slot)return;
      const {type,item}=choice;
      if(type==='verification')return startDueCheck(item.id,today);
      if(type==='topic')return openReview(null,item.topics);
      if(type==='case')return openCase(item.mode,item.id,'today');
      if(type==='lab')return openLab(item.id,'today');
      if(type==='example'||type==='network'){
        const activity=type==='example'?window.G12Recall:window.NetworkExplain;
        const refreshAfter=()=>{
          if(!link.isConnected)return;
          if(today!==day())return home();
          reviewList?.();
          refresh();
          (link.hidden?daily:link).focus({preventScroll:true});
        };
        return activity.retry(link,item,{state,save,today:day,add,button,refresh:refreshAfter});
      }
      fromGoalReview=true;
      if(type==='cards')return reviewCards();
      start(type,undefined,true);
    }
    refresh();
    return refresh;
  }
  // Aaron 2026-12-30: the main card is the one current task and its
  // "Up next" queue lists what follows. No Today's goals banner
  // relisting Daily three / flashcard below it. Only completed-work
  // links (View answers / Retry / View card) and the optional review
  // stay here as small text links.
  function completedLinks(today,done,plan,primary){
    const card=todayCard(today);
    const scope=plannedDay(today)?.scope||state;
    const paused=state.sessions.daily;
    const rows=done&&recapRows(today);
    const size=paused?.ids.length||(done?rows?.length??3:plan.ids.length);
    // The last check earns the day before the learner leaves its feedback.
    // Older rounds without an exact item can still open the results safely.
    const last=paused?.history?.[size-1]??rows?.[size-1];
    const reviewLast=done&&paused?.pos===size-1&&paused.results.length===size&&
      typeof last?.correct==='boolean'&&last.correct===paused.results[paused.pos]&&
      last.id===paused.ids[paused.pos]&&Number.isInteger(paused.item)&&
      last.index===paused.item&&!!skillFor(last.id)?.items[last.index];
    const pausedLabel=reviewLast?'Review last answer':'See results';
    const count=Number(done)+Number(card.done);
    const missed=rows?rows.filter(row=>!row.correct):[];
    const other=rows&&rows.find(row=>!inCourse(scope,row.id));
    const left=other||paused?0:missed.filter(row=>!corrected(row)).length;
    const dailyGo=(retry=true)=>{
      if(!size)return choosePractice();
      if(done){
        if(state.sessions.daily===paused&&paused?.results.length===size){
          if(!reviewLast)paused.pos=size;
          return start('daily');
        }
        return openDay(today,retry&&left?'fix':'daily');
      }
      start('daily');
    };
    if(!done&&!card.done&&count!==2)return;
    const box=add(app,'section','today-done-links');
    box.setAttribute('aria-label','Completed today');
    if(done){
      // The main task already opens correction mode. Keep the complete
      // original round available here, including answers that were right.
      const retry=left>0&&!(primary?.kind==='daily'&&primary.id==='retry');
      const label=paused?pausedLabel:retry?'Retry '+left+' missed question'+(left===1?'':'s'):'View answers';
      const b=button(box,'goal-link',label,()=>today===day()?dailyGo(retry):home());
      b.dataset.goal='daily';
      b.setAttribute('aria-label',(size<3?'Daily practice':'Daily three')+', complete. '+label);
      if(window.EvidenceSignal){
        window.EvidenceSignal.dailySummary(box,{
          attempts:rows?.map(({correct,hintUsed})=>({correct,hintUsed})),
          corrected:rows?rows.filter(r=>!r.correct&&corrected(r)).length:0});
      }
    }
    if(card.done){
      const b=button(box,'goal-link','View card',()=>
        today===day()?openDay(today,'card'):home());
      b.dataset.goal='card';
      b.setAttribute('aria-label','One flashcard, complete. View card');
    }
    if(count===2){
      const dailyText=left?'Retry '+left+' missed question'+(left===1?'':'s'):'Complete';
      dailyReview=left||paused?()=>({retryToday:!paused,label:paused?pausedLabel:'Retry today’s mistakes',
        note:(size<3?'Daily practice':'Daily three')+' · '+dailyText,
        go:()=>today===day()?dailyGo():home()})
        :optionalReview(box,today,box.querySelector('.goal-link'));
    }
  }
  function guideStep(){
    // The introductory example is a Chapter 1 card. A later class week
    // starts with its own lesson, including on a brand-new device.
    const planned=plannedDay(day());
    if(planned&&(planned.chapter>1||planned.week>1))return null;
    if(profiles.cloud&&!state.guide){
      try{if(sessionStorage.getItem(guideKey())==='skip')return null;}catch{}
    }
    return window.FirstSteps.phase(state,location.hash);
  }
  function showGuide(step,focus){
    const title=window.FirstSteps.render(app,{
      add,button,art,terms,step,card:concept(2),known:state.cards[2],paused:state.sessions.daily,
      rate(id,known,confidence){
        if(!rateCard(id,known,confidence))return profiles.alert('Check the date on this device before rating.');
        state.guide='daily';
        save();home(true);
      },
      start:()=>start('daily'),
      skip(){
        state.guide='skip';
        // Do not consume a new account's import opportunity for a UI preference.
        if(!profiles.cloud||Object.keys(state.cards).length)save();
        else try{sessionStorage.setItem(guideKey(),'skip');}catch{}
        home();
      },
    });
    if(focus){title.tabIndex=-1;title.focus({preventScroll:true});}
  }
  const guideKey=()=>key+':guide:'+profiles.id;
  const trackName=id=>networks.roundLabel([id]).replace(/^Chapter /,'Ch. ');
  const profileKey=()=>key+':'+(profiles.cloud?'account':'guest')+':'+profiles.id;
  function pythonWorkspace(){
    const owner=profiles,base=profileKey(),snapshot=state;
    return window.OOPPractice?.library?.(base,{state,saveProgress:save,
      live:()=>state===snapshot&&owner===profiles&&base===profileKey()&&
        (!owner.cloud||owner.id===window.ClassCloud?.code)});
  }
  window.ConceptBook?.init({app,profile:profileKey});
  function openPython(id){
    const dest='#paper-4'+(id?'/'+id:'');
    state.chapter=3;
    if(location.hash!==dest){
      try{history.pushState(null,'',dest);}catch{}
    }
    clear();reset.hidden=true;session=null;homeworkOpen=false;
    document.title='Paper 4 · CS Learning';
    window.OOPPractice.render(app,id,{add,button,storageKey:profileKey(),pythonProgress:pythonWorkspace(),open:openPython,back:()=>{
      try{history.replaceState(null,'','#g12');}catch{}
      mode='skills';home();
    }});
  }
  function chooseChapter(number){
    if(number>=2&&networks.labelFor(number))state.chapter=number;else delete state.chapter;
    if(state.guide==='daily')delete state.guide;
    // The first cloud write ends the offer to import work from another
    // browser. Keep a new account's choice in browser history until activity.
    const browsing=profiles.cloud&&profiles.peek?.()==null;
    if(persistent&&!browsing)save();
    mode=mode==='cards'?'cards':'skills';
    const chapter=networks.hashFor(number);
    const hash=mode==='cards'?'#flashcards':browsing?chapter:'#today';
    const entry=browsing&&mode==='cards'?{browseChapter:number}:null;
    try{history.replaceState(entry,'',hash);}catch{}
    home();
    app.querySelector('.chapter-select')?.focus({preventScroll:true});
  }
  function checkInWeek(today,available){
    window.GoalWeek.render(app,{today,days:state.days,cardDays:cardDays(),openDay,scenes:sceneAccess,openWeek});
    if(profiles.cloud)window.WeeklyGoal?.mount(app.querySelector('.goal-week'),{
      today,state:plannedDay(today)?.scope||state,topics,add,button,openDay,home,lineIcon,available,
      begin(catchUp,progress){
        // Never replace a paused Daily three or store a catch-up under a
        // previous date. The receipt for that date is separate from practice.
        slot='catchUp';
        session=progress?{catchUp,day:today,title:catchUp.title,cards:false,ids:catchUp.ids,
          variants:catchUp.variants,optional:true,...progress}:
          {catchUp,day:today,title:catchUp.title,cards:true,ids:[catchUp.card],pos:0,results:[],optional:true};
        show();
      }
    });
  }
  function home(focus=false){
    clear();session=null;homeworkOpen=false;fromGoalReview=false;
    earnedNow=null;
    const today=day(),done=state.days.includes(today);
    renderedDay=today;
    linkNotes();
    const rows=reviewRows();
    const planToday=prepareToday(today,done);
    const lessonFocus=profiles.cloud&&!done?window.G11Daily?.describe?.(state,today,planToday,skillFor):'';
    if(state.guide==='daily'&&!state.sessions.daily&&!window.FirstSteps.phase(state,'#today'))delete state.guide;
    const step=guideStep();
    reset.hidden=!!step||!!profiles.cloud||!state.days.length&&!Object.keys(state.tries).length&&!Object.keys(state.sessions).length&&
      !Object.keys(state.cards).length&&!rows.length&&!state.followUps&&!state.hwRetry&&!state.warmupMisses&&
      !state.reasoning&&!state.reasoningPending&&!state.labs&&!state.g12Recall&&!state.networkChecks&&!state.studio?.plays?.length&&!state.topicRounds&&
      !state.chapterChecks&&!Object.keys(state.pythonProgress||{}).length;
    const heading=add(app,'div','intro'+(step?' first-intro':''));
    networks.heading(heading,state,{add,button,count,choose:chooseChapter,lineIcon});
    window.StudyReminders?.mount(heading,{profile:profileKey,day,complete:()=>{
      const d=day();
      return state.days.includes(d)&&Number.isInteger(state.goalCards?.[d]);
    }});
    if(step)heading.querySelector('h1').textContent='Your first lesson';
    document.title=(({cards:'Flashcards',mistakes:'Mistakes',saved:'Saved'})[mode]||networks.labelFor(state.chapter))+' · CS Learning';
    if(step){
      showGuide(step,focus===true);
      const head=add(app,'div','head');
      const choices=add(head,'div','tabs');
      for(const [id,name] of [['skills','Practice'],['cards','Flashcards'],['mistakes','Mistakes']]){
        const b=button(choices,'',name,()=>{
          state.guide='skip';
          if(!profiles.cloud||Object.keys(state.cards).length)save();
          else try{sessionStorage.setItem(guideKey(),'skip');}catch{}
          openTab(id);home();
          app.querySelector('.tabs [aria-pressed=true]')?.focus({preventScroll:true});
        });
        b.setAttribute('aria-pressed','false');
        b.dataset.tab=id;
      }
      if(window.ConceptBook?.hasEntries())window.ConceptBook.button(app);
      if(profiles.cloud&&window.WeeklyGoal)checkInWeek(today,true);
      homeworkEntry(undefined,lessonFocus);
      bankLink(app,'today');
      return;
    }
    // Main card = one current task; "Up next" queue below it lists the
    // rest without repeating it (docs/TODAY-TASK.md). No goals banner.
    let todayPrimary=null,refreshPlan=null;
    if(window.TodayTask){
      // Homework joins the planner like the school surface (Daily >
      // homework > system recommendation). Its status loads async, so
      // homeworkEntry/WeeklyStudent report candidates by source and
      // the main card re-plans in place; the homework card below stays.
      const homeworkBySource=new Map();
      // The planner keeps input order for equal priorities. Current work
      // and checks come first regardless of which request completed first.
      const openHomework=()=>['weekly','week1'].flatMap(key=>{
        const first=homeworkBySource.get(key);
        return first?[first,...(first.upNext||[])]:[];
      });
      let mainCard=null,homeworkSig='[]',mainRendered=false;
      const buildTodayList=()=>{
      const list=openHomework();
      // Pass every due verification: TodayTask.plan applies the cap and
      // counts the rest as deferred, so truncating here would understate
      // the "more checks moved to later days" note on a large backlog.
      // Due checks ride inside today's Daily session; queue them
      // separately only once Daily is done, so the queue never
      // repeats the main card's action.
      if(done)for(const row of personalDue(today)){
        const title=reviewName(row.id);
        if(title)list.push({kind:'verification',id:row.id,title,lagDays:Number.isInteger(row.day)?today-row.day:undefined,
          cta:row.slot?'Resume check':undefined,
          reason:row.slot?'Pick up where you left off.':currentSkill(row.id)?undefined:'Optional review from another chapter. Try a fresh question without hints.',
          open:()=>startDueCheck(row.id,today)});
      }
      // Daily lifecycle via the shared helper so the main card matches
      // the goals card: a paused Daily is Continue (prepareToday
      // returns no plan while a session is paused), and a finished
      // Daily with misses to retry or the flashcard goal open is not
      // yet "today complete". missedLeft mirrors goals().
      const paused=state.sessions.daily;
      const rows=done&&recapRows(today);
      const scope=plannedDay(today)?.scope||state;
      const outstanding=rows&&!paused&&!rows.some(row=>!inCourse(scope,row.id))?
        rows.filter(row=>!row.correct&&!corrected(row)):[];
      const missedLeft=outstanding.length;
      const goalCard=todayCard(today);
      const daily=window.TodayTask.dailyState({done,
        sessionSize:paused?.ids.length||0,sessionAnswered:paused?.results.length||0,
        planSize:planToday?.ids?.length||0,completedSize:rows?.length,missedLeft,
        retrySkill:missedLeft===1?outstanding[0].skill?.name:undefined,
        cardDone:goalCard.done});
      if(daily.candidate?.id==='daily'&&lessonFocus)daily.candidate.reason=lessonFocus;
      if(daily.candidate&&daily.candidate.id!=='goal-card')list.push({...daily.candidate,open:()=>
        daily.candidate.id==='retry'?openDay(today,'fix'):start('daily')});
      // Keep optional card reviews behind both required goals.
      if(!goalCard.done){
        const resume=goalCard.reason==='Continue';
        const topic=cardTopic(goalCard.id).name;
        list.push({kind:'cards',id:'goal-card',title:'One flashcard',
          cta:resume?'Continue card':'Review one card',
          reason:resume?'Pick up where you left off · '+topic:done?'Finish today’s goals · '+topic:
            (goalCard.reason==='From a missed question'?'Review':goalCard.reason)+' · '+topic,
          open:startGoalCard});
      }else if(done){
        const deck=cardPlan(today,true),remaining=deck.paused?
          deck.paused.ids.length-deck.paused.pos:Math.min(deck.ready.length,4);
        const course=remaining&&reviewCourse();
        if(remaining)list.push({kind:'cards',id:'cards',
          title:remaining+' flashcard'+(remaining===1?'':'s')+' to review',
          reason:deck.paused?'Continue your review.':'Optional review · Your daily card is complete.',
          cta:deck.paused?'Continue review':'Review cards',
          open:()=>{
            if(today!==day()||course!==reviewCourse())return home();
            fromGoalReview=true;reviewCards();
          }});
      }
      const lastDay=state.days.length?Math.max(...state.days):null;
      // Mastery-map phase 2: the system recommendation (lowest Today
      // priority, below Daily/homework/verification/cards) follows
      // the map path — the next topic whose prerequisites are all
      // Mastered. It replaces the generic explore card when nothing
      // else is scheduled and otherwise queues in Up next. A fully
      // settled day stays "Today is complete" with no recommendation
      // pushed back in; no map data falls back to Choose a topic.
      // The map spans both year groups. Follow the lesson or selected
      // course so an optional task cannot switch a G12 learner back to AS.
      const from=window.MasteryMap&&networks.notesChapter(state.chapter===3?3:scope.chapter);
      // With a saved continuation under the map, a second optional topic
      // competes with the exact question the learner can already resume.
      const resuming=window.StudyResume?.find(state,topics,today);
      const pathCandidate=!resuming&&window.MasteryMap?.pathCandidate(
        window.MasteryMap.buildGuest(state,topics,i=>networks.notesChapter(null,i),recall),
        openPathTopic,{guestFrom:from});
      if(pathCandidate&&Number.isInteger(pathCandidate.pathNode.topicIndex)&&
        (list.length||!daily.allDone))list.push(pathCandidate);
      else if(!resuming&&!done&&!daily.candidate)list.push({kind:'explore',id:'choose-topic',
        title:'Choose a topic',cta:'Choose a topic',
        reason:'No Daily three is scheduled today — pick a topic to practise.',
        open:()=>choosePractice()});
      return {list,daily,paused,lastDay};
      };
      const renderMain=()=>{
        const {list,daily,paused,lastDay}=buildTodayList();
        const goalCount=Number(done)+Number(todayCard(today).done);
        const goalAvailable=(done||paused||planToday?.ids?.length)?2:1;
        todayPrimary=window.TodayTask.plan({candidates:list,context:{
          progress:'Today’s goals '+Math.min(goalCount,goalAvailable)+' / '+goalAvailable,
          allDone:daily.allDone&&!list.length,
          nextVerify:daily.allDone&&!list.length?nextReviewCheck(today):null,
          isNew:!state.days.length&&!Object.keys(state.tries).length&&!paused,
          returning:lastDay!==null&&lastDay<today-1&&!done}});
        const host=document.createElement('div');
        const card=window.TodayTask.render(host,todayPrimary,item=>item.open?.(),
          {skipViewMetric:mainRendered});
        mainRendered=true;
        if(card)card.dataset.scene=sceneProgress().choice;
        if(mainCard?.isConnected){
          const focused=mainCard.contains(document.activeElement)?
            document.activeElement:null;
          mainCard.replaceWith(card);
          if(focused){
            const same=[...card.querySelectorAll('button')].find(x=>
              x.dataset.kind===focused.dataset.kind&&
              x.dataset.task===focused.dataset.task);
            (same||card.querySelector('.tt-cta'))?.focus({preventScroll:true});
          }
        }else app.append(card);
        mainCard=card;
      };
      renderMain();
      refreshPlan=(source,candidate)=>{
        if(candidate)homeworkBySource.set(source,candidate);
        else homeworkBySource.delete(source);
        const sig=JSON.stringify(openHomework()
          .map(c=>[c.kind,c.id,c.title,c.cta,c.reason]));
        if(!mainCard?.isConnected)return;
        if(sig!==homeworkSig){
          homeworkSig=sig;
          renderMain();
        }
        // Let the weekly footer keep All weeks without repeating a task
        // already reachable from the main card or its Up next queue.
        return !!candidate;
      };
    }
    completedLinks(today,done,planToday,todayPrimary?.primary);
    if(window.MasteryMap&&!step){
      const resume=continuation(today);
      const host=resume?add(app,'section','cc-next-up'):app;
      window.MasteryMap.thumbnail(host,studyMap(resume),{add,button,onOpen:()=>{location.hash='#map';}});
      if(resume){
        const go=button(host,'cc-continue','',resume.go);
        add(go,'strong','',resume.label);
        add(go,'small','',resume.note+' · Optional');
        add(go,'span','','›').setAttribute('aria-hidden','true');
      }
    }
    const signedWeek=profiles.cloud&&window.WeeklyGoal;
    if(signedWeek)checkInWeek(today,done||state.sessions.daily?.ids.length||planToday?.ids.length);
    if(state.chapter!==3||profiles.cloud||window.G12Homework)homeworkEntry(refreshPlan,lessonFocus);
    if(state.chapter===3)window.OOPPractice?.tile(app,{add,button,storageKey:profileKey(),pythonProgress:pythonWorkspace(),open:openPython});
    if(!signedWeek)checkInWeek(today,true);
    const plan=cardPlan(today);
    const head=add(app,'div','head');
    const choices=add(head,'div','tabs');
    const tabs=[['skills','Practice'],['cards','Flashcards'],['mistakes','Mistakes']];
    const saved=savedItems();
    if(saved.length||mode==='saved'||window.ConceptBook?.hasEntries()){
      choices.classList.add('has-saved');
      tabs.push(['saved','Saved']);
    }
    for(const [id,name] of tabs){
      const b=button(choices,'',name,()=>{
        const y=window.scrollY;openTab(id);home();
        app.querySelector('.tabs [aria-pressed=true]').focus({preventScroll:true});
        window.scrollTo(0,y);
        // On short screens keep the selected tab and its first result together.
        const list=app.querySelector('.head');
        const room=window.innerHeight-list.getBoundingClientRect().bottom;
        if(room<180)list.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
      });
      b.setAttribute('aria-pressed',mode===id);
      if(mode===id)b.setAttribute('aria-current','page');
      b.dataset.tab=id;
      if(id==='cards'&&(plan.ready.length||plan.paused)){
        b.classList.add('has-cards');
        b.setAttribute('aria-label','Flashcards · Review available');
      }
    }
    if(mode==='saved'){
      const tally=n=>n+(n===1?' bookmark':' bookmarks');
      const total=add(head,'span','total',tally(saved.length));
      window.ConceptBook?.button(app);
      window.SavedShelf.render(app,{items:saved.map(describeSaved),marks:marks(),open:openSaved,
        update:()=>{total.textContent=tally(savedItems().length);},
        filter:savedFilter,select:value=>{savedFilter=value;}});
      return;
    }
    if(mode==='mistakes'){
      const work=homeworkIssues(),cards=missedCards();
      const book=recall.book(state,today);
      const warmups=window.WarmupView.misses(state);
      const decisions=cases.misses(state);
      const experiments=labs.misses(state);
      const authored=studio.misses(state);
      const reviewed=window.ReviewSets.misses(state);
      const n=book.filter(r=>r.status!=='kept'&&r.status!=='recalled'&&!r.corrected).length+work.filter(needsWork).length+
        cards.filter(id=>!state.cards[id]).length+warmups.filter(r=>!r.corrected).length+
        decisions.filter(r=>!r.corrected).length+experiments.filter(r=>!r.correct).length+
        authored.filter(r=>!r.correct).length+reviewed.filter(r=>!r.correct).length+pastMisses();
      const total=add(head,'span','total book-total',n+' to revisit');
      // P0-8: only today's capped verifications are presented as due; the
      // rest are paced to later days and named, never silently hidden.
      const pacing=window.DueQueue?.plan(book.filter(r=>r.status==='due')
        .map(r=>({kind:'mistake',due:r.due,skill:r.id,id:r.id})),today);
      if(pacing?.deferredCount){
        const note=add(head,'span','total pacing-note','Start with '+pacing.today.length+'. '+pacing.deferredCount+' more available below.');
        note.setAttribute('role','status');
      }
      showMistakes(book,work,cards,warmups,decisions,experiments,authored,reviewed,total,n,pacing);return;
    }
    const n=topics.reduce((a,_,i)=>a+(currentTopic(i)?count(mode==='skills'?'passed':'cards',i):0),0);
    const total=topics.reduce((a,t,i)=>a+(currentTopic(i)?t[mode].length:0),0);
    const counter=add(head,'span','total',n+' / '+total+' '+(mode==='skills'?'passed':'recalled'));
    if(mode==='cards')return decks(plan);
    bankLink(app,'practice');
    if(state.chapter===3&&profiles.cloud&&window.ClassCloud?.g12)
      window.P3Round?.mount(app,{state,save,today:day});
    if(!state.chapter){
      const activities=cases.options(app,state,today,openCase);
      labs.tile(activities,state,openLab,{add,button});
      studio.tile(activities,state,openStudio,{add,button});
    }
    const grid=document.createElement('section');
    grid.className='grid';
    if(state.chapter===2)reviewList=window.NetworkExplain.picker(app,{state,save,today:day,add,button,total:counter,quick:grid,
      changed:()=>dailyReview?.()});
    app.append(grid);
    const checks=reviewRows(),retired=[];
    topicList(grid,(topic,i)=>{
      const key=window.StudyResume.topicKey(state,topics,i,today);
      const b=button(grid,'unit','',()=>start(key,i));
      b.dataset.topic=i;
      const score=count('passed',i);
      const size=topic.skills.length;
      const plan=window.TopicPlan.practice(state,topics,i,today,checks);
      retired.push(...plan.secure);
      if(score===size&&!plan.pending.size)lineIcon(add(b,'span','number done'),'check');
      else if(i>=21)sketch(b,i);
      else add(b,'span','number',String(i<6?i+1:i>=15?i-2:i-5).padStart(2,'0'));
      const detail=add(b,'span','detail');
      add(detail,'strong','',i>=15?topic.name.split(' · ').at(-1):topic.name);
      const row=add(detail,'span','sub');
      const line=add(row,'span','line');
      for(let j=0;j<size;j++){
        const id=4*i+j;
        add(line,'i',plan.pending.has(id)?'pending':state.passed[id]?'ok':'');
      }
      const secure=plan.secure.length;
      const next=plan.next===today+1?'Review tomorrow':plan.next>today?'Review '+when(plan.next):'Needs review';
      const ready=plan.due.length||plan.quick;
      const action=state.sessions[key]?'Resume':plan.resume==='daily'?'Resume Daily':
        plan.resume?'Resume review':ready?'Review now':plan.repeat?'Practise again':plan.pending.size?next:
        secure===size?'Practise again':secure?secure+' mastered':score+' / '+size;
      add(row,'span',ready&&!state.sessions[key]?'review-ready':'',action);
      add(b,'span','arrow','›').setAttribute('aria-hidden','true');
    });
    if(retired.length){
      const section=add(app,'details','mastered-skills');
      add(section,'summary','','Mastered skills · '+retired.length);
      add(section,'p','','These skills have left mixed practice. Choose one to try it again.');
      for(const id of retired){
        button(section,'small-btn',skillFor(id).name,()=>{
          // Keep any paused rounds intact. Only a checked response affects this skill.
          slot='chosen';
          session={day:day(),ids:[id],results:[],title:'Practise again',pos:0,cards:false};
          show();
        });
      }
    }
    const pausedExtra=state.sessions.extra;
    const extraSize=done&&(pausedExtra?.ids.length||skillPlan(today,true).ids.length);
    if(extraSize){
      const source=pausedExtra&&!pausedExtra.ids.every(currentSkill)?networks.roundLabel(pausedExtra.ids):'';
      const extra=button(app,'more-practice',pausedExtra?'Resume extra practice'+(source?' · '+source:''):
        extraSize===3?'Try three mixed questions':'Try '+extraSize+' more question'+(extraSize===1?'':'s'),()=>start('extra'));
      if(state.chapter===2)extra.classList.add('network-mixed');
    }
    if(location.hash==='#practice')review.entry(app,{add,button,open:openReview});
    if(!state.chapter&&profiles.cloud&&location.hash==='#practice')studio.suggest(app,state,openStudio);
  }
  const info=id=>topics[Math.floor(id/4)];
  const skillFor=id=>Number.isInteger(id)?info(id)?.skills[id%4]:followSkills.get(id);
  const reviewRows=()=>window.GuestRecall.queue(state,day());
  function reviewFor(id,index){
    if(Number.isInteger(id)&&Number.isInteger(index)&&recall.forItem)return recall.forItem(state,id,index,day());
    return (followSkills.has(id)?followRows():reviewRows()).find(r=>r.id===id);
  }
  const operationTitle=(id,index)=>window.PaperFocus.variantLabel(id,index)||skillFor(id).name;
  function backToSaved(){
    openTab('saved');home();revealBook();
    app.querySelector('[data-tab=saved]')?.focus({preventScroll:true});
  }
  function describeSaved(ref){
    const {kind,id,index}=ref;
    if(kind==='studio')return studio.describe(ref);
    if(kind==='lab')return labs.describe(ref);
    if(kind==='beat'||kind==='exam')return cases.describe(ref);
    if(kind==='warmup')return {ref,kind,type:'Class warm-up',topic:window.WarmupView.title(id),
      prompt:window.Warmup.items[id][index].prompt,action:'Try again'};
    if(kind==='homework'){
      const i=assignment.items.findIndex(q=>q.id===id),item=assignment.items[i];
      const readOnly=latestVersion()&&!assignmentState()?.draft;
      return {ref,kind,type:'Homework Q'+(i+1),topic:item.topic,prompt:item.prompt,
        action:readOnly?'View feedback':'Open in homework'};
    }
    if(kind==='card')return {ref,kind,type:'Flashcard',topic:cardTopic(id).name,prompt:concept(id).front,action:'Recall'};
    const skill=skillFor(id),pending=pendingPrompt(ref,true);
    return {ref,kind,type:kind==='follow'?'Follow-up':'Practice',topic:skill.name,
      prompt:skill.items[index].prompt,action:pending?.label||'Try again'};
  }
  // Match only a concrete question. A skill can have many unrelated examples.
  // A later pinned item is protected even while the preceding feedback is open.
  function heldPrompt(sessions,ref,today,lookup,includeOptional=false,reviews,checks){
    const item=lookup(ref.id)?.items[ref.index];
    if(!item||!Number.isInteger(ref.index))return;
    const normal=text=>typeof text!=='string'?'':/[\r\n]/.test(text)?
      text.normalize('NFC').replace(/\r\n?/g,'\n'):text.normalize('NFC').trim().replace(/\s+/gu,' ');
    const prompt=normal(item.prompt);
    const matches=(id,index)=>{
      if(!Number.isInteger(index))return false;
      if(id===ref.id&&index===ref.index)return true;
      const other=lookup(id)?.items[index];
      return !!prompt&&other&&prompt===normal(other.prompt)&&item.format===other.format&&
        item.unit===other.unit&&JSON.stringify(item.options)===JSON.stringify(other.options);
    };
    let best;
    for(const [key,run] of Object.entries(sessions)){
      if(!run||run.cards||!Array.isArray(run.ids)||!Array.isArray(run.results)||
          !Number.isInteger(run.pos)||run.pos<0||run.results.length<run.pos)continue;
      if(['daily','single','scheduled'].includes(key)&&run.day!==today)continue;
      const optional=key==='apply'||run.title==='Retry'||run.title==='Review';
      if(optional&&!includeOptional)continue;
      for(let pos=run.results.length;pos<run.ids.length;pos++){
        const id=run.ids[pos],current=pos===run.pos;
        const index=(current?run.item:undefined)??run.variants?.[id]??(run.quick?.id===id?run.quick.index:undefined);
        if(!matches(id,index))continue;
        const rank=Number(optional)*4+Number(!current)*2+Number(key!=='daily');
        if(!best||rank<best.rank)best={key,pos,rank,run};
      }
    }
    // A second Mistakes row reuses the single slot. The first unfinished
    // check still owns its prompt and the draft in this tab.
    if(reviews&&(!best||best.rank>=4)){
      for(const [key,row] of Object.entries(reviews)){
        const pin=row?.paused,id=Number(key);
        if(pin?.day!==today||!Number.isInteger(id)||!Number.isInteger(row.due)||row.due>today)continue;
        if(matches(id,pin.index))return {key:'paused',id,pos:0,run:pin};
      }
    }
    if(checks&&(!best||best.rank>=4)){
      for(const {chapter,seq,run,source,name} of checks){
        for(let pos=run.results.length;pos<run.items.length;pos++){
          const {skill,variant}=run.items[pos];
          if(matches(skill,variant))return {key:'check',id:chapter,pos,run:source,seq,name};
        }
      }
    }
    return best;
  }
  function openChecks(today){
    return state.chapterChecks&&window.StudyResume?.checks?.(state,topics,today);
  }
  // When two rounds overlap, the regular lesson takes precedence. Never
  // send the learner back and forth between a check and that lesson.
  function pendingOutsideCheck({skill,variant}){
    return pendingPrompt({id:skill,index:variant},false,true);
  }
  function pendingPrompt(ref,includeOptional=false,outsideCheck=false){
    const owner=state,today=day();
    const find=()=>heldPrompt(state.sessions,ref,today,skillFor,includeOptional,state.reviews,
      !outsideCheck&&openChecks(today));
    const match=find();
    if(!match)return;
    const {key,pos,run,id}=match;
    const name=key==='check'?match.name:key==='daily'?(run.ids.length===3?'Daily three':'Daily practice'):
      key==='scheduled'||key==='single'||key==='paused'?'review':'practice';
    const note=key==='paused'?'You paused this question in Mistakes.':
      'Question '+(pos+1)+' of '+(key==='check'?run.items:run.ids).length+' in your '+name+'.';
    return {label:'Continue '+name,note,
      go:()=>{
        document.querySelector('dialog.week-insight[open]')?.close();
        if(location.hash.startsWith('#challenge')){
          try{history.replaceState(history.state,'','#today');}catch{}
          mode='skills';
        }
        if(state!==owner||today!==day())return home();
        const live=find();
        if(live?.key!==key||live.run!==run||live.id!==id)return home();
        if(key==='check')return live.seq===match.seq&&live.pos===pos?resumeCheck(id):home();
        if(key==='paused'){
          if(reviewFor(id)?.status!=='due')return home();
          return rebuildSession('single',[id],'Mistake review',[id]);
        }
        return start(key);
      }};
  }
  function openSaved(ref){
    if(ref.kind==='studio')return openStudio('#studio/try/'+ref.id,'saved');
    if(ref.kind==='lab')return openLab(ref.id,'saved');
    if(ref.kind==='beat'||ref.kind==='exam')return openCase(ref.kind,ref.id,'saved');
    if(ref.kind==='warmup')return warmup(ref.id,ref.index,'saved');
    if(ref.kind==='homework')return openHomework(ref.id);
    const cards=ref.kind==='card';
    const pending=!cards&&pendingPrompt(ref,true);
    if(pending)return pending.go();
    // This one-item practice is disposable. It cannot replace a paused lesson,
    // alter a submitted answer or advance a scheduled question.
    slot='saved';
    session={day:day(),ids:[ref.id],results:[],title:'Saved',pos:0,cards,optional:true,item:ref.index};
    show();
  }
  const dueNow=()=>followRows().concat(reviewRows()).filter(r=>r.status==='due');
  // The Practice selector chooses one AS chapter, or the entire A Level
  // course. Due work from another AS chapter stays in the same year.
  function sameReviewYear(id){
    // A signed learner can browse the other course. In that view keep
    // its original chapter filter instead of importing a second backlog.
    if(profiles.cloud&&!!window.ClassCloud?.g12!==(state.chapter===3))return currentSkill(id);
    if(!Number.isInteger(id))return state.chapter!==3&&followSkills.has(id);
    const topic=Math.floor(id/4);
    return !!topics[topic]?.skills?.[id%4]&&networks.inChapter({chapter:3},topic)===(state.chapter===3);
  }
  function reviewName(id){
    const skill=skillFor(id);
    if(!skill?.name)return;
    const ref=state.reviews?.[id]?.sourceItem;
    const name=Number.isInteger(ref)&&window.PaperFocus?.variantLabel?.(id,ref)||skill.name;
    if(currentSkill(id))return name;
    const chapter=Number.isInteger(id)?networks.notesChapter(null,Math.floor(id/4)):1;
    return 'Ch '+chapter+' · '+name;
  }
  function personalDue(today,ready=dueNow(),scope){
    // Three immediate wins retire ordinary rotation, but cannot prove
    // delayed recall. Keep each check until the scheduler closes it.
    // Daily always passes an explicit lesson scope. Only widen optional
    // review once both goals are done. Do not replace this week's lesson.
    const expand=!scope&&state.days.includes(today)&&Number.isInteger(state.goalCards?.[today]);
    const rows=ready.filter(r=>expand?sameReviewYear(r.id):inCourse(scope||state,r.id));
    const ordered=window.PersonalReview?.order(scope||state,today,rows)??rows;
    // Today and History share the current unanswered prompt. Keep it in
    // its original slot so its variant, hint use and tab draft survive.
    if(scope)return ordered;
    return ordered.map(row=>{
      if(row.status!=='due')return row;
      const slot=[openPracticeSlot(row.id,today),'single','scheduled'].find(key=>{
        if(!key)return false;
        const run=state.sessions[key];
        return pendingReview(run,row.id,today)&&(key!=='scheduled'||run.ids.every(sameReviewYear))&&
          (!followSkills.has(row.id)||run.item===undefined||run.item===row.index);
      });
      return slot?{...row,slot}:row;
    }).sort((a,b)=>Number(!!b.slot)-Number(!!a.slot));
  }
  function pendingReview(run,id,today){
    return run?.day===today&&!run.cards&&!run.optional&&run.scheduled?.includes(id)&&
      run.ids[run.pos]===id&&run.results.length===run.pos;
  }
  // Opening another row reuses the single-question slot. Pin only the
  // public variant on this due record. The answer stays in PromptDraft.
  function pauseReviewRow(){
    const run=state.sessions.single,id=run?.ids[0];
    if(!Number.isInteger(id)||!pendingReview(run,id,day())||run.ids.length!==1||
       !Number.isInteger(run.item)||run.title!=='Mistake review')return;
    const row=state.reviews?.[id];
    if(!Number.isInteger(row?.due)||row.due>run.day)return;
    row.paused={day:run.day,index:run.item};
    if(typeof run.hintUsed==='boolean')row.paused.hintUsed=run.hintUsed;
  }
  function resumeReviewRow(run,id,current,skill){
    const row=state.reviews?.[id],pin=row?.paused;
    if(!pin||pin.day!==day()||!pendingReview(run,id,pin.day)||current?.status!=='due'||
       run.item!==undefined||run.variants?.[id]!==undefined||!Number.isInteger(pin.index)||
       !skill.items[pin.index]||recall.sameOperation?.(id,row.sourceItem,pin.index)===false)return false;
    run.item=pin.index;
    run.hintUsed=pin.hintUsed;
    (run.variants??={})[id]=pin.index;
    delete row.paused;
    return true;
  }
  // Keep a question already on screen in its original session. A second
  // attempt would have a different draft key and could count a hint twice.
  function openPracticeSlot(id,today){
    if(!Number.isInteger(id))return;
    const key='skills-'+Math.floor(id/4),run=state.sessions?.[key];
    if(run?.day!==today||run.cards||run.optional||run.ids?.[run.pos]!==id||
       run.results?.length!==run.pos||!Number.isInteger(run.item))return;
    return key;
  }
  // A review opened from a row can also be in the next batch. Only take
  // it when the batch actually reaches it, before choosing a new variant.
  function takeSingleReview(run,id,current,skill){
    const single=state.sessions.single;
    if(!pendingReview(run,id,day())||!pendingReview(single,id,run.day)||current?.status!=='due'||
       run.item!==undefined||run.variants?.[id]!==undefined||!Number.isInteger(single.item)||
       !skill.items[single.item]||single.ids.length!==1)return false;
    if(followSkills.has(id)?single.item!==current.index:
        recall.sameOperation?.(id,state.reviews?.[id]?.sourceItem,single.item)===false)return false;
    run.item=single.item;
    run.hintUsed=single.hintUsed;
    (run.variants??={})[id]=single.item;
    delete state.sessions.single;
    return true;
  }
  function startDueCheck(id,today){
    const row=day()===today&&personalDue(today).find(r=>r.id===id);
    if(!row)return home();
    if(row.slot){
      if(row.slot==='single')fromGoalReview=true;
      return start(row.slot);
    }
    // Don't overwrite a different unfinished retry or skip ahead in a set.
    const {single,scheduled}=state.sessions;
    if(single?.day===today&&!single.results.length||scheduled?.day===today&&scheduled.ids.includes(id))return returnToBook(id);
    fromGoalReview=true;
    rebuildSession('single',[id],followSkills.has(id)?'Homework review':'Mistake review',[id]);
  }
  // A transfer replaces one review slot. Its coarser practice skill must
  // not appear again in the same round, even with a full review queue.
  function dueSet(rows,limit){
    const work=rows.find(r=>followSkills.has(r.id));
    const regular=rows.filter(r=>Number.isInteger(r.id)&&r.id!==work?.skill).map(r=>r.id);
    return {work,regular,due:work?[work.id,...regular.slice(0,limit-1)]:regular.slice(0,limit)};
  }
  // A check can be completed from Daily or a single row while a batch is
  // paused. Keep checked feedback and remove only superseded prompts.
  function trimReviewBatch(ready,today){
    const run=state.sessions.scheduled;
    if(!run||run.day!==today||run.results.length===run.ids.length)return false;
    const {ids,results,pos}=run;
    const due=new Map(ready.map(row=>[row.id,row]));
    const pending=id=>{
      const row=due.get(id);
      if(!row)return false;
      if(!followSkills.has(id))return true;
      const index=id===ids[pos]?run.item??run.variants?.[id]:run.variants?.[id];
      return index===undefined||index===row.index;
    };
    // The visible prompt's draft is keyed by the original list. Wait to
    // shorten its tail until the learner has checked that answer.
    if(results.length===pos&&run.item!==undefined&&pending(ids[pos]))return false;
    const rest=ids.slice(results.length).filter(pending);
    if(results.length+rest.length===ids.length)return false;
    if(!results.length&&!rest.length){delete state.sessions.scheduled;return true;}
    if(results.length===pos&&rest[0]!==ids[pos]){
      delete run.item;delete run.hintUsed;delete run.reviewed;
    }
    // show() retains this array while rendering the feedback and Next button.
    ids.splice(results.length,ids.length-results.length,...rest);
    if(run.scheduled)run.scheduled=run.scheduled.filter(id=>ids.includes(id));
    if(run.variants)for(const id of Object.keys(run.variants)){
      if(!ids.some(value=>String(value)===id))delete run.variants[id];
    }
    return true;
  }
  function when(d){
    if(d===null)return '3 reviews passed';
    if(d<=day())return 'Due today';
    if(d===day()+1)return 'Tomorrow';
    return new Date(d*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  }
  function skillPlan(today,extra,ready=dueNow()){
    // Rank due reviews by age, mistakes and hints. Retain a rotation slot
    // for breadth and never schedule a waiting review early.
    const planned=extra?null:plannedDay(today),scope=planned?.scope||state;
    ready=extra?ready.filter(r=>currentSkill(r.id)&&!mastered(r.id)):personalDue(today,ready,scope);
    ready=ready.filter(r=>!openPracticeSlot(r.id,today));
    const rows=reviewRows();
    const {work,regular,due}=dueSet(extra?ready.filter(r=>Number.isInteger(r.id)):ready,extra?0:2);
    const offset=extra?1+(state.tries.bonus||0):0;
    const rotation=scope.chapter?networks.cycle(scope,today+offset,extra):
      Array.from({length:24},(_,n)=>((today+offset)*3+n)*7%24);
    const cycle=rotation.filter(id=>!openPracticeSlot(id,today));
    const active=new Set(rows.filter(r=>r.status!=='kept').map(r=>r.id));
    // Never pad a shorter round with mastered or not-yet-due skills.
    const pool=cycle.filter(id=>!active.has(id));
    const mix=scope.chapter===3?networks.mixG12:recall.mix;
    const ids=planned?window.G11Daily.mix(planned,today,pool,due,work?.skill):mix(state,pool,today,due,work?.skill);
    if(!extra)for(const id of regular){
      if(ids.length===3)break;
      if(!ids.includes(id)){ids.push(id);due.push(id);}
    }
    // Week 1 pins the example before the player can protect a chapter
    // check. If it would use the last fresh prompt early, keep the plan.
    function canPin(id,assigned,paper){
      if(!recall.pendingCheck(state,id))return true;
      const count=topics[Math.floor(id/4)].skills[id%4].items.length;
      const variant=assigned??window.PaperFocus.example(state,id,today,count,paper);
      return Number.isInteger(variant)&&
        window.ChapterReview.practiceIndex(state,id,today,topics,variant,{daily:true})===variant;
    }
    let pick=null,number,paper,index;
    if(!extra&&profiles.cloud&&!scope.chapter&&homePaper?.summary?.gaps?.length&&!guideStep()){
      const blocked=new Set(followRows().filter(row=>row.status!=='kept').map(row=>row.skill));
      const planner=window.PaperFocus;
      const chosen=planner.target(homePaper.summary,scope,today,ids,due,blocked);
      if(chosen&&canPin(chosen.id,chosen.index,chosen.paper)){
        pick=chosen.id;
        index=chosen.index;
        paper=chosen.paper;
        const q=paperIndex(paper);
        if(q>=0)number=q+1;
      }
      if(pick!==null&&!ids.includes(pick))ids[planner.slot(state,ids,due,blocked)]=pick;
    }
    if(!extra&&profiles.cloud&&state.chapter===3&&window.ClassCloud?.g12&&homePaper?.summary){
      const follow=window.G12Focus.pick(homePaper.summary,state,today,ids,due);
      if(follow&&canPin(follow.id,follow.index)){ids[follow.slot]=pick=follow.id;number=follow.number;index=follow.index;}
    }
    // Both the preview and the live round reserve teacher feedback and
    // scheduled checks before selecting a weak skill from this chapter.
    // A waiting operation blocks ordinary rotation. A different operation
    // in the same skill can still have a chapter check due this week.
    const quick=extra?undefined:window.PersonalReview?.personalise({state:scope,today,ids,due,pool:cycle,pick,skip:work?.skill,topics,planned});
    const focus=extra||pick!==null||work?null:window.PersonalReview?.focus(scope,today,ids);
    const lesson=planned&&ids.some(id=>planned.ids.includes(id))?planned.label:'';
    return {ids,due,pick,number,focus,lesson,quick,paper,index};
  }
  function pinDailyItem(){
    if(slot!=='daily'||session.pos>=session.ids.length)return;
    const id=session.ids[session.pos],index=session.variants?.[id];
    if(Number.isInteger(id)&&Number.isInteger(index)&&skillFor(id)?.items[index]){
      session.item=index;
      session.hintUsed=false;
    }
  }
  function rebuildSession(key,ids,title,scheduled=[],cards=false,optional=false,variants,plan){
    if(!ids.length)return choosePractice();
    if(key==='single'&&scheduled.length){
      const practice=openPracticeSlot(ids[0],day());
      for(const name of ['scheduled','single','daily',practice]){
        if(!name)continue;
        if(pendingReview(state.sessions[name],ids[0],day()))return start(name);
      }
    }
    if(key==='single')pauseReviewRow();
    slot=key;
    session=state.sessions[slot]={day:day(),ids,cards,pos:0,results:[],title,scheduled,optional};
    if(key==='daily'&&ids.length<3){
      session.target=ids.length;
      session.title='Daily practice';
    }
    // Keep the reason in this view only. Session sync keeps ordinary IDs.
    if(plan?.focus)personalPicks.set(session,plan.focus);
    if(key==='daily'&&plan?.quick)session.quick={id:plan.quick.id,index:plan.quick.index};
    if(plan?.weeklySkill!=null)session.weeklySkill=plan.weeklySkill;
    if(plan&&plan.pick!==null)teacherPicks.set(session,{id:plan.pick,paper:plan.paper,number:plan.number,returnedDay:homePaper?.summary?.returnedDay});
    if(variants)session.variants=variants;
    pinDailyItem();
    save();show();
  }
  async function startDaily(today,paused){
    const programming=state.chapter===3&&profiles.cloud&&window.ClassCloud?.g12;
    const page=programming?(homePaper??={}):homePaper;
    if(page?.starting)return;
    const course=window.ClassCloud?.g12?'g12':'g11',planned=plannedDay(today);
    const weekly=window.WeeklyDaily;
    let gaps=[];
    const requests=[];
    if(page&&!paused&&profiles.cloud&&!guideStep()&&weekly?.eligible(course,state,planned)){
      requests.push(Promise.resolve().then(()=>window.ClassCloud.weekly?.(course)?.dailyReview?.(today))
        .then(rows=>{if(Array.isArray(rows))gaps=rows;}));
    }
    if(programming){
      page.summary=null;
      page.pending=window.ClassCloud.g12Work().overview().then(summary=>{page.summary=summary;});
    }
    // Reuse the masked summary already requested for Today. A slow or
    // unavailable school connection must not hold up the daily lesson.
    const dailyChapter=planned?.chapter??(state.chapter||1);
    if(page?.pending&&(programming||dailyChapter===1&&!guideStep()))requests.push(page.pending);
    if(requests.length){
      page.starting=true;
      const launch=app.querySelector('[data-task="daily"],[data-goal="daily"]');
      launch?.setAttribute('aria-busy','true');
      let timer;
      try{
        await Promise.race([Promise.allSettled(requests),new Promise(resolve=>{timer=setTimeout(resolve,800);})]);
      }catch{/* The ordinary plan remains available. */}
      finally{
        clearTimeout(timer);page.starting=false;
        launch?.removeAttribute('aria-busy');
      }
      if(homePaper!==page||(paused?state.sessions.daily!==paused:state.sessions.daily)||today!==day()||document.querySelector('dialog[open]'))return;
    }
    if(paused){
      const match=window.G12Focus.resume(page.summary,paused,today);
      if(match)teacherPicks.set(paused,match);
      else teacherPicks.delete(paused);
      session=paused;slot='daily';show();return;
    }
    const plan=skillPlan(today,false);
    const {ids,due,pick}=plan;
    const target=gaps.length&&weekly.choose({course,rows:gaps,state,today,topics,plan,planned});
    if(target){
      ids[target.slot]=target.id;
      plan.weeklySkill=target.id;
      plan.focus={id:target.id,reason:target.reason};
    }
    const variants=target?{[target.id]:target.index}:pick===null?undefined:
      {[pick]:plan.index??window.PaperFocus.example(state,pick,today,skillFor(pick).items.length,plan.paper)};
    rebuildSession('daily',ids,'Daily three',due,false,false,variants,plan);
  }
  function start(key,i,fromToday=false){
    const today=day();
    // The map, weekly progress and practice grid can open the same topic.
    if(Number.isInteger(i)&&key==='skills-'+i)key=window.StudyResume.topicKey(state,topics,i,today);
    if(state.sessions[key]){
      const paused=state.sessions[key];
      if(key==='daily'&&profiles.cloud&&!window.ClassCloud?.g12&&homePaper?.summary){
        const match=window.PaperFocus.resume(homePaper.summary,paused,today);
        if(match)teacherPicks.set(paused,{...match,number:paperIndex(match.paper)+1});
        else teacherPicks.delete(paused);
      }
      if(key==='daily'&&paused.weeklySkill==null&&paused.day===today&&state.chapter===3&&profiles.cloud&&window.ClassCloud?.g12&&
          paused.ids.some(id=>id>=84&&id<96&&Number.isInteger(paused.variants?.[id])))return startDaily(today,paused);
      session=state.sessions[key];slot=key;
      if(key!=='daily'||session.day===today){show();return;}
      delete state.sessions.daily;
    }
    if(key==='daily'&&!plannedDay(today)&&guideStep()==='daily'&&!dueNow().length){
      // Apply four-bit groups, then practise place value and colour depth.
      // These are real items with the same marks and history as any other day.
      rebuildSession(key,[2,1,12],'Daily three',[],false,false,{2:1,1:0,12:10});return;
    }
    if(key==='daily')return startDaily(today);
    if(key==='extra'){
      const {ids,due}=skillPlan(today,true);
      rebuildSession(key,ids,'Extra practice',due,false,true);return;
    }
    if(key==='scheduled'){
      const rows=fromToday?personalDue(today):dueNow();
      const ids=reviewBatch(rows,today);
      if(ids.length)rebuildSession(key,ids,'Mistake review',ids);
      else if(rows.length&&openPracticeSlot(rows[0].id,today))start(openPracticeSlot(rows[0].id,today));
      else home();
      return;
    }
    if(key.startsWith('cards')){
      return rebuildSession(key,topics[i].cards.map((_,n)=>10*i+n),topics[i].name,[],true);
    }
    const plan=window.TopicPlan.practice(state,topics,i,today);
    if(plan.resume)return start(plan.resume);
    const first=plan.due[0];
    if(first===undefined){
      const lead=plan.quick||plan.repeat||window.ChapterReview?.practice(state,i,topics,today);
      if(lead){
        const order=[lead.id,...plan.ids.filter(id=>id!==lead.id)];
        return rebuildSession(key,order,topics[i].name,[],false,false,{[lead.id]:lead.index});
      }
    }
    const variants=first===undefined?undefined:{[first]:recall.pick(state,first,today,skillFor(first).items.length)};
    rebuildSession(key,plan.ids,topics[i].name,plan.due,false,false,variants);
  }
  // A corrected Quick check can earn delayed evidence without starting
  // an entire practice set or changing today's goals. Leave any question
  // already assigned by another lesson in that lesson.
  function bookCheck(id){
    if(!Number.isInteger(id)||!currentSkill(id)||!recall.pendingCheck(state,id))return;
    const today=day(),owner=state,single=state.sessions.single;
    if(single?.day===today&&!single.results.length&&single.ids[0]===id&&single.title==='Chapter check'){
      return {label:'Continue check',go:()=>state===owner&&day()===today&&state.sessions.single===single?
        start('single'):home()};
    }
    const task=window.ChapterReview.dailyPick(state,id,today,topics);
    if(!task)return;
    return {label:'Check now',go:()=>{
      if(owner!==state||!currentSkill(id)||day()!==today||window.ChapterReview.dailyPick(state,id,today,topics)?.index!==task.index)
        return returnToBook(id);
      rebuildSession('single',[id],'Chapter check',[],false,true,{[id]:task.index});
    }};
  }
  function showMistakes(rows,work,cards,warmups,decisions,experiments,authored,reviewed,total,n,pacing){
    const wrap=add(app,'section','mistakes');
    wrap.setAttribute('aria-label','Mistake reviews');
    const ready=dueNow();
    if(trimReviewBatch(ready,day()))save();
    const batch=reviewBatch(ready,day()),paused=state.sessions.scheduled;
    if(paused||batch.length>1){
      const top=add(wrap,'div','review-batch');
      const text=add(top,'div');
      add(text,'strong','',paused?'Continue your review':'Ready to review');
      const ended=paused&&paused.pos===paused.ids.length;
      add(text,'small','',ended?'No questions left in this round.':'Fresh questions · Try from memory');
      const label=ended?'See results':paused?'Continue':'Review '+batch.length;
      button(top,'small-btn',label,()=>start('scheduled'));
    }
    paperMistakes(wrap,total,n);
    if(pastMisses())bankLink(wrap,'mistakes');
    personalIssues(wrap,work,cards);
    review.mistakes(wrap,reviewed,{add,button,open:openReview});
    cases.mistakes(wrap,decisions,openCase);
    labs.mistakes(wrap,experiments,openLab,{add,button});
    studio.mistakes(wrap,authored,openStudio,{add,button});
    if(warmups.length){
      const group=add(wrap,'details','book-group warmup-misses');
      const pending=warmups.filter(row=>!row.corrected).length;
      group.open=pending>0;
      add(group,'summary','',pending?'Class warm-ups · '+pending+' to retry':'Class warm-ups · All corrected');
      for(const {q,variant,corrected} of warmups){
        const row=add(group,'article','mistake');
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','',window.WarmupView.title(q));
        add(copy,'span','book-date','Example '+(variant+1)+(corrected?' · Corrected':''));
        button(line,'small-btn','Retry',()=>warmup(q,variant,'mistakes'));
      }
    }
    if(!rows.length){
      if(work.length||cards.length||warmups.length||decisions.length||experiments.length||authored.length||reviewed.length||pastMisses())return;
      const empty=add(wrap,'div','empty-book');
      if(window.ClassCloud?.g12||window.G12Recall?.pending(state).length||window.NetworkExplain.pending(state).length)empty.hidden=true;
      art(empty,'sprout');
      add(empty,'strong','','No mistakes to review');
      add(empty,'p','','Missed homework, daily and practice questions appear here, along with cards you rate Again.');
      return;
    }
    const header=add(wrap,'div','book-intro');
    add(header,'h2','','Daily three & practice');
    add(header,'p','','Retry the original here. A new question in a later week checks what you remember.');
    // Keep the initial list short. A folded review is still accessible
    // today, with its original due date and its normal scoring rules.
    const deferred=new Set(pacing?.deferred.map(d=>d.item.id));
    const groups={due:'Ready now',more:'More reviews',extra:'Try again',waiting:'Coming up',fixed:'Corrected',recalled:'Recalled later',kept:'Reviewed three times'};
    const section=r=>deferred.has(r.id)?'more':r.status==='extra'&&r.corrected?'fixed':r.status;
    for(const [status,title] of Object.entries(groups)){
      const items=rows.filter(r=>section(r)===status);
      if(!items.length)continue;
      const fold=status==='more'||(items.length>2&&['fixed','recalled','kept'].includes(status));
      const group=fold?add(wrap,'details','book-group book-'+status):wrap;
      if(fold)add(group,'summary','',title+' · '+items.length);
      else add(wrap,'h3','book-title',title);
      for(const r of items){
        const skill=skillFor(r.id);
        const misses=(state.skillMisses?.[r.id]||[]).filter(m=>skill.items[m?.index]);
        // Bring across a known original miss from a pre-profile session.
        const source=state.reviews?.[r.id]?.sourceItem;
        if(skill.items[source]&&!misses.some(m=>m.index===source))misses.push({index:source});
        const row=add(group,'article','mistake');
        row.dataset.skill=r.id;
        const line=add(row,'div','book-line');
        const copy=add(line,'div');
        const reference=r.retry??source??misses[0]?.index;
        const label=operationTitle(r.id,reference);
        add(copy,'strong','',label);
        const origin=misses.reduce((bits,m)=>bits|m.via,0);
        const labels=['Daily three','Practice','Extra practice','Friend challenge'].filter((_,i)=>
          i===2?misses.some(m=>(m.via&4)&&!m.quickCheck):origin&(1<<i));
        if(misses.some(m=>m.quickCheck))labels.push('Quick check');
        if(labels.length)add(copy,'span','book-origin',labels.join(' · '));
        if(status==='recalled'){
          add(copy,'span','book-date recalled-later','New question without a hint · '+r.delay+(r.delay===1?' day':' days')+' later');
          missedExamples(row,r.id,misses,misses.length===1?'Original question':'Original questions');
          continue;
        }
        if(status==='fixed')add(copy,'span','book-date','Original corrected');
        else if(status!=='extra')window.ReviewProgress.steps(copy,r,when);
        const link=status==='fixed'?bookCheck(r.id):r.retry!==undefined&&pendingPrompt({id:r.id,index:r.retry});
        const b=button(line,'small-btn',link?link.label:r.status==='due'?'Review':r.retry!==undefined?'Retry':'Practise',()=>{
          if(link)return link.go();
          if(r.retry!==undefined)return rebuildSession('single',[r.id],'Retry',[],false,true,{[r.id]:r.retry});
          const scheduled=r.status==='due';
          if(scheduled&&!dueNow().some(x=>x.id===r.id)){home();return;}
          const next=scheduled?undefined:window.PaperFocus.practice(state,r.id,reference,day());
          rebuildSession('single',[r.id],scheduled?'Mistake review':'Extra practice',scheduled?[r.id]:[],false,!scheduled,
            Number.isInteger(next)?{[r.id]:next}:undefined);
        });
        if(r.status!=='due'&&misses.length===1&&r.retry===misses[0].index)
          b.classList.add('book-single-retry');
        b.setAttribute('aria-label',b.textContent+' · '+label);
        if(misses.length)missedExamples(row,r.id,misses,undefined,reference);
      }
    }
  }
  function missedExamples(row,id,misses,label,reference){
    const reveal=add(row,'details');
    const choices=[];
    // Fetch only the examples the learner actually opens. A corrected
    // question may still show its last mistake without changing the grade.
    reveal.ontoggle=()=>{
      if(!reveal.open)return;
      for(const {host,item,index} of choices.splice(0)){
        const profile=profileKey();
        window.PromptDraft?.readChoice?.({profile,slot:'mistake',id,index,item},false,answer=>{
          if(!host.isConnected||profileKey()!==profile)return;
          networks.picked(host,item,answer,{add,terms,label:'Your last mistake in this tab'});
          host.hidden=false;
        });
      }
    };
    const count=misses.length;
    add(reveal,'summary','',label||(count===1?'Missed question':count+' missed questions'));
    const mixed=new Set(misses.map(m=>operationTitle(id,m.index))).size>1;
    const primary=i=>Number.isInteger(reference)&&recall.sameOperation(id,reference,i);
    if(mixed)misses.sort((a,b)=>Number(primary(b.index))-Number(primary(a.index)));
    const shown=new Set();
    for(const m of misses){
      const old=skillFor(id).items[m.index],example=add(reveal,'section','original-miss');
      example.dataset.variant=m.index;
      let alternative;
      if(mixed){
        const title=operationTitle(id,m.index);
        add(example,'strong','',title);
        const track=reviewFor(id,m.index);
        if(!shown.has(title)){
          if(track)window.ReviewProgress.steps(example,track,when);
          if(!primary(m.index))alternative=recall.another(state,id,m.index,day());
        }
        shown.add(title);
      }
      terms(add(example,'p'),old.prompt);
      const pending=pendingPrompt({id,index:m.index});
      if(pending){
        const actions=add(example,'div','book-line');
        add(actions,'span','book-date',pending.note);
        button(actions,'small-btn',pending.label,pending.go);
        continue;
      }
      if(old.format==='choice'){
        const host=add(example,'div','book-choice');
        host.hidden=true;
        choices.push({host,item:old,index:m.index});
      }
      if(recall.recalledLater(m,day())){
        const days=m.quickPassed-m.quickDay;
        add(example,'small','review-note','Recalled without a hint on a different question '+days+(days===1?' day':' days')+' later.');
      }
      const actions=add(example,'div','book-line');
      button(actions,'small-btn',m.corrected?'Retry · Corrected':'Retry this question',()=>{
        rebuildSession('single',[id],'Retry',[],false,true,{[id]:m.index});
      });
      if(Number.isInteger(alternative)){
        const tryNew=button(actions,'small-btn','New example',()=>{
          if(!row.isConnected)return;
          rebuildSession('single',[id],'Review',[],false,true,{[id]:alternative});
        });
        tryNew.setAttribute('aria-label','New example · '+operationTitle(id,m.index));
      }
      const solution=add(example,'details');
      add(solution,'summary','','Show solution');
      if(old.format==='choice'){
        const result=add(solution,'div','book-solution');
        networks.explain(result,old,undefined,false,false,{add,button,terms});
      }else{
        window.ExamLayout.answer(add(solution,'strong','',coach.display(old,old.answer)),old);
        terms(add(solution,'p','solution'),old.explanation);
        quickCheck(solution,id,m.index,m.repair);
      }
    }
  }
  function quickCheck(host,id,index,repair){
    const check=skillFor(id).items[index].check;
    if(check)coach.step(host,check,{add,button,terms});
    else if(Number.isInteger(id))coach.revisit(host,id,index,repair,{add,button});
  }
  function recapCheck(host,{id,index}){
    // Use the latest saved miss for this exact question, including after
    // correction. A code from another variant cannot diagnose this one.
    const saved=Number.isInteger(id)&&state.skillMisses?.[id]?.find(m=>m.index===index)?.repair;
    const code=saved&&coach.valid(id,index,saved)?saved:undefined;
    quickCheck(host,id,index,code);
    return code;
  }
  function returnToBook(id,variant){
    openTab('mistakes');home();
    const article=app.querySelector('.mistake[data-skill="'+id+'"]');
    const example=Number.isInteger(variant)?article?.querySelector('.original-miss[data-variant="'+variant+'"]'):null;
    if(example)example.closest('details').open=true;
    const b=example?.querySelector('.book-line button')||article?.querySelector(':scope > .book-line button, :scope > details > summary');
    if(!b)return revealBook();
    const group=b.closest('.book-group');
    if(group)group.open=true;
    b.focus({preventScroll:true});
    (example||article).scrollIntoView({block:'center'});
  }
  function returnFromSingle(){
    returnToBook(session.ids[0],session.title==='Retry'?session.item:undefined);
  }
  function prepareToday(today,done){
    const s=state.sessions;
    for(const p of Object.values(s)){
      if(p?.title==='Review'&&!p.cards&&p.optional===undefined)p.optional=true;
    }
    if(s.daily&&s.daily.day!==today)delete s.daily;
    // Before this release a second round reused the daily slot.
    if(done&&s.daily&&s.daily.results.length<s.daily.ids.length&&!s.extra){
      s.extra=s.daily;s.extra.title='Extra practice';s.extra.optional=true;delete s.daily;
    }
    if(s.scheduled&&s.scheduled.day!==today)delete s.scheduled;
    if(s.review&&s.review.day!==today)delete s.review;
    if(s.extra&&s.extra.day!==today)delete s.extra;
    if(s.cardReview&&s.cardReview.day!==today)delete s.cardReview;
    if(!done&&!s.daily)return skillPlan(today,false);
  }
  // A suspended tab may resume after Shanghai midnight. Keep the answer,
  // feedback and Previous controls in place until the learner chooses to leave.
  let dailyTimer,expireDaily;
  function stopDailyClock(){
    if(dailyTimer!==undefined)window.clearTimeout(dailyTimer);
    dailyTimer=expireDaily=undefined;
  }
  function watchDaily(host,action){
    if(slot!=='daily'&&!session.catchUp)return;
    stopDailyClock();
    const run=session;
    function expire(){
      if(expireDaily!==expire||session!==run||!host.isConnected||run.day===day())return;
      stopDailyClock();
      const date=new Date(run.day*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
      const done=run.results.length===run.ids.length;
      const score=done?run.results.filter(Boolean).length+' of '+run.ids.length+' correct':
        run.results.length+' of '+run.ids.length+' answered';
      const note=add(host,'p','round-closed',action?date+' · '+score+'. This round closed at midnight.':'Daily results · '+date);
      note.setAttribute('role','status');
      if(!action){host.prepend(note);return;}
      const nav=host.querySelector('form,.daily-nav')||action;
      nav.before(note);
      action.disabled=false;
      action.type='button';
      action.textContent='Back to today';
      action.onclick=()=>{if(host.isConnected&&session===run)backToToday();};
    }
    expireDaily=expire;
    const wait=(run.day+1)*86400000-8*3600000-Date.now();
    if(wait<=0||run.day!==day())expire();
    else dailyTimer=window.setTimeout?.(expire,wait);
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)expireDaily?.();});
  // Review moves a separate cursor. Keep the live question mounted so that
  // radio selections, working, hints and unsubmitted text survive the trip.
  // Match the checked position, not the next question in a partly completed
  // round. The prefix is unchanged when more answers are appended.
  function choiceRef(run,pos,id,index,item){
    // A retry can replace the active practice in another tab on the same day.
    // Daily history must still refer to its original check after that retry.
    const attempt=slot==='daily'||run.catchUp?null:state.tries?.[id];
    return {profile:profileKey(),slot,id,index,item,
      run:JSON.stringify([run.day,run.catchUp?.target,attempt,pos,run.ids.slice(0,pos+1),run.results.slice(0,pos)])};
  }
  function choiceFeedback(host,item,answer,right,hint,run,pos,id,index,reviewOnly=false){
    networks.explain(host,item,answer,right,hint,{add,button,terms,reviewOnly});
    if(right||answer!==undefined||!Number.isInteger(id))return;
    const meta=choiceRef(run,pos,id,index,item);
    window.PromptDraft?.readChoice?.(meta,false,value=>{
      if(!host.isConnected||profileKey()!==meta.profile||run!==session)return;
      const picked=add(host,'div','restored-choice');
      networks.picked(picked,item,value,{add,terms});
      const explanation=host.querySelector('.adt-trace')||host.querySelector('.network-why');
      explanation?.after(picked);
    });
  }
  function dailyBack(action,question,counter){
    const run=session;
    watchDaily(question,action);
    if((slot!=='daily'&&!run.catchUp)||!run.pos)return;
    const {pos,ids,results}=run,initial=counter.textContent;
    const answers=dailyAnswers.get(run);
    function entry(i){
      if(i<0||i>=pos)return;
      const row=run.history?.[i]??answers?.[i];
      if(!row||row.id!==ids[i]||row.correct!==results[i])return;
      const item=skillFor(row.id)?.items[row.index];
      if(!item)return;
      const attempt=answers?.[i];
      const answer=attempt?.id===row.id&&attempt.index===row.index&&attempt.correct===row.correct?attempt.answer:undefined;
      return {row,item,answer};
    }
    if(!entry(pos-1))return;
    const bar=add(action.parentNode,'div','daily-nav');
    const back=button(bar,'exit','Previous',()=>view(pos-1));
    bar.append(action);
    let review;
    function view(i){
      if(session!==run||!question.isConnected)return;
      const previous=entry(i);
      review?.remove();
      if(!previous){
        question.hidden=false;
        counter.textContent=initial;
        const feedback=question.querySelector('.feedback');
        if(feedback)return coach.focusFeedback(feedback);
        back.focus({preventScroll:true});
        question.scrollIntoView({block:'nearest'});
        return;
      }
      const {row,item,answer}=previous;
      question.hidden=true;
      counter.textContent=run.catchUp?(i+2)+' / 4':(i+1)+' / '+ids.length;
      review=add(question.parentNode,'article','question daily-history');
      if(Number.isInteger(row.id)&&networks.isProgramming(Math.floor(row.id/4)))review.classList.add('program-question');
      add(review,'div','eyebrow','Question '+(i+1)+' · Review');
      const title=add(review,'h2');
      terms(title,item.prompt);
      const box=add(review,'div','feedback '+(row.correct?'yes':'no'));
      if(item.format==='choice'){
        choiceFeedback(box,item,answer,row.correct,row.hintUsed,run,i,row.id,row.index,true);
      }else{
        add(box,'strong','',row.correct?(row.hintUsed?'Correct with a hint':'Correct'):'Incorrect');
        const key=add(box,'p','daily-key fb-answer',(row.correct&&answer!==undefined?'Your answer: ':'Correct answer: ')+
          coach.display(item,row.correct&&answer!==undefined?answer:item.answer));
        window.ExamLayout.answer(key,item);
        terms(add(box,'p','fb-why'),item.explanation);
        if(answer!==undefined&&!row.correct)add(box,'p','fb-picked','Your answer: '+coach.display(item,answer));
      }
      const nav=add(review,'div','daily-nav');
      if(entry(i-1))button(nav,'exit','Previous',()=>view(i-1));
      button(nav,'primary','Next',()=>view(i+1));
      coach.focusFeedback(box);
    }
  }
  function show(){
    if(slot==='scheduled'){
      if(session!==state.sessions.scheduled||session.day!==day())return home();
      if(trimReviewBatch(dueNow(),day()))save();
      if(!state.sessions.scheduled)return home();
    }
    clear();reset.hidden=true;
    const panel=add(app,'section','lesson');
    const top=add(panel,'div','session');
    const fromBook=slot==='cardMistake'||(slot==='single'&&!fromGoalReview)||applyingFromMistakes();
    const fromDeck=!fromBook&&!session.catchUp&&!fromGoalReview&&((session.cards&&slot!=='cardGoal')||slot==='apply');
    const peer=slot==='challenge';
    const saved=slot==='saved';
    const leaveBook=slot==='single'?returnFromSingle:backToMistakes;
    button(top,'exit',saved?'‹ Saved':fromBook?'‹ Mistakes':fromDeck?'‹ Flashcards':'‹ Home',
      saved?backToSaved:peer?leaveChallenge:fromBook?leaveBook:fromDeck?backToDeck:home);
    add(top,'strong','',session.cards&&!session.catchUp?(slot==='cardReview'?'Card review':'Recall') :session.title);
    const {ids,pos,cards,results}=session;
    const counter=add(top,'span','',session.catchUp?(cards?1:Math.min(4,pos+2))+' / 4':(pos+Number(pos<ids.length))+' / '+ids.length);
    const progress=add(panel,'progress');
    progress.max=session.catchUp?4:ids.length;
    progress.value=results.length+Number(!!session.catchUp&&!cards);
    progress.setAttribute('aria-label','Answered');
    if(pos===ids.length){finish(panel);return;}
    const id=ids[pos];
    if(cards)return flashcard(panel,id);
    const skill=skillFor(id),follow=followSkills.has(id);
    const current=reviewFor(id);
    if(slot==='scheduled'&&takeSingleReview(session,id,current,skill))save();
    if((slot==='scheduled'||slot==='single')&&resumeReviewRow(session,id,current,skill))save();
    const scheduled=session.scheduled?.includes(id)&&current?.status==='due'&&
      (!follow||session.item===undefined||session.item===current.index);
    if(results.length===pos&&(slot==='single'||slot==='scheduled')&&session.scheduled?.includes(id)&&!scheduled){
      delete state.sessions[slot];save();
      if(fromGoalReview)return backToToday();
      returnToBook(id);return;
    }
    if(slot==='apply'&&results.length===pos){
      const index=window.GoalCard.applicationIndex(state,id,day(),skill.items,session.item??session.variants?.[id]);
      if(index===null){
        add(panel,'p','sub','This question is part of an unfinished check. Finish that check before practising it here.');
        button(panel,'primary','Back to today',backToToday);
        return;
      }
      if(session.item===undefined){session.item=index;save();}
    }
    const question=add(panel,'article',peer?'question challenge-question':'question');
    const kicker=add(question,'div','question-kicker');
    const subject=Number.isInteger(id)&&id>=24?info(id).name:skill.name;
    const origin=slot==='daily'&&teacherPicks.get(session);
    const topicRun=slot.startsWith('skills-')&&!session.optional&&session.title!=='Review';
    const bookRun=slot==='single'&&session.title==='Chapter check'&&session.optional&&
      !scheduled&&currentSkill(id)&&session.day===day()&&Number.isInteger(session.variants?.[id])&&
      (session.item===undefined||session.item===session.variants[id]);
    // Only today's pinned, still eligible chapter check can count. Early
    // practice, retries and a question left open overnight stay ordinary.
    const topicCheck=topicRun&&!scheduled&&pos===0&&session.day===day()&&
      Number.isInteger(session.variants?.[id])&&recall.pendingCheck(state,id)&&
      window.ChapterReview.pick(state,id,day(),topics)?.index===session.variants[id];
    const fromCheck=slot==='daily'&&!session.catchUp&&!scheduled&&session.quick?.id===id&&
      session.variants?.[id]===undefined&&(session.item===undefined||session.item===session.quick.index);
    const focus=fromCheck||topicCheck||bookRun?{id,reason:'From a chapter check'}:slot==='daily'&&dailyFocus();
    const note=origin?.id===id&&origin.number?' · Homework Q'+origin.number:'';
    add(kicker,'div','eyebrow',(session.title===subject?'Choose one answer':subject)+note);
    if(Number.isInteger(id)&&networks.isProgramming(Math.floor(id/4)))question.classList.add('program-question');
    // An unanswered item from an older client has unknown hint history.
    // Start tracking explicitly only for a newly assigned prompt.
    const assessed=!session.catchUp&&!follow&&!peer&&!saved&&slot!=='apply'&&session.title!=='Retry'&&session.title!=='Review';
    const mixedPractice=assessed&&(slot==='daily'||slot==='extra')&&!fromCheck&&
      session.variants?.[id]===undefined&&!session.scheduled?.includes(id);
    const bookPractice=slot==='single'&&session.title==='Extra practice'&&assessed;
    if(session.item===undefined&&(scheduled||slot==='daily'||assessed))session.hintUsed=false;
    if(session.item===undefined&&fromCheck&&skill.items[session.quick.index]){
      session.item=session.quick.index;
      save();
    }
    if(session.item===undefined&&session.variants?.[id]!==undefined){
      const variant=session.variants[id];
      session.item=bookPractice?window.ChapterReview.practiceIndex(state,id,day(),topics,variant):variant;
      if(session.item!==variant)session.variants[id]=session.item;
    }
    if(follow&&session.item===undefined){
      session.item=current.index;
      session.variants??={};
      session.variants[id]=session.item;
      save();
    }
    // A different session can advance this skill to its next operation.
    // Never regrade or replace an item that already has a result.
    const staleReview=scheduled&&!follow&&results.length===pos&&session.item!==undefined&&
      !recall.sameOperation(id,state.reviews?.[id]?.sourceItem,session.item);
    if(staleReview||!Number.isSafeInteger(session.item)||!skill.items[session.item]){
      const size=skill.items.length;
      session.item=window.GuestRecall.pick(state,id,day(),size);
      if(slot==='daily'&&!scheduled&&!session.catchUp&&!follow&&!fromCheck){
        session.item=window.PersonalReview?.afterHint?.(state,id,day(),skill.items,session.item)??session.item;
      }
      if(!scheduled&&(topicRun||mixedPractice||bookPractice)){
        session.item=window.ChapterReview.practiceIndex(state,id,day(),topics,session.item,{daily:slot==='daily'});
      }
      if(staleReview){
        (session.variants??={})[id]=session.item;
        session.hintUsed=false;
      }
      save();
    }
    const index=session.item;
    const item=skill.items[index];
    const choice=item.format==='choice';
    marks().mount(kicker,savedRef(id,index));
    const pendingHint=state.reviewHints?.[id];
    if((scheduled||assessed)&&pendingHint?.day===day()&&pendingHint.index===index)session.hintUsed=true;
    if((topicRun||mixedPractice)&&!scheduled&&!topicCheck&&state.checkSeen?.[id]?.includes(index)&&recall.pendingCheck(state,id,index)){
      add(question,'p','sub',topicRun?'Practice only · You’ve seen this question before.':'You’ve seen this question before.');
    }
    // Worked-example layers: teach a new skill before testing it, fade
    // the scaffold as evidence grows. Never before a scheduled review
    // (that check must stay independent), a peer/saved/follow-up item
    // (assessed is false there) or the guided first daily round, and
    // never while a review of this skill is due or waiting: examples
    // come from the same variant pool, so showing one could expose
    // the upcoming independent check. The example is a different item
    // from the same skill and viewing it is not a hint on this question.
    const reviewPending=recall.pendingCheck(state,id)||current?.status==='due'||current?.status==='waiting';
    if(assessed&&!scheduled&&!reviewPending&&results.length===pos&&
      !session.scheduled?.includes(id)&&focus?.id!==id&&
      !(slot==='daily'&&state.guide==='daily')&&
      window.WorkedExample&&window.MasteryMap&&!window.WorkedExample.reserved(state.sessions,slot,id)){
      const level=window.WorkedExample.levelFor(
        window.MasteryMap.guestSkill(state,id,recall).state);
      const picked=window.WorkedExample.pickExample(skill.items,index,
        i=>window.GuestRecall?.sameOperation?.(id,index,i)??true,
        {id,chapterChecks:state.chapterChecks,topics});
      if(picked)window.WorkedExample.render(question,{level,
        example:picked.item,add,terms,
        button:(host,label,cls,fn)=>button(host,cls,label,fn),
        formatAnswer:example=>coach.display(example,example.answer)});
    }
    terms(add(question,'h2'),item.prompt);
    function feedback(answer,code,confirmed=false){
      question.querySelector('.we-card')?.remove();
      question.querySelector('.review-context')?.remove();
      const right=results[pos],block=add(question,'div','feedback '+(right?'yes':'no'));
      if(choice)choiceFeedback(block,item,answer,right,session.hintUsed,session,pos,id,index);
      else if(right||follow||!coach.feedback(block,{id,index,item,answer,code},{add,button,terms})){
        coach.solution(block,item,{right,answer,used:session.hintUsed},{add,terms});
      }
      const existing=reviewFor(id,index);
      if(assessed&&right&&session.hintUsed===false&&!session.reviewed&&(!existing||existing.status==='kept')){
        const exhausted=window.ChapterReview?.exhausted?.(state,id,index,day(),topics);
        const progress=window.ReviewProgress.mastery(state,id,index,confirmed,exhausted);
        if(progress)add(block,'small','review-note mastery-note',progress);
      }
      if(peer){
        if(!right)add(block,'small','review-note',persistent?'Added to Mistakes · Your score stays private.':'Practice only · No profile saved');
        if(right){
          const reply=button(question,'primary','Challenge them back',()=>window.ChallengePicker.open({topics,skill:id,exclude:index,terms}));
          reply.setAttribute('aria-haspopup','dialog');
          button(question,'exit challenge-home','Back to today',leaveChallenge);
        }else{
          button(question,'primary','Try another question',()=>{
            const choices=window.PeerQuestion.options(topics,id,index);
            const next=window.PeerQuestion.get(topics,id,choices[Math.floor(Math.random()*choices.length)],0);
            if(!next)return leaveChallenge();
            try{history.replaceState(history.state,'',new URL(window.PeerQuestion.url(next)).hash);}catch{return leaveChallenge();}
            openChallenge();
          });
          button(question,'exit challenge-home','Back to today',leaveChallenge);
        }
        return coach.focusFeedback(block);
      }
      if(existing&&session.reviewed){
        window.ReviewProgress.result(block,existing,{right,when,follow,used:session.hintUsed});
        if(confirmed&&(slot==='single'||slot==='scheduled'))
          add(block,'small','review-note','This also confirms your chapter check on a new question.');
      }else if(existing&&!session.catchUp){
        const note=session.optional?'Extra practice · Schedule unchanged':existing.due===null?'3 reviews passed':
          existing.status==='due'?'Your scheduled review is still due.':'Next review · '+when(existing.due);
        add(block,'small','review-note',note+(follow?' · Homework unchanged':''));
      }
      const b=button(question,'primary',saved?'Back to saved':slot==='single'?(fromGoalReview?'Back to today':'Back to mistakes'):slot==='apply'?(fromGoalReview?'Back to today':fromBook?'Back to mistakes':'Back to flashcards'):pos===ids.length-1?'See results':'Continue',saved?backToSaved:advance);
      dailyBack(b,question,counter);
      if(!session.catchUp&&right&&!follow&&!(slot==='daily'&&state.guide==='daily'))offerChallenge(question,id,index);
      coach.focusFeedback(block);
    }
    if(results.length>pos){
      // Only a matching checked choice can be recovered on reload. Never
      // try to reconstruct a typed response from the repair category.
      const attempt=slot==='daily'?dailyAnswers.get(session)?.[pos]:null;
      const response=attempt&&attempt.id===id&&attempt.index===index&&attempt.correct===results[pos]
        ?attempt.answer:undefined;
      const savedMiss=state.skillMisses?.[id]?.find(m=>m?.index===index&&!m.corrected);
      feedback(response,savedMiss?.repair);return;
    }
    if(peer)add(question,'span','review-context','One question · No result is sent back.');
    else if(follow)add(question,'span','review-context',scheduled?'New question · Your submission stays unchanged':'Practice only · Schedule unchanged');
    else if(focus?.id===id)add(question,'span','review-context',focus.reason+' · Try from memory');
    else if(scheduled)add(question,'span','review-context','Scheduled review · Try from memory');
    else if(origin?.id===id)add(question,'span','review-context',origin.number?
      'A new example on the same topic. Your homework mark stays the same.':'Your teacher recommended this skill after Week 1.');
    else if(slot==='focus'&&!sceneProgress().earned.includes('coast'))add(question,'span','review-context','Finish this topic to unlock Paper boat.');
    else if(session.catchUp){
      if(pos===ids.length-1)add(question,'span','review-context',session.catchUp.target<session.day?
        'Check this answer to finish your make-up.':'Check this answer to finish today’s check-in.');
    }else if(session.optional)add(question,'span','review-context','Extra practice · Schedule unchanged');
    const form=add(question,'form');
    let a;
    if(choice){
      a=networks.choices(form,item,add).querySelector('input');
    }else{
      window.ExamLayout.working(form,item);
      const field=add(form,'label','field');
      a=add(field,'input');a.name='answer';a.maxLength=32;
      a.autocomplete='off';a.setAttribute('autocorrect','off');a.autocapitalize='off';a.spellcheck=false;
      a.setAttribute('aria-label','Your answer');
      a.placeholder='Your answer';
      if(item.format==='binary')window.ExamLayout.input(a,item.answer.length);
      if(item.unit)add(field,'span','',item.unit);
    }
    const msg=add(form,'p','error');msg.setAttribute('role','alert');
    const hint=add(form,'details');
    const hintLabel=add(hint,'summary','',peer?'Your friend’s hint':session.hintUsed?'Hint used':'Hint');
    terms(add(hint,'p'),peer?session.peerHint:item.hint);
    const markHint=()=>{
      if(!form.isConnected||session.hintUsed)return;
      if((slot==='daily'||session.catchUp)&&session.day!==day()){expireDaily?.();return;}
      session.hintUsed=true;
      // The same pending review may be reopened from Daily three or the
      // book, even if another skill has since occupied the single slot.
      if(!peer&&!follow)window.ChapterReview?.note?.(state,id,index);
      if(scheduled||topicCheck||fromCheck||(assessed&&recall.pendingCheck(state,id,index)))
        (state.reviewHints??={})[id]={day:day(),index};
      if(!peer){hintLabel.textContent='Hint used';save();}
    };
    hintLabel.addEventListener('click',()=>{if(!hint.open)markHint();});
    hint.addEventListener('toggle',()=>{if(hint.open)markHint();});
    const submit=add(form,'button','primary','Check answer');
    submit.type='submit';
    dailyBack(submit,question,counter);
    if(choice){
      submit.disabled=submit.type==='submit';
      form.onchange=()=>{submit.disabled=submit.type==='submit'&&!form.querySelector('input:checked');msg.textContent='';};
    }
    const makeup=session.catchUp;
    const keepDraft=!peer&&!follow&&(makeup?
      window.WeeklyGoal?.pause&&makeup.target<session.day&&makeup.account===window.ClassCloud?.code:
      slot==='daily'||slot==='focus'||slot.startsWith('skills-')||slot==='extra'||slot==='single'||slot==='scheduled'||slot==='apply');
    // Only a carried-over row has a pinned, unanswered practice variant
    // in a scheduled batch. Keep its existing tab-local draft identity.
    const carried=slot==='scheduled'&&scheduled&&session.variants?.[id]===index;
    const clearDraft=keepDraft?window.PromptDraft?.bind(form,{
      profile:profileKey(),day:day(),slot:carried?'single':slot,id,index,item,pos:carried?0:pos,submit,
      run:JSON.stringify([session.day,carried?[id]:session.ids,carried?[]:session.results,session.title,
        ...(makeup?[makeup.target,makeup.card,session.ids.map(k=>makeup.variants[k])]:[])])
    }):null;
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.isConnected)return;
      const today=day();
      if((slot==='daily'||session.catchUp)&&session.day!==today){expireDaily?.();return;}
      let correct,answer;
      try{answer=choice?networks.read(form,item):coach.normalise(item,a.value);correct=matches(item,answer);}
      catch(e){msg.textContent=e.message;a.focus();return;}
      const code=correct||follow?undefined:coach.match(id,index,answer);
      if((slot==='scheduled'||slot==='single'&&(scheduled||bookRun)&&!follow)&&session.day!==today){
        msg.textContent='A new day has started. Open Mistakes for today’s reviews.';
        button(msg,'exit','Back to mistakes',backToMistakes);return;
      }
      if(session.catchUp&&session.catchUp.account!==window.ClassCloud?.code)return home();
      if(hint.open)markHint();
      const prior=sceneProgress();
      let confirmed=false;
      if(follow){
        const priorDay=scheduled?reviewFor(id)?.day:undefined;
        if(!window.GuestFollowUp.record(state,id,index,today,correct,!!scheduled,session.hintUsed)){
          msg.textContent='This review has changed. Return home to see the current plan.';return;
        }
        if(scheduled&&Number.isInteger(priorDay))
          window.CSMetrics?.delayedCheckResult(priorDay,today,correct,session.hintUsed);
      }else{
        if(scheduled&&(reviewFor(id)?.status!=='due'||
           !recall.sameOperation(id,state.reviews?.[id]?.sourceItem,index))){home();return;}
        // A due review in Mistakes can supply the same fresh evidence as
        // a Daily prompt. Check before recording the example as seen.
        const mistakeReview=scheduled&&assessed&&!session.optional&&(slot==='single'||slot==='scheduled');
        if((slot==='daily'&&!session.catchUp)||
            session.day===today&&(bookRun||mistakeReview||topicRun&&(topicCheck||scheduled))){
          confirmed=window.ChapterReview?.confirm(state,id,index,today,correct,session.hintUsed,topics);
        }
        // A new miss can reopen a previously resolved chapter check. Save
        // its outgoing evidence before assess clears wins or recent rotates.
        window.GuestRecall.remember(state,id,index,correct,peer?8:slot==='daily'?1:session.optional?4:2,code,today);
        const repeat=!scheduled&&state.checkSeen?.[id]?.includes(index)&&recall.pendingCheck(state,id,index);
        window.ChapterReview?.note?.(state,id,index);
        if(assessed&&(!repeat||!correct))recall.assess(state,id,index,correct,session.hintUsed);
        state.recent[id]=index;
        state.tries[id]=(state.tries[id]||0)+1;
        // Keep a new miss in the book, but never restart a waiting or due
        // schedule from optional flashcard practice.
        if(!session.optional&&!(slot==='apply'&&reviewFor(id,index)?.due!=null)){
          const priorDay=scheduled?reviewFor(id)?.day:undefined;
          const recorded=window.GuestRecall.record(state,id,index,today,correct,!!scheduled,session.hintUsed);
          if(scheduled&&recorded&&Number.isInteger(priorDay))
            window.CSMetrics?.delayedCheckResult(priorDay,today,correct,session.hintUsed);
          if(correct)state.passed[id]=true;
        }
      }
      if(choice&&!correct&&Number.isInteger(id))
        window.PromptDraft?.recordChoice?.(choiceRef(session,pos,id,index,item),answer,correct);
      clearDraft?.();
      if(scheduled){
        session.reviewed=true;
        if(state.reviewHints)delete state.reviewHints[id];
      }
      const daily=slot==='daily'||session.catchUp?.target===today;
      if(slot==='daily'||session.catchUp){
        if(!dailyAnswers.has(session))dailyAnswers.set(session,[]);
        dailyAnswers.get(session)[pos]={id,index,answer,correct,hintUsed:session.hintUsed};
      }
      if(daily||session.catchUp){
        session.history??=[];
        session.history[pos]={id,index,correct,scheduled:!!scheduled};
        if(!pos&&session.target)session.history[pos].total=session.target;
        if(typeof session.hintUsed==='boolean')session.history[pos].hintUsed=session.hintUsed;
      }
      if(slot!=='daily'&&!follow&&!peer&&Number.isInteger(id))(session.variants??={})[id]=index;
      results.push(correct);
      if(slot==='scheduled'&&trimReviewBatch(dueNow(),today)){
        progress.max=ids.length;
        counter.textContent=(pos+1)+' / '+ids.length;
      }
      progress.value=results.length+Number(!!session.catchUp);
      if(results.length===ids.length){
        if(daily&&!state.days.includes(today)){
          // P0-9 metrics: once, when today first becomes complete
          // (including a catch-up round targeting today).
          window.CSMetrics?.dailyComplete(results.filter(Boolean).length);
          state.days=[...state.days,today].slice(-90);
          trimRecaps();
          if(session.history.filter(Boolean).length===ids.length)state.logs[today]=session.history;
        }
        if(slot==='extra')state.tries.bonus=(state.tries.bonus||0)+1;
      }
      rememberScenes(prior);
      save();form.remove();feedback(answer,code,confirmed);
      if(session.catchUp&&results.length===3)window.WeeklyGoal.complete(session.catchUp);
    };
    if(!choice&&matchMedia('(pointer:fine)').matches)a.focus({preventScroll:true});
  }
  function advance(){
    if(!session.cards&&(slot==='daily'||session.catchUp)&&session.day!==day()){expireDaily?.();return;}
    if(session.catchUp&&session.cards){
      const {catchUp}=session;
      if(catchUp.today!==day()||!session.results.length)return home();
      session={catchUp,day:catchUp.today,title:catchUp.title,ids:catchUp.ids,variants:catchUp.variants,
        cards:false,pos:0,results:[],optional:true};
      save();show();return;
    }
    if(slot==='apply'){
      delete state.sessions.apply;save();
      if(applyingFromMistakes())return backToMistakes();
      return fromGoalReview?backToToday():backToDeck();
    }
    if(slot==='single'){
      delete state.sessions.single;save();
      if(fromGoalReview)return backToToday();
      return returnFromSingle();
    }
    session.pos++;delete session.item;delete session.hintUsed;delete session.reviewed;
    pinDailyItem();
    save();show();
  }
  function finish(panel){
    const {ids,results,cards}=session;
    if(session.catchUp){
      const end=add(panel,'article','end');
      art(end,'summit');
      add(end,'h2','',session.title+' · Complete');
      add(end,'p','',results.filter(Boolean).length+' of 3 correct · Flashcard reviewed');
      window.WeeklyGoal.result(end,session.catchUp,{add,button,home});
      return;
    }
    const unlock=slot==='daily'&&state.guide==='daily'&&state.days.length===1&&
      (plannedDay(session.day)?.week===1||ids.every(id=>Number.isInteger(session.variants?.[id])))&&!assignmentState()?.draft&&!latestVersion();
    if(slot==='daily'&&state.guide==='daily')delete state.guide;
    const missed=ids.filter((_,i)=>!results[i]);
    delete state.sessions[slot];save();
    const end=add(panel,'article','end');rewardPicture(end,missed.length?'sprout':'summit');
    if(slot==='cardGoal'){
      const title=add(end,'h2'),summary=add(end,'p');
      goalActions(end,actions=>{
        const done=state.days.includes(day());
        title.textContent=done?'Both goals complete!':'Flashcard complete';
        const size=state.sessions.daily?.ids.length||skillPlan(day(),false).ids.length;
        summary.textContent=(done?'2 / 2 goals':size?'1 / 2 goals':'1 / 1 goal')+' · '+
          (missed.length?'Try this card again tomorrow.':'You recalled the idea.');
        if(!done&&size)button(actions,'primary',(state.sessions.daily?'Resume':'Start')+
          (size<3?' daily practice':' daily three'),()=>start('daily'));
        if(!done||!offerDailyFix(actions))button(actions,done?'primary':'exit','Back to today',backToToday);
      });
      return;
    }
    if(cards)return cardFinish(end,ids,missed);
    add(end,'h2',unlock?'unlocked':'',unlock?'Weekly review unlocked!':
      slot==='daily'&&todayCard(day()).done?'Both goals complete!':missed.length?'Round complete':'All correct');
    // Corrections preserve the original score. Show the weekly receipt
    // only after the second goal, including a goal from another device.
    add(end,'p','',ids.length-missed.length+' of '+ids.length+' correct'+
      (slot==='daily'||slot.startsWith('skills-')&&!session.optional?' on the first try':session.optional?' · Schedule unchanged':''));
    const pick=teacherPicks.get(session);
    if(slot==='daily'&&pick&&results[ids.indexOf(pick.id)])paperCheck(end,pick.id,pick.returnedDay,'finish',pick.paper,pick.number);
    if(slot==='daily'&&!pick){
      const focus=dailyFocus();
      const item=session.history?.find(row=>row?.correct&&Number.isInteger(row.id)&&(focus?row.id===focus.id:row.scheduled));
      if(item&&typeof item.hintUsed==='boolean'){
        const box=add(end,'div','paper-check check-finish'+(item.hintUsed?'':' checked'));
        add(box,'strong','',operationTitle(item.id,item.index));
        const due=item.scheduled&&reviewFor(item.id,item.index)?.due;
        const next=Number.isInteger(due)?' · Next review '+nextDate(due):'';
        add(box,'span','',(item.hintUsed?'Correct with a hint':'Recalled without a hint')+next);
      }
    }
    // Put the next lesson before the optional rating and authoring tools
    // in both visual order and keyboard navigation.
    if(unlock){
      const d=session.day;
      add(end,'p','','You can now tap a date on your home page to review your answers.');
      goalActions(end,actions=>{
        if(!offerDailyFix(actions))button(actions,'primary','Review my answers',()=>openDay(d,'daily',{fromResults:true}));
      });
    }else if(slot==='daily')goalActions(end,actions=>{
      if(todayCard(day()).done)end.querySelector('h2').textContent='Both goals complete!';
      roundActions(actions,missed);
    });
    else roundActions(end,missed);
    if(slot==='daily')watchDaily(end);
    const activity=slot==='daily'?'daily':'practice';
    const ratingId=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
    // These ratings are anonymous, so a test entry could never be separated
    // from genuine class feedback once submitted.
    if(!window.ClassCloud?.previewStudent)window.RoundRating.mount(end,{activity,cloud:!!window.ClassCloud,submit:async(stars,comment)=>{
      if(window.ClassCloud)return window.ClassCloud.rate(ratingId,activity,stars,comment);
      const original=state.ratings||[];
      const date=new Date(day()*86400000).toISOString().slice(0,10);
      state.ratings=[...original,{id:ratingId,activity,day:date,stars,comment}].slice(-60);
      if(!save()){state.ratings=original;throw Error();}
    }});
    if(!ids.some(id=>Number.isInteger(id)&&id>=24)){
      const completed=window.StudioRound.items(topics,{...session,slot});
      window.StudioRound.mount(end,completed,{
        edit:r=>studioFromRound('#studio/improve/'+r.skill+'/'+r.index),
        create:r=>studioFromRound(r?'#studio/build/'+Math.floor(r.skill/4):'#studio')
      });
      if(profiles.cloud)queueMicrotask(()=>studio.suggest(end,state,studioFromRound,completed));
    }
  }
  // A second device can finish the other goal while a rating is being
  // typed. Leave the score, rating form and its submit handler mounted.
  const goalResults=new WeakMap();
  function goalActions(end,render){
    function draw(host){
      if(profiles.cloud&&state.days.includes(session.day)&&Number.isInteger(state.goalCards?.[session.day])){
        window.WeeklyGoal?.completion?.(host,session.day,add);
      }
      render(host);
    }
    if(!profiles.onOtherGoal)return draw(end);
    const actions=add(end,'div','goal-actions');
    draw(actions);
    goalResults.set(end,()=>{
      const focused=actions.contains(document.activeElement)?document.activeElement.textContent:null;
      actions.replaceChildren();
      draw(actions);
      if(focused!==null){
        const buttons=[...actions.querySelectorAll('button:not([hidden])')];
        (buttons.find(b=>b.textContent===focused)||buttons[0])?.focus({preventScroll:true});
      }
    });
  }
  function acceptOtherGoal(apply){
    if(!topics||!persistent||!profiles.cloud||previewOnly||homeworkOpen||homePaper?.starting||
        window.G12Homework?.active||document.querySelector('dialog[open]'))return false;
    if(!session){
      if(inActivity()||mode!=='skills'||!['','#today'].includes(location.hash)||
          renderedDay!==day()||!app.querySelector('.intro'))return false;
      const y=window.scrollY;
      if(!apply(state,null))return false;
      home();window.scrollTo(0,y);
      return true;
    }
    // Apply to the live state only. Reopening the lesson would lose the
    // displayed explanation, an unchecked choice or the back of a card.
    if(!['daily','cardGoal'].includes(slot)||session.catchUp||session.optional||
        session.day!==day()||!app.querySelector('.lesson'))return false;
    const update=goalResults.get(app.querySelector('.lesson > .end'));
    if(session.pos===session.ids.length){
      // The results page still owns the finished lesson after finish()
      // removes it from the list of resumable sessions.
      if(!update||state.sessions[slot])return false;
    }else if(state.sessions[slot]!==session)return false;
    if(!apply(state,slot))return false;
    update?.();
    return true;
  }
  // Once both goals are done, offer an optional correction of the actual
  // misses. Keep results and any unfinished rating mounted behind the dialog.
  function offerDailyFix(end){
    const d=day();
    if(!persistent||d!==session.day||state.sessions.daily||!todayCard(d).done||!state.days.includes(d))return false;
    const rows=recapRows(d),scope=plannedDay(d)?.scope||state;
    if(!rows||rows.some(r=>!inCourse(scope,r.id)))return false;
    const missed=rows.filter(r=>!r.correct);
    const left=()=>missed.filter(r=>!corrected(r)).length;
    if(!left())return false;
    const box=add(end,'div','end-fix');
    const message=add(box,'div','end-fix-note');
    message.setAttribute('role','status');
    const retry=button(box,'primary','',()=>{
      if(day()!==d||!left())return backToToday();
      openDay(d,'fix',{fromResults:true,onReturn(){
        if(box.isConnected)refresh();
      }});
    });
    const back=button(box,'exit','Back to today',backToToday);
    function refresh(){
      const n=left();
      const count=missed.length-n;
      message.textContent=count?count+' of '+missed.length+' corrected · Original score kept':'Optional · Your score stays the same';
      retry.textContent=n?'Retry '+n+' missed question'+(n===1?'':'s'):'Back to today';
      retry.setAttribute('aria-haspopup',n?'dialog':'false');
      back.hidden=!n;
    }
    refresh();
    return true;
  }
  function topicResults(end,missed){
    const owner=state,round=session,key=slot;
    const rows=[];
    for(const id of missed){
      const index=round.variants?.[id],skill=skillFor(id),item=skill?.items?.[index];
      // Older rounds can lack a question reference. A homework follow-up
      // is only recoverable while its original miss belongs to this version.
      if(!Number.isInteger(index)||!item)continue;
      if(!Number.isInteger(id)&&!reviewFor(id)?.misses?.some(m=>m.index===index))continue;
      rows.push({id,index,skill,item,correct:false,number:round.ids.indexOf(id)+1});
    }
    const valid=()=>end.isConnected&&owner===state&&round===session;
    if(rows.length){
      const list=add(end,'div','end-reviews');
      for(const row of rows){
        const opener=button(list,'end-retry','',()=>{
          if(!valid())return;
          window.GoalRecap.open({
            date:'Practice · Q'+row.number,practice:true,focus:'fix',rows:[row],
            pending:r=>pendingPrompt(r),
            terms,check,corrected,marks:marks(),draft:retryDraft(round.day),
            backLabel:'Back to results',closed:refresh,quickCheck:recapCheck,
            record:(r,right,code)=>valid()&&saveCorrection(r,right,code,round.optional?4:2)
          });
        });
        opener.setAttribute('aria-haspopup','dialog');
        const label=add(opener,'div');
        add(label,'strong','','Q'+row.number+' · '+row.skill.name);
        const due=reviewFor(row.id,row.index)?.due;
        if(Number.isInteger(due))add(label,'small','','Next review · '+when(due));
        const action=add(opener,'b');
        function refresh(){
          const fixed=corrected(row);
          action.textContent=fixed?'Corrected ✓':'Retry ›';
          opener.setAttribute('aria-label',(fixed?'View solution':'Retry original question')+' · Q'+row.number+' · '+row.skill.name);
        }
        refresh();
      }
    }
    // A mixed round has no single topic to resume. Keep corrections here
    // and return to the launcher without starting another set.
    if(key==='extra'||key==='review'){
      if(fromGoalReview)return button(end,'primary','Back to today',backToToday);
      if(mode==='mistakes')return button(end,'primary','Back to mistakes',backToMistakes);
      button(end,'primary','Back to practice',()=>{
        openTab('skills');home();
        const target=key==='extra'&&app.querySelector('.more-practice');
        if(!target)return revealBook();
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'center'});
      });
      return;
    }
    const topic=Math.floor(round.ids[0]/4);
    // Exact corrections update the book. Similar questions are optional
    // practice and cannot replace a score, a missed original or a review.
    const variants=round.optional?{}:window.ChapterReview.similar(state,topics,rows,day());
    const ids=missed.filter(id=>Number.isInteger(variants[id]));
    if(ids.length)button(end,'primary',ids.length===1?'Try a similar question':'Try '+ids.length+' similar questions',()=>{
      if(valid())rebuildSession(key,ids,'Review',[],false,true,variants);
    });
    const explain=!missed.length&&!round.optional&&topic>=6&&topic<15;
    if(explain)window.NetworkExplain.offer(end,{state,save,today:day,add,button},topic);
    const back=fromGoalReview||!currentTopic(topic);
    button(end,ids.length||explain?'exit':'primary',back?'Back to today':'Back to practice',back?backToToday:()=>choosePractice(topic));
  }
  function roundActions(end,missed){
    if(slot.startsWith('skills-')&&(missed.length||session.optional))return topicResults(end,missed);
    if(session.optional){
      if(slot==='extra'||slot==='review')return topicResults(end,missed);
      button(end,'primary',fromGoalReview?'Back to today':'Back to practice',home);return;
    }
    if(missed.length){
      const follow=add(end,'div','end-reviews');
      for(const id of missed){
        const index=session.history?.find(q=>q?.id===id)?.index??session.variants?.[id];
        const item=reviewFor(id,index);
        if(!item)continue;
        const row=add(follow,'div');
        add(row,'strong','','Q'+(session.ids.indexOf(id)+1)+' · '+operationTitle(id,index));
        add(row,'span','',Number.isInteger(item.due)?'Next review · '+when(item.due):when(item.due));
      }
    }
    if(slot==='daily'&&!todayCard(day()).done){
      button(end,'primary','Next · One flashcard',startGoalCard);
      button(end,'exit','Back to today',backToToday);
      return;
    }
    if(slot==='daily'&&missed.length&&offerDailyFix(end))return;
    if(slot==='focus'){
      const outstanding=missed.filter(id=>!state.passed[id]);
      if(outstanding.length)button(end,'primary','Try '+outstanding.length+' more',()=>{
        rebuildSession('focus',outstanding,session.title);
      });
      button(end,outstanding.length?'exit':'primary','Back to today',home);
      return;
    }
    if(slot.startsWith('skills-'))return topicResults(end,missed);
    if(missed.length)button(end,'primary','Practise '+missed.length+' now',()=>{
      const k=slot==='daily'||slot==='scheduled'||slot==='extra'?'review':slot;
      // Reuse only the homework follow-up identifiers. A quick review of a
      // regular skill should ask a fresh question. Exact retries live in Mistakes.
      const frozen=Object.fromEntries(missed.filter(id=>followSkills.has(id)&&session.variants?.[id]!==undefined)
        .map(id=>[id,session.variants[id]]));
      rebuildSession(k,missed,'Review',[],false,true,frozen);
    });
    const goHome=slot==='daily'||fromGoalReview;
    button(end,missed.length?'exit':'primary',goHome?'Back to today':'Back to practice',goHome?backToToday:home);
  }
  function matches(q,answer){
    return ['binary','hex','letter','choice'].includes(q.format)?answer===q.answer:Number(answer)===Number(q.answer);
  }
  function check(q,raw){
    return matches(q,q.format==='choice'?raw:coach.normalise(q,raw));
  }
  const accountNotice='Student account · Sign out on shared devices';
  async function init(){
    try{
      if(boardPath()){
        previewOnly=true;topics=[];route();return;
      }
      const offline=document.getElementById('offline-bank');
      if(offline)topics=JSON.parse(offline.textContent).topics;
      else{
        const res=await fetch('/bank.json',{cache:'no-cache'});
        if(!res.ok)throw Error();
        topics=(await res.json()).topics;
      }
      window.StudioCodes.useBank(topics);
      topics=topics.concat(networks.topics);
      // A class link may be projected. No account or local profile is
      // opened, even when a class session is present in this browser.
      if(skillPath()){previewOnly=true;route();return;}
      const local=window.LocalProfiles;
      persistent=local.open(key);
      if(window.ClassCloud){
        profiles=await window.CloudProgress.open(local,fresh);
        window.ClassGarden?.mount();
        if(profiles.cloud){
          persistent=true;
          storage.textContent=accountNotice;
        }
      }else{
        const exportButton=document.createElement('button');
        exportButton.type='button';exportButton.textContent='Download feedback';
        exportButton.onclick=()=>{
          if(!state.ratings?.length){profiles.alert('No session ratings saved for this profile.');return;}
          const url=URL.createObjectURL(new Blob([JSON.stringify({format:'cs-learning-feedback-v1',ratings:state.ratings})],{type:'application/json'}));
          const a=add(document.body,'a');a.href=url;a.download='CS-feedback.json';a.click();a.remove();
          setTimeout(()=>URL.revokeObjectURL(url),60000);
        };
        document.querySelector('#profiles').append(exportButton);
      }
      if(!persistent)storage.textContent='Practice only · No local storage';
      if(read()===false){topics=null;clear();return;}
      if(window.ClassCloud?.g12&&profiles.peek?.()==null)state.chapter=3;
      if(persistent)pythonWorkspace()?.migrate();
      profiles.onOtherGoal?.(acceptOtherGoal);
      profiles.onRefresh?.(()=>{
        if(inActivity()||document.querySelector('dialog[open]'))return false;
        const y=window.scrollY;
        state=fresh();read();home();window.scrollTo(0,y);
        return true;
      });
      let restoreY=null;
      if(!location.hash){
        try{
          const back=JSON.parse(sessionStorage.getItem('cs-return-route')||'null');
          sessionStorage.removeItem('cs-return-route');
          if(back&&/^#[a-z0-9\/-]*$/i.test(back.hash)){
            history.replaceState(history.state,'',back.hash);
            if(Number.isFinite(back.y))restoreY=back.y;
          }
        }catch{}
      }
      route();
      if(restoreY!==null)window.scrollTo(0,restoreY);
    }catch(error){
      const update=error?.code==='bank-update';
      if(window.ClassCloud?.code){
        // LocalProfiles opened before account restoration. Its switcher
        // and guest code do not belong on an interrupted account screen.
        document.querySelector('#profile')?.remove();
        storage.textContent=accountNotice;
      }
      topics=null;clear();add(app,'p','loading',update?
        'Your saved questions need a newer version. Reload this page to continue. Your progress is unchanged.':
        'Could not open practice. Check your connection.');
      button(app,'primary',update?'Reload questions':'Retry',()=>location.reload());
      if(window.ClassCloud?.code)button(app,'exit','Sign out',async()=>{
        const code=window.ClassCloud.code;
        if(window.G12Homework?.hasPending?.(code)&&
          !window.confirm('Signing out will discard unsynced G12 answers in this tab. Sign out anyway?'))return;
        window.G12Homework?.clearPending?.(code);
        window.PromptDraft?.clear();
        await window.ClassCloud.logout('student');location.reload();
      });
    }
  }
  const inActivity=()=>!!(session||homeworkOpen||app.querySelector('.lesson,.first-answer,.oop-space'));
  function studyMap(resume){
    const model=window.MasteryMap.buildGuest(state,topics,i=>networks.notesChapter(null,i),recall);
    const today=day();
    if(state.chapterChecks)for(const node of model.nodes){
      const first=window.ChapterReview?.duePractice(state,node.topicIndex,topics,today)||
        window.ChapterReview?.practice(state,node.topicIndex,topics,today);
      if(first?.name)node.reviewSkill=first.name;
    }
    const scope=state.chapter===3?state:plannedDay(today)?.scope||state;
    return window.MasteryMap.guestCourse(model,networks.notesChapter(scope.chapter),resume);
  }
  function openMap(){
    // clear() releases the home view, including its teacher focus. Reserve
    // the same Daily questions before leaving that view.
    const opened=day();
    const reserved=state.sessions.daily?.day===opened?state.sessions.daily:
      state.days.includes(opened)?null:skillPlan(opened,false);
    clear();session=null;reset.hidden=true;homeworkOpen=false;renderedDay=day();
    document.title='Mastery map · CS Learning';
    const bar=add(app,'div','head');
    button(bar,'exit','‹ Home',()=>{location.hash='#today';});
    if(window.EvidenceSignal)window.EvidenceSignal.legend(app);
    window.MasteryMap.render(app,studyMap(continuation(opened)),{
      add,button,
      onChapterCheck:(host,chapter,refresh)=>window.ChapterRound?.mount(host,{
        chapter,topics,state,add,button,save,day,terms,networks,coach,check:matches,review:returnToBook,profile:profileKey,
        pending:pendingOutsideCheck,
        changed:()=>refresh(studyMap(continuation(day()))),
        daily:today=>today===opened?reserved:state.sessions.daily?.day===today?state.sessions.daily:
          state.days.includes(today)?null:skillPlan(today,false)
      }),
      // Chapter headings are in-map anchors; picking one returns to the
      // existing chapter practice view (old #chapter-N/#g12 links and
      // the heading dialog keep working during the migration).
      // Drilldown: chapter expands topics; topic starts its practice.
      onPickTopic:(node,probe)=>{if(probe)return Number.isInteger(node.topicIndex);
        openPathTopic(node);}});
  }
  function route(){
    if(!topics)return;
    document.querySelector('dialog.warmup-panel[open]')?.close();
    if(boardPath()){
      if(!previewOnly){location.reload();return;}
      document.body.classList.add('skill-preview');
      document.title='Topic review · CS Learning';
      app.replaceChildren();reset.hidden=true;
      const id=/^#topic\/([a-z]+)$/.exec(location.hash)?.[1];
      window.TopicBoard.mount(app,{id,add,button,showList:location.hash==='#topic'});
      return;
    }
    if(previewOnly&&(!skillPath()||!topics.length)){location.reload();return;}
    document.body.classList.toggle('skill-preview',skillPath());
    if(skillPath()){openWarmup(true);return;}
    if(location.hash==='#map'&&window.MasteryMap){openMap();return;}
    if(location.hash==='#confusable'&&window.Confusable){
      clear();session=null;reset.hidden=true;homeworkOpen=false;renderedDay=day();
      document.title='Easily confused pairs · CS Learning';
      window.Confusable.render(app,{exitLabel:'‹ Flashcards',
        onExit:()=>{location.hash='#flashcards';}});
      return;
    }
    const bank=/^#past-papers(?:\/(9618_[sw]\d{2}_[1-4][1-3]_q[1-9]\d?))?$/.exec(location.hash);
    // The guest bundle ships no PastPapers module; signed-out visitors still
    // get openBank's sign-in panel instead of silently landing on Today.
    if(bank&&(!profiles.cloud||window.PastPapers)){
      const source=history.state?.bankFrom;
      const chapter=history.state?.bankChapter;
      if(profiles.cloud&&profiles.peek?.()==null&&chapter&&networks.labelFor(chapter)){
        if(chapter===1)delete state.chapter;else state.chapter=chapter;
      }
      return openBank(bank[1],['mistakes','practice'].includes(source)?source:'today');
    }
    const weeklyLink=/^#weekly\/(g11|g12)\/(20\d\d-w(?:[2-9]|[1-4]\d|5[0-3]))$/.exec(location.hash);
    if((location.hash==='#weekly'||weeklyLink)&&window.WeeklyStudent){
      const grade=window.ClassCloud.g12?'g12':'g11';
      if(profiles.cloud)openWeekly(!weeklyLink?null:grade===weeklyLink[1]?weeklyLink[2]:'wrong-class');
      else{
        clear();session=null;reset.hidden=true;homeworkOpen=true;
        const panel=add(app,'section','hw-panel');
        add(panel,'h1','',weeklyLink?weeklyLink[1].toUpperCase()+' · Week '+weeklyLink[2].split('-w')[1]:'Weekly assignments');
        button(panel,'primary','Sign in to open homework',()=>document.getElementById('profile').click());
        teacherEntry(panel);
        button(panel,'exit','‹ Today',()=>leaveHomework(false));
      }
      return;
    }
    if(['#homework','#papers','#g12-homework'].includes(location.hash)||
        location.hash==='#short-answers'&&window.ClassCloud?.g12){
      const g12=window.G12Homework&&(profiles.cloud?window.ClassCloud.g12:location.hash==='#g12-homework');
      const target=g12?'#g12-homework':'#homework';
      // Replace aliases and wrong-grade links in place. Pushing here makes
      // browser Back redirect to the very assignment the student just left.
      if(location.hash!==target)history.replaceState(null,'',target);
      if(g12)openG12();else openPapers();
      return;
    }
    if(location.hash==='#g12-examples'&&window.G12Recall){
      state.chapter=3;mode='skills';home();
      const shelf=app.querySelector('.recall-list');
      if(shelf){
        shelf.open=true;
        shelf.scrollIntoView({block:'start'});
      }
      return;
    }
    if(location.hash==='#g12-flashcards'){
      state.chapter=3;mode='cards';home();
      app.querySelector('.head')?.scrollIntoView({block:'start'});
      return;
    }
    if(window.OOPPractice&&(location.hash==='#paper-4'||location.hash.startsWith('#paper-4/'))){
      openPython(window.OOPTasks.find(t=>location.hash==='#paper-4/'+t.id)?.id);return;
    }
    if(location.hash==='#g12'||location.hash==='#paper-3'){
      state.chapter=3;mode='skills';home();return;
    }
    if(location.hash==='#explain-it'){
      state.chapter=2;mode='skills';home();
      app.querySelector('.head')?.scrollIntoView({block:'start'});
      return;
    }
    const linked=networks.fromHash(location.hash);
    if(linked){
      // Viewing a chapter link alone must never consume an account import.
      if(linked===1)delete state.chapter;else state.chapter=linked;
      mode='skills';home();return;
    }
    if(location.hash==='#review')return openReview();
    if(location.hash.startsWith('#studio')){
      const old=history.state?.studioPage===location.hash?history.state:null;
      openStudio(location.hash,old?.studioSource,old?.studioResult);return;
    }
    if(location.hash.startsWith('#lab')){
      const id=labs.parse(location.hash);
      const previous=history.state?.labTarget===location.hash?history.state:null;
      openLab(id??null,previous?.labFrom,previous?.labView,window.LabLessons.decode(location.hash));return;
    }
    const ref=cases.parse(location.hash);
    if(ref){openCase(ref.mode,ref.id,history.state?.caseFrom||'skills',history.state?.caseDone===location.hash);return;}
    if(/^#(?:beat-the-ai|examiner)/.test(location.hash)){
      openTab('skills');home();revealBook();return;
    }
    if(location.hash.startsWith('#warmup')){openWarmup();return;}
    if(location.hash.startsWith('#challenge')){openChallenge();return;}
    if(location.hash==='#short-answers'){openHomework();return;}
    if(location.hash==='#paper-file'){openPapers(true);return;}
    if(location.hash==='#week'){
      mode='skills';
      try{history.replaceState(history.state,'','#today');}catch{}
      home();
      if(!document.querySelector('dialog[open]'))openWeek();
      return;
    }
    if(location.hash==='#notes'){
      if(!app.querySelector('.loading'))return;
      home();return;
    }
    mode=location.hash==='#flashcards'?'cards':location.hash==='#mistakes'?'mistakes':location.hash==='#saved'?'saved':'skills';
    if(['#flashcards','#practice','#saved','#mistakes'].includes(location.hash)&&profiles.cloud&&profiles.peek?.()==null){
      const chapter=history.state?.browseChapter??(mode==='cards'?history.state?.flashcardChapter:undefined);
      if(chapter>=2&&networks.labelFor(chapter))state.chapter=chapter;
      else if(chapter===1)delete state.chapter;
    }
    home();
    if(mode==='mistakes'||mode==='saved')revealBook();
    if(mode==='cards'||location.hash==='#practice')app.querySelector('.head')?.scrollIntoView({block:'start'});
  }
  for(const a of document.querySelectorAll('nav a[href*="notes.html"],nav a[href*="park-sample.html"]')){
    a.addEventListener('click',()=>{
      try{sessionStorage.setItem('cs-return-route',
        JSON.stringify({hash:location.hash||'#today',y:window.scrollY}));}catch{}
    });
  }
  window.addEventListener('hashchange',async e=>{
    if(window.WeeklyStudent?.prepareLeave()===false||!window.PaperPack.prepareLeave()){
      if(location.href===e.newURL)history.replaceState(null,'',e.oldURL);
      return;
    }
    // The single-file handout toggles Notes with a CSS fragment. Keep its
    // unfinished question when returning from that overlay.
    if(e.oldURL&&new URL(e.oldURL).hash==='#notes'&&!location.hash)return;
    if(window.G12Homework?.active){
      const ready=await window.G12Homework.prepareLeave();
      if(location.href!==e.newURL)return;
      if(!ready){history.replaceState(null,'','#g12-homework');return;}
    }
    route();
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&topics&&persistent)location.reload();
  });
  window.addEventListener('storage',e=>{
    if(topics&&profiles.cloud&&!window.ClassCloud?.g12&&(!e.key||e.key.startsWith(profileKey()+':paper-v1:'))){
      paperDraft=null;
      if(!inActivity())refreshPapers?.(e.newValue===null);
    }
    if(!topics||!persistent||previewOnly||!profiles.stale(e))return;
    if(inActivity()||document.querySelector('dialog[open]')){profiles.conflict();return;}
    state=fresh();if(read()===false){topics=null;return;}home();
  });
  document.addEventListener('visibilitychange',()=>{
    if(!topics||previewOnly||document.hidden)return;
    // Results keep the lesson mounted. Retire yesterday's receipt in place
    // without discarding a rating or comment after Shanghai midnight.
    if(session&&session.day!==day()&&app.querySelector('.end .week-receipt'))return window.WeeklyGoal?.refresh();
    if(!inActivity()&&!document.querySelector('dialog[open]')){
      if(renderedDay!==day())home();
      else{refreshPapers?.();refreshWeeks?.(true);window.WeeklyGoal?.refresh();}
    }
  });
  init();
})();
