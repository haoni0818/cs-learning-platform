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
    return {id:row.id,value,max:row.max_marks,source:teacher?'教师':'AI',
      parts:partScores(teacher?row.teacher_points:row.ai_points,value,teacher?row.max_marks:null)};
  }
  function partScores(points,total,maximum){
    if(!Array.isArray(points)||!points.length)return null;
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
    view.comparison?.panel.remove();
    const panel=document.createElement('div');
    panel.className='grade-compare';
    view.outcome.before(panel);
    view.comparison={key,panel};
    const heading=text(panel,'div','');
    heading.className='grade-compare-head';
    text(heading,'strong','与上次评分对照');
    const link=text(heading,'button','看上次作答 ↗');
    link.type='button';
    link.setAttribute('aria-label','查看上次已评分的作答与反馈');
    link.onclick=()=>jumpToGrade(prior.id);
    const totals=text(panel,'div','');
    totals.className='grade-compare-total';
    text(totals,'span','上次 '+prior.source+' '+prior.value+' → 本次 '+now.source+' '+now.value+' / '+now.max);
    text(totals,'b',delta>0?'提高 '+delta+' 分':delta<0?'减少 '+(-delta)+' 分':'总分持平')
      .className=delta>0?'gain':delta<0?'loss':'even';
    if(delta>0)window.Community?.improved(panel,view.row);
    if(!diff){
      text(panel,'small',(now.source==='教师'&&!now.parts)||(prior.source==='教师'&&!prior.parts)
        ?'教师评分仅对照总分。':'两次缺少可对照的分项，仅显示总分。');
      return;
    }
    if(!diff.down.length&&!diff.up.length)text(panel,'small','各小题分数与上次一致。');
    for(const [label,style,items] of [['重点回看','loss',diff.down],['有进步','gain',diff.up]]){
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
      if(row.question_id!==current)continue;
      const view=studentCards.get(row.id),now=released(row);
      if(now&&prior&&now.max===prior.max&&now.id!==prior.id)compare(view,now,prior);
      else if(view.comparison){view.comparison.panel.remove();view.comparison=null;}
      if(now)prior=now;
    }
  }
  function draw(){
    if(leaving||role!=='student')return;
    const focused=detail?.id===current ? detail : null;
    const displayed=focused ? [...focused.rows,...recent.filter(r=>r.question_id!==current)] : recent;
    renderRows(displayed);
    compareGrades(displayed);
    const journal=book?.rows||recent;
    navigation.render(recent,overview,journal);
    const total=overview.total;
    el('journal-total').textContent='共 '+total+' 次作答 · 选择记录查看题面与反馈';
    el('journal-pages').hidden=!book && total<=recent.length;
    el('journal-new').disabled=el('journal-back').disabled=!book;
    el('journal-older').disabled=book?!book.has_more:total<=recent.length;
    el('journal-page-note').textContent=book?'较早记录 · 本页 '+journal.length+' 条':'最近 '+journal.length+' 次';
    const n=count(current);
    el('answer-pages').hidden=!focused || (!focused.unverified&&!focused.has_more&&!focused.before&&!focused.anchor);
    el('answer-page-note').textContent=focused?.unverified?'正在重新核对本页评分…':'本题共 '+n+' 次 · 仅对照本页已评分作答';
    el('answer-new').hidden=!focused?.before&&!focused?.anchor;
    el('answer-older').hidden=!focused?.has_more;
    for(const [id,v] of studentCards)v.card.classList.toggle('selected-answer',id===selected);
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
      book=result.rows.length?{...result,before,stack}:null;
      draw();
      if(direction!=='sync')el('journal').scrollTop=0;
    }catch(e){
      if(run!==journalRun||leaving)return;
      if(e.status===404||direction==='sync'){book=null;draw();}
      if(direction==='sync'&&e.status!==404)throw e;
      inform('记录暂时无法打开，请重新选择。');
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
    el('answer-new').textContent='回到最新';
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
      if(attempt&&(!has(here,attempt)||here.length<count(id))&&attempt!==index.get(id)?.latest.id)
        args={anchor:attempt};
    }
    if(!args.anchor&&!args.before&&here.length>=count(id)){
      detail=null;draw();
      return;
    }
    const pending=el('answer-page-note');
    if(mode!=='sync'){
      el('answer-pages').hidden=false;
      pending.textContent='正在载入本题记录…';
      el('answer-older').hidden=el('answer-new').hidden=true;
      el('no-feedback').hidden=true;
    }
    try{
      const result=await page({question_id:id,...args});
      if(run!==questionRun||leaving||current!==id)return;
      detail={...result,...args,args,id};
      draw();
      if(mode==='older'||mode==='new')el('history-section').scrollTop=0;
    }catch(e){
      if(run!==questionRun||leaving||current!==id)return;
      if(e.status===404){
        reset();draw();inform('这条记录已不可用，已返回最新作答。');return;
      }
      if(mode==='sync'){
        // Keep only the cursor for the automatic retry. Do not leave old AI
        // results visible if the fresh page could not confirm their release.
        if(detail){detail={...detail,rows:[],has_more:false,unverified:true};draw();}
        throw e;
      }
      el('no-feedback').hidden=true;
      el('answer-pages').hidden=false;
      pending.textContent='记录载入失败';
      el('answer-new').textContent='重试';
      el('answer-new').hidden=false;
      el('answer-new').onclick=()=>openQuestion(id,attempt,mode);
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
    recent=fresh;overview=model;
    index=new Map(model.questions.map(q=>[q.question_id,q]));
    if(detail||book){
      // A fresh release (including revocation) wins over the paginated cache
      // even before the requests for older records return.
      const latest=new Map(fresh.map(row=>[row.id,row]));
      for(const cursor of [detail,book])if(cursor)
        cursor.rows=cursor.rows.map(row=>latest.get(row.id)??row);
    }
    window.Revision?.syncPractice(model);
    draw();
    const tasks=[];
    if(book)tasks.push(turnJournal('sync'));
    if(current&&(detail||recent.filter(r=>r.question_id===current).length<count(current)))
      tasks.push(openQuestion(current,null,'sync'));
    await Promise.all(tasks);
  }
  const eligible=()=>overview.questions.filter(q=>q.graded).map(q=>q.question_id);
  return {init,synchronize,openQuestion,reset,count,draw,eligible};
})();
