'use strict';
// Only active in the signed-in student's revision workspace. No progress is
// persisted in local storage, query strings or URL fragments.
window.StudyMap=(()=>{
  const status={task:'有任务',retry:'待订正',pending:'暂未获评',scheduled:'已安排回练',due:'到期回练',
                history:'建议复习',new:'待练习',unavailable:'待配题'};
  const glyph={task:'clipboard-check',retry:'pencil',pending:'clock',scheduled:'check',due:'refresh',
               history:'bulb',new:'book-2',unavailable:'info-circle'};
  const order=['task','retry','due','history','pending','scheduled','new','unavailable'];
  let root,bank,data,request=0,pending,chapter=1,key='',mode='map',scope='all',page=0,returnTopic;
  const add=(p,tag,cls='',s)=>{
    const e=document.createElement(tag);e.className=cls;if(s!=null)e.textContent=s;p.append(e);return e;
  };
  const box=(p,cls)=>add(p,'div',cls);
  const icon=(p,g)=>{const i=add(p,'i','ti ti-'+g);i.setAttribute('aria-hidden','true');return i;};
  function button(p,label,fn,cls='',glyph){
    const b=add(p,'button',cls,label);b.type='button';b.onclick=fn;
    if(glyph)icon(b,glyph);
    return b;
  }
  const title=t=>window.StudyPlan.topicName(t);
  const chapterName=n=>String(n).padStart(2,'0')+'  '+navigation.chapterTitle(n);
  const qname=id=>navigation.describe(bank.get(id)||{id}).label;
  const time=d=>Math.round((Date.parse(d)-Date.parse(data.day))/86400000);
  const date=d=>d.slice(5).replace('-',' 月 ')+' 日';
  const until=d=>time(d)<0?'已到期':!time(d)?'今天':time(d)===1?'明天':date(d);
  const visible=()=>root&&!root.hidden&&!el('revision').hidden&&!leaving&&role==='student';
  const rank=r=>order.indexOf(r.status);
  const chapters=()=>[...new Set(data.topics.map(x=>x.chapter))].sort((a,b)=>a-b);
  const entries=n=>data.topics.filter(t=>t.chapter===n);
  function mount(p){root=p;}
  function ready(catalog){bank=catalog;if(visible())refresh();}
  function open(){
    if(!visible())return;
    // Returning from a paper is a local navigation action. Resolve it before
    // fetching updates so a late response cannot undo the next selection.
    if(data&&returnTopic){
      const target=returnTopic;
      returnTopic=null;
      navigate(target);
    }
    if(!bank&&!root.firstChild)add(root,'p','sm-note','正在读取已开放的题目…').setAttribute('role','status');
    refresh();
  }
  function refresh(){
    if(!visible()||!bank||document.hidden)return;
    if(pending){pending.again=true;return;}
    const id=++request;
    const run=pending={again:false};
    if(!data){root.replaceChildren();add(root,'p','sm-note','正在整理练习记录…').setAttribute('role','status');}
    api('/v1/study-map').then(result=>{
      if(id!==request||!visible())return;
      const changed=JSON.stringify(result)!==JSON.stringify(data);
      data=result;
      if(!data.topics.length){
        root.replaceChildren();add(root,'p','sm-note','还没有已整理的知识点。');return;
      }
      if(returnTopic){
        const focus=data.topics.find(t=>t.topic===returnTopic);
        returnTopic=null;
        if(focus){navigate(focus.topic);return;}
      }
      if(!data.topics.some(t=>t.topic===key)){
        const current=entries(chapter).filter(t=>t.questions.length);
        const first=current[0]||data.topics.find(t=>t.questions.length)||data.topics[0];
        key=first.topic;chapter=first.chapter;
      }
      if(changed||!root.querySelector('.sm-banner'))render(true);
    }).catch(()=>{
      if(id!==request||leaving)return;
      data=null;root.replaceChildren();
      const err=box(root,'sm-note');add(err,'p','','未能读取知识地图，稍后再试。');
      button(err,'重新载入',refresh,'sm-link','refresh');
    }).finally(()=>{
      if(pending===run)pending=null;
      if(run.again&&visible())refresh();
    });
  }
  function navigate(topic,focus=false){
    const t=data.topics.find(t=>t.topic===topic);
    if(!t)return;
    key=t.topic;chapter=t.chapter;mode='map';page=0;
    render();
    const node=root.querySelector('.sm-stop[aria-pressed=true]');
    if(node){
      node.scrollIntoView({block:'nearest',inline:'center'});
      if(focus)node.focus({preventScroll:true});
    }
  }
  function selectChapter(n){
    const items=entries(n);
    const first=[...items].sort((a,b)=>rank(a)-rank(b))[0];
    if(first)navigate(first.topic);
    root.querySelector('.sm-chapter')?.focus({preventScroll:true});
  }
  function hero(){
    const wrap=box(root,'sm-banner');
    const art=add(wrap,'img','sm-beacon');art.alt='';art.src='/ui/meadow.svg';
    const text=box(wrap,'sm-intro');
    add(text,'small','','CAMBRIDGE 9618   /   AS');
    add(text,'h2','',mode==='calendar'?'复习日历':mode==='parts'?'小问回练':'知识地图');
    add(text,'p','',mode==='calendar'?'按考点安排下一次回练。':mode==='parts'?
      (data.part_count?'已核对 '+data.part_count+' 个小问 · '+data.improved_parts+' 个有进步':'按小问看反馈，回到原卷练习。'):
      data.topic_count+' 个考点 · 已获评 '+data.graded+' / '+data.mapped+' 组真题');
    const tabs=box(text,'sm-mode');
    for(const [value,label] of [['map','考点路线'],['parts','小问回练'],['calendar','复习日历']]){
      const b=button(tabs,label,()=>{
        mode=value;scope=value==='parts'?'weak':'all';render();
        root.querySelector('.sm-mode [aria-pressed=true]').focus({preventScroll:true});
      });
      b.setAttribute('aria-pressed',String(mode===value));b.dataset.mode=value;
      if(value==='calendar'&&data.due)add(b,'b','',data.due);
      if(value==='parts'&&data.weak_parts)add(b,'b','',data.weak_parts);
    }
  }
  function toolbar(){
    const tools=box(root,'sm-tools');
    const strip=box(tools,'sm-strip');
    const prev=button(strip,'',()=>selectChapter(chapter-1),'sm-arrow','arrow-left');
    prev.disabled=!chapters().includes(chapter-1);prev.setAttribute('aria-label','上一章');
    const select=add(strip,'select','sm-chapter');select.setAttribute('aria-label','选择章节');
    const groups=[1,2].map(p=>{const g=add(select,'optgroup');g.label='Paper '+p;return g;});
    for(const c of chapters()){
      const n=entries(c).filter(t=>['task','due','retry'].includes(t.status)).length;
      groups[c<=8?0:1].append(new Option(chapterName(c)+(n?' · '+n+' 项待练':''),String(c)));
    }
    select.value=String(chapter);select.onchange=()=>selectChapter(Number(select.value));
    const next=button(strip,'',()=>selectChapter(chapter+1),'sm-arrow','arrow-right');
    next.disabled=!chapters().includes(chapter+1);next.setAttribute('aria-label','下一章');
    const search=box(tools,'sm-search');
    icon(search,'search');
    const find=add(search,'input','');find.type='search';find.placeholder='查找考点，如链表、SQL';
    find.setAttribute('aria-label','查找考点');
    const results=box(search,'sm-results');results.hidden=true;
    find.oninput=()=>{
      const term=find.value.normalize('NFKC').trim().toLowerCase();
      results.replaceChildren();results.hidden=!term;
      if(!term)return;
      for(const row of data.topics){
        if(!(title(row.topic)+' '+row.topic+' '+chapterName(row.chapter)).toLowerCase().includes(term))continue;
        const b=button(results,'',()=>navigate(row.topic,true));
        add(b,'strong','',title(row.topic));add(b,'small','',chapterName(row.chapter));
      }
      if(!results.childElementCount)add(results,'p','','没有匹配的考点');
    };
    search.onfocusout=e=>{if(!search.contains(e.relatedTarget))results.hidden=true;};
    find.onfocus=()=>{if(find.value)find.oninput();};
    search.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){find.focus();results.hidden=true;}
      if(e.key==='Enter'&&e.target===find&&!results.hidden)results.querySelector('button')?.click();
      if(e.key==='ArrowDown'&&!results.hidden){e.preventDefault();(e.target===find?results.firstElementChild:e.target.nextElementSibling)?.focus();}
      if(e.key==='ArrowUp'&&!results.hidden){e.preventDefault();(e.target.previousElementSibling||find).focus();}
    };
  }
  function trail(host){
    const panel=box(host,'sm-trail');
    const list=entries(chapter);
    const top=box(panel,'sm-trackhead');
    add(top,'strong','','Paper '+(chapter<9?'1':'2'));
    add(top,'span','',list.length+' 个考点');
    const rail=box(panel,'sm-rail');
    list.forEach((t,index)=>{
      const current=t.topic===key;
      const b=button(rail,'',()=>navigate(t.topic,true),'sm-stop');
      b.dataset.state=t.status;b.setAttribute('aria-pressed',String(current));
      b.setAttribute('aria-controls','sm-detail');
      const stamp=box(b,'sm-orb');
      if(t.status==='new')add(stamp,'b','',index+1);else icon(stamp,glyph[t.status]);
      const desc=box(b,'sm-desc');
      add(desc,'strong','',title(t.topic));
      add(desc,'span','',t.status==='new'?t.questions.length+' 道真题':
        t.status==='scheduled'?until(t.review.due_on)+'回练':status[t.status]);
      if(current)icon(b,'chevron-right');
    });
    rail.onkeydown=e=>{
      if(!['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(e.key))return;
      const i=list.findIndex(t=>t.topic===key);
      const next=list[i+(['ArrowDown','ArrowRight'].includes(e.key)?1:-1)];
      if(next){e.preventDefault();navigate(next.topic,true);}
    };
  }
  function openQuestion(t,q){
    if(!visible()||!q||!bank.has(q.question_id))return;
    guide(t.topic,q);
    if(q.pending_id)return navigation.openAttempt(q.question_id,q.pending_id);
    if(t.kind==='set'&&q.question_id===t.target)return window.PracticeSets.launch(t.target);
    return navigation.openPractice(null,q.question_id);
  }
  function guide(topic,q,fromParts=false,fromProgress=false,fromMedals=false,onBack=null,backLabel='今日重点'){
    if(!root||!q||!bank?.has(q.question_id))return;
    const strip=el('sm-context');
    strip.replaceChildren();
    const back=button(strip,onBack?backLabel:fromMedals?'真题勋章':fromProgress?'我的成长':fromParts?'小问回练':'知识地图',()=>{
      if(el('navigator').inert)return;
      if(onBack){onBack();return;}
      if(fromMedals){window.Community.achievements(topic);return;}
      if(fromProgress){window.SkillProgress.show(topic);return;}
      if(fromParts){mode='parts';returnTopic=null;}
      else returnTopic=topic;
      window.StudyPlan.go('map');
    },'sm-back');
    back.prepend(icon(document.createDocumentFragment(),'arrow-left'));
    add(strip,'span','',title(topic)+(q.focus?' · '+q.focus:''));
    strip.dataset.question=q.question_id;strip.hidden=false;
  }
  function note(t){
    const d=t.review;
    if(t.status==='task')return t.kind==='set'?'个人专项中的必做题':'老师布置了跟进练习';
    if(t.status==='retry')return t.questions.some(q=>q.attempt_id&&q.parts?.some(p=>p.weak))?
      '这个考点有小问得分低于 80%，可以先看反馈再订正。':'这组里有整题得分低于 80%，可以先看反馈再订正。';
    if(t.status==='pending')return '最新一次作答暂时没有有效评分，回练提醒已暂停。';
    if(t.status==='history')return t.tracked?'以往的学习记录标记了这个考点。':'历史批改中存在相关失分，建议重新练习。';
    if(t.status==='unavailable')return '暂时没有核对过的对应真题，可以先选其他考点。';
    if(d)return date(d.anchor_on)+(d.basis==='parts'?' 的相关小问均达到':' 的整题得分达到')+' 80%，'+(t.status==='due'?'现在可以再练一次。':'安排在'+until(d.due_on)+'回练。');
    return '选一道真题开始。先看小问提示，再按原卷完成整题。';
  }
  function actions(host,t,q,primary){
    const actions=box(host,'sm-actions');
    if(q.pending_id){
      button(actions,'查看已交作答',()=>openQuestion(t,q),'sm-link','clock');
    }else{
      const label=t.kind==='set'&&q.question_id===t.target?'进入专项':q.attempt_id?'重做原题':primary?'开始练习':'练这题';
      button(actions,label,()=>openQuestion(t,q),primary?'sm-cta':'sm-link','arrow-right');
    }
    if(q.attempt_id){
      button(actions,'查看反馈',()=>{guide(t.topic,q);navigation.openAttempt(q.question_id,q.attempt_id);},'sm-link');
      if(q.discussion_count)button(actions,'同题分享 '+q.discussion_count,()=>window.Community.open({id:q.attempt_id,question_id:q.question_id}),'sm-link','messages');
    }
  }
  function card(p,t,q,first){
    const r=box(p,first?'sm-feature':'sm-question');
    const line=box(r,'sm-caption');
    add(line,'strong','',qname(q.question_id)+' · '+q.max_marks+' 分');
    if(q.pending_id)add(line,'span','sm-tag','已交待评');
    else if(q.attempt_id)add(line,'span','sm-tag',q.score+' / '+q.max_marks+' 分');
    else if(q.seen)add(line,'span','sm-tag','练过同组题');
    else if(first)add(line,'span','sm-tag',t.kind==='transfer'?'换题检验':'推荐');
    if(q.focus)add(r,'p','sm-focus',q.focus);
    window.PartPractice.badges(r,q.parts);
    if(q.sibling)add(r,'p','sm-micro','这道题与已收录的代表题相近，按本卷题号回看。');
    if(q.attempt_id)add(r,'p','sm-micro',date(q.day)+' · '+(q.source==='teacher'?'教师评分':'AI 初评')+' · 整题 '+q.score+' / '+q.max_marks+' 分');
    actions(r,t,q,first);
  }
  function detail(host,t){
    const panel=box(host,'sm-detail');panel.id='sm-detail';panel.dataset.state=t.status;
    const head=box(panel,'sm-head');
    add(head,'h3','',title(t.topic));
    add(head,'span','sm-state',status[t.status]);
    if(t.topic!==title(t.topic))add(panel,'div','sm-english',t.topic);
    add(panel,'p','sm-blurb',note(t));
    const pick=t.questions.find(q=>q.question_id===t.target)||t.questions.find(q=>q.pending_id);
    if(pick)card(panel,t,pick,true);
    const tools=box(panel,'sm-actions sm-tools-topic');
    if(t.progress)button(tools,'查看成长记录',()=>window.SkillProgress.show(t.topic),'sm-link','chevron-right');
    button(tools,'练闪卡',()=>window.Community.practiceTopic(t.topic),'sm-link sm-cards','stack-2');
    const write=button(tools,'写一张闪卡',()=>window.Community.shareCard(t.topic),'sm-link sm-write','pencil');
    write.setAttribute('aria-label','写一张闪卡 · '+title(t.topic));
    if(t.related){
      const b=button(panel,'',()=>navigate(t.related.topic,true),'sm-related');
      icon(b,'bulb');
      const caption=box(b,'sm-desc');
      add(caption,'strong','','关联考点 · '+title(t.related.topic));
      add(caption,'span','',t.related.why);
      icon(b,'chevron-right');
    }
    const others=t.questions.filter(q=>q!==pick).sort((a,b)=>Number(!!b.pending_id)-Number(!!a.pending_id)||Number(!!b.attempt_id)-Number(!!a.attempt_id));
    if(others.length){
      const summary=box(panel,'sm-subhead');
      add(summary,'h4','','其他真题');
      add(summary,'span','',others.length+' 道');
      for(const q of others.slice(0,(page+1)*4))card(panel,t,q,false);
      if(others.length>(page+1)*4)button(panel,'再看几道',()=>{page++;render();},'sm-link','chevron-down');
    }
    add(panel,'p','sm-disclaimer','有对应分项时按相关小问安排回练，只有总分时按整题安排。同组变体只计一次。');
  }
  function calendar(){
    const all=data.topics.filter(t=>t.review).sort((a,b)=>a.review.due_on.localeCompare(b.review.due_on));
    const wrap=box(root,'sm-calendar');
    const h=box(wrap,'sm-head');add(h,'h3','','回练安排');
    const choose=value=>{scope=value;render();root.querySelector('.sm-calendar [aria-pressed=true]')?.focus({preventScroll:true});};
    const reset=button(h,'全部 '+all.length,()=>choose('all'),'sm-link');reset.setAttribute('aria-pressed',String(scope==='all'));
    const days=box(wrap,'sm-week');
    for(let i=0;i<7;i++){
      const d=new Date(Date.parse(data.day)+i*86400000);
      const amount=all.filter(t=>i===0?time(t.review.due_on)<=0:time(t.review.due_on)===i).length;
      const b=button(days,'',()=>choose(i),'sm-date');
      add(b,'span','',i?'周'+'日一二三四五六'[d.getUTCDay()]:'今天');
      add(b,'strong','',d.getUTCDate());
      add(b,'small','',amount?amount+' 项':'—');
      b.setAttribute('aria-pressed',String(scope===i));
      b.setAttribute('aria-label',date(d.toISOString().slice(0,10))+'，'+amount+' 个考点'+(i===0?'，含已到期':''));
      if(amount)b.classList.add('sm-due');
    }
    const list=all.filter(t=>scope==='all'||(scope===0?time(t.review.due_on)<=0:time(t.review.due_on)===scope));
    if(!list.length){
      const empty=box(wrap,'sm-no');
      add(empty,'strong','',all.length?'这天没有安排':'还没有回练安排');
      add(empty,'p','',all.length?'选择其他日期，或查看全部安排。':'完成真题后，相关小问都达到 80% 的考点会安排在次日回练。只有总分时按整题安排。');
      if(all.length)button(empty,'查看全部',()=>choose('all'),'sm-link','arrow-right');
      else button(empty,'去选考点',()=>navigate(key),'sm-link','arrow-right');
    }
    for(const row of list){
      const b=button(wrap,'',()=>navigate(row.topic,true),'sm-review');
      const d=row.review;
      add(b,'span','sm-when',until(d.due_on));
      const desc=box(b,'sm-desc');
      add(desc,'strong','',title(row.topic));
      add(desc,'span','',chapterName(row.chapter)+' · '+d.interval+' 天间隔 · '+(d.basis==='parts'?'小问':'整题'));
      add(b,'span','sm-original',qname(d.prior_question_id));
      icon(b,'chevron-right');
    }
    const explain=add(wrap,'details','sm-policy');
    add(explain,'summary','','回练日期怎么算？');
    add(explain,'p','','以上海日期为准，按 '+data.intervals.join('、')+' 天安排。到期复习时，相关小问均达到 80% 后可延长间隔。缺少对应的小问分数时按整题得分计算。提前练习不推迟原计划。低于 80% 会重新起算，一天最多进一档。');
    add(explain,'p','','一道题可关联多个考点。日历按考点显示，首页会合并重复提醒。出现新作答时等待有效评分，改分后按最新结果重新安排。');
  }
  function render(keepSearch=false){
    if(!visible()||!data)return;
    const query=keepSearch&&root.querySelector('.sm-search:focus-within input');
    root.replaceChildren();hero();
    if(mode==='calendar'){calendar();return;}
    if(mode==='parts'){
      const launch=(p,feedback)=>{
        if(!visible()||!bank.has(p.question_id))return;
        const clue=p.focus.split(' · ').slice(1).join(' · ');
        guide(p.topic||'原卷练习',{...p,focus:p.part+(clue?' · '+clue:'')},true);
        if(feedback||p.pending_id)return navigation.openAttempt(p.question_id,feedback?p.attempt_id:p.pending_id);
        navigation.openPractice(null,p.question_id);
      };
      window.PartPractice.render(root,data,scope,{qname,title,launch,
        topic:t=>navigate(t||key,true),choose:value=>{scope=value;render();
          root.querySelector('.pm-filters [aria-pressed=true]')?.focus({preventScroll:true});}});
      return;
    }
    toolbar();
    const split=box(root,'sm-split');
    trail(split);
    detail(split,data.topics.find(t=>t.topic===key));
    if(query){
      const find=root.querySelector('.sm-search input');
      find.value=query.value;find.focus({preventScroll:true});
      find.setSelectionRange(query.selectionStart,query.selectionEnd);
    }
    requestAnimationFrame(()=>{
      const active=root.querySelector('.sm-stop[aria-pressed=true]');
      if(!active||!visible())return;
      const parent=active.parentElement;
      if(parent.scrollWidth>parent.clientWidth)parent.scrollLeft=active.offsetLeft-parent.clientWidth/2+active.offsetWidth/2;
      if(parent.scrollHeight>parent.clientHeight)parent.scrollTop=active.offsetTop-parent.clientHeight/2+active.offsetHeight/2;
    });
  }
  function parts(){
    returnTopic=null;mode='parts';scope='weak';window.StudyPlan.go('map');render();
  }
  function toTopic(topic){returnTopic=topic;window.StudyPlan.go('map');}
  return {mount,ready,open,refresh,guide,parts,toTopic};
})();
