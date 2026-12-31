'use strict';
// Keep only the live window, one private journal page and the open question's page.
// Old answers are fetched on demand, never written to browser storage.
window.AttemptHistory=(()=>{
  let recent=[], overview={total:0,questions:[]}, index=new Map();
  let book=null, detail=null, selected=null;
  let questionRun=0, journalRun=0, reading=null, browsing=null;
  const has=(rows,id)=>rows.some(row=>row.id===id);
  const page=(args)=>api('/v1/attempts/history?'+new URLSearchParams({...args,limit:30}));
  const count=id=>index.get(id)?.count||0;

  // Only released grades can enter a comparison. A published revision replaces
  // the AI judgement in full, even when the teacher only published a total.
  function released(row){
    const teacher=!!row.revision;
    const value=teacher?row.score:row.ai_score;
    if(!teacher && row.phase!=='assessed')return null;
    if(!Number.isInteger(row.max_marks)||row.max_marks<1||
       !Number.isInteger(value)||value<0||value>row.max_marks)return null;
    return {id:row.id,value,max:row.max_marks,source:teacher?'Teacher':'AI',
      parts:partScores(teacher?row.teacher_points:row.ai_points,value,teacher?row.max_marks:null)};
  }
  function partScores(points,total,maximum){
    if(!Array.isArray(points)||!points.length||points.length>100)return null;
    const scores=new Map();
    let sum=0,caps=0;
    for(const p of points){
      if(!p||typeof p.part!=='string'||!/^\([a-z]\)(?:\([ivx]{1,5}\))?$/.test(p.part)||
         !Number.isInteger(p.awarded)||p.awarded<0||scores.has(p.part))return null;
      if(maximum!==null){
        if(!Number.isInteger(p.max_marks)||p.max_marks<1||p.awarded>p.max_marks)return null;
        caps+=p.max_marks;
      }
      scores.set(p.part,{value:p.awarded,cap:maximum===null?null:p.max_marks});
      sum+=p.awarded;
    }
    for(const label of scores.keys())if(label.length>3&&scores.has(label.slice(0,3)))return null;
    return sum===total&&(maximum===null||caps===maximum)?scores:null;
  }
  function changes(now,prior){
    // A missing label is unknown, never a zero. Do not compare incompatible splits.
    const a=now.parts, b=prior.parts;
    if(!a||!b||a.size!==b.size)return null;
    const down=[],up=[];
    for(const [label,{value,cap}] of a){
      if(!b.has(label))return null;
      const {value:before,cap:oldCap}=b.get(label);
      if(cap!==null&&oldCap!==null&&cap!==oldCap)return null;
      if((cap!==null&&before>cap)||(oldCap!==null&&value>oldCap))return null;
      if(value!==before)(value<before?down:up).push(label+'  '+before+' → '+value);
    }
    return {down,up};
  }
  function jumpToGrade(id){
    const view=studentCards.get(id);
    if(leaving||role!=='student'||!view||view.row.question_id!==current||!released(view.row))return;
    const answer=view.card.querySelector('.attempt-answer');
    answer.open=true;
    answer.querySelector('summary').focus({preventScroll:true});
    view.card.scrollIntoView({block:'start'});
  }
  function compare(view,now,prior){
    const diff=changes(now,prior);
    const delta=now.value-prior.value;
    const key=JSON.stringify([prior.id,prior.source,prior.value,now.source,now.value,now.max,diff]);
    if(view.comparison?.key===key)return;
    const hadFocus=!!view.comparison?.panel.contains(document.activeElement);
    view.comparison?.panel.remove();
    const panel=document.createElement('div');
    panel.className='grade-compare';
    view.outcome.before(panel);
    view.comparison={key,panel};
    const heading=text(panel,'div','');
    heading.className='grade-compare-head';
    text(heading,'strong','Compare with last mark');
    const link=text(heading,'button','Previous answer ↗');
    link.type='button';
    link.setAttribute('aria-label','See previous marked answer and feedback');
    link.onclick=()=>jumpToGrade(prior.id);
    if(hadFocus&&document.activeElement===document.body)link.focus({preventScroll:true});
    const totals=text(panel,'div','');
    totals.className='grade-compare-total';
    text(totals,'span','Last '+prior.source+' '+prior.value+' → Now '+now.source+' '+now.value+' / '+now.max);
    text(totals,'b',delta>0?'Up '+delta+' marks':delta<0?'Down '+(-delta)+' marks':'Same total')
      .className=delta>0?'gain':delta<0?'loss':'even';
    if(delta>0)window.Community?.improved(panel,view.row);
    if(!diff){
      text(panel,'small',(now.source==='Teacher'&&!now.parts)||(prior.source==='Teacher'&&!prior.parts)
        ?'Only totals compared for teacher marks.':'No comparable part marks. Showing totals.');
      return;
    }
    if(!diff.down.length&&!diff.up.length)text(panel,'small','No change to part marks.');
    for(const [label,style,items] of [['To review','loss',diff.down],['Improved','gain',diff.up]]){
      if(!items.length)continue;
      const group=text(panel,'div','');
      group.className='grade-compare-parts '+style;
      text(group,'strong',label);
      const list=text(group,'div','');
      for(const item of items)text(list,'span',item);
    }
  }
  function compareGrades(rows){
    // History is newest first. Walk the current question backwards, ignoring
    // pending, saved-only and revoked attempts, without caching any answers.
    let prior=null;
    for(let i=rows.length-1;i>=0;i--){
      const row=rows[i];
      if(!row||typeof row!=='object')continue;
      if(row.question_id!==current)continue;
      const view=studentCards.get(row.id),now=released(row);
      if(now&&prior&&view&&now.max===prior.max&&now.id!==prior.id)compare(view,now,prior);
      else if(view?.comparison){
        const hadFocus=view.comparison.panel.contains(document.activeElement);
        view.comparison.panel.remove();view.comparison=null;
        if(hadFocus&&document.activeElement===document.body)
          view.card.querySelector('summary,button')?.focus({preventScroll:true});
      }
      if(now)prior=now;
    }
  }
  function draw(){
    if(leaving||role!=='student')return;
    const pageIds=['journal-new','journal-back','journal-older','answer-new','answer-older'];
    const stranded=pageIds.includes(document.activeElement?.id)?document.activeElement.id:null;
    const focused=detail?.id===current ? detail : null;
    const displayed=focused ? [...(Array.isArray(focused.rows)?focused.rows:[]),...recent.filter(r=>r.question_id!==current)] : recent;
    renderRows(displayed);
    compareGrades(displayed);
    const journal=book?.rows||recent;
    navigation.render(recent,overview,journal);
    const total=Number.isFinite(overview.total)?Math.max(0,Math.trunc(overview.total)):recent.length;
    el('journal-total').textContent=total===1?'1 answer · Open to see feedback':total+' answers · Choose one to see feedback';
    el('journal-pages').hidden=!book && total<=recent.length;
    el('journal-new').disabled=el('journal-back').disabled=!book;
    el('journal-older').disabled=book?!book.has_more:total<=recent.length;
    el('journal-page-note').textContent=book?'Earlier answers · '+journal.length+' on this page':'Last '+journal.length+' answers';
    const n=count(current);
    el('answer-pages').hidden=!focused || (!focused.unverified&&!focused.has_more&&!focused.before&&!focused.anchor);
    el('answer-page-note').textContent=focused?.unverified?'Checking marks…':''+n+' attempts · Comparing marked answers on this page';
    el('answer-new').hidden=!focused?.before&&!focused?.anchor;
    el('answer-older').hidden=!focused?.has_more;
    for(const [id,v] of studentCards)v.card.classList.toggle('selected-answer',id===selected);
    // Reaching a page boundary disables/hides the focused pager: hand focus
    // to the opposite direction in the same pager instead of dropping it.
    if(stranded&&document.activeElement===document.body){
      const order=stranded.startsWith('journal')?
        ['journal-older','journal-back','journal-new']:['answer-older','answer-new'];
      const target=order.map(id=>el(id)).find(n=>!n.disabled&&!n.hidden);
      target?.focus({preventScroll:true});
    }
    window.FeedbackCheck.watch();
  }
  function turnJournal(direction){
    if(direction==='sync')return fetchJournal(direction);
    const task=fetchJournal(direction);
    browsing=task;
    return task.finally(()=>{if(browsing===task)browsing=null;});
  }
  async function fetchJournal(direction){
    const run=++journalRun;
    if(direction==='new'||(direction==='back'&&!book?.stack.length)){
      book=null;draw();return;
    }
    const stack=book?[...book.stack]:[];
    if(direction==='older'&&book)stack.push(book.before);
    const before=direction==='back'?stack.pop():direction==='older'?(book?.rows||recent).at(-1)?.id:book?.before;
    if(!before)return;
    try{
      const result=await page({before});
      if(run!==journalRun||leaving)return;
      book=Array.isArray(result?.rows)&&result.rows.length?
        {...result,rows:result.rows.filter(r=>r&&typeof r==='object').slice(0,30),before,stack}:null;
      draw();
      if(direction!=='sync')el('journal').scrollTop=0;
    }catch(e){
      if(run!==journalRun||leaving)return;
      if(e.status===404||direction==='sync'){book=null;draw();}
      if(direction==='sync'&&e.status!==404)throw e;
      inform('Could not open this answer. Choose again.');
    }
  }
  function reset(){
    questionRun++;detail=null;selected=null;reading=null;
    for(const view of studentCards.values()){
      view.comparison?.panel.remove();
      view.comparison=null;
    }
    el('answer-pages').hidden=true;
    resetLatest();
  }
  function resetLatest(){
    el('answer-new').textContent='Latest';
    el('answer-new').onclick=latest;
  }
  function openQuestion(id,attempt,mode='open'){
    if(mode==='sync')return fetchQuestion(id,attempt,mode);
    const task=fetchQuestion(id,attempt,mode);
    reading=task;
    return task.finally(()=>{if(reading===task)reading=null;});
  }
  async function fetchQuestion(id,attempt,mode){
    if(leaving||!id||current!==id)return;
    resetLatest();
    const run=++questionRun;
    let args={};
    const here=recent.filter(r=>r.question_id===id);
    if(mode==='older'){
      const before=detail?.rows.at(-1)?.id;
      if(!before)return;
      args={before};selected=null;
    }else if(mode==='sync'&&detail?.id===id){
      args=detail.args;
    }else{
      selected=attempt||null;
      if(attempt&&(!has(here,attempt)||here.length<count(id))&&attempt!==index.get(id)?.latest?.id)
        args={anchor:attempt};
    }
    if(!args.anchor&&!args.before&&here.length>=count(id)){
      detail=null;draw();
      return;
    }
    const pending=el('answer-page-note');
    if(mode!=='sync'){
      el('answer-pages').hidden=false;
      pending.textContent='Loading answers…';
      el('answer-older').hidden=el('answer-new').hidden=true;
      el('no-feedback').hidden=true;
    }
    try{
      const result=await page({question_id:id,...args});
      if(run!==questionRun||leaving||current!==id)return;
      detail={...result,rows:Array.isArray(result?.rows)?result.rows.filter(r=>r&&typeof r==='object').slice(0,30):[],...args,args,id};
      draw();
      if(mode==='older'||mode==='new')el('history-section').scrollTop=0;
    }catch(e){
      if(run!==questionRun||leaving||current!==id)return;
      if(e.status===404){
        reset();draw();inform('That entry is unavailable. Showing the latest answer.');return;
      }
      if(mode==='sync'){
        // Keep only the cursor for the automatic retry. Do not leave old AI
        // results visible if the fresh page could not confirm their release.
        if(detail){detail={...detail,rows:[],has_more:false,unverified:true};draw();}
        throw e;
      }
      el('no-feedback').hidden=true;
      el('answer-pages').hidden=false;
      pending.textContent='Could not load history';
      el('answer-new').textContent='Retry';
      el('answer-new').hidden=false;
      el('answer-new').onclick=()=>openQuestion(id,attempt,mode);
      if(document.activeElement===document.body||document.activeElement.hidden)el('answer-new').focus({preventScroll:true});
    }
  }
  function latest(){openQuestion(current,null,'new');}
  function init(){
    el('answer-new').onclick=latest;
    el('answer-older').onclick=()=>openQuestion(current,null,'older');
    for(const dir of ['new','back','older'])el('journal-'+dir).onclick=()=>turnJournal(dir);
  }
  async function synchronize(){
    const [fresh,model]=await Promise.all([api('/v1/attempts'),api('/v1/attempts/overview')]);
    // A live update must not replace the cursor chosen by a click still in flight.
    while((reading||browsing)&&!leaving)await Promise.all([reading,browsing]);
    if(leaving)return;
    // A malformed success must not blank history already on screen; the
    // caller retries on the next live update.
    if(!Array.isArray(fresh)||!model||typeof model!=='object'||!Array.isArray(model.questions))
      throw Error('Malformed attempt history');
    recent=fresh.filter(r=>r&&typeof r==='object').slice(0,500);
    overview=model;
    overview={...overview,questions:overview.questions.filter(q=>q&&typeof q==='object').slice(0,2000)};
    index=new Map(overview.questions.map(q=>[q.question_id,q]));
    if(detail||book){
      // A fresh release (including revocation) wins over the paginated cache
      // even before the requests for older records return.
      const latest=new Map(recent.map(row=>[row.id,row]));
      for(const cursor of [detail,book])if(cursor)
        cursor.rows=(Array.isArray(cursor.rows)?cursor.rows:[]).filter(r=>r&&typeof r==='object').map(row=>latest.get(row.id)??row);
    }
    window.Revision?.syncPractice(model);
    draw();
    const tasks=[];
    if(book)tasks.push(turnJournal('sync'));
    if(current&&(detail||recent.filter(r=>r.question_id===current).length<count(current)))
      tasks.push(openQuestion(current,null,'sync'));
    await Promise.all(tasks);
  }
  const eligible=()=>(Array.isArray(overview?.questions)?overview.questions:[]).filter(q=>q&&q.graded).map(q=>q.question_id);
  return {init,synchronize,openQuestion,reset,count,draw,eligible};
})();
