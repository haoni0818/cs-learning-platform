'use strict';
// Student work never enters a draft automatically. No client-side identity or XP cache.
window.Community=(()=>{
  const en=value=>window.CSEnglish?.text(value)??value;
  const kinds={flashcard:'Flashcard',pitfall:'Common mistake',solution:'Solution'};
  const statuses={pending:'Pending',published:'Published',rejected:'Needs edits',removed:'Removed',withdrawn:'Withdrawn'};
  const topics=['数制与单位','补码运算','字符编码','图像表示','声音采样','数据压缩'];
  const icons=['binary','math-function','typography','photo','headphones','box'];
  const prompts=[
    'Give a file size in bytes. Ask for its value in kB and KiB. Show the units at each step on the back.',
    'Choose an 8-bit pattern. Ask for its unsigned and two’s complement values. Explain the most significant bit on the back.',
    'Compare the space taken by two characters in UTF-8. Explain the difference on the back.',
    'Give a bitmap’s width, height and colour depth. Ask for the size of the pixel data in bytes. Show the conversion from bits.',
    'What happens to raw audio file size when the sample rate doubles? State what stays the same on the back.',
    'Write two strings of equal length. Ask which compresses better with run-length encoding. Show both encodings on the back.'
  ];
  const question=id=>/^9618_[sw]\d{2}_[1-4][1-3]_q[1-9]\d?$/.test(id);
  const describe=id=>navigation.describe({id}).label;
  const size=12;
  const sampleClass=!!document.querySelector('meta[name="class-examples"][content="1"]');
  let staff,root,link,pane,tabs,quest,dialog,toast,alertTimer,poll,epoch=0,last='',view,kind,scope,offset,thanked;
  let topicDeck=null,reading=0,noticeTimer,liveDeck,deckTimer;
  let thread=null,threadSerial=0,postReview=null;
  // True while an IME composition is in progress anywhere in the pane:
  // a poll re-render recreates the focused input and destroys the
  // half-composed text, so silent refreshes wait for compositionend.
  let composing=false;
  // One in-flight action per post: a second action on the same post (via a
  // poll redraw or a reopened confirm dialog) races the first and can 404
  // or hit the teacher revision lock with a stale revision.
  const busyPosts=new Set();
  let pagerFocus=null;
  let credits=4,refilled=0;
  function node(parent,tag,cls='',value){
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(value!=null)n.textContent=value;
    parent.append(n);return n;
  }
  const box=(p,c)=>node(p,'div',c);
  function icon(p,key){
    const i=node(p,'i','ti ti-'+key);i.setAttribute('aria-hidden','true');return i;
  }
  function button(p,label,fn,cls='co-plain',glyph){
    const b=node(p,'button',cls,label);b.type='button';
    if(glyph)b.prepend(icon(b,glyph));
    b.onclick=fn;return b;
  }
  function art(p){const img=node(p,'img','co-art');img.alt='';img.src='/ui/cards.svg';}
  function message(content){
    if(thread?.host.open){
      const t=thread;
      clearTimeout(t.clearNote);t.note.textContent=content;
      t.clearNote=setTimeout(()=>{t.note.textContent='';},4000);
      return;
    }
    const host=document.querySelector('dialog[open]:not(.co-modal)')||document.body;
    if(host!==toast.parentElement)host.append(toast);
    clearTimeout(alertTimer);toast.textContent=content;toast.hidden=false;
    alertTimer=setTimeout(()=>{toast.hidden=true;document.body.append(toast);},3600);
  }
  function errorText(e){return e.status===422&&e.message.includes('object Object')?'Check the length and content of each field, then try again.':en(e.message);}
  const unavailable=e=>[401,403,404,410].includes(e.status);
  const streamFilterId='co-stream-filter';
  const sections={cards:'#flashcards',feed:'#community',badges:'#achievements',creator:'#creator',mine:'#impact',
    relay:'#relay',checkpoint:'#checkpoint'};
  function address(hash){
    // The private preview can reserve the fragment for its account selector.
    if(staff||location.hash.startsWith('#view=')||location.hash===hash)return;
    history.replaceState(history.state,'',location.pathname+location.search+hash);
  }
  function hide(){
    if(!root)return;
    thread?.host.close();
    if(!root.hidden&&Object.values(sections).includes(location.hash))address('');
    window.WriterImpact.stop();
    clearInterval(poll);epoch++;root.hidden=true;
    if(root.parentElement===el('sp-flashcards'))el('application').append(root);
    quest?.remove();quest=null;window.ClassQuest?.mount(null);thanked=null;
    link.removeAttribute('aria-current');pane.replaceChildren();last='';scope=null;
    if(dialog.open)dialog.close();
  }
  function clearDeck(){
    clearInterval(deckTimer);liveDeck=null;topicDeck=null;
  }
  async function checkDeck(){
    const ref=liveDeck;
    if(!ref||leaving||document.hidden||!dialog.open)return;
    if(ref.busy){ref.again=true;return;}
    ref.busy=true;
    try{
      for(let i=0;i<ref.ids.length;i+=48){
        const query=new URLSearchParams();
        for(const id of ref.ids.slice(i,i+48))query.append('ids',id);
        const state=await api('/v1/community/active-cards?'+query);
        if(liveDeck!==ref||!dialog.open||leaving)return;
        if(!state.available){
          dialog.close();message('This card is no longer available. Continue from the updated list.');return;
        }
      }
    }catch(e){
      // Only a confirmed auth/gone response ends the session; a transient
      // network or 5xx failure keeps the deck open and the next poll
      // retries, instead of losing the round on one blip.
      if([401,403,404,410].includes(e?.status)&&liveDeck===ref&&dialog.open&&!leaving){
        dialog.close();message('Could not check whether this card is still available. Try again later.');
      }
    }finally{
      ref.busy=false;
      if(ref.again&&liveDeck===ref){ref.again=false;checkDeck();}
    }
  }
  function changed(){
    if(!root||leaving||document.hidden||noticeTimer||root.hidden&&!liveDeck&&!thread)return;
    // Permit short classroom bursts. A continuous run of updates is coalesced
    // to one snapshot per two seconds, leaving room for user actions.
    const now=performance.now();
    credits=Math.min(4,credits+(now-refilled)/2000);refilled=now;
    noticeTimer=setTimeout(()=>{
      noticeTimer=null;
      if(leaving||document.hidden)return;
      if(thread?thread.reading:reading){changed();return;}
      credits--;watch();
    },Math.max(150,Math.ceil((1-credits)*2000)));
  }
  function mount(teacher){
    if(root)return;
    staff=teacher;
    const nav=el(staff?'staff-nav':'study-nav');
    link=button(nav,staff?'Moderation':'Community',()=>open(),'',staff?'stack-2':'messages');
    link.id='community-link';
    nav.insertBefore(link,el(staff?'bank-link':'history-link'));
    nav.addEventListener('click',e=>{const target=e.target.closest('button');if(target&&target!==link)hide();},true);
    root=node(el('application'),'section','co');root.id='community';root.hidden=true;
    const shell=box(root,'co-shell'),head=box(shell,'co-head');
    const title=box(head,'');
    node(title,'div','co-kicker',staff?'TEACHER  /  MODERATION':'COMMUNITY');
    node(title,'h1','',staff?'Moderation':'Community');
    if(!staff)button(head,'Share',()=>{
      if(view==='relay'){
        const board=pane.querySelector('.rl-board');
        if(!board)return message('Please wait for the relay topic to load.');
        if(!board.dataset.draft)return change('mine');
        return shareCard(board.dataset.draft);
      }
      if(scope?.topic)return shareCard(scope.topic);
      const post=view==='feed'&&(kind||(AttemptHistory.eligible().some(question)?'solution':'flashcard'));
      compose(post||'flashcard');
    },'co-main','plus');
    tabs=node(shell,'nav','co-tabs');tabs.setAttribute('aria-label',staff?'Moderation sections':'Community sections');
    pane=box(shell,'co-content');
    dialog=node(document.body,'dialog','co co-modal');dialog.setAttribute('aria-labelledby','co-modal-title');
    dialog.addEventListener('close',()=>{if(!dialog.open){
      const refreshHandled=postReview?.refreshHandled;
      postReview=null;
      dialog.replaceChildren();dialog.onkeydown=null;clearDeck();
      if(thread)return;
      if(!root.hidden&&!refreshHandled)load(true);
      if(!staff&&!el('revision').hidden)window.StudyPlan?.refresh();
    }});
    toast=box(document.body,'co-toast');toast.hidden=true;toast.setAttribute('role','status');
    window.addEventListener('hashchange',()=>{
      if(location.hash==='#community'&&!leaving)open();
      if(location.hash==='#flashcards'&&!leaving)cardsHome();
    });
    window.addEventListener('hashchange',()=>{if(location.hash==='#creator'&&!leaving)creator();});
    window.addEventListener('hashchange',()=>{if(location.hash==='#impact'&&!leaving)impact();});
    window.addEventListener('hashchange',()=>{if(location.hash==='#relay'&&!leaving)relay();});
    window.addEventListener('hashchange',()=>{if(location.hash==='#checkpoint'&&!leaving)checkpoint();});
    document.addEventListener('visibilitychange',watch);
    document.addEventListener('compositionstart',()=>{composing=true;});
    document.addEventListener('compositionend',()=>{composing=false;});
    document.addEventListener('focusout',()=>{composing=false;});
  }
  function watch(){
    if(leaving||document.hidden||postReview?.saving||composing)return;
    if(thread){
      if(!dialog.open||postReview)readThread(thread);
      return;
    }
    if(dialog.open&&liveDeck)return checkDeck();
    if(root.hidden||reading||dialog.open&&!topicDeck&&!postReview)return;
    load(true);
  }
  const topicURL=topic=>'/v1/community/by-topic?'+new URLSearchParams({topic});
  async function topicCount(topic){
    if(staff||leaving||!root||!topic)return 0;
    try{
      const result=await api(topicURL(topic)+'&count_only=true');
      return !leaving&&result.topic===topic?result.total:0;
    }catch{return 0;}
  }
  function openTopic(topic){
    if(!staff&&typeof topic==='string'&&topic)open(null,topic);
  }
  function creator(){if(!staff)open(null,null,'creator');}
  function cardsHome(){if(!staff)open(null,null,'cards');}
  function impact(){if(!staff)open(null,null,'mine');}
  function relay(){open(null,null,'relay');}
  function checkpoint(topic=null){window.PeerCheck.choose(topic);open(null,null,'checkpoint');}
  function open(row=null,topic=null,section=null){
    if(!root||leaving||dialog.open||thread||el('navigator').inert)return;
    if(!staff&&row?.question_id)return discuss(row.question_id);
    window.Insights?.hide();
    window.Materials?.hide();
    el('study').hidden=el('staff').hidden=true;
    el('revision').hidden=section!=='cards'||staff||!el('sp-flashcards');
    document.querySelectorAll('.top-links button').forEach(n=>n.removeAttribute('aria-current'));
    root.hidden=false;
    scope=topic?{topic,from:section}:null;
    change(section==='checkpoint'?'checkpoint':section==='relay'?'relay':staff?'pending':topic?'topic':section||'feed');
  }
  function change(next,filter='',start=0,focusPager=null){
    pagerFocus=focusPager;
    window.WriterImpact.stop();
    if(next!==(scope?.topic?'topic':'feed'))scope=null;
    view=next;kind=filter;offset=start;last='';root.scrollTop=0;
    clearInterval(poll);
    poll=setInterval(watch,view==='topic'?4000:12000);
    tabs.replaceChildren();quest?.remove();quest=null;window.ClassQuest?.mount(null);
    root.dataset.section=view;
    // Flashcards reuse the learner's actual navigation and homework badge.
    // Keep all feed and moderation views in their own workspace.
    const cards=el('sp-flashcards');
    if(!staff&&cards&&view==='cards'){
      cards.append(root);
      el('revision').hidden=false;
      window.StudyPlan.tab('flashcards');
    }else if(cards&&root.parentElement===cards){
      el('application').append(root);
      el('revision').hidden=true;
    }
    address(sections[view]||'#community');
    const personal=!staff&&['cards','badges','checkpoint'].includes(view);
    tabs.hidden=personal;
    if(personal){
      link.removeAttribute('aria-current');
      el('home-link')?.setAttribute('aria-current','page');
    }else{
      if(!staff)el('home-link')?.removeAttribute('aria-current');
      link.setAttribute('aria-current','page');
    }
    if(!staff){
      root.classList.toggle('co-social',!personal);
      root.querySelector('.co-kicker').textContent=personal?'MY LEARNING':sampleClass?'COMMUNITY · SAMPLE CLASS':'COMMUNITY';
      root.querySelector('.co-head h1').textContent=
        ({cards:'Flashcards',badges:'Achievements',checkpoint:'Exam check'})[view]||'Community';
      root.querySelector('.co-head > button').hidden=personal;
      if(view==='feed'&&!scope&&!kind&&!offset){
        quest=document.createElement('div');quest.className='co-quest';tabs.after(quest);
        window.ClassQuest?.mount(quest);
      }
    }
    const options=staff?{pending:'Pending',reported:'Reports',published:'Published',archived:'Archive',relay:'Class relay',checkpoint:'Exam check'}:
      personal?{}:{feed:'Discussions',relay:'Class relay',creator:'Studio',saved:'Saved',mine:'My posts'};
    for(const [key,label] of Object.entries(options)){
      const secondary=!staff&&['saved','mine'].includes(key);
      let holder=tabs;
      if(secondary){
        let menu=tabs.querySelector('.co-more');
        if(!menu){
          menu=node(tabs,'details','co-more');
          node(menu,'summary','','More');
          box(menu,'co-more-list');
          menu.addEventListener('focusout',e=>{
            if(!menu.contains(e.relatedTarget))menu.open=false;
          });
          menu.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing){menu.open=false;menu.querySelector('summary').focus();}};
        }
        holder=menu.querySelector('.co-more-list');
        if(view===key||(key==='mine'&&view==='returned'))menu.querySelector('summary').textContent=label;
      }
      const b=button(holder,label,()=>key==='feed'?open():change(key),'co-tab');b.dataset.view=key;
      const compact={relay:'Relay',feed:'Posts',checkpoint:'Exam'}[key];
      if(compact&&!secondary){
        b.setAttribute('aria-label',label);
        b.textContent='';
        node(b,'span','co-long',label);
        node(b,'span','co-short',compact);
      }
      if(key===view||key==='feed'&&view==='topic'||key==='mine'&&view==='returned')b.setAttribute('aria-current','page');
    }
    const moreTab=tabs.querySelector('.co-more');
    if(moreTab){
      tabs.append(moreTab);
      if(!staff&&document.querySelector('meta[name="park-pilot"][content="1"]')){
        const park=node(moreTab.querySelector('.co-more-list'),'a','co-tab','Class park');
        park.href='/park?from=community';
      }
    }
    const activeTab=tabs.querySelector('[aria-current=page]');
    if(activeTab?.parentElement===tabs)tabs.scrollLeft=activeTab.offsetLeft-tabs.offsetLeft-(tabs.clientWidth-activeTab.offsetWidth)/2;
    pane.replaceChildren();node(pane,'p','co-sub','Loading…');load();
  }
  async function load(silent=false){
    if(root.hidden||leaving||thread)return;
    const check=dialog.open?postReview:null;
    if(check&&(check.saving||reading))return;
    const version=++epoch;
    const currentPage=()=>version===epoch&&!root.hidden&&!leaving&&check===(dialog.open?postReview:null);
    reading=version;
    const deck=view==='cards'||view==='badges';
    const query=new URLSearchParams({view:deck?'feed':view,offset,limit:deck?1:size});
    if(kind)query.set('kind',kind);
    const endpoint=view==='topic'?topicURL(scope.topic):'/v1/'+(staff?'teacher/':'')+'community?'+query;
    try{
      // A modal needs just the visible page, never contributions or catalog data.
      if(check){
        const data=await api(endpoint);
        if(currentPage())checkReview(check,data.items);
        return;
      }
      if(view==='checkpoint'){
        const [data]=await Promise.all([api('/v1/'+(staff?'teacher/':'')+'community/checkpoint'),staff?null:window.CardStudio.catalog()]);
        if(version!==epoch||root.hidden||leaving||dialog.open||silent&&composing||pane.querySelector('.pc-start[aria-busy=true]'))return;
        const signature=JSON.stringify(data);
        if(silent&&signature===last)return;
        window.PeerCheck.draw(pane,data,staff,silent);
        last=signature;return;
      }
      if(view==='relay'){
        const base='/v1/'+(staff?'teacher/':'')+'community/';
        const [data,lesson]=await Promise.all([api(base+'relay'),api(base+'lesson').catch(()=>null),window.CardStudio.catalog()]);
        if(version!==epoch||root.hidden||leaving||dialog.open||silent&&composing)return;
        if(lesson?.start===data.start&&lesson.chapter===data.chapter)data.lesson=lesson;
        const signature=JSON.stringify(data);
        if(silent&&signature===last)return;
        const y=root.scrollTop;
        // Read aggregate progress on a timer only while the board is visible.
        // No student practice event is broadcast to classmates.
        clearInterval(poll);
        poll=setInterval(watch,data.team.published&&!data.team.complete?1700:12000);
        const current=()=>!root.hidden&&view==='relay'&&pane.querySelector('.rl-board')?.dataset.start===data.start;
        window.ClassRelay.draw(pane,data,staff,{
          check:()=>change('pending'),mine:()=>change('mine'),write:shareCard,
          reload:()=>load(),
          select:()=>{
            if(!current()||dialog.open)return;
            modal('This week’s examples','ls-modal');
            window.RelayLesson.edit(dialog,data.lesson,message);
          },
          play:async b=>{
            if(!current()||dialog.open||b.disabled)return;
            b.disabled=true;
            try{
              const fresh=await api(base+'lesson');
              if(!current()||!b.isConnected||dialog.open||leaving)return;
              if(fresh.start!==data.start||fresh.revision!==lesson.revision){
                message('The examples have changed. Start with the new set.');load(true);return;
              }
              const rest=fresh.cards.filter(c=>!c.checked);
              practice(rest.length?rest:fresh.cards,{kind:'lesson',set:fresh,topics:data.topics});
            }catch(e){if(current())message(errorText(e));}
            finally{b.disabled=false;}
          },
          warm:t=>openCards('topic',t,null,current),practice:t=>openCards('relay',t,null,current)
        });
        if(silent)root.scrollTop=y;
        last=signature;return;
      }
      if(view==='creator'){
        const [data,personal]=await Promise.all([api('/v1/community/creator'),
          api('/v1/community/drafts').catch(()=>null)]);
        if(version!==epoch||root.hidden||leaving||dialog.open||silent&&composing||pane.querySelector('.df-confirm,.df-item[aria-busy=true]'))return;
        const signature=JSON.stringify([data,personal]);
        if(silent&&signature===last)return;
        const focus=pane.querySelector('input:focus,select:focus');
        const draftFocus=document.activeElement?.closest?.('.df-item');
        const draftKey=draftFocus&&pane.contains(draftFocus)?
          {id:draftFocus.dataset.draft,cls:document.activeElement.className}:null;
        const caret=focus?.selectionStart,caretEnd=focus?.selectionEnd;
        const y=root.scrollTop;
        // Clear the committed signature before replacing the pane: if
        // draw throws, the catch must not mistake the blank pane for a
        // kept screen and same-signature polls must retry.
        last='';
        pane.replaceChildren();
        window.CardStudio.draw(pane,data,shareCard,t=>open(null,t,'creator'));
        window.WriterImpact.link(pane.querySelector('.cs-stats'),impact);
        window.CardDrafts.shelf(pane,personal,{
          resume:d=>compose('flashcard',null,{...d,draft:true}),refresh:()=>load(true),message,
          active:()=>!leaving&&!staff&&!root.hidden&&view==='creator'&&!dialog.open});
        if(focus){
          const fresh=pane.querySelector(focus.matches('input')?'.cs-search input':'.cs-select');
          fresh.focus({preventScroll:true});
          if(caret!=null)fresh.setSelectionRange(caret,caretEnd??caret);
        }else if(draftKey&&document.activeElement===document.body){
          // A draft save/delete refresh replaces the shelf: return to the
          // same draft's button, or the first remaining draft after a delete.
          const slot=[...pane.querySelectorAll('.df-item')].find(n=>n.dataset.draft===draftKey.id);
          const target=slot?.querySelector('button.'+draftKey.cls)||slot?.querySelector('button')||
            pane.querySelector('.df-resume,.cs-search input');
          target?.focus({preventScroll:true});
        }
        if(silent)root.scrollTop=y;
        last=signature;return;
      }
      const personal=!staff&&(view==='mine'||view==='badges');
      const [data,g,contributions,retention,studio,exams]=await Promise.all([api(endpoint),
        view==='cards'?api('/v1/card-path?tracks=true'):view==='badges'?api('/v1/study-growth?view=summary&lessons=true'):null,
        personal?api('/v1/community/contributions'):null,
        personal?api('/v1/community/card-retention').catch(()=>null):null,
        view==='badges'?api('/v1/community/creator').catch(()=>null):null,
        view==='badges'?api('/v1/exam-badges').catch(()=>null):null,
        window.CardStudio.catalog().catch(()=>null)]);
      if(!currentPage()||silent&&composing)return;
      if(contributions)contributions.retained=retention?.earned??null;
      if(contributions)contributions.chapters=studio?.chapters??null;
      if(dialog.open){
        // An open practice deck must also respect reports and withdrawals.
        if(topicDeck&&topicDeck.some(id=>!data.items.some(item=>item.id===id))){
          dialog.close();
          message('Community has changed. Continue from the updated list.');
        }else return;
      }
      if(silent&&quest)window.ClassQuest?.refresh?.();
      const signature=JSON.stringify([data,g,contributions,exams,window.CardStudio.all().length]);
      if(silent&&last===signature)return;
      if(offset>0&&!data.items.length)return change(view,kind,Math.max(0,offset-size));
      const y=root.scrollTop;
      const focus=pane.querySelector('.cp-search input:focus,.cp-select:focus,.cp-chapter:focus,.cp-node:focus');
      const caret=focus?.selectionStart,caretEnd=focus?.selectionEnd;
      // Silent poll re-renders must not drop keyboard focus or the reading
      // position: remember the focused control inside its post (or the
      // stream filter) and the top visible post as a scroll anchor.
      const active=document.activeElement;
      const activePost=silent&&pane.contains(active)?active.closest('.co-post'):null;
      const activeKey=activePost?{post:activePost.dataset.post,
        index:[...activePost.querySelectorAll('button,summary,select,input,a[href]')].indexOf(active)}:
        silent&&active?.id===streamFilterId&&pane.contains(active)?{filter:true}:null;
      const anchor=silent?[...pane.querySelectorAll('.co-post')].find(p=>p.getBoundingClientRect().bottom>root.getBoundingClientRect().top):null;
      const anchorTop=anchor?.getBoundingClientRect().top;
      const expanded=new Set([...pane.querySelectorAll('.co-post details[open]')].map(n=>n.closest('.co-post').dataset.post));
      const preserve=view==='badges'&&window.ExamBadges.before(pane);
      const previous=view==='mine'&&window.WriterImpact.before(pane);
      last='';
      pane.replaceChildren();
      if(view==='cards'){
        library(data,g);
        if(focus){
          const target=[...pane.querySelectorAll('.cp-search input,.cp-select,.cp-chapter,.cp-node')].find(
            n=>n.tagName===focus.tagName&&n.dataset.chapter===focus.dataset.chapter&&n.dataset.topic===focus.dataset.topic);
          target?.focus({preventScroll:true});
          if(caret!=null)target?.setSelectionRange(caret,caretEnd??caret);
        }
      }
      else if(view==='topic')topicFeed(data);
      else if(view==='badges'){
        window.ExamBadges.render(pane,exams,()=>load(true),preserve);
        badges(data,g,contributions);
      }
      else feed(data,contributions,previous);
      for(const detail of pane.querySelectorAll('.co-post details')){
        if(expanded.has(detail.closest('.co-post').dataset.post))detail.open=true;
      }
      last=signature;
      if(silent){
        root.scrollTop=y;
        if(anchor&&y>0){
          const match=[...pane.querySelectorAll('.co-post')].find(p=>p.dataset.post===anchor.dataset.post);
          if(match)root.scrollTop+=match.getBoundingClientRect().top-anchorTop;
        }
        if(activeKey&&document.activeElement===document.body){
          const target=activeKey.filter?pane.querySelector('#'+streamFilterId):
            [...pane.querySelectorAll('.co-post')].find(p=>p.dataset.post===activeKey.post)
              ?.querySelectorAll('button,summary,select,input,a[href]')[activeKey.index];
          target?.focus({preventScroll:true});
        }
      }
    }catch(e){
      if(!currentPage())return;
      // Only a transient failure can keep an unchanged page visible.
      if(unavailable(e)){
        last='';
        if(dialog.open&&postReview)endReview(postReview,true);
      }
      if(silent&&last&&!(dialog.open&&topicDeck)){message(errorText(e));return;}
      if(dialog.open&&topicDeck)dialog.close();
      last='';pane.replaceChildren();node(pane,'p','co-warn',errorText(e));
      button(pane,'Reconnect',()=>load(),'co-plain','refresh');
    }finally{if(reading===version)reading=0;}
  }
  function meter(p,value,max){
    const m=node(p,'progress','co-meter');m.max=max||1;m.value=value;
    m.setAttribute('aria-label','XP today · '+value+' / '+max);
  }
  function titleLine(p,label,sub){
    const line=box(p,'co-line');node(line,'h2','',label);
    if(sub)node(line,'span','co-sub',sub);return line;
  }
  function chip(p,name,value,key){
    const c=box(p,'co-stat');icon(c,key);node(c,'strong','',value);node(c,'span','',name);
  }
  function growth(p,d,g){
    g=g&&typeof g==='object'?g:{};
    const num=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
    g={...g,xp:num(g.xp),today_xp:num(g.today_xp),daily_limit:num(g.daily_limit),
       last28:g.last28==null?g.last28:num(g.last28),streak:num(g.streak)};
    d=d&&typeof d==='object'?d:{};
    const card=box(p,'co-growth');
    const h=titleLine(card,'Learning progress');
    button(h,'My badges',()=>change('badges'),'co-link','confetti');
    const row=box(card,'co-xp');
    icon(row,'bolt');node(row,'strong','',g.xp.toLocaleString());node(row,'b','','XP');
    const cap=box(card,'co-line');
    node(cap,'span','co-sub','Today');node(cap,'b','',g.today_xp+' / '+g.daily_limit+' XP');
    meter(card,g.today_xp,g.daily_limit);
    const stats=box(card,'co-stats');
    chip(stats,'Last 28 days',(g.last28??g.streak)+' study days','calendar-event');
    const link=button(stats,'',()=>change('mine'),'co-stat co-recap-link','sparkles');
    node(link,'strong','',Number.isFinite(d.reputation)?d.reputation:0);node(link,'span','','Contribution points');icon(link,'chevron-right');
    link.setAttribute('aria-label','View my posts and contributions, '+(Number.isFinite(d.reputation)?d.reputation:0)+' points');
  }
  function reviewDate(iso){if(typeof iso!=='string')return '—';const day=iso.slice(0,10);const d=new Date(day+'T00:00:00Z');return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==day?'—':d.toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});}
  function library(d,g){
    const lead=box(pane,'co-lead');
    window.CardTrail.hero(lead,g,openCards);
    growth(lead,d,g.growth);
    window.CardTrail.draw(pane,g,openCards);
  }
  function badges(d,g,c){
    const row=box(pane,'co-lead');
    const s=box(row,'co-rule');
    node(s,'h2','','How you earn points');
    node(s,'p','','Earn 10 XP for the first mark on an exam question and 5 XP the first time you beat it. A new or due card earns 2 XP on its first review of the day. Each daily challenge step earns 3 XP. Daily limit in Shanghai time is '+g.daily_limit+' XP.');
    node(s,'p','','Published posts earn 10 contribution points. A teacher pick adds 20, and each helpful vote adds 2 for up to five classmates per post. Only published posts count.');
    node(s,'small','','Points do not affect exam marks. Saves, practice and later recall each need three different classmates to count towards a badge. They earn no points. Recall is self-assessed.');
    growth(row,d,g);
    const goals=(Array.isArray(g.badges)?g.badges:[]).concat([
      {name:'First post',description:'Publish one post.',earned:d.published>0},
      {name:'Revised and published',description:'Revise a post after feedback and keep the new version published.',earned:!!c.revised_published},
      {name:'Helpful',description:'Receive a helpful vote.',earned:d.helpful_received>0},
      {name:'Teacher pick',description:'Have a teacher feature one of your posts.',earned:d.featured_count>0},
      {name:'Worth saving',description:'Several classmates saved your post.',earned:c.saved_by_class},
      {name:'Study together',description:'Several classmates practised with your cards.',earned:c.practiced_by_class},
      {name:'Chapter 1 guide',description:'Publish cards on all six Chapter 1 topics.',earned:topics.every(t=>c.topics.includes(t))},
      {name:'Remembered later',description:'A classmate chose “Again”, then “Got it” on their first review of the same card on another day.',earned:c.retained}]);
    for(const [n,name] of [[3,'Across chapters'],[6,'Connecting ideas'],[12,'All chapters']]){
      goals.push({name,description:'Publish cards in '+n+' different chapters.',earned:c.chapters===null?null:c.chapters>=n});
    }
    if(g.lessons)goals.push(...g.lessons);
    titleLine(pane,'My badges',goals.filter(x=>x.earned).length+' / '+goals.length+' earned');
    const grid=box(pane,'co-awards');
    goals.forEach((t,i)=>{
      const a=box(grid,'co-award co-tone'+i%6+(t.earned?' is-earned':''));
      icon(a,['book-2','arrow-up','stack-2','bolt','checks','pencil','messages','sparkles','bookmark','stack-2','book','calendar-event'][i]||'sparkles');
      node(a,'strong','',en(t.name));node(a,'small','',en(t.description));
      node(a,'span','',t.earned===null?'Unavailable':t.earned?'Earned':'Locked');
    });
    const stats=box(pane,'co-totals');
    for(const [v,k] of [[g.practiced,'Questions marked'],[g.improved,'Marks improved'],[g.reviewed,'Cards practised'],[d.published,'Published'],[d.helpful_received,'Helpful']])node(stats,'span','',k+'  '+v);
  }
  function recap(d,c){
    const section=node(pane,'section','co-recap');
    const plan=box(section,'co-mission');
    const head=titleLine(plan,'Chapter 1 cards');
    button(head,'All 12 chapters',creator,'co-link','chevron-right');
    node(head,'strong','',c.topics.length+' / '+topics.length+' topics covered');
    const choices=box(plan,'co-choices');
    const next=topics.find(t=>!c.topics.includes(t)&&!c.pending_topics.includes(t));
    topics.forEach((topic,i)=>{
      const done=c.topics.includes(topic),waiting=c.pending_topics.includes(topic);
      const b=button(choices,en(topic),()=>compose('flashcard',null,{topic}),'co-choice-topic'+(done?' is-done':''),
        done?'check':waiting?'clock':icons[i]);
      b.title=(done?'Published':waiting?'In review':'Unpublished')+' · Write a card on '+en(topic);
      b.setAttribute('aria-label',b.title);
    });
    const idea=box(plan,'co-idea');
    node(idea,'strong','',next?'Next · '+en(next):c.topics.length===topics.length?'All six topics covered':'Remaining topics in review');
    node(idea,'p','',next?prompts[topics.indexOf(next)]:'Try answering from the front alone. Turn the card over and check that you can explain each step.');
    if(next)button(idea,'Write this card',()=>compose('flashcard',null,{topic:next}),'co-main','pencil');
    else button(idea,'Open studio',creator,'co-main','pencil');

    const card=box(section,'co-feedback');
    const line=titleLine(card,'Contributions');
    node(line,'strong','',d.reputation+' points');
    const figures=box(card,'co-figures');
    for(const [value,label] of [[d.published,'Published'],[d.helpful_received,'Helpful'],[d.featured_count,'Teacher picks']]){
      const block=box(figures,'');node(block,'strong','',value);node(block,'span','co-sub',label);
    }
    const signals=box(card,'co-signals');
    for(const [label,key,earned] of [['Saved by classmates','bookmark',c.saved_by_class],['Practised','stack-2',c.practiced_by_class],['Remembered later','calendar-event',c.retained]]){
      const badge=node(signals,'span',earned?'is-active':'',label);
      if(key==='stack-2')badge.dataset.signal='practice';
      badge.prepend(icon(badge,key));
      const status=node(badge,'small','',earned===null?'Unavailable':earned?'Earned':'Not yet');
      if(earned)status.prepend(icon(status,'check'));
    }
    node(card,'small','co-sub','Each badge needs three classmates across your published posts. Later recall uses their first review on a different day and updates if they forget again.');
    if(c.returned)button(card,'Returned and removed ('+c.returned+')',()=>change('returned'),'co-plain','messages');
  }
  function topicFeed({topic,items}){
    const header=node(pane,'section','co-by-topic');
    const row=box(header,'co-line');
    if(scope?.from==='creator')button(row,'Back to studio',creator,'co-link cs-back','arrow-left');
    else button(row,'Back to challenge',()=>window.Daily.open(),'co-link co-daily','arrow-left');
    button(row,'Clear filter',()=>change('feed'),'co-link co-clear-topic','x');
    const content=box(header,'co-line');
    const heading=box(content,'');
    node(heading,'h2','',window.StudyPlan.topicName(topic));
    const count=items.length;
    const paper=items.find(item=>item.question_id);
    if(count){
      node(heading,'p','co-sub',count+(count===1?' class post':' class posts')+(count===size?' · up to 12 shown':'')+' · teacher picks first');
      if(paper)button(content,'Share a solution',()=>compose('solution',paper.question_id),'co-main','pencil');
    }
    if(!count){
      const empty=box(pane,'co-empty');
      icon(empty,'messages');
      node(empty,'h2','','No posts on this topic yet');
      node(empty,'p','','Write a card for the class to practise after approval. Solutions unlock once your answer to the exam question has a mark.');
      button(empty,'Write a card',()=>shareCard(topic),'co-main co-write-topic','pencil');
      return;
    }
    node(pane,'p','co-sub co-desc','Only approved posts are shown. Solutions and common mistakes unlock once your answer to that question has a mark.');
    list(items);
  }
  function feed(d,c,previous){
    let description;
    if(staff){
      for(const [value,n] of [['pending',d.pending_count],['reported',d.reported_count]]){
        tabs.querySelector('[data-view="'+value+'"]').textContent=(value==='pending'?'Pending':'Reports')+'  '+n;
      }
      description={pending:'Approved posts are visible to the class. Check the topic and accuracy. Look for names, contact details or exam answers before publishing.',reported:'These posts are hidden while you review them. Restore any that are appropriate.',published:'Teacher picks appear first. Remove posts with errors or private information.',archived:'Posts returned for edits, removed or withdrawn by their authors.'}[view];
    }else{
      if(view==='mine'){
        window.Resubmit.banner(pane,d.revision_task_count,()=>change('returned'));
        window.WriterImpact.mount(pane,previous,{relay,creator,confirmPractice:()=>{
          // The last 28 days are a subset of the cumulative audience.
          const badge=pane.querySelector('[data-signal=practice]:not(.is-active)');
          if(!badge)return;
          badge.classList.add('is-active');
          const status=badge.querySelector('small');
          status.textContent='Earned';status.prepend(icon(status,'check'));
        },
          active:()=>view==='mine'&&!staff&&!root.hidden&&!dialog.open&&!leaving});
        recap(d,c);
      }
      if(view==='returned'){
        const line=box(pane,'co-scope');
        button(line,'Back to my posts',()=>change('mine'),'co-link','arrow-left');
        node(line,'strong','','Returned and removed');
      }
      description={feed:sampleClass?'Example posts and votes.':'Approved posts are anonymous. A mark unlocks discussion for that question.',
        returned:d.revision_task_count?'Posts needing edits come first. Original submissions stay here.':'No changes needed. Your original posts and teacher feedback stay here.',
        saved:'Saved items · '+d.saved_count+' · only you can see them.'}[view];
      const row=box(pane,'co-stream-tools');
      const choices={'':'All posts',solution:'Solutions',pitfall:'Common mistakes',flashcard:'Study tips'};
      if(view==='saved')choices.flashcard='Saved cards';
      node(row,'p','co-sub',description||'Your posts and their review status');
      description=null;
      const filter=select(row,streamFilterId,choices,kind);
      filter.setAttribute('aria-label','Filter posts');
      filter.onchange=()=>change(view,filter.value);
    }
    if(description)node(pane,'p','co-sub co-desc',description);
    if(d.items.length)list(d.items);
    else{
      const empty=box(pane,'co-empty');icon(empty,staff?'checks':'messages');
      const heading=staff?(view==='pending'?'No posts to review':'Nothing here yet'):
        kind?'No posts of this type yet':view==='saved'?'Nothing saved yet':view==='mine'?'No posts yet':view==='returned'?'No returns or removals':'Be the first to post';
      node(empty,'h2','',heading);
      if(!staff&&view!=='returned'){
        node(empty,'p','co-sub',view==='saved'?'Save a card or solution you want to revisit.':
          'Share a memory trick or explain a step you found useful.');
        if(view==='saved')button(empty,'Browse posts',()=>change('feed'),'co-secondary');
        else if(kind)button(empty,'Show all posts',()=>change(view),'co-secondary');
      }
    }
    if(d.total>size||offset){
      const pager=box(pane,'co-pager');
      const prev=button(pager,'Previous',()=>change(view,kind,offset-size,'Previous'));
      prev.disabled=!offset;
      node(pager,'span','co-sub',offset+1+'–'+(offset+d.items.length)+' / '+d.total);
      const next=button(pager,'Next',()=>change(view,kind,offset+size,'Next'));
      next.disabled=offset+size>=d.total;
      // Paging redraws the pane; hand focus to the same pager direction
      // (or the opposite one at the boundary) instead of the page body.
      if(pagerFocus&&document.activeElement===document.body){
        const target=pagerFocus==='Previous'?prev:next,other=pagerFocus==='Previous'?next:prev;
        (target.disabled?other:target).focus({preventScroll:true});
      }
      pagerFocus=null;
    }
  }
  // Keep the underlying answer, study map or feed mounted. A history entry
  // belongs only to its open dialog and never contains a question or post.
  function backCloses(panel){
    const marker=Date.now()+'-'+(++threadSerial),url=location.href;
    try{history.pushState({...history.state,csDiscussion:marker},'');}
    catch{return;} // A sandbox can disallow writing to browser history.
    const back=()=>{
      if(panel.open&&history.state?.csDiscussion!==marker)panel.close();
    };
    window.addEventListener('popstate',back);
    panel.addEventListener('close',()=>{
      window.removeEventListener('popstate',back);
      if(!leaving&&location.href===url&&history.state?.csDiscussion===marker)history.back();
    },{once:true});
  }
  function discuss(id){
    if(!question(id)||thread||dialog.open||leaving)return;
    epoch++;
    const host=node(document.body,'dialog','co co-modal co-social co-discussion');
    const t=thread={host,question_id:id,offset:0,version:0,signature:null};
    host.setAttribute('aria-labelledby','co-discussion-title');
    const head=box(host,'co-line');
    const info=box(head,'');
    node(info,'small','co-sub',describe(id));
    node(info,'h2','','Question discussion').id='co-discussion-title';
    const close=button(head,'',()=>host.close(),'co-close','x');
    close.setAttribute('aria-label','Close discussion');
    const scroll=t.scroll=box(host,'co-discussion-scroll');
    const tools=t.tools=box(scroll,'co-discussion-tools');
    tools.hidden=true;
    const rate=box(tools,'co-rating'),copy=box(rate,'');
    node(copy,'strong','','How useful was this question?');
    t.summary=node(copy,'p','co-sub');
    t.stars=box(rate,'co-stars');
    t.stars.setAttribute('role','group');t.stars.setAttribute('aria-label','Rate this question');
    for(let n=1;n<=5;n++){
      const b=button(t.stars,'',()=>rateQuestion(t,n),'co-star');
      const label=n===1?'1 star':n+' stars';
      b.setAttribute('aria-label',label);b.title=label;
      b.onpointerenter=e=>{if(e.pointerType==='mouse'&&!t.saving)paintStars(t,n);};
    }
    t.stars.onpointerleave=()=>{if(!t.saving)paintStars(t,t.mine);};
    const bar=box(tools,'co-line co-thread-line');
    node(bar,'p','co-sub','Anonymous after teacher approval.');
    button(bar,'Comment',()=>comment(t),'co-main co-remark','pencil');
    t.feed=box(scroll,'co-discussion-posts');
    node(t.feed,'p','co-sub','Loading discussion…');
    t.note=node(host,'div','co-thread-note');
    t.note.setAttribute('role','status');
    host.addEventListener('close',()=>{
      clearTimeout(t.clearNote);clearInterval(t.timer);
      if(thread===t)thread=null;
      host.remove();
      if(!root.hidden&&!leaving)load(true);
    },{once:true});
    host.showModal();backCloses(host);
    // The community feed already polls when it is the background screen.
    if(root.hidden)t.timer=setInterval(watch,12000);
    readThread(t);
  }
  function paintStars(t,count){
    [...t.stars.children].forEach((b,i)=>{
      b.textContent=i<count?'★':'☆';
      b.classList.toggle('filled',i<count);
      b.setAttribute('aria-pressed',String(i+1===t.mine));
    });
  }
  function showRating(t,rating){
    t.mine=rating.mine;
    paintStars(t,t.mine);
    const {count,average}=rating;
    t.summary.textContent=Number.isInteger(count)&&count>0&&Number.isFinite(average)&&average>=0&&average<=5?
      'Class average '+average.toFixed(1)+' / 5 · '+count+(count===1?' rating':' ratings'):'No ratings yet';
  }
  function lockThread(t){
    if(dialog.open&&postReview)endReview(postReview,true);
    // The feed behind a discussion can contain the same restricted posts.
    if(pane.querySelector('.co-post')){last='';pane.replaceChildren();}
    t.tools.hidden=true;
    t.feed.replaceChildren();
    node(t.feed,'p','co-sub','A mark on this question unlocks ratings and discussion.');
    t.signature=null;
  }
  async function rateQuestion(t,stars){
    if(t!==thread||t.saving||t.tools.hidden||leaving||stars===t.mine)return;
    t.saving=true;t.version++;
    t.stars.setAttribute('aria-busy','true');
    paintStars(t,stars);
    try{
      const data=await api('/v1/community/rating','POST',{question_id:t.question_id,stars});
      if(t!==thread||leaving)return;
      showRating(t,data);
      message('Rating saved · '+data.mine+' / 5');
    }catch(e){
      if(t!==thread||leaving)return;
      if(unavailable(e))lockThread(t);
      else{paintStars(t,t.mine);message(errorText(e));}
    }finally{
      t.saving=false;t.stars.removeAttribute('aria-busy');
    }
  }
  async function readThread(t,start=t.offset,force=false){
    if(t!==thread||!t.host.open||leaving||t.saving||t.reading&&!force)return;
    const check=dialog.open?postReview:null;
    if(dialog.open&&(!check||check.saving))return;
    const version=++t.version;
    t.reading=version;
    const current=()=>thread===t&&t.host.open&&version===t.version&&!leaving&&
      (check?dialog.open&&postReview===check:!dialog.open);
    const params=new URLSearchParams({question_id:t.question_id,view:'feed',limit:size,offset:start});
    try{
      const d=await api('/v1/community?'+params);
      if(!current())return;
      if(!d.rating)return lockThread(t);
      if(check&&checkReview(check,d.items))return;
      t.tools.hidden=false;
      showRating(t,d.rating);
      if(!d.items.length&&start)return readThread(t,Math.max(0,start-size),true);
      const signature=JSON.stringify([start,d.total,d.items]);
      if(t.signature===signature)return;
      const moved=t.offset!==start;
      t.offset=start;
      const y=t.scroll.scrollTop;
      const posts=()=>[...t.feed.querySelectorAll('.co-post')];
      const anchor=posts().find(p=>p.getBoundingClientRect().bottom>t.scroll.getBoundingClientRect().top);
      const top=anchor?.getBoundingClientRect().top;
      const focused=document.activeElement;
      const pagerLabel=focused.closest?.('.co-pager')?focused.textContent.trim():null;
      const active=focused.closest('.co-post');
      const index=active?[...active.querySelectorAll('button')].indexOf(focused):-1;
      t.feed.replaceChildren();
      if(d.items.length)list(d.items,t);
      else node(t.feed,'p','co-sub co-first-comment','No comments yet. Share a step that helped you.');
      if(start||d.total>size){
        const nav=box(t.feed,'co-pager');
        button(nav,'Previous',()=>readThread(t,start-size,true)).disabled=!start;
        node(nav,'span','co-sub',start+1+'–'+(start+d.items.length)+' / '+d.total);
        button(nav,'Next',()=>readThread(t,start+size,true)).disabled=start+size>=d.total;
      }
      t.signature=signature;
      t.scroll.scrollTop=moved?0:y;
      if(!moved&&anchor&&y>0){
        const match=posts().find(p=>p.dataset.post===anchor.dataset.post);
        if(match)t.scroll.scrollTop+=match.getBoundingClientRect().top-top;
      }
      if(!moved&&index>=0){
        const match=posts().find(p=>p.dataset.post===active.dataset.post);
        match?.querySelectorAll('button')[index]?.focus({preventScroll:true});
      }
      // Paging replaces the pager itself: restore the same direction, or
      // the opposite one when the boundary disables it.
      if(moved&&pagerLabel&&document.activeElement===document.body){
        const buttons=[...t.feed.querySelectorAll('.co-pager button')];
        const target=buttons.find(b=>b.textContent.trim()===pagerLabel);
        (target&&!target.disabled?target:buttons.find(b=>!b.disabled))?.focus({preventScroll:true});
      }
    }catch(e){
      if(!current())return;
      if(unavailable(e))return lockThread(t);
      if(t.signature)return message(errorText(e));
      t.feed.replaceChildren();
      node(t.feed,'p','co-warn',errorText(e));
      button(t.feed,'Retry',()=>readThread(t,start,true),'co-plain','refresh');
    }finally{if(t.reading===version)t.reading=0;}
  }
  function list(items,discussion=null){
    const grid=box(discussion?.feed||pane,'co-grid');
    if(discussion){
      // Group only visible parents. A parent outside this page is represented
      // by the approved title returned with the reply.
      const parents=new Set(items.filter(p=>!p.reply_to).map(p=>p.id));
      items=items.filter(p=>!parents.has(p.reply_to))
        .flatMap(p=>[p,...items.filter(reply=>reply.reply_to===p.id).reverse()]);
    }
    for(const item of items){
      const p=node(grid,'article','co-post');p.dataset.post=item.id;
      const meta=box(p,'co-meta');
      const tag=node(meta,'span','co-tag '+(Object.hasOwn(kinds,item.kind)?item.kind:'flashcard'),view==='feed'&&item.kind==='flashcard'?'Study tip':(Object.hasOwn(kinds,item.kind)?kinds[item.kind]:'Post'));
      if(!staff)tag.prepend(icon(tag,Object.hasOwn(kinds,item.kind)?{flashcard:'stack-2',solution:'bulb',pitfall:'messages'}[item.kind]:'messages'));
      if(item.featured)node(meta,'span','co-choice','✦ Teacher pick');
      if(item.mine||staff)node(meta,'span','co-status',item.has_revision?'Updated version':item.report_count?'Reported':(Object.hasOwn(statuses,item.status)?statuses[item.status]:'Pending'));
      if(item.previous)node(meta,'span','rv-tag','Revised');
      if(!discussion)node(meta,'small','',item.question_id?describe(item.question_id):en(window.CardStudio.label(item.topic,true)));
      if(item.reply_to){
        p.dataset.replyTo=item.reply_to;
        p.classList.add('co-response');
        const context=node(p,'small','co-reply-context',item.reply_title?'Reply to “'+item.reply_title+'”':'Reply · Original comment unavailable');
        context.prepend(icon(context,'corner-down-left'));
      }
      if(!item.reply_to||item.title!=='Reply')node(p,'h3','',item.starter?en(item.title):item.title);
      const isCard=item.kind==='flashcard';
      // In the social feed the card is a peer's explanation, ready to read.
      // Question solutions remain server-gated. Personal saved decks keep reveal.
      const spoiler=isCard&&!staff&&!item.mine&&view!=='feed';
      const parent=spoiler?node(p,'details','co-answer'):p;
      if(spoiler)node(parent,'summary','','Show answer');
      const body=item.starter?en(item.body):item.body;
      // Keep pairs of nibbles together in narrow posts.
      node(parent,'p','co-body',body.replace(/\b([01]{4}) ([01]{4})\b/g,'$1\u00a0$2'));
      if(item.reason)node(p,'p','co-note','Teacher feedback · '+item.reason);
      if(item.previous)window.Resubmit.compare(p,item);
      const a=box(p,'co-buttons');
      if(staff){moderation(a,item);continue;}
      if(item.status==='published'){
        if(!item.mine&&!item.starter){
          const h=button(a,'Helpful '+item.helpful_count,b=>react(b,item,'helpful',!item.helpful),'co-plain co-helpful','bulb');
          if(item.question_id)h.classList.add('co-like');
          h.setAttribute('aria-pressed',item.helpful);
          if(thanked===item.id){
            if(item.helpful)h.classList.add('co-thanked');
            thanked=null;
          }
        }else if(item.helpful_count)node(a,'small','co-sub',item.helpful_count+' found this helpful');
        if(!isCard&&!discussion)button(a,'Discuss',()=>open({question_id:item.question_id}),'co-link','messages');
        if(discussion&&!item.reply_to&&!isCard&&item.question_id===discussion.question_id)
          button(a,'Reply',()=>comment(discussion,item),'co-link co-reply','corner-down-left');
        const save=button(a,item.saved?'Saved':'Save',b=>react(b,item,'save',!item.saved),'co-plain co-save','bookmark');
        save.setAttribute('aria-pressed',item.saved);
        save.title=item.saved?'Remove from saved posts':'Save this post';
        if(!item.mine&&!item.starter&&!item.reported)button(a,'Report',()=>confirmAction(item,'report'),'co-muted');
      }
      if(item.mine&&['pending','published'].includes(item.status))button(a,'Withdraw',()=>confirmAction(item,'withdraw'),'co-muted');
      if(item.mine&&item.draft_id){
        button(a,'Resume draft',async e=>{
          if(busyPosts.has(String(item.id)))return;
          const b=e.currentTarget;b.disabled=true;
          try{
            const d=await api('/v1/community/drafts/'+encodeURIComponent(item.draft_id));
            if(b.isConnected&&!staff&&!root.hidden&&!leaving&&d.parent_id===item.id)
              compose('flashcard',null,{...d,draft:true});
          }catch(err){
            if(b.isConnected&&!leaving){message(errorText(err));load(true);}
          }finally{b.disabled=false;}
        },'co-link rv-edit','pencil');
      }else if(item.mine&&!item.has_revision&&['rejected','removed','withdrawn'].includes(item.status))
        button(a,'Edit and resubmit',()=>compose(item.kind,item.question_id,item),'co-link rv-edit','pencil');
    }
    // A redraw during an in-flight action must not re-enable that post.
    for(const post of grid.querySelectorAll('.co-post'))
      if(busyPosts.has(post.dataset.post))
        post.querySelectorAll('button').forEach(b=>b.disabled=true);
  }
  function moderation(a,item){
    if(item.question_id)button(a,'Question and mark scheme',()=>reference(item),'co-link','book-2');
    if(item.status==='pending'){
      if(!item.reply_to||item.reply_title)
        button(a,item.reported?'Restore':'Publish',e=>review(e,item,'approve'),'co-main','check');
      if(!item.reported)button(a,'Return for edits',()=>confirmAction(item,'reject'),'co-plain');
    }
    if(item.status==='published'){
      button(a,item.featured?'Unfeature':'Feature',e=>review(e,item,item.featured?'unfeature':'feature'),'co-secondary','sparkles');
    }
    if(item.reported||item.status==='published')button(a,'Remove',()=>confirmAction(item,'remove'),'co-muted');
  }
  async function reference(item){
    modal(describe(item.question_id),'co-reference',item.id);
    const excerpt=box(dialog,'co-note');node(excerpt,'strong','',item.starter?en(item.title):item.title);
    if(item.body)node(excerpt,'p','co-body',item.starter?en(item.body):item.body);
    const content=box(dialog,'co-source');
    node(content,'p','co-sub','Loading question…');
    try{
      const q=await api('/v1/teacher/catalog/'+encodeURIComponent(item.question_id));
      if(!dialog.open||!dialog.contains(content))return;
      content.replaceChildren();
      const dispose=window.Reviews.attachPaper(content,{question_id:item.question_id,prompt:q.prompt});
      dialog.addEventListener('close',dispose,{once:true});
      content.querySelector('details').open=true;
      const scheme=box(content,'');
      node(scheme,'h3','','Mark scheme · '+q.max_marks+' marks');
      node(scheme,'pre','',q.rubric);
    }catch(e){content.textContent=errorText(e);}
  }
  function invalidatePost(id){
    // Invalidate both snapshots before a refresh and remove replies quoting the post.
    last='';
    if(thread)thread.signature=null;
    if(!id)return;
    for(const host of [pane,thread?.feed]){
      for(const post of host?.querySelectorAll('.co-post')||[]){
        if(post.dataset.post===id||post.dataset.replyTo===id)post.remove();
      }
    }
  }
  async function mutate(btn,request,done,item,hide=false){
    if(busyPosts.has(String(item.id)))return;
    busyPosts.add(String(item.id));
    const origin=thread;
    const review=dialog.open&&dialog.contains(btn)?postReview:null;
    if(review)review.saving=true;
    btn.disabled=true;epoch++;
    btn.closest('.co-post')?.querySelectorAll('button').forEach(b=>b.disabled=true);
    if(origin)origin.version++;
    try{
      await request();
      invalidatePost(hide?item.id:null);
      if(origin!==thread||leaving)return;
      if(review)review.refreshHandled=true;
      if(dialog.open&&dialog.contains(btn))dialog.close();
      message(done);
      if(origin)await readThread(origin,origin.offset,true);
      else await load(true);
    }catch(e){
      // A write may have reached the server before its response was lost.
      if(hide||unavailable(e))invalidatePost(item.id);
      if(origin!==thread||leaving)return;
      if(review&&unavailable(e))review.refreshHandled=true;
      if(unavailable(e)&&dialog.open&&dialog.contains(btn))dialog.close();
      if(dialog.contains(btn)&&dialog.open)dialog.querySelector('.co-warn').textContent=errorText(e);
      else{message(errorText(e));if(origin)readThread(origin,origin.offset,true);else await load(true);}
    }finally{
      busyPosts.delete(String(item.id));
      if(review)review.saving=false;
      btn.disabled=false;
      // The post may have been redrawn while the action was in flight;
      // re-enable the current copy, not just the clicked (detached) one.
      for(const post of document.querySelectorAll('.co-post'))
        if(post.dataset.post===String(item.id))
          post.querySelectorAll('button').forEach(b=>b.disabled=false);
    }
  }
  const action=(item,type,active)=>api('/v1/community/'+encodeURIComponent(item.id)+'/action','PUT',{action:type,active});
  function react(e,item,type,active=true){
    return mutate(e.currentTarget,async()=>{
      await action(item,type,active);
      if(type==='helpful')thanked=active?item.id:null;
    },{save:active?'Saved':'Removed from saved items',helpful:active?'Thanks for the feedback!':'Helpful vote removed',withdraw:'Post withdrawn',report:'Hidden pending teacher review'}[type],item,type==='report'||type==='withdraw');
  }
  function review(e,item,type,reason){
    return mutate(e.currentTarget,()=>api('/v1/teacher/community/'+encodeURIComponent(item.id),'PUT',{action:type,reason,revision:item.revision}),
      {approve:'Published',reject:'Returned',remove:'Removed',feature:'Featured',unfeature:'No longer featured'}[type],item,['approve','remove','reject'].includes(type));
  }
  // Only confirmations and references tied to a visible post participate.
  // Editors and unrelated teacher catalog previews keep their own lifecycle.
  function checkReview(check,items){
    if(!Array.isArray(items)||items.some(item=>item.id===check.id))return true;
    invalidatePost(check.id);
    endReview(check,false);
    return false;
  }
  function endReview(check,denied){
    check.refreshHandled=denied;
    // A post can also move off a paginated list. Keep unsent teacher text
    // available to copy, but never allow a stale moderation action.
    if(check.reason?.value){
      dialog.querySelector('.co-excerpt').textContent='This post is no longer available. Copy your feedback before closing.';
      check.confirm.remove();
      postReview=null;
    }else dialog.close();
  }
  function modal(title,cls='',postId=null){
    clearDeck();
    postReview=postId?{id:postId}:null;
    dialog.replaceChildren();dialog.className='co co-modal '+cls;
    dialog.onkeydown=null;dialog.oncancel=null;
    const h=box(dialog,'co-line');
    node(h,'h2','',title).id='co-modal-title';
    const b=button(h,'',()=>dialog.close(),'co-close','x');b.setAttribute('aria-label','Close');
    if(!dialog.open)dialog.showModal();
    if(thread)backCloses(dialog);
  }
  function warn(p){
    const w=node(p,'p','co-warn');w.setAttribute('role','alert');return w;
  }
  function confirmAction(item,type){
    if(busyPosts.has(String(item.id))){message('That post is still updating. Try again in a moment.');return;}
    const label={withdraw:'Withdraw',report:'Report',reject:'Return',remove:'Remove'}[type];
    modal(label+' this post?','co-confirm',item.id);
    node(dialog,'strong','co-excerpt',item.starter?en(item.title):item.title);
    let reason,prepare;
    if(staff){
      reason=node(dialog,'textarea','co-field');reason.maxLength=200;
      reason.setAttribute('aria-label','Feedback for the author');
      prepare=window.Resubmit.presets(dialog,reason,item,type==='reject');
    }else node(dialog,'p','co-sub',type==='report'?'This post will be hidden for teacher review. Report errors, rule breaches or privacy concerns only.':'Your classmates will no longer see this post and you will lose its contribution points.');
    warn(dialog);
    const row=box(dialog,'co-buttons');
    button(row,'Cancel',()=>dialog.close());
    const confirm=button(row,'Confirm · '+label,e=>staff?review(e,item,type,reason.value):react(e,item,type),'co-main');
    if(reason)Object.assign(postReview,{reason,confirm});
    if(prepare)prepare(confirm);
  }
  function select(p,id,labels,value){
    const field=node(p,'select','co-field');field.id=id;
    for(const [key,name] of Object.entries(labels))field.add(new Option(name,key));
    field.value=value;return field;
  }
  function comment(target,reply=null){
    if(staff||dialog.open||target!==thread||target.tools.hidden||!question(target.question_id)||leaving)return;
    modal(reply?'Write a reply':'Write a comment');
    const form=node(dialog,'form','co-form co-comment');
    node(form,'strong','',describe(target.question_id));
    let kind;
    if(reply){
      const quote=box(form,'co-note co-reply-quote');
      node(quote,'strong','',reply.title);
      node(quote,'p','',reply.body);
    }else{
      const selectLabel=node(form,'label','','Share');
      kind=select(form,'co-comment-type',{pitfall:'An easy step to miss',solution:'My approach'},'pitfall');
      selectLabel.htmlFor=kind.id;
    }
    const body=node(form,'textarea','co-field');body.rows=4;body.required=true;body.maxLength=600;
    body.placeholder='Explain an idea or a common mistake in your own words. Leave out exam text, full answers and personal details.';
    body.setAttribute('aria-label',reply?'Reply':'Comment');
    const label=node(form,'label','co-consent');
    const agree=node(label,'input');agree.type='checkbox';agree.required=true;
    node(label,'span','','I agree to share this anonymously after approval with classmates who have a mark on this question.');
    const msg=warn(form);
    const send=node(form,'button','co-main','Submit for review');send.type='submit';
    let pending,busy=false;
    function enable(){send.disabled=busy||!agree.checked||!body.value.trim();}
    body.oninput=()=>{agree.checked=false;enable();};
    if(kind)kind.onchange=body.oninput;
    agree.onchange=enable;enable();body.focus();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(send.disabled||busy||leaving||!dialog.open)return;
      busy=true;enable();msg.textContent='Submitting…';
      const fields=[kind,body,agree].filter(Boolean);
      for(const f of fields)f.disabled=true;
      const value=body.value.trim();
      const type=reply?reply.kind:kind.value;
      if(!pending||value!==pending.body||type!==pending.kind)
        pending={kind:type,question_id:target.question_id,title:reply?'Reply':kind.selectedOptions[0].textContent,
                 body:value,request_id:crypto.randomUUID(),...(reply?{reply_to:reply.id}:{})};
      try{
        await api('/v1/community','POST',pending);
        if(!form.isConnected||!dialog.open||leaving)return;
        dialog.close();message((reply?'Reply':'Comment')+' sent for teacher approval.');
      }catch(err){
        if(!form.isConnected)return;
        msg.textContent=err.status===403?'Your mark has changed. Check your answer history.':
          reply&&err.status===404?'The original comment is no longer available.':errorText(err);
        for(const f of fields)f.disabled=false;
        busy=false;enable();
      }
    };
  }
  async function compose(type='flashcard',qid=null,source=null){
    if(staff||dialog.open||leaving)return;
    const origin=source?.draft?(source.parent_id?{id:source.parent_id,previous:source.previous,closed:source.has_revision}:null):
      source?.mine?{id:source.id,previous:source}:null;
    modal(origin?'Edit post':source?.draft?'Resume flashcard':'Write a post','co-compose');
    const form=node(dialog,'form','co-form');
    const loading=node(form,'span','co-sub','Loading topics…');
    try{await window.CardStudio.catalog();}catch{/* A paper contribution can still be written. */}
    if(!dialog.open||!form.isConnected||leaving)return;
    loading.remove();
    const types=box(form,'co-filters');
    const ids=origin?[qid].filter(question):[...new Set([qid,...AttemptHistory.eligible()].filter(question))];
    const target=box(form,'co-target');
    const heading=node(form,'label');heading.htmlFor='co-title';
    const title=node(form,'textarea','co-field');title.id='co-title';title.rows=1;title.maxLength=120;title.required=true;
    const caption=node(form,'label');caption.htmlFor='co-body';
    const body=node(form,'textarea','co-field');body.id='co-body';body.maxLength=2000;body.required=true;
    const preview=window.CardStudio.preview(form,title,body);
    title.value=source?.title||'';body.value=source?.body||'';
    const notice=node(form,'p','co-note','Approved posts appear without your name. Use your own words. Leave out names, contact details, exam text and other people’s answers.');
    const label=node(form,'label','co-consent');
    const agree=node(label,'input');agree.type='checkbox';agree.required=true;
    node(label,'span','','I have checked my post and agree to share it with the class after approval.');
    const msg=warn(form);
    const submit=button(form,origin?'Resubmit':'Submit for review',null,'co-main','send');submit.type='submit';
    const coach=window.Resubmit.coach(form,origin,type==='flashcard',title,body,agree);
    let field,previous='',request,preferred=source?.topic;
    const editor=window.CardDrafts.editor({dialog,form,title,body,agree,submit,preview:preview.aside,
      draft:source?.draft?source:null,current:()=>type==='flashcard',warn:msg,origin,coach});
    const drafts=new Map();
    for(const n of [title,body])n.addEventListener('input',()=>{agree.checked=false;});
    function choose(next){
      const refocus=types.contains(document.activeElement);
      editor.pause();
      if(type!==next){
        drafts.set(type,[title.value,body.value]);
        [title.value,body.value]=drafts.get(next)||['',''];
      }
      type=next;types.replaceChildren();target.replaceChildren();agree.checked=false;msg.textContent='';
      types.hidden=!!origin;
      if(!origin)for(const [k,v] of Object.entries(kinds))button(types,v,()=>choose(k),'co-filter').setAttribute('aria-pressed',k===type);
      if(refocus)types.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      const card=type==='flashcard';
      dialog.classList.toggle('cs-compose',card);
      preview.aside.hidden=!card;
      submit.disabled=card?!window.CardStudio.all().length:!ids.length;
      if(submit.disabled&&card){
        node(target,'div','co-note','Could not load topics. Your work is still in this window.');
        button(target,'Retry',async()=>{
          try{await window.CardStudio.catalog();if(form.isConnected&&type==='flashcard')choose(type);}
          catch{msg.textContent='Could not connect. Please try again later.';}
        },'co-plain');
      }else if(submit.disabled)node(target,'div','co-note','Once you have a mark on a question, you can share a solution or a common mistake.');
      else if(card){
        field=window.CardStudio.picker(target,preferred,t=>{
          // A chapter with no topics clears the stale topic instead of
          // leaving Save/Submit armed with a topic no longer on screen.
          preferred=t?.topic;agree.checked=false;preview.set(t);editor.select(t,target);
          submit.disabled=!t;editor.toggle(!!t);
        });
      }else{
        const key='co-select';
        node(target,'label','','Marked questions').htmlFor=key;
        field=select(target,key,Object.fromEntries(ids.map(i=>[i,describe(i)])),ids[0]);
        field.disabled=!!origin;
        field.onchange=()=>{agree.checked=false;};
      }
      heading.textContent=card?'Front · Question':'Title';
      caption.textContent=card?'Back · Answer and explanation':type==='solution'?'My solution steps':'Common mistake and how to fix it';
      title.placeholder=card?'Ask one question to prompt recall':'What should your classmates remember?';
      body.placeholder=card?'Give the answer, then a memory cue.':'Explain how to spot and check the mistake.';
      notice.hidden=submit.disabled;
      editor.toggle(card&&!submit.disabled);
    }
    choose(type);
    const checkPaper=()=>{
      if(coach&&type!=='flashcard')submit.disabled=!ids.length||!coach.changed()||!agree.checked;
    };
    if(coach){
      for(const n of [title,body])n.addEventListener('input',checkPaper);
      agree.addEventListener('change',checkPaper);
      checkPaper();
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      if(submit.disabled||!agree.checked||coach&&!coach.changed())return;
      if(!title.value.trim()||!body.value.trim()){msg.textContent='Complete both fields.';return;}
      const card=type==='flashcard';
      const payload={kind:type,title:title.value.trim(),body:body.value.trim(),topic:card?field.value:'',question_id:card?null:field.value};
      if(card&&!editor.canSubmit())return;
      const saved=card&&editor.saved();
      const content=saved?{title:payload.title,body:payload.body,topic:payload.topic,revision:saved.revision,consent:true}:payload;
      if(origin)content.parent_id=origin.id;
      if(origin?.previous?.reply_to)content.reply_to=origin.previous.reply_to;
      const key=JSON.stringify([saved?.id,content]);
      if(previous!==key){request={...content,request_id:crypto.randomUUID()};previous=key;}
      const fields=[...form.elements].filter(n=>!n.disabled);form.dataset.sending='yes';
      fields.forEach(n=>n.disabled=true);msg.textContent='Submitting…';
      try{
        await api(saved?'/v1/community/drafts/'+encodeURIComponent(saved.id)+'/submit':'/v1/community','POST',request);
        if(!dialog.contains(form)||!dialog.open||leaving)return;
        dialog.close();message('Submitted. Your class can see the post after approval.');
        if(!root.hidden&&view!=='relay'&&!origin?.previous?.reply_to)change('mine');
      }catch(e){
        delete form.dataset.sending;
        msg.textContent=errorText(e);fields.forEach(n=>n.disabled=false);
        coach?.update();checkPaper();
        editor.failed(e);
      }
    };
  }
  function practice(cards,session=null,follow=null){
    if(!cards.length||dialog.open)return;
    // A relay warm-up can request the same topic endpoint as a personal deck.
    // Keep the original prompts in class activities and assignment hand-offs.
    const personal=(!session||['learn','resume','review','topic'].includes(session.kind))&&
      !follow?.isTask&&(root.hidden||view!=='relay');
    modal(session?.daily?'Daily flashcard':session?.kind==='lesson'?window.RelayLesson.source(session.set)+' · Recall before you flip':'Flashcards','co-study');
    if(view==='topic'&&!root.hidden&&!session)topicDeck=cards.map(c=>c.id);
    else{
      const ids=cards.filter(c=>!c.starter).map(c=>c.id);
      if(ids.length){
        liveDeck={ids};checkDeck();
        if(root.hidden)deckTimer=setInterval(checkDeck,12000);
      }
    }
    const area=box(dialog,'co-deck');
    const heading=dialog.querySelector('#co-modal-title'),studyTitle=heading.textContent;
    let index=0,xp=0,misses=[],wrong=0,total=cards.length,remembered=0,nextReview=null;
    let front=true,locked=false,saveBusy=false,submit,flip;
    const alive=()=>dialog.open&&dialog.contains(area);
    function progress(parent){
      const steps=box(parent,'cp-steps');
      steps.setAttribute('aria-hidden','true');
      cards.forEach((c,i)=>node(steps,'span',i===index?'current':i>index?'':misses.includes(c)?'miss':'ok'));
    }
    function end(){
      area.replaceChildren();submit=null;flip=null;
      heading.textContent=wrong?'Round complete':'Set complete!';
      dialog.scrollTop=0;
      const done=box(area,'co-finish');
      const art=node(done,'img','co-finish-art');
      art.alt='';art.src='/ui/cards.svg';
      const result=node(done,'strong','co-score','Recalled '+remembered+' / '+total+(total===1?' card':' cards'));
      result.setAttribute('role','status');
      progress(done);
      const meta=box(done,'co-results');
      node(meta,'span','',wrong?wrong+' due again today':nextReview?'Next review · '+reviewDate(nextReview):'Round saved');
      if(xp)node(meta,'b','','+'+xp+' XP');
      else node(meta,'span','','No new XP this round');
      if(session?.daily){
        heading.textContent='Daily goal complete';
        result.textContent=wrong?'Saved for another try':'You remembered it!';
        // Closing the study dialog refreshes Today and its check-in from
        // server receipts. Both self-ratings count as a review.
        button(done,'Back to Today',()=>dialog.close(),'co-main').focus({preventScroll:true});
        return;
      }
      function extras(title){
        const tools=node(done,'details','co-after');
        node(tools,'summary','',title);
        return box(tools,'co-after-actions');
      }
      const relayRound=view==='relay'&&!root.hidden;
      const retry=misses.length&&button(done,'Practise '+misses.length+' again',()=>{
        cards=misses;total=wrong;index=wrong=remembered=xp=0;misses=[];nextReview=null;draw('');
      },'co-main','refresh');
      if(retry)retry.focus({preventScroll:true});
      if(relayRound){
        if(session?.kind==='lesson'){
          const panel=retry?extras('Create and join the relay'):done;
          window.RelayLesson.finish(panel,session,dialog,shareCard,misses);
          if(!retry)panel.querySelector('.ls-create')?.focus({preventScroll:true});
          return;
        }
        const topic=cards[0].topic;
        const peer=session?.kind==='relay';
        const panel=retry?extras(peer?'Exam check and relay':'Write a card and join the relay'):done;
        if(peer)window.PeerCheck.offer(panel,topic,dialog);
        node(panel,'small','co-sub',peer?'Each topic counts once this week.':'Warm-up complete. Share your method with the class.');
        const next=button(panel,peer?'Back to class relay':'Write a card on this topic',()=>{
          dialog.close();
          if(!peer)shareCard(topic);
        },retry||peer?'co-plain':'co-main','arrow-right');
        if(!peer)button(panel,'Back to class relay',()=>dialog.close(),'co-plain');
        if(!retry)next.focus({preventScroll:true});
        return;
      }
      if(session?.kind==='peers'&&!follow?.isTask){
        const panel=retry?extras('Exam check and finish'):done;
        window.PeerCheck.offer(panel,cards[0].topic,dialog);
        const exit=button(panel,'Finish',()=>dialog.close(),'co-plain');
        if(!retry)exit.focus({preventScroll:true});
        return;
      }
      if(follow&&!misses.length){
        const go=button(done,follow.title,()=>follow.start(go,dialog,notice),'co-main tf-continue','arrow-right');
        const notice=warn(done);
      }else if(session&&!misses.length)button(done,'Next set',()=>{dialog.close();openCards('next',null,null,null,session.chapter||1);},'co-main cp-next','arrow-right');
      const topic=cards[0].topic;
      const primary=done.querySelector('.co-main')||button(done,'Finish',()=>dialog.close(),'co-main');
      const more=extras('More options');
      if(session||follow||retry)button(more,follow?'Back to practice':'Finish',()=>dialog.close(),'co-plain co-exit','x');
      if(!follow&&session&&cards.every(c=>c.topic===topic)&&window.CardStudio.get(topic)){
        button(more,'Exam badges for this topic',()=>{dialog.close();achievements(topic);},'co-plain cp-medals','sparkles');
        button(more,'View on the topic map',()=>{dialog.close();window.StudyMap.toTopic(topic);},'co-plain cp-map','layout-list');
      }
      if(!follow)button(more,'Daily three',()=>{dialog.close();window.Daily.open();},'co-plain','bolt');
      button(more,'Share a memory tip',()=>{
        dialog.close();compose('flashcard',null,{topic:cards[0].topic});
      },'co-plain','pencil');
      primary.focus({preventScroll:true});
    }
    function draw(note){
      if(index===total)return end();
      heading.textContent=studyTitle;
      area.replaceChildren();front=true;
      const card=cards[index];
      const concept=personal&&card.starter&&card.concept?.front&&card.concept.back?card.concept:null;
      const head=box(area,'co-line');
      node(head,'span','',window.CardStudio.label(card.topic));node(head,'b','',(index+1)+' / '+total);
      progress(area);
      const row=box(area,'co-line');
      const feedback=node(row,'small');
      const peer=['peers','relay'].includes(session?.kind)&&!card.starter;
      let helpful;
      if(peer){
        row.classList.add('tf-vote-line');
        helpful=button(row,'',async()=>{
          if(front||saveBusy||locked||!alive())return;
          const hadFocus=document.activeElement===helpful;
          saveBusy=true;msg.textContent='';
          save.disabled=helpful.disabled=face.disabled=true;
          helpful.textContent='Saving…';
          for(const b of actions.children)b.disabled=true;
          try{
            await action(card,'helpful',!card.helpful);
            card.helpful=!card.helpful;
          }catch(e){msg.textContent=errorText(e);}
          finally{
            saveBusy=false;updateHelpful();
            save.disabled=helpful.disabled=face.disabled=false;
            for(const b of actions.children)b.disabled=false;
            if(hadFocus&&document.activeElement===document.body&&helpful.isConnected)
              helpful.focus({preventScroll:true});
          }
        },'co-plain tf-helpful');
        updateHelpful();
      }
      function updateHelpful(){
        helpful.textContent=card.helpful?'Marked helpful':'Helpful';
        helpful.prepend(icon(helpful,'bulb'));
        helpful.setAttribute('aria-pressed',String(card.helpful));
        helpful.title=card.helpful?'Remove helpful vote':'This card helped me';
      }
      const save=button(row,card.saved?'Saved':'Save',async()=>{
        if(saveBusy||locked)return;
        const hadFocus=document.activeElement===save;
        saveBusy=true;save.disabled=true;msg.textContent='';
        if(helpful)helpful.disabled=true;
        const label=save.textContent;
        save.textContent=card.saved?'Removing…':'Saving…';
        for(const b of actions.children)b.disabled=true;
        try{
          await action(card,'save',!card.saved);card.saved=!card.saved;
          save.textContent=card.saved?'Saved':'Save';save.prepend(icon(save,'bookmark'));
          save.setAttribute('aria-pressed',card.saved);
        }catch(e){msg.textContent=errorText(e);save.textContent=label;save.prepend(icon(save,'bookmark'));}
        finally{
          saveBusy=false;save.disabled=false;
          if(helpful)helpful.disabled=false;
          for(const b of actions.children)b.disabled=false;
          if(hadFocus&&document.activeElement===document.body&&save.isConnected)
            save.focus({preventScroll:true});
        }
      },'co-plain','bookmark');
      save.setAttribute('aria-pressed',card.saved);
      const face=button(area,'',()=>flip(),'co-flip');
      const tag=node(face,'span','co-face-tag'),phrase=node(face,'span','co-phrase'),tip=node(face,'span','co-tip');
      phrase.setAttribute('aria-live','polite');
      let example;
      if(concept?.example===true){
        example=node(area,'details','co-example');
        node(example,'summary','','Worked example');
        node(example,'strong','',en(card.title));
        node(example,'p','',en(card.body));
      }
      const msg=warn(area);const actions=box(area,'co-answers');
      function rating(known){
        const cls=known?'co-know':'co-again';
        const b=button(actions,'',()=>submit(known),cls);
        const label=node(b,'span','co-card-rating');
        icon(label,known?'check':'refresh');
        label.append(known?'Got it':'Again');
        const hint=node(b,'small','',known?'Review later':'Retry today');
        hint.id=cls+'-hint';
        b.setAttribute('aria-label',label.textContent);
        b.setAttribute('aria-describedby',hint.id);
        b.setAttribute('aria-keyshortcuts',known?'ArrowRight':'ArrowLeft');
      }
      let pending;
      submit=async known=>{
        if(front||locked||saveBusy||!alive())return;
        if(pending&&pending.known!==known){msg.textContent='Your last review was not confirmed. Choose the same option to retry.';return;}
        const origin=actions.contains(document.activeElement)?document.activeElement:null;
        if(!pending)pending={request_id:crypto.randomUUID(),known};
        locked=true;msg.textContent='';save.disabled=face.disabled=true;
        if(helpful)helpful.disabled=true;
        const buttons=[...actions.children];buttons.forEach(b=>b.disabled=true);
        try{
          const value=await api('/v1/study-growth/cards/'+encodeURIComponent(card.id),'POST',pending);
          if(!alive()){
            // If the student closed the card while the save was in flight,
            // the earlier close refresh may predate the receipt.
            if(session?.daily&&!leaving)window.StudyPlan?.refresh(false,false);
            return;
          }
          xp+=value.xp_awarded;index++;
          if(!known){misses.push(card);wrong++;}else remembered++;
          if(known&&(!nextReview||value.due_at<nextReview))nextReview=value.due_at;
          const when=known?'Next review · '+reviewDate(value.due_at):'Due again today';
          draw((value.xp_awarded?'+'+value.xp_awarded+' XP  ·  ':'')+when);
        }catch(e){msg.textContent=errorText(e);}
        finally{
          locked=false;buttons.forEach(b=>b.disabled=false);save.disabled=face.disabled=false;
          if(helpful)helpful.disabled=false;
          // A failed rating re-enables the same buttons; a successful one
          // redraws and focuses the next card face, so origin is gone then.
          if(origin&&document.activeElement===document.body&&origin.isConnected&&!origin.disabled)
            origin.focus({preventScroll:true});
        }
      };
      function render(){
        face.classList.toggle('is-back',!front);
        if(helpful){helpful.hidden=front;feedback.hidden=!front;}
        feedback.textContent=front?(note||'Try from memory first'):'Self-rating · Ungraded';
        tag.textContent=front?(concept?'CONCEPT':'QUESTION'):(concept?'KEY IDEA':peer?'SELF-CHECK · UNGRADED':'ANSWER');
        const text=concept?(front?concept.front:concept.back):(front?card.title:card.body);
        phrase.textContent=card.starter?en(text):text;
        face.classList.toggle('is-long',phrase.textContent.length>(front?112:68));
        face.scrollTop=0;
        tip.textContent=front?'Tap to flip  ↻':'See question  ↻';
        if(example){example.open=false;example.hidden=front;}
        actions.replaceChildren();
        actions.setAttribute('role','group');
        actions.setAttribute('aria-label',front?'Reveal':concept?'Rate your recall of the idea':'Rate your recall');
        if(front)button(actions,'Show answer',()=>flip(),'co-reveal','eye');
        else{rating(false);rating(true);}
        face.focus({preventScroll:true});
      }
      flip=()=>{if(!locked&&!saveBusy){front=!front;render();}};
      render();
    }
    dialog.onkeydown=e=>{
      if(e.isComposing||e.repeat||e.ctrlKey||e.metaKey||e.altKey||!submit||e.target.closest('.co-example'))return;
      if(e.code==='Space'&&e.target.classList.contains('co-flip')){e.preventDefault();flip();}
      // Arrow rating only from the card face or rating buttons: on
      // Save/Helpful/Close an arrow key must not write a review.
      if(!front&&['ArrowLeft','ArrowRight'].includes(e.key)&&e.target.closest('.co-flip,.co-again,.co-know')){e.preventDefault();submit(e.key==='ArrowRight');}
    };
    draw('');
  }
  function attach(parent,row){
    if(staff||!question(row.question_id))return;
    const group=box(parent,'co-related');
    button(group,'Rate & discuss',()=>open(row),'co-inline co-unlocked','messages');
    button(group,'Back',()=>{
      if(history.state?.csAnswers&&location.hash==='#papers/'+row.question_id)history.back();
    },'co-inline co-back-answers','arrow-left');
  }
  function improved(p,row){
    if(!staff&&question(row.question_id))button(p,'Share how you improved',()=>compose('solution',row.question_id),'co-inline','sparkles');
  }
  function home(p){
    if(staff)return;
    const b=button(p,'',cardsHome,'co-home');
    art(b);const t=box(b,'');node(t,'strong','','AS · Flashcards');
    node(t,'span','','Recall, flip and rate yourself');icon(b,'arrow-right');
  }
  function shareCard(topic){compose('flashcard',null,{topic});}
  function teacherPaper(id,title){
    if(staff&&!dialog.open&&question(id))return reference({question_id:id,title,body:''});
  }
  let opening=false;
  async function openCards(mode='next',topic,follow=null,active=null,chapter=1,daily=false){
    if(staff||opening||dialog.open||leaving)return false;
    const here=[root.hidden,view,location.hash,el('revision').hidden,scope];
    const current=()=>!leaving&&!dialog.open&&(!active||active())&&
      [root.hidden,view,location.hash,el('revision').hidden,scope].every((v,i)=>v===here[i]);
    opening=true;
    try{
      const q=new URLSearchParams({mode});if(topic)q.set('topic',topic);if(mode==='next')q.set('chapter',chapter);
      let [data]=await Promise.all([api('/v1/card-session?'+q),window.CardStudio.catalog().catch(()=>null)]);
      if(!current())return false;
      if(daily){
        // A chapter with no due or new cards still permits an early review.
        // Request a topic in that same chapter rather than a global queue.
        if(!data.cards.length){
          const choices=window.CardStudio.all().filter(row=>row.chapter===chapter);
          if(choices.length){
            const day=Math.floor((Date.now()+8*3600000)/86400000);
            const topic=choices[day%choices.length].topic;
            data=await api('/v1/card-session?'+new URLSearchParams({mode:'topic',topic}));
            if(!current())return false;
          }
        }
        const card=data.cards.find(c=>c.starter&&c.concept)||data.cards.find(c=>c.starter);
        if(!card){message('No flashcard available for this chapter. Please try again later.');return false;}
        practice([card],{kind:data.kind,chapter,daily:true});
        return true;
      }
      if(data.cards.length){
        const section=topic?window.CardStudio.get(topic)?.chapter:null;
        practice(data.cards,{...data,chapter:section||chapter},follow);
        return true;
      }
      else {cardsHome();message(en(data.reason));}
    }catch(e){if(!leaving&&(!active||active())){message(errorText(e));if(mode==='peers')window.StudyPlan?.clubChanged();if(mode==='relay')changed();}}
    finally{opening=false;}
    return false;
  }
  function dailyCard(chapter=1){
    const onToday=()=>!el('revision').hidden&&el('sp-today')&&!el('sp-today').hidden;
    if(!onToday())return Promise.resolve(false);
    const course=Number.isInteger(chapter)&&chapter>=1&&chapter<=12?chapter:1;
    return openCards('next',null,null,onToday,course,true);
  }
  const practiceTopic=(t,follow,active)=>openCards('topic',t,follow,active);
  const practicePeers=(t,follow,active)=>openCards('peers',t,follow,active);
  const reviewDue=chapter=>openCards('next',null,null,null,chapter===2?2:1);
  function gradeChanged(){
    if(thread){changed();return;}
    if(root&&!root.hidden&&view==='checkpoint'){changed();return;}
    if(!staff&&root&&!root.hidden&&['badges','cards','creator'].includes(view))changed();
  }
  function achievements(topic){
    if(staff||!root||leaving)return;
    window.ExamBadges.choose(topic);
    open(null,null,'badges');
  }
  return {mount,hide,open,cardsHome,creator,impact,relay,checkpoint,changed,gradeChanged,openTopic,topicCount,attach,improved,home,shareCard,teacherPaper,reviewDue,dailyCard,practiceTopic,practicePeers,achievements,refresh:()=>load(true)};
})();
