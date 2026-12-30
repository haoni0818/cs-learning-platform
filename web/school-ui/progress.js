'use strict';
window.SkillProgress=(()=>{
  let root,bank,data,wanted,loading,stamp='',filter='all',fromLesson=false,chapterChoice;
  const stages={history:'Revisit',retry:'Correct',pending:'Pending',building:'First pass',verified:'Next-day check passed',retained:'7-day check passed'};
  const visible=()=>root&&!root.hidden&&!el('revision').hidden&&!leaving&&role==='student'&&!document.hidden;
  const add=(p,tag,cls='',value)=>{
    const n=document.createElement(tag);n.className=cls;
    if(value!=null)n.textContent=value;
    p.append(n);return n;
  };
  const div=(p,cls)=>add(p,'div',cls);
  function button(p,cls,label,fn){
    const b=add(p,'button',cls,label);b.type='button';b.onclick=fn;return b;
  }
  const paper=id=>navigation.describe(bank.get(id)||{id}).label;
  const calendar=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  const date=d=>{const t=new Date(d+'T00:00:00Z');return Number.isNaN(t.getTime())||t.toISOString().slice(0,10)!==d?'—':calendar.format(t);};
  const points=e=>e.score+'/'+e.max_marks;
  function score(parent,e){
    const parts=e.basis==='parts'?(Array.isArray(e.parts)?e.parts.filter(p=>p&&typeof p==='object'):[]):[e];
    for(const part of parts){
      parent.append(' · ');
      add(parent,'span','gp-point',(part.part||'Full question')+' '+points(part));
    }
  }
  const due=t=>!!t?.due&&!!t?.target;
  const retry=t=>t?.stage==='retry'||(t?.stage==='history'&&t.history?.weak);
  const earned=t=>['verified','retained'].includes(t?.stage);
  const filters={all:['All',()=>true],due:['Ready',due],retry:['To review',retry],earned:['Rechecked',earned]};
  const rank=t=>due(t)?0:retry(t)?1:t.stage==='pending'?2:t.stage==='history'?3:t.next_on?4:5;
  const name=t=>window.StudyPlan.topicName(t.topic);
  function mount(p){root=p;}
  function ready(catalog){bank=catalog;if(visible())open();}
  function show(topic,source){if(source==='chapter')chapterChoice=1;wanted=topic;fromLesson=source==='chapter';filter='all';window.StudyPlan.go('progress');}
  function notice(text){
    let msg=root.querySelector('.gp-note');
    if(!msg){msg=add(root,'div','gp-note');msg.setAttribute('role','status');root.prepend(msg);}
    msg.textContent=text;
  }
  function open(){
    if(!visible())return;
    if(!data)notice('Loading progress…');
    if(bank)refresh();
  }
  async function refresh(){
    if(!visible()||!bank)return;
    if(loading){loading.again=true;return;}
    const job=loading={};
    try{
      const value=await api('/v1/transfer?activity=true');
      if(!visible())return;
      if(!value||typeof value!=='object'||!Array.isArray(value.topics)||
         !value.summary||typeof value.summary!=='object')throw new Error('Malformed progress response');
      value.topics=value.topics.filter(t=>t&&typeof t==='object');
      const next=JSON.stringify(value);
      root.querySelector('.gp-note')?.remove();
      if(stamp!==next||wanted){data=value;render();stamp=next;}
    }catch{if(visible())notice('Reconnecting to your progress…');}
    finally{loading=null;if(job.again)refresh();}
  }
  async function start(t,b){
    if(!visible()||!t.target||b.disabled)return;
    const hadFocus=document.activeElement===b;
    b.disabled=true;
    try{
      const value=await api('/v1/transfer?activity=true');
      if(!visible()||!b.isConnected)return;
      const current=value.topics.find(x=>x.topic===t.topic);
      if(current?.target?.question_id!==t.target.question_id||current.stage!==t.stage){
        data=value;stamp=JSON.stringify(value);render();notice('Progress changed. Choose a question again.');return;
      }
      window.StudyMap.guide(t.topic,current.target,false,true);
      await navigation.openPractice(null,current.target.question_id);
    }catch{if(visible())notice('Question unavailable. Try again later.');}
    finally{
      b.disabled=false;
      if(hadFocus&&document.activeElement===document.body&&b.isConnected&&visible())
        b.focus({preventScroll:true});
    }
  }
  const checkedName={first:'First try',retry:'Corrected',pending:'Try again',unseen:'Not started'};
  const examiner={teacher:'Teacher',ai:'AI practice',history:'Past work',memory:'Reviewed record'};
  const icon=(p,key)=>add(p,'i','ti ti-'+key).setAttribute('aria-hidden','true');
  const count=(n,word)=>n+' '+word+(n===1?'':'s');
  function heading(p,label,part){
    const row=div(p,'gp-heading');
    add(row,'h3','',label);if(part)add(row,'span','',part);return row;
  }
  function recall(topic,skill,extra=false){
    window.StudyPlan.tab('recall',{topic,skill,extra,fromProgress:true});
  }
  function goToSet(unit,network=false){
    if(network)return window.StudyPlan.tab('chapter2',{unit,fromProgress:true});
    window.StudyPlan.tab('chapter1',{unit,fromProgress:true});
  }
  function suggested(activity){
    const topics=Array.isArray(activity.topics)?activity.topics:[];
    for(const t of topics){
      const s=(Array.isArray(t?.skills)?t.skills:[]).find(k=>k?.check?.status==='pending');
      if(s&&window.QuickCheck)return ['From your teacher',s.label,'One new question on a skill you corrected.','Start check',()=>window.QuickCheck.open(s.check)];
    }
    const n=activity.next;
    const other=activity.networks?.next?activity.networks:null;
    if(other?.active&&(other.next.resumed||n?.kind!=='recall')){
      const j=other.next;
      return ['Chapter 2',j.skill,j.title+' · Question '+(j.step+1)+' of '+j.count,
        j.resumed?'Continue set':j.unit===10?'Start challenge':'Start set',()=>goToSet(j.unit,true)];
    }
    const exam=data.topics.find(t=>due(t)&&bank.has(t.target.question_id));
    const spot=n?topics.find(t=>t?.topic===n.topic):null;
    if(n?.kind==='recall'){
      const worked=Array.isArray(spot?.skills)?spot.skills[n.skill]:undefined;
      const why=worked?.review?.source==='daily'?'You missed this in the daily three.':worked?.state==='retry'?'You corrected this in practice.':'This skill is due for review.';
      return [other?.active?'Review due · Chapter 1':'Review due',n.label,why+' Try a fresh question from memory.','Review one question',()=>recall(n.topic,n.skill)];
    }
    if(n?.kind==='chapter'&&spot&&Array.isArray(spot.skills)&&spot.skills[n.skill]?.state==='pending'&&n.unit!==7)
      return ['Try again',n.label,'Pick up the step you missed in '+name(spot)+'.','Try again',()=>goToSet(n.unit)];
    if(exam){
      return ['Past papers',name(exam),'A fresh exam question is ready for your '+(exam.stage==='verified'?'7-day':'next-day')+' check.',
        'Start check',b=>start(exam,b)];
    }
    if(n?.kind==='chapter'&&(spot||n.unit===7)){
      const mixed=n.unit===7,checked=spot?.checked&&typeof spot.checked==='object'?spot.checked:{},started=mixed?(Number.isFinite(activity.mixed?.passed)?activity.mixed.passed:0):(Number.isFinite(checked.first)?checked.first:0)+(Number.isFinite(checked.retry)?checked.retry:0);
      const where=mixed?'Mixed challenge':name(spot);
      return [mixed?'Mixed challenge':'Chapter 1',n.label,where+' · Question '+(started+1)+' of '+(mixed?(Number.isFinite(activity.mixed?.total)?activity.mixed.total:'—'):(Number.isFinite(checked.total)?checked.total:'—')),
        started?'Continue set':mixed?'Start challenge':'Start set',()=>goToSet(n.unit)];
    }
    if(n?.kind==='cards'&&spot){
      return ['Self-review',name(spot),'A short round of flashcards is due.','Review cards',()=>window.Community.reviewDue()];
    }
    const retryPaper=data.topics.find(t=>retry(t)&&bank.has(t.target?.question_id));
    if(retryPaper)return ['Past papers',name(retryPaper),'Revisit a question where you lost marks.','Review question',b=>start(retryPaper,b)];
    return ['Chapter 1','All sets complete','Try a past paper to see how these skills transfer.','Explore questions',()=>window.StudyPlan.go('map')];
  }
  function showNext(p,activity){
    const hero=div(p,'gp-hero'),copy=div(hero,'gp-copy');
    const [label,title,hint,cta,action]=suggested(activity);
    add(copy,'small','','Up next · '+label);
    add(copy,'h2','',title);
    add(copy,'p','',hint);
    const b=button(copy,'gp-start',cta,()=>action(b));icon(b,'arrow-right');
    const art=add(hero,'img','gp-art');art.src='/ui/sprout.svg';art.alt='';
  }
  function focusWhenReady(node){
    requestAnimationFrame(()=>{
      if(!visible()||!node.isConnected)return;
      node.focus({preventScroll:true});
      node.scrollIntoView({block:'nearest'});
    });
  }
  function topicDetails(panel,t,expanded,network=false){
    const details=add(panel,'details','gp-unit');
    details.dataset.unit=(network?'net-':'')+t.unit;
    const row=add(details,'summary','');
    if(!Array.isArray(t.skills))t={...t,skills:[]};
    t.skills=t.skills.filter(x=>x&&typeof x==='object');
    if(!t.checked||typeof t.checked!=='object')t={...t,checked:{first:0,retry:0,pending:0,total:0}};
    if(!t.cards||typeof t.cards!=='object')t={...t,cards:{seen:0,known:0}};
    const states=t.skills.map(x=>x.state);
    const passed=(Number.isFinite(t.checked.first)?t.checked.first:0)+(Number.isFinite(t.checked.retry)?t.checked.retry:0);
    const label=add(row,'span','gp-unit-name',t.title||name(t));
    const dueHere=t.skills.some(x=>x.review?.status==='due');
    if(t.skills.some(k=>k.check?.status==='pending'))add(label,'small','gp-reminder','Teacher follow-up');
    else if(dueHere||t.checked.pending)add(label,'small','gp-reminder',t.checked.pending?'Try again':'Review due');
    const track=add(row,'span','gp-dots');
    track.setAttribute('aria-hidden','true');
    for(const state of states)add(track,'i','gp-'+state);
    add(row,'span','gp-tally',passed+' / '+t.checked.total);
    icon(row,'chevron-down');
    const body=div(details,'gp-lines');
    for(const skill of t.skills){
      const line=div(body,'gp-skill');
      const text=div(line,'');
      add(text,'strong','',skill.label);
      const r=skill.review;
      if(r){
        const extra=r.status==='kept'?'3 reviews passed':r.status==='due'?'Review due':r.due_on?'Next review '+date(r.due_on):'';
        add(text,'small','',(r.source==='daily'?'Daily three':'Mistakes')+' · '+extra);
      }
      if(window.EvidenceSignal)window.EvidenceSignal.badge(line,window.EvidenceSignal.fromState(skill.state),{label:Object.hasOwn(checkedName,skill.state)?checkedName[skill.state]:undefined});
      else add(line,'span','gp-state gp-'+skill.state,Object.hasOwn(checkedName,skill.state)?checkedName[skill.state]:'');
      const check=window.QuickCheck&&skill.check;
      if(check){
        const caption={pending:'Start teacher follow-up',passed:'Follow-up correct · View',missed:'Follow-up missed · Review'}[check.status];
        const b=button(text,'gp-skill-link',caption,()=>window.QuickCheck.open(check));
        b.setAttribute('aria-label',caption+' · '+skill.label);
      }
      if(skill.state==='pending'||(r&&(!check||r.status==='due'))){
        const extra=r&&r.status!=='due';
        const act=skill.state==='pending'?'Try again':extra?'Practise again':'Review';
        const trigger=button(text,'gp-skill-link',act,()=>skill.state==='pending'?goToSet(t.unit,network):recall(t.topic,skill.step,extra));
        trigger.setAttribute('aria-label',act+' · '+skill.label);
      }
    }
    const foot=div(body,'gp-skill-foot');
    if(t.cards.seen)add(foot,'small','',t.cards.known+' of '+t.cards.seen+' cards rated “Got it”');
    if(!t.checked.pending)button(foot,'gp-text',passed===t.checked.total?'See solutions':passed?'Continue set':'Start set',()=>goToSet(t.unit,network));
    const match=wanted===t.topic&&fromLesson;
    details.open=match||expanded.has(details.dataset.unit);
    if(match)focusWhenReady(row);
  }
  function activityBlock(first,expanded){
    const network=!!first.networks&&(chapterChoice===2||(!chapterChoice&&first.networks.active));
    const activity=network?first.networks:first;
    const outline=div(root,'gp-notebook');
    const num=v=>Number.isFinite(v)?Math.max(0,Math.trunc(v)):0;
    const tally=v=>v&&typeof v==='object'?v:{};
    const checked0=tally(activity.checked),mixed0=tally(activity.mixed),cards0=tally(activity.cards);
    const checked={first:num(checked0.first),retry:num(checked0.retry),pending:num(checked0.pending),total:num(checked0.total)};
    const m={...mixed0,passed:num(mixed0.passed),total:num(mixed0.total)};
    const cards={...cards0,seen:num(cards0.seen),known:num(cards0.known),missed:num(cards0.missed),due:num(cards0.due),total:num(cards0.total)};
    const chapter=add(outline,'section','gp-summary gp-chapter');
    const number=network?2:1;
    const head=heading(chapter,'Chapter '+number, (checked.first+checked.retry+m.passed)+' / '+(checked.total+m.total)+' passed');
    if(first.networks){
      head.classList.add('gp-choose');
      const switcher=add(head,'select','gp-chapters');
      switcher.setAttribute('aria-label','Chapter progress');
      for(const n of [1,2])add(switcher,'option','','Chapter '+n).value=n;
      switcher.value=number;
      head.firstElementChild.replaceWith(switcher);
      switcher.onchange=()=>{
        chapterChoice=Number(switcher.value);render();
        root.querySelector('.gp-chapters')?.focus({preventScroll:true});
      };
    }
    const key=div(chapter,'gp-legend');
    for(const [category,n,title] of [['first',checked.first,'first try'],['retry',checked.retry,'corrected'],['pending',checked.pending,'to retry']]){
      if(!n)continue;
      const chip=add(key,'span','');
      add(chip,'i','gp-'+category);
      chip.append(n+' '+title);
    }
    if(!key.children.length)add(key,'small','','Open a topic to see the skills in each set.');
    window.EvidenceSignal?.legend(chapter);
    for(const t of (Array.isArray(activity.topics)?activity.topics:[]))if(t&&typeof t==='object')topicDetails(chapter,t,expanded,network);
    const mixed=div(chapter,'gp-mixed');
    icon(mixed,m.finished?'circle-check':m.unlocked?'flag':'lock');
    add(mixed,'strong','','Mixed challenge');
    if(m.unlocked)button(mixed,'gp-text',m.finished?'See solutions':m.passed?'Continue':'Start',()=>goToSet(network?10:7,network));
    else add(mixed,'span','',network?'Finish all nine sets':'Finish all six sets');
    if(m.unlocked)add(mixed,'span','gp-tally',m.passed+' / '+m.total);
    const side=div(outline,'gp-side');
    const box=add(side,'section','gp-summary');
    const title=heading(box,'Flashcards','Self-rated');
    title.lastElementChild.classList.add('gp-solo');
    if(cards.seen){
      const total=div(box,'gp-card-totals');
      add(total,'strong','',cards.known+' Got it');
      add(total,'span','',cards.missed+' Again');
      const rest=cards.due?count(cards.due,'card')+' due.':cards.next_on?'Next review '+date(cards.next_on)+'.':'';
      add(box,'p','gp-caption',cards.seen+' of '+cards.total+' Chapter '+number+' cards seen. '+rest);
    }else add(box,'p','gp-caption','Your ratings here schedule the next review. They never change exam marks.');
    button(box,'gp-text',cards.due?'Review due cards':'Open flashcards',()=>cards.due||network?window.Community.reviewDue(number):window.Community.cardsHome());
    const papers=add(side,'section','gp-summary');
    const marks=data.papers;
    heading(papers,'Past papers');
    if(marks?.latest){
      const e=marks.latest;
      const header=div(papers,'gp-card-totals');
      if(marks.teacher)add(header,'strong','',marks.teacher+' teacher-marked');
      if(marks.ai)add(header,'span','',marks.ai+' AI practice');
      add(papers,'p','gp-caption','One result per question. '+(marks.unmarked?count(marks.unmarked,'question')+' still unmarked.':''));
      const line=div(papers,'gp-recent');
      add(line,'span','',date(e.day)+' · '+paper(e.question_id)+' · '+(Object.hasOwn(examiner,e.source)?examiner[e.source]:'Recorded'));
      add(line,'b','',points(e));
    }else{
      add(papers,'p','gp-caption',marks?.unmarked?count(marks.unmarked,'question')+' without a mark. See My answers for the latest status.':
        'Your first marked question will appear here. Teacher marks and AI practice estimates are shown separately.');
    }
    if(marks?.unmarked||marks?.latest)button(papers,'gp-text','My answers',()=>el('history-link').click());
    else button(papers,'gp-text','Browse papers',()=>el('practice-link').click());
  }
  function step(t){
    if(t.stage==='pending')return 'Your latest attempt has no mark. Check My answers for its status.';
    if(t.stage==='history')return 'Try the original paper again to set a baseline.';
    if(t.stage==='retry')return 'Correct the original first, then try a new question.';
    if(t.stage==='retained')return 'Both checks passed. Explore another topic.';
    if(!t.options.length)return 'No fresh questions. You can revisit old ones without affecting skill checks.';
    const when=t.due?'Ready today':'From '+date(t.next_on);
    return when+' · '+(t.stage==='verified'?'7-day check':'Next-day check')+'. Aim for a pass on your first attempt.';
  }
  function evidence(p,t){
    const box=add(p,'details','gp-proof');
    add(box,'summary','','Evidence & options');
    function line(label,e){
      const row=div(box,'gp-entry');
      add(row,'strong','',label+' · '+(e.day||'Archive'));
      score(add(row,'span','',paper(e.question_id)),e);
      if(e.day)add(row,'small','',((Object.hasOwn(examiner,e.source)?examiner[e.source]:null)||'Recorded')+' · '+(e.first?'First attempt':'Recorded')+' · '+(e.passed?'Passed':'Not yet'));
    }
    if(t.history)line((Object.hasOwn(examiner,t.history.source)?examiner[t.history.source]:null)||'Past work',t.history);
    const chain=t.chain;
    const shown=e=>chain.some(x=>JSON.stringify(x)===JSON.stringify(e));
    chain.forEach((e,i)=>line(['Start','Next-day check','7-day check'][i],e));
    if(t.prior&&!shown(t.prior))line('Previous',t.prior);
    if(t.latest&&!shown(t.latest))line('Latest',t.latest);
    if(!t.latest&&!t.history)add(box,'p','','Evidence appears after marking.');
    add(box,'p','','Whole questions use the overall mark. Each relevant part of a mixed question must reach '+(Number.isFinite(data.percent)?data.percent:'—')+'%. A missed target restarts the sequence at your next pass.');
    return box;
  }
  function card(p,t,opened){
    const box=add(p,'article','gp-card');
    box.dataset.topic=t.topic;box.dataset.stage=t.stage;
    const top=div(box,'gp-top');
    add(top,'small','','Chapter '+t.chapter+' ');
    add(top,'span','gp-pill'+(due(t)?' is-due':retry(t)?' is-retry':earned(t)?' is-earned':''),due(t)?'Ready':(Object.hasOwn(stages,t.stage)?stages[t.stage]:''));
    add(box,'h3','',name(t));
    const bar=div(box,'gp-bar');bar.setAttribute('aria-hidden','true');
    const active=t.stage==='pending'?[]:t.chain;
    for(let i=0;i<3;i++)add(bar,'span',i<active.length?'lit':'');
    if(active.length){
      const sources=new Set(active.map(e=>(Object.hasOwn(examiner,e.source)?examiner[e.source]:null)||'Recorded'));
      add(box,'small','gp-sources','Checks · '+[...sources].join(' + '));
    }
    const last=t.latest||t.history;
    if(last)score(add(box,'div','gp-score',(t.stage==='pending'?'Previous · ':'')+((Object.hasOwn(examiner,last.source)?examiner[last.source]:null)||'Past work')+
      (last.day?' · '+date(last.day):'')+' · '+paper(last.question_id)),last);
    add(box,'p','gp-next',step(t));
    const actions=div(box,'gp-actions');
    if(t.target&&bank.has(t.target.question_id)){
      const label=due(t)?(t.stage==='verified'?'Start 7-day review':'Try new question'):t.stage==='retry'?'Correct':'Redo';
      const b=button(actions,'gp-start',label,()=>start(t,b));
      b.setAttribute('aria-label',label+' · '+name(t)+' · '+paper(t.target.question_id));
    }
    const record=evidence(box,t);
    record.open=opened.has(t.topic);
    const more=div(record,'gp-actions');
    button(more,'gp-map','Topic map',()=>window.StudyMap.toTopic(t.topic));
    if(t.stage!=='pending'){
      button(more,'gp-cards','Review cards',()=>window.Community.practiceTopic(t.topic));
      if(last)button(more,'gp-text','Create card',()=>window.Community.shareCard(t.topic));
    }
    if(t.topic===wanted&&!fromLesson){
      box.tabIndex=-1;box.classList.add('gp-current');
      requestAnimationFrame(()=>{if(visible()&&box.isConnected){box.focus({preventScroll:true});box.scrollIntoView({block:'nearest'});}});
    }
  }
  function render(){
    const expanded=new Set([...root.querySelectorAll('.gp-unit[open]')].map(n=>n.dataset.unit));
    const opened=new Set([...root.querySelectorAll('.gp-proof[open]')].map(n=>n.closest('article').dataset.topic));
    const focused=document.activeElement,prev=focused?.closest('.gp-card')?.dataset.topic;
    // A background refresh redraws the whole view; remember which control
    // had focus (activity zone included, not just filters/cards) so it can
    // be restored to its replacement instead of dropping to the page top.
    const focusKey=n=>{
      const unit=n.closest?.('.gp-unit')?.dataset.unit;
      return [n.tagName,n.className,n.getAttribute?.('aria-label')||'',unit||'',
        n.tagName==='SUMMARY'?'':(n.textContent||'').trim().slice(0,80)].join('|');
    };
    let focusMark=null;
    if(!wanted&&focused&&root.contains(focused)&&focused!==root){
      const key=focusKey(focused);
      const same=[...root.querySelectorAll('button,select,summary,a,input,textarea,[tabindex]')]
        .filter(n=>focusKey(n)===key);
      focusMark={key,index:Math.max(0,same.indexOf(focused)),
        cls:focused.className,tag:focused.tagName,
        clsIndex:[...root.querySelectorAll('button,select,summary,a,input,textarea,[tabindex]')]
          .filter(n=>n.tagName===focused.tagName&&n.className===focused.className).indexOf(focused)};
    }
    const restoreFocus=()=>{
      if(!focusMark||root.contains(document.activeElement))return;
      const controls=[...root.querySelectorAll('button,select,summary,a,input,textarea,[tabindex]')];
      const exact=controls.filter(n=>focusKey(n)===focusMark.key);
      const byClass=controls.filter(n=>n.tagName===focusMark.tag&&n.className===focusMark.cls);
      const target=exact[Math.min(focusMark.index,exact.length-1)]||
        (focusMark.cls&&focusMark.clsIndex>=0?byClass[Math.min(focusMark.clsIndex,byClass.length-1)]:null);
      target?.focus({preventScroll:true});
    };
    const s=data.summary,all=data.topics.filter(t=>t&&typeof t==='object'&&typeof t.topic==='string')
      .map(t=>({...t,chain:Array.isArray(t.chain)?t.chain.filter(e=>e&&typeof e==='object'):[],
        options:Array.isArray(t.options)?t.options:[]}));
    const count=v=>Number.isFinite(v)?Math.max(0,Math.trunc(v)):0;
    const passed=count(s.verified)+count(s.retained);
    const infoOpen=root.querySelector('.gp-info')?.open;
    root.replaceChildren();
    const top=div(root,'gp-progress-top');
    add(top,'h2','','Progress');
    button(top,'gp-badges','Paper badges',()=>window.Community.achievements());
    const activity=data.activity&&typeof data.activity==='object'?data.activity:null;
    if(activity){
      showNext(root,activity);
      activityBlock(activity,expanded);
      if(!all.length){
        restoreFocus();
        wanted=null;fromLesson=false;
        return;
      }
    }
    heading(root,'Exam skill checks',count(s.ready)?count(s.ready)+' ready':'');
    const steps=div(root,'gp-steps');
    for(const [title,n,rule] of [['First pass',count(s.building)+passed,'Score at least '+(Number.isFinite(data.percent)?data.percent:'—')+'%'],['Next-day check',passed,'Pass on your first attempt the next day'],['7-day check',count(s.retained),'Repeat on a new question 7 days later']]){
      const tile=div(steps,'gp-step'+(n?' has':''));
      add(tile,'b','',n);add(tile,'strong','',title);add(tile,'small','',rule);
    }
    const info=add(root,'details','gp-info');
    info.open=!!infoOpen;
    add(info,'summary','','How does progress work?');
    add(info,'p','','A single exam question can cover several topics. A topic counts once per stage. Every relevant part must reach '+(Number.isFinite(data.percent)?data.percent:'—')+'%. The next check unlocks the next day, then 7 days after a pass, using Shanghai dates. Old submissions, archived questions and related variants do not count as fresh questions.');
    add(info,'p','','A teacher mark replaces an AI estimate on the same answer. An unmarked answer pauses checks. Flashcard ratings and short exercises never add marks here.');
    const tabs=div(root,'gp-filters');
    for(const [k,[label,test]] of Object.entries(filters)){
      const b=button(tabs,'gp-filter',label+' '+all.filter(test).length,()=>{filter=k;render();});
      b.dataset.filter=k;b.setAttribute('aria-pressed',String(k===filter));
    }
    const rows=all.filter(filters[filter][1]).sort((a,b)=>rank(a)-rank(b)||(a.next_on||'').localeCompare(b.next_on||'')||a.chapter-b.chapter);
    const list=div(root,'gp-list');
    for(const row of rows)card(list,row,opened);
    if(!rows.length){
      const box=div(list,'gp-empty');
      add(box,'p','',!all.length?'Complete a question and get feedback to see your progress.':filter==='due'?'No new checks due today.':'No matching topics yet.');
      button(box,'gp-map',all.length?'View all':'Open topic map',()=>{if(!all.length)return window.StudyPlan.go('map');filter='all';render();});
    }
    if(!wanted&&focused?.dataset.filter)tabs.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    if(!wanted&&prev){
      const row=Array.from(list.children).find(n=>n.dataset.topic===prev);
      const target=['summary','.gp-map','.gp-text','.gp-cards','.gp-start'].find(s=>focused.matches(s));
      if(target)row?.querySelector(target)?.focus({preventScroll:true});
    }
    restoreFocus();
    wanted=null;fromLesson=false;
  }
  return {mount,ready,open,refresh,show};
})();
