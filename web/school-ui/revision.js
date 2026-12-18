'use strict';
window.Revision=(()=>{
  let data,bank=[],revisited,rows,chapters,working=false,activeIndex=0,filter='all';
  const bankById=new Map(),byChapter=new Map(),practiceHistory=new Map();
  const correctionStep=3;
  let corrections=[],correctionBox,correctionLimit=correctionStep,hasScores=false;
  const node=(parent,tag,value='',style='')=>{
    const n=text(parent,tag,value);
    if(style)n.className=style;
    return n;
  };
  const section=(parent,style)=>node(parent,'div','',style);
  const icon=(parent,key)=>{
    const glyph=node(parent,'i','','ti ti-'+key);
    glyph.setAttribute('aria-hidden','true');
    return glyph;
  };
  const button=(parent,caption,action,style='btn btn-outline-primary')=>{
    const b=node(parent,'button',caption,style);
    b.type='button';
    b.addEventListener('click',action);
    return b;
  };
  function leave(){
    window.Insights?.hide();
    window.Materials?.hide();
    window.Community?.hide();
    el('revision').hidden=true;
    el('study').hidden=role!=='student';
    el('staff').hidden=role!=='teacher';
    el('home-link').removeAttribute('aria-current');
    el('class-link').removeAttribute('aria-current');
  }
  function display(name){
    if (el('navigator').inert) return;
    window.Insights?.hide();
    window.Materials?.hide();
    window.Community?.hide();
    el('study').hidden=el('staff').hidden=true;
    el('revision').hidden=false;
    el('revision').scrollTop=0;
    document.querySelectorAll('.top-links button').forEach(n=>n.removeAttribute('aria-current'));
    el(name).setAttribute('aria-current','page');
  }
  function header(title,subtitle){
    const head=section(el('revision'),'rv-top');
    node(head,'div','G11   /   CAMBRIDGE 9618','rv-kicker');
    node(head,'h1',title);
    node(head,'p',subtitle);
    return head;
  }
  function quickFind(head){
    const open=button(head,'搜索真题',()=>{dialog.showModal();input.focus();populate();},'studio-find');
    open.prepend(icon(open,'search'));
    node(open,'kbd','Ctrl K');
    open.id='quick-open';
    const dialog=node(document.body,'dialog','','studio-dialog');
    dialog.setAttribute('aria-label','搜索真题');
    const field=section(dialog,'quick-field');
    icon(field,'search');
    const input=node(field,'input','');
    input.type='search'; input.placeholder='输入章节、年份、题号或关键词';input.autocomplete='off';
    input.setAttribute('aria-label','搜索题库');
    button(field,'关闭',()=>dialog.close(),'quick-close');
    const summary=node(dialog,'p','','quick-info');
    const list=section(dialog,'quick-list');
    function populate(){
      const words=input.value.toLowerCase().normalize('NFKC').trim().split(/\s+/);
      const found=bank.filter(q=>{
        const n=/Chapter (\d+)/.exec(q.topic)?.[1];
        const line=[q.id,q.topic,navigation.describe(q).label,'第'+n+'章',navigation.chapterTitle(n),'Paper '+q.paper].join(' ').toLowerCase();
        return words.every(word=>line.includes(word));
      });
      summary.textContent=found.length?'匹配 '+found.length+' 道 · Enter 打开第一题':'没有匹配的真题。试试章节名或年份。';
      list.replaceChildren();
      for(const q of found.slice(0,30)){
        const b=button(list,'',()=>{dialog.close();navigation.openPractice(null,q.id);},'quick-option');
        const meta=navigation.describe(q);
        node(b,'span',meta.label);node(b,'strong',meta.topic);icon(b,'arrow-up-right');
      }
    }
    input.oninput=populate;
    dialog.onkeydown=ev=>{
      if (ev.key==='Enter' && ev.target===input){ev.preventDefault();list.firstElementChild?.click();}
      if(!['ArrowDown','ArrowUp'].includes(ev.key))return;
      ev.preventDefault();
      const all=[input,...list.children],at=all.indexOf(ev.target);
      all[Math.min(all.length-1,Math.max(0,at+(ev.key==='ArrowDown'?1:-1)))]?.focus();
    };
    document.addEventListener('keydown',ev=>{
      if((ev.metaKey||ev.ctrlKey)&&ev.key.toLowerCase()==='k' && !dialog.open && !el('revision').hidden){
        ev.preventDefault();open.click();
      }
    });
  }
  function chapterOf(q){
    return String(q.chapter || /^Chapter\s+(\d+)\b/i.exec(q.topic)?.[1] || '');
  }
  function nextInChapter(chapter){
    const number=String(chapter),items=byChapter.get(number);
    if(!items?.length)return null;
    const fresh=items.find(q=>!practiceHistory.has(q.id));
    if(fresh)return {id:fresh.id,label:'下一道未作答真题'};
    const retry=corrections.find(q=>chapterOf(bankById.get(q.question_id)||{})===number);
    if(retry)return {id:retry.question_id,label:'先订正本章错题'};
    const time=q=>Date.parse(practiceHistory.get(q.id)?.latest?.created_at)||0;
    const oldest=items.reduce((a,b)=>time(a)<=time(b)?a:b);
    return {id:oldest.id,label:'回顾本章真题'};
  }
  function available(b){
    const chapter=b.dataset.practiceChapter;
    if(chapter)b.disabled=!byChapter.has(chapter);
    else if(b.dataset.practice==='chapter')b.disabled=!bank.length;
    else b.disabled=!bankById.has(b.dataset.practice);
    if(b.classList.contains('rv-same-chapter'))b.hidden=b.disabled;
  }
  function practice(parent,caption,chapter,id,style){
    const b=button(parent,caption,()=>{
      const target=id||(chapter?nextInChapter(chapter)?.id:null);
      navigation.openPractice(chapter,target);
    },style);
    b.dataset.practice=id||'chapter';
    if(chapter&&!id)b.dataset.practiceChapter=String(chapter);
    available(b);
    return b;
  }
  // Only explicit chapter metadata or a single chapter heading is reliable.
  // A question number, the paper component and free-text notes are not chapters.
  function historyChapter(record,item){
    const title=String(record.title||'').normalize('NFKC').trim();
    const heading=/^(?:Chapter\s+(\d{1,2})\b|第\s*(\d{1,2})\s*章)(.*)$/i.exec(title);
    const numbers=[item.chapter,record.chapter].filter(n=>n!=null&&n!=='');
    if(heading){
      if(/\bCh(?:apter|\.)?\s*\d|第\s*\d+\s*章|^\s*(?:[-–—~&/、,，:+和至与]|and\b|to\b)\s*\d/i.test(heading[3]))return null;
      numbers.push(heading[1]||heading[2]);
    }
    if(!numbers.length||numbers.some(n=>!/^\d{1,2}$/.test(n)||+n!==+numbers[0]))return null;
    const chapter=Number(numbers[0]);
    return chapter>=1&&chapter<=20?chapter:null;
  }
  function renderCorrections(){
    if(!correctionBox||!bank.length)return;
    const next=nextInChapter(1),hint=el('rv-chapter-next');
    hint.hidden=!next||!byChapter.get('1').some(q=>practiceHistory.has(q.id));
    hint.textContent=hint.hidden?'':next.label+'　'+navigation.describe(bankById.get(next.id)).label;
    const size=corrections.length;
    correctionBox.hidden=!hasScores;
    el('rv-correction-count').textContent=size+' 道';
    el('rv-correction-toggle').hidden=!size;
    el('rv-correction-help').textContent=size?'每题看最近一次有效评分。重做达到 80% 后自动移出。':'已评分的真题都已达到 80%。';
    const list=el('rv-correction-list'),more=el('rv-correction-more');
    correctionLimit=Math.max(correctionStep,Math.min(correctionLimit,size));
    const active=document.activeElement;
    const selected=active?.closest('.rv-correction')?.dataset.questionId;
    const focusFeedback=active?.classList.contains('rv-correction-feedback');
    list.replaceChildren();
    for(const {question_id:id,graded,latest} of corrections.slice(0,correctionLimit)){
      const q=bankById.get(id),meta=navigation.describe(q||{id});
      const row=node(list,'li','','rv-correction');
      row.dataset.questionId=id;
      const title=section(row,'rv-correction-label');
      node(title,'strong',meta.label);
      const chapter=q&&chapterOf(q);
      node(title,'small',chapter?'第 '+chapter+' 章 · '+navigation.chapterTitle(chapter):meta.topic);
      if(latest?.id && latest.id!==graded.id)node(title,'small','另有较新作答，尚无有效评分');
      const score=section(row,'rv-correction-score');
      node(score,'strong',graded.score+' / '+graded.max_marks);
      node(score,'small',graded.source==='teacher'?'教师评分':'AI 评分');
      const actions=section(row,'rv-correction-actions');
      if(!q){node(actions,'small','本题暂未开放');continue;}
      const feedback=button(actions,'查看反馈',()=>navigation.openAttempt(id,graded.id),'btn rv-correction-feedback');
      const retry=button(actions,'重做原题',()=>navigation.openPractice(null,id),'btn rv-correction-retry');
      if(selected===id)(focusFeedback?feedback:retry).focus({preventScroll:true});
    }
    more.hidden=size<=correctionLimit;
    if(!more.hidden)more.textContent='再看 '+Math.min(correctionStep,size-correctionLimit)+' 道　↓';
  }
  function syncPractice(overview){
    practiceHistory.clear();
    for(const q of overview?.questions||[])practiceHistory.set(q.question_id,q);
    const scored=[...practiceHistory.values()].filter(({graded:g})=>
      g?.id&&Number.isInteger(g.score)&&Number.isInteger(g.max_marks)&&g.max_marks>0&&g.score>=0&&g.score<=g.max_marks);
    hasScores=!!scored.length;
    corrections=scored.filter(({graded:g})=>g.score*100<80*g.max_marks)
      .sort((a,b)=>Date.parse(b.graded.created_at)-Date.parse(a.graded.created_at)||
        a.question_id.localeCompare(b.question_id));
    renderCorrections();
  }
  function mountCorrections(parent){
    correctionBox=node(parent,'section','','card rv-corrections');
    correctionBox.id='rv-corrections';
    correctionBox.hidden=true;
    correctionBox.setAttribute('aria-labelledby','rv-correction-title');
    const head=section(correctionBox,'rv-title');
    const title=node(head,'h2','待订正');
    title.id='rv-correction-title';
    const count=node(title,'span');
    count.id='rv-correction-count';count.setAttribute('aria-live','polite');
    const toggle=button(head,'收起',()=>{
      body.hidden=!body.hidden;
      toggle.textContent=body.hidden?'展开':'收起';
      toggle.setAttribute('aria-expanded',String(!body.hidden));
    },'rv-correction-toggle');
    toggle.id='rv-correction-toggle';
    toggle.setAttribute('aria-expanded','true');
    toggle.setAttribute('aria-controls','rv-correction-body');
    node(correctionBox,'p','','rv-helper').id='rv-correction-help';
    const body=section(correctionBox,'rv-correction-body');
    body.id='rv-correction-body';
    const list=node(body,'ul');
    list.id='rv-correction-list';
    const more=button(body,'',()=>{
      const previous=correctionLimit;
      correctionLimit+=correctionStep;
      renderCorrections();
      list.children[previous]?.querySelector('button')?.focus();
    },'rv-correction-more');
    more.id='rv-correction-more';
  }
  function counts(){
    return data.exercises.filter(x=>data.progress[x.id]?.passed).length;
  }
  function markProgress(){
    el('rv-count').textContent=counts()+' / '+data.exercises.length+' 已答对';
    el('rv-progress').value=counts();
    const tabs=el('rv-tabs');
    tabs.replaceChildren();
    for(const [i,x] of data.exercises.entries()){
      const b=button(tabs,String(i+1),()=>{if(!working) exercise(i);},'rv-step');
      const passed=data.progress[x.id]?.passed;
      b.classList.toggle('passed',!!passed);
      b.setAttribute('aria-current',String(activeIndex===i));
      b.title=x.topic+(passed?' · 已答对':'');
      b.setAttribute('aria-label','第 '+(i+1)+' 题 · '+b.title);
    }
  }
  function exercise(i){
    activeIndex=i;
    const q=data.exercises[i];
    const root=el('rv-exercise');
    root.replaceChildren();
    markProgress();
    node(root,'h3',(i+1)+'. '+q.topic);
    node(root,'p',q.prompt,'rv-prompt').lang='en';
    const form=node(root,'form','','rv-form');
    const input=node(form,'input','','form-control');
    input.id='rv-answer';
    input.required=true;
    input.maxLength=48;
    input.autocomplete='off';
    input.setAttribute('aria-label','你的答案 · '+q.unit);
    input.placeholder='输入答案';
    node(form,'span',q.unit,'rv-unit');
    const submit=node(form,'button','核对答案','btn btn-primary');
    submit.type='submit';
    const msg=node(root,'div','','rv-out');
    msg.setAttribute('role','status');
    const next=button(root,'下一题 →',()=>exercise((i+1)%data.exercises.length),'rv-link');
    next.hidden=true;
    let last=null;
    form.onsubmit=async e=>{
      e.preventDefault();
      const answer=input.value.trim();
      if (working||!answer)return;
      if(!last||last.answer!==answer) last={request_id:crypto.randomUUID(),exercise:q.id,answer};
      working=submit.disabled=input.disabled=true;
      try{
        const result=await api('/v1/revision/check','POST',last);
        const previousLevel=data.understanding?.chapters?.[0]?.percent;
        data.progress=result.progress;
        if(result.understanding)syncProgress(result.understanding);
        last=null;
        markProgress();
        msg.classList.toggle('correct',result.correct);
        msg.textContent=(result.correct?'答对了。':'再试一次。')+result.feedback;
        const nextLevel=result.understanding?.chapters?.[0]?.percent;
        if(result.correct && nextLevel>previousLevel){
          const reward=node(msg,'span','第 1 章  '+previousLevel+'% → '+nextLevel+'%','progress-reward');
          reward.prepend(icon(reward,'sparkles'));
        }
        next.hidden=false;
        if (result.correct){
          submit.hidden=true;
          next.textContent=counts()===data.exercises.length?'本轮完成 · 再练一遍':'继续练习 →';
          next.onclick=null;
        }else{
          submit.textContent='再次核对';
          next.textContent='先做下一题 →';
        }
      }catch(error){msg.textContent=error.message;}
      finally{
        working=submit.disabled=false;
        input.disabled=submit.hidden;
        if(!input.disabled){input.focus();input.select();}
      }
    };
  }
  function showTopics(parent){
    const levels={'Secure':'已掌握','Developing':'巩固中','Needs Review':'需复习','Not Assessed':'未评估'};
    node(parent,'p','仅显示当时有记录的知识点。新一轮复习进度单独记录。','rv-helper');
    for(const q of data.topics){
      const item=section(parent,'rv-topic');
      node(item,'span','Ch. '+q.chapter);
      node(item,'strong',q.topic);
      node(item,'span',levels[q.status]||q.status,q.status==='Needs Review'?'rv-risk':'');
    }
  }
  function renderRecords(){
    rows.replaceChildren();
    if(filter==='topics'){showTopics(rows);return;}
    let n=0;
    for(const record of data.records){
      const items=record.items.filter(x=>filter!=='later'||!revisited.has(x.id));
      if(filter==='later'&&!items.length)continue;
      const details=node(rows,'details','','rv-record');
      const summary=node(details,'summary');
      const badge=section(summary,'rv-stamp');
      icon(badge,/test|mock|exam/i.test(record.title)?'clipboard-check':'file-text');
      const meta=section(summary,'rv-meta');
      node(meta,'strong',record.title);
      node(meta,'small',record.date+'  ·  '+(items.length?items.length+' 个复查点':'归档记录'));
      const result=section(summary,'rv-result');
      node(result,'strong',record.score||'—');
      node(result,'small',record.label,record.provisional?'rv-risk':'');
      node(summary,'i','','ti ti-chevron-right');
      if(!items.length)node(details,'p','这份记录没有可单独展示的错因，不能据此判断是否全部答对。','rv-helper');
      for(const item of items){
        const entry=section(details,'rv-error');
        const block=section(entry,'rv-label');
        node(block,'strong',item.part);
        if(item.score)node(block,'span',item.score);
        node(entry,'p',item.note||'请对照批改卷重新检查这一步，档案中没有明确错因。');
        const actions=section(entry,'rv-actions');
        if(item.question_id)practice(actions,'重做原题',null,item.question_id,'rv-link');
        else{
          const chapter=historyChapter(record,item);
          if(chapter)practice(actions,'同章练习 · 第 '+chapter+' 章',chapter,null,'rv-link rv-same-chapter');
        }
        const apply=()=>{
          const done=revisited.has(item.id);
          mark.textContent=done?'✓ 已回看':'标为已回看';
          mark.setAttribute('aria-pressed',String(done));
          entry.classList.toggle('rv-reviewed',done);
        };
        const mark=button(actions,'',async()=>{
          mark.disabled=true;
          const value=!revisited.has(item.id);
          try{
            const res=await api('/v1/revision/items/'+item.id,'PUT',{revisited:value});
            if(res.revisited)revisited.add(item.id);else revisited.delete(item.id);
            apply();refreshStats();
            if(filter==='later'&&res.revisited)renderRecords();
          }catch(error){inform(error.message);}finally{mark.disabled=false;}
        },'rv-muted-btn');
        apply();
      }
      n++;
    }
    if(!n)node(rows,'p','已回看当前档案里的复查点。','rv-helper');
  }
  function refreshStats(){
    const total=data.records.reduce((n,r)=>n+r.items.length,0);
    el('rv-later').textContent='待回看 '+(total-revisited.size);
    el('rv-subhead').textContent=data.records.length+' 份学习记录  ·  '+data.materials+' 份归档材料  ·  '+total+' 个复查点';
    if(el('count-later'))el('count-later').textContent=total-revisited.size;
  }
  function progressBar(parent,label,value){
    const bar=node(parent,'progress','','level-bar');
    bar.max=100;
    bar.value=value;
    bar.setAttribute('aria-label',label);
    return bar;
  }
  function progressCard(parent,model){
    const box=section(parent,'plan-meter');
    const title=section(box,'plan-label');
    icon(title,'sparkles');
    node(title,'strong','Paper 1 理解进度');
    node(title,'b',model.percent+'%');
    progressBar(box,'Paper 1 理解进度',model.percent);
    const note=node(box,'details','','plan-description');
    node(note,'summary',model.passed+' 道达到 80%  ·  '+model.attempted+' 道已评分');
    node(note,'p','8 章等权。每章按不同题面最近的有效成绩，取最高 5 个得分率平均，缺少的题按零计算。第一章中热身占 20%，真题占 80%。以教师评分为先，也纳入已核实的 AI 练习分。仅阅读、保存不会加分。');
    return box;
  }
  function syncProgress(model){
    if(!model||!chapters)return;
    data.understanding=model;
    const meter=chapters.querySelector('.plan-meter');
    const card=progressCard(chapters,model);
    if(meter)meter.replaceWith(card);
    else chapters.prepend(card);
    for(const row of chapters.querySelectorAll('.rv-chapter-row')){
      const ref=model.chapters.find(q=>q.chapter===+row.dataset.chapter);
      if(!ref)continue;
      const group=row.querySelector('.chapter-summary');
      group.querySelector('progress')?.remove();
      progressBar(group,'第 '+ref.chapter+' 章理解进度',ref.percent);
      row.querySelector('small').textContent=ref.percent+'%';
      row.classList.toggle('chapter-done',ref.percent===100);
      row.title=navigation.chapterTitle(ref.chapter)+' · '+ref.attempted+' 道已评分 · '+ref.passed+' 道达到 80% · 点击练习';
    }
  }
  let updating=0;
  async function refresh(){
    if(!data || !data.understanding)return;
    const seq=++updating;
    const model=await api('/v1/revision/progress').catch(()=>null);
    if(seq===updating&&model){
      syncProgress(model);
      if(Object.hasOwn(model,'practice_set'))window.PracticeSets?.sync(model.practice_set);
    }
  }
  function basic(){
    const home=el('home-link');home.hidden=false;
    home.onclick=()=>{display('home-link');window.StudyPlan.activate();};
    const head=header('今日学习','');head.querySelector('.rv-kicker').textContent='CAMBRIDGE 9618';
    window.StudyPlan.mount(head,false);
  }
  function student(info){
    data=info;
    revisited=new Set(info.revisited);
    el('role-name').textContent=info.name;
    el('home-link').hidden=false;
    el('home-link').onclick=()=>{display('home-link');refresh();window.StudyPlan.activate();window.Insights?.refresh();};
    display('home-link');
    const head=header('你好，'+info.name,'');
    quickFind(head);
    const plan=window.StudyPlan.mount(head,true);
    const grid=section(el('revision'),'rv-grid');
    const main=section(grid,'rv-main');
    window.Insights?.home(plan.tasks);
    window.PracticeSets?.mount(plan.tasks,info.practice_set);
    window.Daily?.mount(main);
    const chapter=section(main,'card rv-chapter');
    const title=section(chapter,'rv-title');
    node(title,'span','PAPER 1   /   CHAPTER 01','rv-kicker');
    node(title,'span','','rv-counter').id='rv-count';
    node(chapter,'h2','信息表示','rv-main-heading');
    node(chapter,'p','Information representation','rv-desc');
    node(chapter,'p','进制转换、补码、图像与声音','rv-focus');
    const prog=node(chapter,'progress');
    prog.id='rv-progress';prog.max=info.exercises.length;
    prog.setAttribute('aria-label','热身答对数量');
    const actions=section(chapter,'rv-actions');
    const start=button(actions,'开始热身',()=>{
      const box=el('rv-drill');
      box.hidden=!box.hidden;
      start.textContent=box.hidden?'继续热身':'收起热身';
      if(!box.hidden){box.scrollIntoView({block:'nearest'});el('rv-answer').focus({preventScroll:true});}
    },'btn btn-primary');
    start.id='rv-start';
    if(Object.keys(data.progress).length)start.textContent=counts()===data.exercises.length?'再练一轮':'继续热身';
    practice(actions,'进入章节真题',1).id='rv-chapter-btn';
    const next=node(chapter,'p','','rv-chapter-next');
    next.id='rv-chapter-next';next.hidden=true;
    const drill=section(chapter,'rv-drill');
    drill.id='rv-drill';drill.hidden=true;
    node(drill,'strong','课前热身 · 自编短题，自动核对');
    section(drill,'rv-tabs').id='rv-tabs';
    section(drill,'rv-exercise').id='rv-exercise';
    exercise(Math.max(0,data.exercises.findIndex(q=>!data.progress[q.id]?.passed)));
    mountCorrections(plan.notebook);
    window.Community?.home(main);
    const links=section(main,'studio-links');
    for(const [name,key,action,id] of [
      ['待回看','bookmark',()=>{el('rv-later').click();log.scrollIntoView({block:'start'});},'count-later'],
      ['知识点','bulb',()=>{el('rv-topics').click();log.scrollIntoView({block:'start'});},'count-topics'],
      ['历年真题','books',()=>navigation.openPractice(),'count-bank']]){
      const b=button(links,'',()=>{if(id!=='count-bank')window.StudyPlan.tab('records');action();},'studio-shortcut');
      icon(b,key);node(b,'span',name);node(b,'strong',id==='count-topics'?info.topics.length:'–').id=id;
    }
    const log=section(plan.notebook,'card rv-archive');
    node(log,'h2','错题与学习记录');
    node(log,'p','','rv-helper').id='rv-subhead';
    const tabs=section(log,'rv-filters');
    for(const [key,label] of [['all','全部记录'],['later','待回看'],['topics','知识点']]){
      const b=button(tabs,label,()=>{
        filter=key;
        for(const t of tabs.children)t.setAttribute('aria-pressed',String(t===b));
        renderRecords();
      },'rv-filter');
      b.id='rv-'+key;
      b.setAttribute('aria-pressed',String(key===filter));
    }
    rows=section(log,'rv-rows');
    refreshStats();renderRecords();
    const side=section(grid,'rv-side');
    chapters=section(side,'card rv-block studio-map');
    node(chapters,'h2','章节地图');
    node(chapters,'p','正在载入题库…','rv-helper');
    const review=section(plan.notesSide,'card rv-block studio-weak');
    node(review,'h2','上次的薄弱点');
    const weak=info.topics.filter(q=>q.status==='Needs Review');
    for(const q of weak.slice(0,5)){
      const line=practice(review,'',q.chapter,null,'rv-weak');
      node(line,'span','Ch. '+q.chapter);
      node(line,'strong',q.topic);
    }
    if(!weak.length)node(review,'p','历史记录未标出需要复习的知识点。','rv-helper');
    button(review,'查看历史判断 →',()=>{el('rv-topics').click();log.scrollIntoView({block:'start'});},'rv-link');
    node(plan.notesSide,'p','回看标记只记录复习动作，原始批改和教师判断保持不变。','rv-foot');
    window.StudyPlan.registerLibrary(grid);
  }
  function ready(items){
    bank=items;
    window.Insights?.ready(items);
    bankById.clear();byChapter.clear();
    window.PracticeSets?.ready(items);
    for(const q of items){
      bankById.set(q.id,q);
      const chapter=chapterOf(q);
      if(!chapter)continue;
      if(!byChapter.has(chapter))byChapter.set(chapter,[]);
      byChapter.get(chapter).push(q);
    }
    for(const b of el('revision').querySelectorAll('[data-practice]'))available(b);
    renderCorrections();
    el('count-bank').textContent=items.length;
    el('rv-chapter-btn').textContent='本章真题 · '+(byChapter.get('1')?.length||0)+' 道';
    chapters.replaceChildren();
    const top=section(chapters,'rv-title');
    node(top,'h2','章节地图');
    node(top,'span',byChapter.size+' 章 · '+items.length+' 道','rv-counter');
    const tabs=section(chapters,'map-papers');
    const list=section(chapters,'rv-directory');
    const groups=new Map();
    for(let paper=1;paper<=4;paper++){
      const panel=section(list,'paper-path');
      const b=button(tabs,'P'+paper,()=>{
        for(const {panel:part,b:tab} of groups.values()){
          part.hidden=part!==panel;tab.setAttribute('aria-pressed',String(tab===b));
        }
        list.scrollTop=0;
      },'paper-tab');
      b.setAttribute('aria-label','Paper '+paper);b.title='Paper '+paper;
      groups.set(paper,{panel,b});
    }
    for(const [num,questions] of [...byChapter].sort((a,b)=>Number(a[0])-Number(b[0]))){
      const q={name:navigation.describe(questions[0]).topic,n:questions.length};
      const group=groups.get(+num<=8?1:+num<=12?2:+num<=18?3:4);
      const b=practice(group.panel,'',num,null,'rv-chapter-row');
      b.title=q.name+' · '+q.n+' 道真题';
      if(num==='1')b.classList.add('starting');
      node(b,'span',num.padStart(2,'0'));
      b.dataset.chapter=num;
      const groupText=section(b,'chapter-summary');
      node(groupText,'strong',navigation.chapterTitle(num)||q.name);
      node(b,'small',q.n+' 题');
    }
    for(const {panel,b} of groups.values())b.disabled=!panel.children.length;
    [...groups.values()].find(x=>!x.b.disabled)?.b.click();
    practice(chapters,'浏览全部真题 →',null,null,'rv-link');
    syncProgress(data.understanding);
  }
  async function staff(){
    let people=await api('/v1/teacher/revision');
    if (!people.length)return;
    const entry=el('class-link');
    entry.hidden=false;
    let generation=0;
    async function updateRoster(background=false){
      const load=++generation;
      if(background && (document.hidden || el('revision').hidden || !el('rv-roster') || el('rv-roster').querySelector('.invite-action:disabled')))return;
      if(el('revision').hidden){
        display('class-link');
        el('revision').replaceChildren();
        header('G11 · 学习进度','按学生查看注册状态、Paper 1 练习表现和历史复查点。');
        window.ChapterClass.mount(el('revision'));
      }
      const latest=await api('/v1/teacher/revision').catch(()=>null);
      if(load!==generation || el('revision').hidden)return;
      if(!latest){if(!background)inform('班级列表暂时无法读取，请稍后再试。');return;}
      const current=el('rv-roster');
      const changed=JSON.stringify(people)!==JSON.stringify(latest);
      if(background && !changed)return;
      const previous=new Map();
      if(current){
        for(const [i,person] of people.entries()){
          const old=current.children[i];
          if(old)previous.set(person.view,{element:old,person});
        }
      }
      people=latest;
      const summary=el('revision').querySelector('.rv-top p');
      const active=people.filter(p=>p.passed>0||p.understanding?.attempted>0).length;
      if(summary)summary.textContent=people.length+' 名学生　·　'+people.filter(p=>p.registered).length+' 人已注册　·　'+active+' 人已取得练习进度';
      el('rv-roster')?.remove();
      const roster=section(el('revision'),'card rv-archive');roster.id='rv-roster';
      for(const row of latest){
        const prior=previous.get(row.view);
        if(prior && JSON.stringify(prior.person)===JSON.stringify(row)){
          roster.append(prior.element);
          continue;
        }
        const r=section(roster,'rv-person');
        const identity=section(r,'roster-name');
        node(identity,'strong',row.name);
        node(identity,'small',row.registered?'已注册 · '+row.username:'待注册');
        if(row.registered&&row.last_login)node(identity,'small','最近登录 '+new Date(row.last_login).toLocaleDateString('zh-CN'));
        const study=section(r,'roster-score');
        const u=row.understanding;
        const label=node(study,'strong','Paper 1');
        node(label,'span',(u?.percent||0)+'%');
        progressBar(study,row.name+' Paper 1',u?.percent||0);
        node(study,'small','热身 '+row.passed+'/7 · '+(u?.attempted||0)+' 道已评分 · '+row.items+' 个复查点');
        const controls=section(r,'roster-actions');
        window.Accounts?.inviteControls(controls,row);
        if(!row.registered && prior?.element.querySelector('.account-invite')){
          controls.replaceWith(prior.element.querySelector('.roster-actions'));
        }
        if(u){
          const more=node(r,'details','','roster-chapters');
          more.open=!!prior?.element.querySelector('.roster-chapters[open]');
          node(more,'summary','查看 8 章进度与得分');
          for(const c of u.chapters){
            const item=section(more,'roster-chapter');
            node(item,'strong',c.chapter+' · '+navigation.chapterTitle(c.chapter));
            progressBar(item,'第 '+c.chapter+' 章',c.percent);
            node(item,'span',c.percent+'%');
            node(item,'small',c.evidence.map(e=>navigation.describe({id:e.question_id}).label+'   '+e.score+'/'+e.max_marks+' · '+(e.source==='teacher'?'教师':'AI')).join('　')||'暂无已评分真题');
          }
        }
        if(row.practice_set)window.PracticeSets?.staff(r,row.practice_set,prior?.element);
        if(!personal)continue;
        const link=node(controls,'a','打开学生端 ↗','btn btn-outline-primary btn-sm');
        link.href=row.view==='student'?'/':'/#view='+row.view;
        link.target='cs-personal-'+row.view;
        link.addEventListener('click',event=>{
          if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
          const tab=window.open('',link.target);
          if(!tab)return;
          event.preventDefault();
          try{
            if(tab.location.href!==link.href)tab.location.replace(link.href);
          }catch{tab.location=link.href;}
          tab.focus();
        });
      }
    }
    entry.onclick=()=>updateRoster();
    if(location.hash==='#class')await updateRoster();
    setInterval(()=>updateRoster(true),15000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateRoster(true);});
  }
  // Recommend only published items with a confirmed link to this topic.
  function related(ids){
    const pool=ids.filter(id=>bankById.has(id));
    if(!pool.length)return null;
    const retry=corrections.find(row=>pool.includes(row.question_id));
    const fresh=pool.find(id=>!practiceHistory.has(id));
    const id=retry?.question_id||fresh||pool[0];
    return {id,marks:bankById.get(id).max_marks,
      reason:retry?'订正错题':fresh?'试一道新题':'重做真题'};
  }
  return {leave,student,basic,ready,staff,refresh,syncPractice,related};
})();
