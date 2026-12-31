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
  const short=day=>{
    // Reject overflow dates (2026-02-30) instead of rolling into March.
    if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return '—';
    const d=new Date(day+'T00:00:00Z');
    return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==day?'—':
      d.toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});};
  // Spread first cards across empty topics. The random offset is local to
  // this page and does not use an identifier or any personal history.
  const pick=crypto.getRandomValues(new Uint16Array(1))[0];
  function pickTopic(pool,lesson){
    const cards=Array.isArray(lesson?.cards)?lesson.cards:[];
    const similar=pool.filter(t=>cards.some(c=>c&&c.topic===t.topic));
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
    return topics.length?['warm',topics[pick%topics.length].topic]:['warm',null];
  }
  function entry(parent){
    const b=button(parent,'sp-box sp-share rl-entry','',()=>window.Community.relay());
    const pic=add(b,'img','rl-icon');pic.src='/ui/relay.svg';pic.alt='';
    const copy=box(b,'sp-center');
    add(copy,'strong','','Class relay');
    const hint=add(copy,'span','','Study three examples, then write a question');
    window.RelayLesson.home(hint);
    icon(b,'chevron-right');
  }
  function goal(list,pass,title,note){
    const row=add(list,'li','rl-goal');row.dataset.done=String(pass);
    const check=box(row,'rl-check');icon(check,pass?'check':'circle-dashed');
    check.setAttribute('role','img');check.setAttribute('aria-label',pass?'Complete':'In progress');
    const copy=box(row,'rl-copy');
    add(copy,'strong','',title);add(copy,'span','',note);
  }
  function medal(p,cls,title,desc,done,glyph){
    const row=box(p,'rl-medal '+cls);row.dataset.earned=String(done);
    icon(box(row,'rl-seal'),glyph);
    const copy=box(row,'rl-copy');
    const line=box(copy,'rl-line');
    add(line,'strong','',title);add(line,'small','',done?'Earned':'Locked');
    add(copy,'span','',desc);
  }
  const num=v=>Number.isFinite(v)&&v>0?Math.min(9999,Math.trunc(v)):0;
  function draw(p,d,teacher,actions){
    // A malformed relay payload must degrade to an empty board, not crash
    // the whole Community page.
    d=d&&typeof d==='object'?d:{};
    d={...d,chapter:Number.isInteger(d.chapter)&&d.chapter>=1&&d.chapter<=12?d.chapter:1,
      team:d.team&&typeof d.team==='object'?d.team:{},
      topics:(Array.isArray(d.topics)?d.topics:[]).filter(x=>x&&typeof x==='object'&&typeof x.topic==='string').slice(0,50),
      mine:d.mine&&typeof d.mine==='object'?d.mine:{},
      previous:d.previous&&typeof d.previous==='object'?d.previous:{}};
    const t0=d.team;
    d.team={...t0,published:num(t0.published),practiced:num(t0.practiced),readers:num(t0.readers)};
    d.mine={...d.mine,published:num(d.mine.published),practiced:num(d.mine.practiced)};
    const old=p.contains(document.activeElement)?document.activeElement:null;
    const keep=old?.className;
    const keepTag=old?.tagName;
    const oldTopic=old?.closest('.rl-topic')?.dataset.topic;
    const oldNext=old?.dataset?.topic;
    const expanded=p.querySelector('.rl-rules')?.open;
    const prev=p.querySelector('.rl-board');
    const changed=prev&&prev.dataset.complete!==String(d.team.complete);
    p.replaceChildren();
    const root=add(p,'section','rl-board');
    root.setAttribute('aria-label','This week’s relay');
    Object.assign(root.dataset,{chapter:d.chapter,start:d.start,complete:d.team.complete});
    if(changed&&d.team.complete)root.classList.add('rl-celebrate');
    const t=d.team;
    const top=box(root,'rl-sky');
    const lead=box(top,'rl-lead');
    const date=box(lead,'rl-date');
    icon(date,'calendar-event');date.append('Class relay · '+short(d.start)+' — '+short(d.end));
    const chapter='Chapter '+d.chapter+' · '+navigation.chapterTitle(d.chapter);
    add(lead,'h2','',t.complete?'Class relay complete!':chapter);
    add(lead,'p','',t.complete?chapter+' badge earned':
      teacher?'Pick three examples. Students practise them before writing a card.':'Study three cards, then try a new example for your class.');
    if(teacher)button(lead,'co-main rl-next','Review posts',actions.check,'clipboard-check');
    else{
      const [action,topic]=next(d.topics,d.lesson);
      const ready=d.topics.filter(x=>!x.pending);
      const missing=ready.filter(x=>!x.shared);
      const draft=missing.length?missing:ready;
      if(draft.length)root.dataset.draft=pickTopic(draft,d.lesson);
      const verb={write:'Write a card',practice:'Practise class cards',warm:'Warm up'}[action];
      if(topic) { const b=button(lead,'co-main rl-next',verb+' · '+window.CardStudio.label(topic),
        ()=>actions[action](topic),action==='write'?'pencil':'stack-2');
      b.dataset.topic=topic; }
    }
    if(actions.select)window.RelayLesson.show(lead,d,teacher,actions);
    const art=add(top,'img','rl-art');art.alt='';art.src='/ui/relay.svg';
    const goals=add(root,'ol','rl-goals');
    goal(goals,t.writers,'Write together',t.writers?'At least two authors published':'Two authors need to publish');
    goal(goals,t.published>=3,'Topic coverage',Math.min(3,t.published)+' / 3 topics with cards');
    goal(goals,t.practiced>=3,'Peer practice',t.readers?'Practised '+Math.min(3,t.practiced)+' / 3 topics':'3 classmates across 3 topics');
    if(!teacher){
      const count=[t.complete,d.mine.published>0,d.mine.practiced>=2,d.mine.guide].filter(Boolean).length;
      const jump=button(root,'rl-jump','My badges · '+count+' / 4',()=>{
        badges.focus({preventScroll:true});badges.scrollIntoView({block:'center'});
      },'sparkles');
      icon(jump,'chevron-down');
    }
    const announce=add(root,'span','rl-announce');announce.setAttribute('role','status');
    if(changed)requestAnimationFrame(()=>{announce.textContent=t.complete?'This week’s class relay is complete':'Class relay updated';});
    const content=box(root,'rl-layout'),left=box(content,'rl-list'),aside=add(content,'aside','rl-aside');
    const head=box(left,'rl-line rl-heading');
    add(head,'h3','',teacher?'This week’s topics':'Choose a topic');
    if(!teacher)button(head,'co-link rl-mine','My posts',actions.mine,'chevron-right');
    const grid=box(left,'rl-grid');
    const glyphs=['binary','math-function','typography','photo','headphones','box'];
    for(const [i,x] of d.topics.entries()){
      const item=window.CardStudio.get(x.topic);
      const tile=add(grid,'article','rl-topic');tile.dataset.topic=x.topic;
      const line=box(tile,'rl-line');
      const mark=box(line,'rl-symbol');
      icon(mark,d.chapter===1?glyphs[i%glyphs.length]:'stack-2');
      const name=item?.label||window.CardStudio.label(x.topic);
      add(line,'strong','',name);
      const shared=num(x.shared);
      const state=add(tile,'span','rl-state',shared?shared+(shared===1?' card':' cards'):teacher?'No published cards yet':'Waiting for a card');
      if(!teacher){
        if(x.own)state.append(' · Published by me');
        if(x.pending)state.append(' · In review');
        if(x.checked)state.append(' · Practised this week');
      }
      if(item?.prompt)add(tile,'p','',item.prompt);
      if(!teacher){
        const bar=box(tile,'rl-bar');
        function action(cls,txt,fn,main){
          const b=button(bar,cls+(main?' rl-primary':''),txt,()=>fn(x.topic));
          b.setAttribute('aria-label',txt+' · '+name);
        }
        if(x.peers)action('rl-practice',x.checked?'Practise again':'Study class cards',actions.practice,true);
        if(!x.pending)action('rl-write',x.own?'Write another':'Write a card',actions.write,!x.peers);
        if(!x.peers)action('rl-warm','Warm up',actions.warm,false);
      }
    }
    const badges=box(aside,'rl-panel');
    badges.tabIndex=-1;
    add(badges,'h3','',teacher?'Class badge':'My weekly badges');
    medal(badges,'rl-team','Class relay',t.complete?'Weekly class goal met':'Meet the three goals together',t.complete,'flag');
    if(!teacher){
      medal(badges,'rl-author','Author',d.mine.published?'Published on '+d.mine.published+' topics':'Publish a card in this chapter',d.mine.published>0,'pencil');
      medal(badges,'rl-reader','Relay partner','Class cards · '+Math.min(d.mine.practiced,2)+' / 2 topics',d.mine.practiced>=2,'stack-2');
      medal(badges,'rl-guide','Peer tutor',d.mine.guide?'Three or more classmates practised your cards':'Have three classmates practise your cards',d.mine.guide,'school');
      button(badges,'rl-return','This week’s topics',()=>{
        const target=left.querySelector('button:not(.rl-mine)');
        target?.focus({preventScroll:true});head.scrollIntoView({block:'start'});
      },'arrow-up');
    }
    const last=box(aside,'rl-panel rl-last');
    const target=button(aside,'rl-panel pc-link',teacher?'Exam check results':'Try an exam check',()=>window.Community.checkpoint(),'clipboard-check');
    icon(target,'chevron-right');
    if(d.previous.complete){
      icon(last,'history');add(last,'strong','','Last week · Ch. '+d.previous.chapter);
      add(last,'span','','Relay complete');
    }else{
      const n=d.chapter%12+1;
      icon(last,'calendar-event');add(last,'strong','','Next week · Ch. '+n);
      add(last,'span','',navigation.chapterTitle(n));
    }
    const guide=add(aside,'details','rl-panel rl-rules');
    guide.open=!!expanded;
    add(guide,'summary','','How does the relay work?');
    for(const text of [
      'The chapter changes on Mondays, Shanghai time. Existing approved cards count. At least two authors must cover three topics between them.',
      'Three or more classmates need to practise each other’s cards across three topics this week. Both “Again” and “Got it” count. Your own cards, warm-ups, saves and likes do not.',
      'Example cards count towards personal reviews only. Ticks indicate practice this week, not correct answers.',
      'Each topic counts once per student. Class practice stays hidden until three students take part. Your own badges are private.',
      'Withdrawals, reports and removals update progress. Badges reflect participation, not mastery. They add no XP or exam marks.'
    ])add(guide,'p','',text);
    if(old){
      // Match the same control, not just the same class: the rules
      // <summary> has no class, and the rl-next button may now point at a
      // different topic/action after a refresh (focus must not drift to a
      // different action than the one the student was about to press).
      const b=[...root.querySelectorAll('button,summary')].find(n=>
        n.tagName===keepTag&&n.className===keep&&
        n.closest('.rl-topic')?.dataset.topic===oldTopic&&
        (!n.classList.contains('rl-next')||n.dataset.topic===oldNext));
      b?.focus({preventScroll:true});
    }
  }
  return {draw,entry};
})();
