'use strict';
// Share only the topic. All eligibility and awards come from the server.
window.ClassRelay=(()=>{
  const add=(p,tag,c='',text)=>{
    const n=document.createElement(tag);n.className=c;
    if(text!=null)n.textContent=text;
    p.append(n);return n;
  };
  const box=(p,c)=>add(p,'div',c);
  const icon=(p,name)=>{const i=add(p,'i','ti ti-'+name);i.setAttribute('aria-hidden','true');return i;};
  function button(p,c,text,fn,glyph){
    const b=add(p,'button',c,text);b.type='button';b.onclick=fn;
    if(glyph)b.prepend(icon(b,glyph));
    return b;
  }
  const short=day=>day.slice(5).replace('-','/');
  // Spread first cards across empty topics. The random offset is local to
  // this page and does not use an identifier or any personal history.
  const pick=crypto.getRandomValues(new Uint16Array(1))[0];
  function pickTopic(pool,lesson){
    const similar=pool.filter(t=>lesson?.cards.some(c=>c.topic===t.topic));
    const options=similar.length?similar:pool;
    return options[pick%options.length].topic;
  }
  function next(topics,lesson){
    for(const [kind,test] of [
      ['practice',t=>t.peers&&!t.checked],
      ['write',t=>!t.shared&&!t.pending],
      ['write',t=>!t.own&&!t.pending],
      ['practice',t=>t.peers]
    ]){
      const pool=topics.filter(test);
      if(pool.length)return [kind,pickTopic(pool,lesson)];
    }
    return ['warm',topics[pick%topics.length].topic];
  }
  function entry(parent){
    const b=button(parent,'sp-box sp-share rl-entry','',()=>window.Community.relay());
    const pic=add(b,'img','rl-icon');pic.src='/ui/relay.svg';pic.alt='';
    const copy=box(b,'sp-center');
    add(copy,'strong','','班级接力');
    const hint=add(copy,'span','','先练三张示范卡，再给同学出题');
    window.RelayLesson.home(hint);
    icon(b,'chevron-right');
  }
  function goal(list,pass,title,note){
    const row=add(list,'li','rl-goal');row.dataset.done=String(pass);
    const check=box(row,'rl-check');icon(check,pass?'check':'circle-dashed');
    check.setAttribute('role','img');check.setAttribute('aria-label',pass?'已达成':'进行中');
    const copy=box(row,'rl-copy');
    add(copy,'strong','',title);add(copy,'span','',note);
  }
  function medal(p,cls,title,desc,done,glyph){
    const row=box(p,'rl-medal '+cls);row.dataset.earned=String(done);
    icon(box(row,'rl-seal'),glyph);
    const copy=box(row,'rl-copy');
    const line=box(copy,'rl-line');
    add(line,'strong','',title);add(line,'small','',done?'已点亮':'待点亮');
    add(copy,'span','',desc);
  }
  function draw(p,d,teacher,actions){
    const old=p.contains(document.activeElement)?document.activeElement:null;
    const keep=old?.className;
    const oldTopic=old?.closest('.rl-topic')?.dataset.topic;
    const expanded=p.querySelector('.rl-rules')?.open;
    const prev=p.querySelector('.rl-board');
    const changed=prev&&prev.dataset.complete!==String(d.team.complete);
    p.replaceChildren();
    const root=add(p,'section','rl-board');
    root.setAttribute('aria-label','本周班级接力');
    Object.assign(root.dataset,{chapter:d.chapter,start:d.start,complete:d.team.complete});
    if(changed&&d.team.complete)root.classList.add('rl-celebrate');
    const t=d.team;
    const top=box(root,'rl-sky');
    const lead=box(top,'rl-lead');
    const date=box(lead,'rl-date');
    icon(date,'calendar-event');date.append('班级接力　'+short(d.start)+' — '+short(d.end));
    const chapter='第 '+d.chapter+' 章 · '+navigation.chapterTitle(d.chapter);
    add(lead,'h2','',t.complete?'全班接力达成！':chapter);
    add(lead,'p','',t.complete?chapter+' 徽章已点亮':
      teacher?'选三张卡示范，学生练完就能自己出题。':'先练三张，再换个例子考考同学。');
    if(teacher)button(lead,'co-main rl-next','去审核投稿',actions.check,'clipboard-check');
    else{
      const [action,topic]=next(d.topics,d.lesson);
      const ready=d.topics.filter(x=>!x.pending);
      const missing=ready.filter(x=>!x.shared);
      const draft=missing.length?missing:ready;
      if(draft.length)root.dataset.draft=pickTopic(draft,d.lesson);
      const verb={write:'写张卡',practice:'练同学卡',warm:'先热身'}[action];
      const b=button(lead,'co-main rl-next',verb+' · '+window.CardStudio.label(topic),
        ()=>actions[action](topic),action==='write'?'pencil':'stack-2');
      b.dataset.topic=topic;
    }
    if(actions.select)window.RelayLesson.show(lead,d,teacher,actions);
    const art=add(top,'img','rl-art');art.alt='';art.src='/ui/relay.svg';
    const goals=add(root,'ol','rl-goals');
    goal(goals,t.writers,'一起创作',t.writers?'至少 2 位作者已发布':'需要 2 位作者发布闪卡');
    goal(goals,t.published===3,'覆盖考点',t.published+' / 3 个考点已有卡');
    goal(goals,t.practiced===3,'互相练习',t.readers?'已练 '+t.practiced+' / 3 个考点':'3 人合练 3 个考点');
    if(!teacher){
      const count=[t.complete,d.mine.published>0,d.mine.practiced>=2,d.mine.guide].filter(Boolean).length;
      const jump=button(root,'rl-jump','我的徽章　'+count+' / 4',()=>{
        badges.focus({preventScroll:true});badges.scrollIntoView({block:'center'});
      },'sparkles');
      icon(jump,'chevron-down');
    }
    const announce=add(root,'span','rl-announce');announce.setAttribute('role','status');
    if(changed)requestAnimationFrame(()=>{announce.textContent=t.complete?'本周班级接力已达成':'班级接力进度已更新';});
    const content=box(root,'rl-layout'),left=box(content,'rl-list'),aside=add(content,'aside','rl-aside');
    const head=box(left,'rl-line rl-heading');
    add(head,'h3','',teacher?'本周考点':'选一个考点');
    if(!teacher)button(head,'co-link rl-mine','我的投稿',actions.mine,'chevron-right');
    const grid=box(left,'rl-grid');
    const glyphs=['binary','math-function','typography','photo','headphones','box'];
    for(const [i,x] of d.topics.entries()){
      const item=window.CardStudio.get(x.topic);
      const tile=add(grid,'article','rl-topic');tile.dataset.topic=x.topic;
      const line=box(tile,'rl-line');
      const mark=box(line,'rl-symbol');
      icon(mark,d.chapter===1?glyphs[i]:'stack-2');
      const name=item.label;
      add(line,'strong','',name);
      const state=add(tile,'span','rl-state',x.shared?'已有 '+x.shared+' 张卡':teacher?'还没有已发布的卡':'等第一张卡');
      if(!teacher){
        if(x.own)state.append(' · 我已发布');
        if(x.pending)state.append(' · 审核中');
        if(x.checked)state.append(' · 本周已练');
      }
      add(tile,'p','',item.prompt);
      if(!teacher){
        const bar=box(tile,'rl-bar');
        function action(cls,txt,fn,main){
          const b=button(bar,cls+(main?' rl-primary':''),txt,()=>fn(x.topic));
          b.setAttribute('aria-label',txt+' · '+name);
        }
        if(x.peers)action('rl-practice',x.checked?'再练同学卡':'练同学卡',actions.practice,true);
        if(!x.pending)action('rl-write',x.own?'再写一张':'写张卡',actions.write,!x.peers);
        if(!x.peers)action('rl-warm','先热身',actions.warm,false);
      }
    }
    const badges=box(aside,'rl-panel');
    badges.tabIndex=-1;
    add(badges,'h3','',teacher?'班级徽章':'我的本周徽章');
    medal(badges,'rl-team','班级接力',t.complete?'全班本周目标达成':'全班一起完成三个目标',t.complete,'flag');
    if(!teacher){
      medal(badges,'rl-author','出题手',d.mine.published?'已为 '+d.mine.published+' 个考点发布卡片':'在本章发布一张闪卡',d.mine.published>0,'pencil');
      medal(badges,'rl-reader','接棒人','练同学卡，覆盖 '+Math.min(d.mine.practiced,2)+' / 2 个考点',d.mine.practiced>=2,'stack-2');
      medal(badges,'rl-guide','小讲师',d.mine.guide?'至少 3 位同学练过你的卡':'让 3 位同学练到你的卡',d.mine.guide,'school');
      button(badges,'rl-return','回到本周考点',()=>{
        const target=left.querySelector('button:not(.rl-mine)');
        target?.focus({preventScroll:true});head.scrollIntoView({block:'start'});
      },'arrow-up');
    }
    const last=box(aside,'rl-panel rl-last');
    const target=button(aside,'rl-panel pc-link',teacher?'查看真题检验汇总':'练卡后做真题检验',()=>window.Community.checkpoint(),'clipboard-check');
    icon(target,'chevron-right');
    if(d.previous.complete){
      icon(last,'history');add(last,'strong','','上周 · 第 '+d.previous.chapter+' 章');
      add(last,'span','','接力达成');
    }else{
      const n=d.chapter%12+1;
      icon(last,'calendar-event');add(last,'strong','','下周 · 第 '+n+' 章');
      add(last,'span','',navigation.chapterTitle(n));
    }
    const guide=add(aside,'details','rl-panel rl-rules');
    guide.open=!!expanded;
    add(guide,'summary','','接力怎么算？');
    for(const text of [
      '每周一按上海时间换章。本章已审核发布的旧卡也能参加。两位作者合计覆盖三个考点即可。',
      '本周至少三位同学练别人的卡，合计覆盖三个考点。翻面后选“再练一次”或“记住了”都算参与。练自己的卡、热身、收藏和点赞都不计入。',
      '示范卡沿用个人自测记录，不计入同学互练。三张卡的勾表示本周自测过，不代表答对。',
      '同一考点重复练只算一次。练习者不足三人时隐藏班级练习进度。个人徽章仅本人可见。',
      '撤回、举报或下架后会重算。徽章记录参与情况，不代表掌握程度，也不额外增加 XP 或考试分数。'
    ])add(guide,'p','',text);
    if(keep){
      const b=[...root.querySelectorAll('button,summary')].find(n=>n.className===keep&&n.closest('.rl-topic')?.dataset.topic===oldTopic);
      b?.focus({preventScroll:true});
    }
  }
  return {draw,entry};
})();
