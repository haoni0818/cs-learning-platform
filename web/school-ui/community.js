'use strict';
// Student work never enters a draft automatically. No client-side identity or XP cache.
window.Community=(()=>{
  const kinds={flashcard:'记忆闪卡',pitfall:'易错点',solution:'解题思路'};
  const statuses={pending:'待审核',published:'已发布',rejected:'请修改',removed:'已下架',withdrawn:'已撤回'};
  const topics=['数制与单位','补码运算','字符编码','图像表示','声音采样','数据压缩'];
  const icons=['binary','math-function','typography','photo','headphones','box'];
  const prompts=[
    '选一个文件大小，分别用 kB 和 KiB 表示。背面写出每一步的单位。',
    '给出一个 8 位数，问它作无符号数和补码时分别是多少。背面解释最高位的作用。',
    '选两个不同的字符，让同学比较它们在 UTF-8 中占用的字节数。背面解释差异。',
    '给一张位图的宽、高和色深，问像素数据占多少字节。背面标明从位换成字节的步骤。',
    '让同学预测采样率翻倍对原始音频大小的影响。背面写清哪些条件保持不变。',
    '写两串等长的字符，让同学判断哪串更适合游程编码。背面列出两串的编码。'
  ];
  const question=id=>/^9618_[sw]\d{2}_[1-4][1-3]_q[1-9]\d?$/.test(id);
  const describe=id=>navigation.describe({id}).label;
  const size=12;
  let staff,root,link,pane,tabs,dialog,toast,alertTimer,poll,epoch=0,last='',view,kind,scope,offset;
  let topicDeck=null,reading=0,noticeTimer,liveDeck,deckTimer;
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
    const host=document.querySelector('dialog[open]:not(.co-modal)')||document.body;
    if(host!==toast.parentElement)host.append(toast);
    clearTimeout(alertTimer);toast.textContent=content;toast.hidden=false;
    alertTimer=setTimeout(()=>{toast.hidden=true;document.body.append(toast);},3600);
  }
  function errorText(e){return e.status===422&&e.message.includes('object Object')?'检查字数和填写内容后再试。':e.message;}
  function hide(){
    if(!root)return;
    window.WriterImpact.stop();
    clearInterval(poll);epoch++;root.hidden=true;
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
          dialog.close();message('卡片已暂停分享，请从最新列表继续。');return;
        }
      }
    }catch{
      if(liveDeck===ref&&dialog.open&&!leaving){
        dialog.close();message('暂时无法核对卡片状态，请稍后继续。');
      }
    }finally{
      ref.busy=false;
      if(ref.again&&liveDeck===ref){ref.again=false;checkDeck();}
    }
  }
  function changed(){
    if(!root||leaving||document.hidden||noticeTimer||root.hidden&&!liveDeck)return;
    // Permit short classroom bursts. A continuous run of updates is coalesced
    // to one snapshot per two seconds, leaving room for user actions.
    const now=performance.now();
    credits=Math.min(4,credits+(now-refilled)/2000);refilled=now;
    noticeTimer=setTimeout(()=>{
      noticeTimer=null;
      if(leaving||document.hidden)return;
      if(reading){changed();return;}
      credits--;watch();
    },Math.max(150,Math.ceil((1-credits)*2000)));
  }
  function mount(teacher){
    if(root)return;
    staff=teacher;
    const nav=el(staff?'staff-nav':'study-nav');
    link=button(nav,staff?'共学审核':'班级共学',()=>open(),'','stack-2');
    link.id='community-link';
    nav.insertBefore(link,el(staff?'bank-link':'history-link'));
    nav.addEventListener('click',e=>{const target=e.target.closest('button');if(target&&target!==link)hide();},true);
    root=node(el('application'),'section','co');root.id='community';root.hidden=true;
    const shell=box(root,'co-shell'),head=box(shell,'co-head');
    const title=box(head,'');
    node(title,'div','co-kicker',staff?'TEACHER  /  MODERATION':'CAMBRIDGE 9618  /  STUDY CLUB');
    node(title,'h1','',staff?'共学审核':'班级共学');
    if(!staff)button(head,'我要投稿',()=>{
      if(view==='relay'){
        const board=pane.querySelector('.rl-board');
        if(!board)return message('请等接力考点加载完成。');
        if(!board.dataset.draft)return change('mine');
        return shareCard(board.dataset.draft);
      }
      if(scope?.topic)return shareCard(scope.topic);
      compose(scope?'pitfall':'flashcard',scope?.question_id);
    },'co-main','plus');
    tabs=node(shell,'nav','co-tabs');tabs.setAttribute('aria-label','共学栏目');
    pane=box(shell,'co-content');
    dialog=node(document.body,'dialog','co co-modal');dialog.setAttribute('aria-labelledby','co-modal-title');
    dialog.addEventListener('close',()=>{if(!dialog.open){
      dialog.replaceChildren();dialog.onkeydown=null;clearDeck();
      if(!root.hidden)load(true);
      if(!staff&&!el('revision').hidden)window.StudyPlan?.refresh();
    }});
    toast=box(document.body,'co-toast');toast.hidden=true;toast.setAttribute('role','status');
    window.addEventListener('hashchange',()=>{if((location.hash==='#community'||!staff&&location.hash==='#flashcards')&&!leaving)open();});
    window.addEventListener('hashchange',()=>{if(location.hash==='#creator'&&!leaving)creator();});
    window.addEventListener('hashchange',()=>{if(location.hash==='#impact'&&!leaving)impact();});
    window.addEventListener('hashchange',()=>{if(location.hash==='#relay'&&!leaving)relay();});
    window.addEventListener('hashchange',()=>{if(location.hash==='#checkpoint'&&!leaving)checkpoint();});
    document.addEventListener('visibilitychange',watch);
  }
  function watch(){
    if(dialog.open&&liveDeck)return checkDeck();
    if(root.hidden||document.hidden||leaving||reading||dialog.open&&!topicDeck)return;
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
  function impact(){if(!staff)open(null,null,'mine');}
  function relay(){open(null,null,'relay');}
  function checkpoint(topic=null){window.PeerCheck.choose(topic);open(null,null,'checkpoint');}
  function open(row=null,topic=null,section=null){
    if(!root||leaving||dialog.open||el('navigator').inert)return;
    window.Insights?.hide();
    window.Materials?.hide();
    for(const id of ['study','staff','revision'])el(id).hidden=true;
    document.querySelectorAll('.top-links button').forEach(n=>n.removeAttribute('aria-current'));
    link.setAttribute('aria-current','page');root.hidden=false;
    scope=topic?{topic,from:section}:row?{question_id:row.question_id,id:row.id}:null;
    change(section==='checkpoint'?'checkpoint':section==='relay'?'relay':staff?'pending':topic?'topic':scope?'feed':section||'cards');
  }
  function change(next,filter='',start=0){
    window.WriterImpact.stop();
    if(next!==(scope?.topic?'topic':'feed'))scope=null;
    view=next;kind=filter;offset=start;last='';root.scrollTop=0;
    clearInterval(poll);
    poll=setInterval(watch,view==='topic'?4000:12000);
    tabs.replaceChildren();
    const post=root.querySelector('.co-head > button');
    if(post)post.hidden=!!scope?.question_id;
    const options=staff?{pending:'待审核',reported:'举报复核',published:'已发布',archived:'已归档',relay:'班级接力',checkpoint:'真题检验'}:
      {cards:'闪卡练习',relay:'班级接力',checkpoint:'真题检验',creator:'创作室',feed:'同学分享',saved:'我的收藏',mine:'我的投稿',badges:'成就'};
    for(const [key,label] of Object.entries(options)){
      const secondary=!staff&&['checkpoint','saved','mine','badges'].includes(key);
      let holder=tabs;
      if(secondary){
        let menu=tabs.querySelector('.co-more');
        if(!menu){
          menu=node(tabs,'details','co-more');
          node(menu,'summary','','更多');
          box(menu,'co-more-list');
          menu.addEventListener('focusout',e=>{
            if(!menu.contains(e.relatedTarget))menu.open=false;
          });
          menu.onkeydown=e=>{if(e.key==='Escape'){menu.open=false;menu.querySelector('summary').focus();}};
        }
        holder=menu.querySelector('.co-more-list');
        if(view===key||(key==='mine'&&view==='returned'))menu.querySelector('summary').textContent=label;
      }
      const b=button(holder,label,()=>change(key),'co-tab');b.dataset.view=key;b.dataset.view=key;
      if((!staff||['relay','checkpoint'].includes(key))&&label.length===4){
        b.setAttribute('aria-label',label);
        const before=key!=='cards';b.textContent=before?'':label.slice(0,2);
        node(b,'span','cs-wide',before?label.slice(0,2):label.slice(2));
        if(before)b.append(label.slice(2));
      }
      if(key===view||key==='feed'&&view==='topic'||key==='mine'&&view==='returned')b.setAttribute('aria-current','page');
    }
    const moreTab=tabs.querySelector('.co-more');
    if(moreTab)tabs.append(moreTab);
    const activeTab=tabs.querySelector('[aria-current=page]');
    if(activeTab?.parentElement===tabs)tabs.scrollLeft=activeTab.offsetLeft-tabs.offsetLeft-(tabs.clientWidth-activeTab.offsetWidth)/2;
    pane.replaceChildren();node(pane,'p','co-sub','正在读取…');load();
  }
  async function load(silent=false){
    if(root.hidden||leaving)return;
    const version=++epoch;
    reading=version;
    const deck=view==='cards'||view==='badges';
    const query=new URLSearchParams({view:deck?'feed':view,offset,limit:deck?3:size});
    if(kind)query.set('kind',kind);
    if(scope?.question_id)query.set('question_id',scope.question_id);
    const endpoint=view==='topic'?topicURL(scope.topic):'/v1/'+(staff?'teacher/':'')+'community?'+query;
    try{
      if(view==='checkpoint'){
        const [data]=await Promise.all([api('/v1/'+(staff?'teacher/':'')+'community/checkpoint'),staff?null:window.CardStudio.catalog()]);
        if(version!==epoch||root.hidden||leaving||dialog.open||pane.querySelector('.pc-start[aria-busy=true]'))return;
        const signature=JSON.stringify(data);
        if(silent&&signature===last)return;
        window.PeerCheck.draw(pane,data,staff,silent);
        last=signature;return;
      }
      if(view==='relay'){
        const base='/v1/'+(staff?'teacher/':'')+'community/';
        const [data,lesson]=await Promise.all([api(base+'relay'),api(base+'lesson').catch(()=>null),window.CardStudio.catalog()]);
        if(version!==epoch||root.hidden||leaving||dialog.open)return;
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
            modal('本周示范卡','ls-modal');
            window.RelayLesson.edit(dialog,data.lesson,message);
          },
          play:async b=>{
            if(!current()||dialog.open||b.disabled)return;
            b.disabled=true;
            try{
              const fresh=await api(base+'lesson');
              if(!current()||!b.isConnected||dialog.open||leaving)return;
              if(fresh.start!==data.start||fresh.revision!==lesson.revision){
                message('本周示范卡已更新，请从新卡组开始。');load(true);return;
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
        if(version!==epoch||root.hidden||leaving||dialog.open||pane.querySelector('.df-confirm,.df-item[aria-busy=true]'))return;
        const signature=JSON.stringify([data,personal]);
        if(silent&&signature===last)return;
        const focus=pane.querySelector('input:focus,select:focus');
        const caret=focus?.selectionStart;
        const y=root.scrollTop;
        pane.replaceChildren();
        window.CardStudio.draw(pane,data,shareCard,t=>open(null,t,'creator'));
        window.WriterImpact.link(pane.querySelector('.cs-stats'),impact);
        window.CardDrafts.shelf(pane,personal,{
          resume:d=>compose('flashcard',null,{...d,draft:true}),refresh:()=>load(true),message,
          active:()=>!leaving&&!staff&&!root.hidden&&view==='creator'&&!dialog.open});
        if(focus){
          const fresh=pane.querySelector(focus.matches('input')?'.cs-search input':'.cs-select');
          fresh.focus({preventScroll:true});
          if(caret!=null)fresh.setSelectionRange(caret,caret);
        }
        if(silent)root.scrollTop=y;
        last=signature;return;
      }
      const personal=!staff&&(view==='mine'||view==='badges');
      const [data,g,contributions,retention,studio,exams]=await Promise.all([api(endpoint),
        view==='cards'?api('/v1/card-path?tracks=true'):view==='badges'?api('/v1/study-growth?view=summary'):
        view==='saved'?api('/v1/study-growth?view=saved'):null,
        personal?api('/v1/community/contributions'):null,
        personal?api('/v1/community/card-retention').catch(()=>null):null,
        view==='badges'?api('/v1/community/creator').catch(()=>null):null,
        view==='badges'?api('/v1/exam-badges').catch(()=>null):null,
        window.CardStudio.catalog().catch(()=>null)]);
      if(version!==epoch||root.hidden||leaving)return;
      if(contributions)contributions.retained=retention?.earned??null;
      if(contributions)contributions.chapters=studio?.chapters??null;
      if(dialog.open){
        // An open practice deck must also respect reports and withdrawals.
        if(topicDeck&&topicDeck.some(id=>!data.items.some(item=>item.id===id))){
          dialog.close();
          message('分享内容已更新，请从当前列表继续练习。');
        }else return;
      }
      const signature=JSON.stringify([data,g,contributions,exams,window.CardStudio.all().length]);
      if(silent&&last===signature)return;
      if(offset>0&&!data.items.length)return change(view,kind,Math.max(0,offset-size));
      const y=root.scrollTop;
      const focus=pane.querySelector('.cp-search input:focus,.cp-select:focus,.cp-chapter:focus,.cp-node:focus');
      const caret=focus?.selectionStart;
      const expanded=new Set([...pane.querySelectorAll('.co-post details[open]')].map(n=>n.closest('.co-post').dataset.post));
      const preserve=view==='badges'&&window.ExamBadges.before(pane);
      const previous=view==='mine'&&window.WriterImpact.before(pane);
      pane.replaceChildren();
      if(view==='cards'){
        library(data,g);
        if(focus){
          const target=[...pane.querySelectorAll('.cp-search input,.cp-select,.cp-chapter,.cp-node')].find(
            n=>n.tagName===focus.tagName&&n.dataset.chapter===focus.dataset.chapter&&n.dataset.topic===focus.dataset.topic);
          target?.focus({preventScroll:true});
          if(caret!=null)target?.setSelectionRange(caret,caret);
        }
      }
      else if(view==='topic')topicFeed(data);
      else if(view==='badges'){
        window.ExamBadges.render(pane,exams,()=>load(true),preserve);
        badges(data,g,contributions);
      }
      else feed(data,g,contributions,previous);
      for(const detail of pane.querySelectorAll('.co-post details')){
        if(expanded.has(detail.closest('.co-post').dataset.post))detail.open=true;
      }
      last=signature;
      if(silent)root.scrollTop=y;
    }catch(e){
      if(version!==epoch||root.hidden||leaving)return;
      if(dialog.open&&topicDeck)dialog.close();
      last='';pane.replaceChildren();node(pane,'p','co-warn',errorText(e));
      button(pane,'重新连接',()=>load(),'co-plain','refresh');
    }finally{if(reading===version)reading=0;}
  }
  function meter(p,value,max){
    const m=node(p,'progress','co-meter');m.max=max||1;m.value=value;
    m.setAttribute('aria-label',value+' / '+max);
  }
  function titleLine(p,label,sub){
    const line=box(p,'co-line');node(line,'h2','',label);
    if(sub)node(line,'span','co-sub',sub);return line;
  }
  function chip(p,name,value,key){
    const c=box(p,'co-stat');icon(c,key);node(c,'strong','',value);node(c,'span','',name);
  }
  function growth(p,d,g){
    const card=box(p,'co-growth');
    const h=titleLine(card,'学习进度');
    button(h,'我的成就',()=>change('badges'),'co-link','confetti');
    const row=box(card,'co-xp');
    icon(row,'bolt');node(row,'strong','',g.xp.toLocaleString());node(row,'b','','XP');
    const cap=box(card,'co-line');
    node(cap,'span','co-sub','今日学习');node(cap,'b','',g.today_xp+' / '+g.daily_limit+' XP');
    meter(card,g.today_xp,g.daily_limit);
    const stats=box(card,'co-stats');
    chip(stats,'连续学习',g.streak+' 天','calendar-event');
    const link=button(stats,'',()=>change('mine'),'co-stat co-recap-link','sparkles');
    node(link,'strong','',d.reputation);node(link,'span','','贡献值');icon(link,'chevron-right');
    link.setAttribute('aria-label','查看我的投稿与贡献回顾，'+d.reputation+' 贡献值');
  }
  function reviewOrder(a,b){
    return Number(b.due)-Number(a.due)||(a.due_at||'9999').localeCompare(b.due_at||'9999');
  }
  function reviewDate(iso){return iso.slice(5,10).replace('-','/');}
  function library(d,g){
    const lead=box(pane,'co-lead');
    window.CardTrail.hero(lead,g,openCards);
    growth(lead,d,g.growth);
    // Today's challenge lives on the review page.
    window.CardTrail.draw(pane,g,openCards);
    button(titleLine(pane,'同学分享'),'查看全部  →',()=>change('feed'),'co-link');
    if(d.items.length)list(d.items);
    else{
      const bar=box(pane,'co-invite');icon(bar,'messages');
      const label=box(bar,'');node(label,'strong','','把你记住它的方法，留给下一位同学');
      node(label,'div','co-sub','在 12 章里挑一个考点，写张卡片给同学练。');
      button(bar,'去创作室',creator,'co-secondary','pencil');
    }
  }
  function badges(d,g,c){
    const row=box(pane,'co-lead');
    const s=box(row,'co-rule');
    node(s,'h2','','每一次练习都有积累');
    node(s,'p','','真题首次获评 +10 XP，首次超过初次得分 +5 XP。新卡或到期卡每天首次自测 +2 XP，每日挑战每关 +3 XP。上海时间每天最多 '+g.daily_limit+' XP。');
    node(s,'p','','投稿通过 +10 贡献值，获教师精选 +20，每位同学的「有帮助」+2，每篇最多计 5 位。仅计当前已发布的内容。');
    node(s,'small','','学习和贡献都不计入考试成绩。收藏、练习和隔日记住各需至少 3 位不同同学参与，不增加 XP 或贡献值。自测仅代表同学当时的判断。');
    growth(row,d,g);
    const goals=g.badges.concat([
      {name:'第一篇分享',description:'有 1 篇已发布投稿',earned:d.published>0},
      {name:'精修发布',description:'按教师建议修改后重新送审，至少一篇新版仍在发布',earned:!!c.revised_published},
      {name:'帮到同学',description:'收到一次「有帮助」',earned:d.helpful_received>0},
      {name:'教师推荐',description:'一篇投稿入选教师精选',earned:d.featured_count>0},
      {name:'值得重读',description:'多位同学收藏了你的分享',earned:c.saved_by_class},
      {name:'一起练习',description:'多位同学练过你的闪卡',earned:c.practiced_by_class},
      {name:'第一章讲解员',description:'发布的闪卡涵盖第一章六个主题',earned:topics.every(t=>c.topics.includes(t))},
      {name:'隔日记住',description:'同学点过「再练一次」，另一天首次自测同一张卡时选了「记住了」',earned:c.retained}]);
    for(const [n,name] of [[3,'跨章讲解员'],[6,'知识串联者'],[12,'全章创作者']]){
      goals.push({name,description:'已发布的闪卡覆盖 '+n+' 个不同章节',earned:c.chapters===null?null:c.chapters>=n});
    }
    titleLine(pane,'我的徽章',goals.filter(x=>x.earned).length+' / '+goals.length+' 已点亮');
    const grid=box(pane,'co-awards');
    goals.forEach((t,i)=>{
      const a=box(grid,'co-award co-tone'+i%6+(t.earned?' is-earned':''));
      icon(a,['book-2','arrow-up','stack-2','bolt','checks','pencil','messages','sparkles','bookmark','stack-2','book','calendar-event'][i]||'sparkles');
      node(a,'strong','',t.name);node(a,'small','',t.description);
      node(a,'span','',t.earned===null?'暂不可用':t.earned?'已点亮':'未解锁');
    });
    const stats=box(pane,'co-totals');
    for(const [v,k] of [[g.practiced,'真题获评'],[g.improved,'提分真题'],[g.reviewed,'练过的卡'],[d.published,'已发布'],[d.helpful_received,'有帮助']])node(stats,'span','',k+'  '+v);
  }
  function recap(d,c){
    const section=node(pane,'section','co-recap');
    const plan=box(section,'co-mission');
    const head=titleLine(plan,'第一章闪卡');
    button(head,'全部 12 章',creator,'co-link','chevron-right');
    node(head,'strong','',c.topics.length+' / '+topics.length+' 个主题已发布');
    const choices=box(plan,'co-choices');
    const next=topics.find(t=>!c.topics.includes(t)&&!c.pending_topics.includes(t));
    topics.forEach((topic,i)=>{
      const done=c.topics.includes(topic),waiting=c.pending_topics.includes(topic);
      const b=button(choices,topic,()=>compose('flashcard',null,{topic}),'co-choice-topic'+(done?' is-done':''),
        done?'check':waiting?'clock':icons[i]);
      b.title=(done?'已发布':waiting?'审核中':'未发布')+' · 写一张'+topic+'闪卡';
      b.setAttribute('aria-label',b.title);
    });
    const idea=box(plan,'co-idea');
    node(idea,'strong','',next?'下一张 · '+next:c.topics.length===topics.length?'六个主题都讲过了':'剩余主题已送审');
    node(idea,'p','',next?prompts[topics.indexOf(next)]:'试着只看正面答题，再翻到背面，确认每一步都能解释清楚。');
    if(next)button(idea,'写这张卡',()=>compose('flashcard',null,{topic:next}),'co-main','pencil');
    else button(idea,'去练闪卡',()=>change('cards'),'co-main','stack-2');

    const card=box(section,'co-feedback');
    const line=titleLine(card,'贡献回顾');
    button(line,d.reputation+' 贡献值',()=>change('badges'),'co-link','sparkles');
    const figures=box(card,'co-figures');
    for(const [value,label] of [[d.published,'已发布'],[d.helpful_received,'有帮助'],[d.featured_count,'教师精选']]){
      const block=box(figures,'');node(block,'strong','',value);node(block,'span','co-sub',label);
    }
    const signals=box(card,'co-signals');
    for(const [label,key,earned] of [['同学收藏','bookmark',c.saved_by_class],['累计练过','stack-2',c.practiced_by_class],['隔日记住','calendar-event',c.retained]]){
      const badge=node(signals,'span',earned?'is-active':'',label);
      if(key==='stack-2')badge.dataset.signal='practice';
      badge.prepend(icon(badge,key));
      const status=node(badge,'small','',earned===null?'暂不可用':earned?'已点亮':'未点亮');
      if(earned)status.prepend(icon(status,'check'));
    }
    node(card,'small','co-sub','按当前已发布投稿累计，每项至少 3 位同学参与。「隔日记住」看另一天的首次自测，若又忘记，会重新计算。');
    if(c.returned)button(card,'查看退回与下架记录（'+c.returned+'）',()=>change('returned'),'co-plain','messages');
  }
  function topicFeed({topic,items}){
    const header=node(pane,'section','co-by-topic');
    const row=box(header,'co-line');
    if(scope?.from==='creator')button(row,'返回创作室',creator,'co-link cs-back','arrow-left');
    else button(row,'返回每日挑战',()=>window.Daily.open(),'co-link co-daily','arrow-left');
    button(row,'清除筛选',()=>change('feed'),'co-link co-clear-topic','x');
    const content=box(header,'co-line');
    const heading=box(content,'');
    node(heading,'h2','',window.StudyPlan.topicName(topic));
    const count=items.length;
    const cards=items.filter(item=>item.kind==='flashcard');
    const paper=items.find(item=>item.question_id);
    if(count){
      node(heading,'p','co-sub',count+' 条同班分享'+(count===size?' · 最多展示 12 条':'')+' · 教师精选优先');
      if(cards.length)button(content,'练这 '+cards.length+' 张卡',()=>practice(cards),'co-main co-topic-practice','stack-2');
      else if(paper)button(content,'分享同题解法',()=>compose('solution',paper.question_id),'co-main','pencil');
    }
    if(!count){
      const empty=box(pane,'co-empty');
      icon(empty,'messages');
      node(empty,'h2','','这个考点暂时没有可看的分享');
      node(empty,'p','','写一张闪卡，审核通过后就能和同学一起练。取得相关真题评分后，可查看同题解法。');
      button(empty,'写一张闪卡',()=>shareCard(topic),'co-main co-write-topic','pencil');
      return;
    }
    node(pane,'p','co-sub co-desc','只展示已审核的内容。真题解法和易错点在你获得该题评分后解锁。');
    list(items);
  }
  function feed(d,g,c,previous){
    let description;
    if(staff){
      for(const [value,n] of [['pending',d.pending_count],['reported',d.reported_count]]){
        tabs.querySelector('[data-view="'+value+'"]').textContent=(value==='pending'?'待审核':'举报复核')+'  '+n;
      }
      description={pending:'闪卡发布后全班可见。请核对考点与内容，检查是否含人名、联系方式或原题答案。',reported:'以下内容已暂停展示。确认无误后可恢复发布。',published:'教师精选会优先展示。内容有误或涉及隐私时请下架。',archived:'已退回、下架或由作者撤回的投稿。'}[view];
    }else{
      if(scope){
        const target=scope;
        const r=box(pane,'co-scope');
        button(r,'返回作答',()=>navigation.openAttempt(target.question_id,target.id),'co-link','arrow-left');
        node(r,'strong','',describe(target.question_id));
        button(r,'写评论',()=>comment(target),'co-main co-remark','pencil');
      }
      if(view==='mine'){
        window.Resubmit.banner(pane,d.revision_task_count,()=>change('returned'));
        window.WriterImpact.mount(pane,previous,{relay,creator,confirmPractice:()=>{
          // The last 28 days are a subset of the cumulative audience.
          const badge=pane.querySelector('[data-signal=practice]:not(.is-active)');
          if(!badge)return;
          badge.classList.add('is-active');
          const status=badge.querySelector('small');
          status.textContent='已点亮';status.prepend(icon(status,'check'));
        },
          active:()=>view==='mine'&&!staff&&!root.hidden&&!dialog.open&&!leaving});
        recap(d,c);
      }
      if(view==='returned'){
        const line=box(pane,'co-scope');
        button(line,'返回我的投稿',()=>change('mine'),'co-link','arrow-left');
        node(line,'strong','','退回与下架记录');
      }
      description={feed:'同班分享不显示姓名。真题解法和易错点在你获得该题评分后解锁。',
        returned:d.revision_task_count?'待修改的作品排在前面。已送审过的原稿会保留在这里。':'没有待修改的作品。这里保留原稿和教师留言。',
        saved:'已收藏 '+d.saved_count+' 条内容，仅自己可见。'}[view];
      const row=box(pane,'co-filters');
      if(scope?.question_id){
        row.hidden=true;
        description='同题讨论 · 已获评的同学可看和点赞，评论通过审核后匿名展示。';
      }
      for(const [key,name] of Object.entries({'':'全部',...kinds})){
        if(scope&&key==='flashcard')continue;
        const b=button(row,name,()=>change(view,key),'co-filter');b.setAttribute('aria-pressed',key===kind);
      }
      const saved=g?.cards.filter(c=>c.saved).sort(reviewOrder);
      if(saved?.length){
        const group=saved.slice(0,8);
        button(row,'练收藏的 '+group.length+' 张卡',()=>practice(group),'co-secondary','stack-2');
        if(saved.length>group.length)node(row,'small','co-sub','共 '+saved.length+' 张 · 每次先练到期卡和新卡');
      }
    }
    if(description)node(pane,'p','co-sub co-desc',description);
    if(d.items.length)list(d.items);
    else{
      const empty=box(pane,'co-empty');icon(empty,staff?'checks':'messages');
      const heading=staff?(view==='pending'?'没有待审核的投稿':'此栏目暂无内容'):
        kind?'这里还没有这类内容':scope?'这道题还没有人分享':view==='saved'?'还没有收藏':view==='mine'?'你还没有投稿':view==='returned'?'还没有退回或下架记录':'快来写下第一条分享';
      node(empty,'h2','',heading);
      if(!staff&&view!=='returned'){
        node(empty,'p','co-sub',view==='saved'?'遇到想再看的闪卡或解法，点一下收藏。':'可以从一条容易忽略的得分点开始。');
        if(view==='saved')button(empty,'去练闪卡',()=>change('cards'),'co-secondary');
        else if(!scope?.question_id)button(empty,'写一条分享',()=>compose(kind||(scope?'pitfall':'flashcard'),scope?.question_id),'co-secondary','pencil');
      }
    }
    if(d.total>size||offset){
      const pager=box(pane,'co-pager');
      button(pager,'上一页',()=>change(view,kind,offset-size)).disabled=!offset;
      node(pager,'span','co-sub',offset+1+'–'+(offset+d.items.length)+' / '+d.total);
      button(pager,'下一页',()=>change(view,kind,offset+size)).disabled=offset+size>=d.total;
    }
  }
  function list(items){
    const grid=box(pane,'co-grid');
    for(const item of items){
      const p=node(grid,'article','co-post');p.dataset.post=item.id;
      const meta=box(p,'co-meta');
      node(meta,'span','co-tag '+item.kind,kinds[item.kind]);
      if(item.featured)node(meta,'span','co-choice','✦ 教师精选');
      if(item.mine||staff)node(meta,'span','co-status',item.has_revision?'已有新版':item.report_count?'收到举报':statuses[item.status]);
      if(item.previous)node(meta,'span','rv-tag','修改稿');
      node(meta,'small','',item.question_id?describe(item.question_id):window.CardStudio.label(item.topic,true));
      node(p,'h3','',item.title);
      const isCard=item.kind==='flashcard';
      const spoiler=isCard&&!staff&&!item.mine;
      const parent=spoiler?node(p,'details','co-answer'):p;
      if(spoiler)node(parent,'summary','','查看背面');
      node(parent,'p','co-body',item.body);
      if(item.reason)node(p,'p','co-note','教师留言　'+item.reason);
      if(item.previous)window.Resubmit.compare(p,item);
      const a=box(p,'co-buttons');
      if(staff){moderation(a,item);continue;}
      if(item.status==='published'){
        if(isCard)button(a,'练一遍',()=>practice([item]),'co-link','stack-2');
        else button(a,'看真题',()=>navigation.openPractice(null,item.question_id),'co-link','book-2');
        if(!item.mine&&!item.starter){
          const h=button(a,(item.question_id?(item.helpful?'已点赞 ':'点赞 '):'有帮助 ')+item.helpful_count,b=>react(b,item,'helpful',!item.helpful),'co-plain','bulb');
          if(item.question_id)h.classList.add('co-like');
          h.setAttribute('aria-pressed',item.helpful);
        }else if(item.helpful_count)node(a,'small','co-sub',item.helpful_count+' 人觉得有帮助');
        const save=button(a,item.saved?'已收藏':'收藏',b=>react(b,item,'save',!item.saved),'co-plain','bookmark');
        save.setAttribute('aria-pressed',item.saved);
        if(!item.mine&&!item.starter&&!item.reported)button(a,'举报',()=>confirmAction(item,'report'),'co-muted');
      }
      if(item.mine&&['pending','published'].includes(item.status))button(a,'撤回',()=>confirmAction(item,'withdraw'),'co-muted');
      if(item.mine&&item.draft_id){
        button(a,'继续修改草稿',async e=>{
          const b=e.currentTarget;b.disabled=true;
          try{
            const d=await api('/v1/community/drafts/'+item.draft_id);
            if(b.isConnected&&!staff&&!root.hidden&&!leaving&&d.parent_id===item.id)
              compose('flashcard',null,{...d,draft:true});
          }catch(err){
            if(b.isConnected&&!leaving){message(errorText(err));load(true);}
          }finally{b.disabled=false;}
        },'co-link rv-edit','pencil');
      }else if(item.mine&&!item.has_revision&&['rejected','removed','withdrawn'].includes(item.status))
        button(a,'修改后重新投稿',()=>compose(item.kind,item.question_id,item),'co-link rv-edit','pencil');
    }
  }
  function moderation(a,item){
    if(item.question_id)button(a,'原题与评分细则',()=>reference(item),'co-link','book-2');
    if(item.status==='pending'){
      button(a,item.reported?'恢复发布':'通过发布',e=>review(e,item,'approve'),'co-main','check');
      if(!item.reported)button(a,'退回修改',()=>confirmAction(item,'reject'),'co-plain');
    }
    if(item.status==='published'){
      button(a,item.featured?'取消精选':'设为精选',e=>review(e,item,item.featured?'unfeature':'feature'),'co-secondary','sparkles');
    }
    if(item.reported||item.status==='published')button(a,'下架',()=>confirmAction(item,'remove'),'co-muted');
  }
  async function reference(item){
    modal(describe(item.question_id),'co-reference');
    const excerpt=box(dialog,'co-note');node(excerpt,'strong','',item.title);
    node(excerpt,'p','co-body',item.body);
    const content=box(dialog,'co-source');
    node(content,'p','co-sub','读取本机题库…');
    try{
      const q=await api('/v1/teacher/catalog/'+encodeURIComponent(item.question_id));
      if(!dialog.open||!dialog.contains(content))return;
      content.replaceChildren();
      const dispose=window.Reviews.attachPaper(content,{question_id:item.question_id,prompt:q.prompt});
      dialog.addEventListener('close',dispose,{once:true});
      content.querySelector('details').open=true;
      const scheme=box(content,'');
      node(scheme,'h3','','Mark Scheme  ·  '+q.max_marks+' 分');
      node(scheme,'pre','',q.rubric);
    }catch(e){content.textContent=errorText(e);}
  }
  async function mutate(btn,request,done){
    btn.disabled=true;epoch++;
    try{
      await request();
      if(dialog.open&&dialog.contains(btn))dialog.close();
      message(done);await load(true);
    }catch(e){
      if(dialog.contains(btn)&&dialog.open)dialog.querySelector('.co-warn').textContent=errorText(e);
      else{message(errorText(e));await load(true);}
    }finally{btn.disabled=false;}
  }
  const action=(item,type,active)=>api('/v1/community/'+item.id+'/action','PUT',{action:type,active});
  function react(e,item,type,active=true){
    return mutate(e.currentTarget,()=>action(item,type,active),{save:active?'已收藏':'已取消收藏',helpful:item.question_id?(active?'已点赞':'已取消点赞'):(active?'已标记有帮助':'已取消标记'),withdraw:'已撤回投稿',report:'已暂停展示，等待教师复核'}[type]);
  }
  function review(e,item,type,reason){
    return mutate(e.currentTarget,()=>api('/v1/teacher/community/'+item.id,'PUT',{action:type,reason,revision:item.revision}),
      {approve:'已发布',reject:'已退回',remove:'已下架',feature:'已设为精选',unfeature:'已取消精选'}[type]);
  }
  function modal(title,cls=''){
    clearDeck();
    dialog.replaceChildren();dialog.className='co co-modal '+cls;
    dialog.onkeydown=null;dialog.oncancel=null;
    const h=box(dialog,'co-line');
    node(h,'h2','',title).id='co-modal-title';
    const b=button(h,'',()=>dialog.close(),'co-close','x');b.setAttribute('aria-label','关闭');
    dialog.showModal();
  }
  function warn(p){
    const w=node(p,'p','co-warn');w.setAttribute('role','alert');return w;
  }
  function confirmAction(item,type){
    const label={withdraw:'撤回',report:'举报',reject:'退回',remove:'下架'}[type];
    modal(label+'这条分享？','co-confirm');
    node(dialog,'strong','co-excerpt',item.title);
    let reason,prepare;
    if(staff){
      reason=node(dialog,'textarea','co-field');reason.maxLength=200;
      reason.setAttribute('aria-label','给作者的建议');
      prepare=window.Resubmit.presets(dialog,reason,item,type==='reject');
    }else node(dialog,'p','co-sub',type==='report'?'该内容会立即隐藏并由教师复核。请仅举报错误、违规或泄露隐私的内容。':'撤回后同学将无法查看，相关贡献值也会同步移除。');
    warn(dialog);
    const row=box(dialog,'co-buttons');
    button(row,'取消',()=>dialog.close());
    const confirm=button(row,'确认'+label,e=>staff?review(e,item,type,reason.value):react(e,item,type),'co-main');
    if(prepare)prepare(confirm);
  }
  function select(p,id,labels,value){
    const field=node(p,'select','co-field');field.id=id;
    for(const [key,name] of Object.entries(labels))field.add(new Option(name,key));
    field.value=value;return field;
  }
  function comment(target){
    if(staff||dialog.open||!question(target.question_id)||leaving)return;
    modal('写评论');
    const form=node(dialog,'form','co-form co-comment');
    node(form,'strong','',describe(target.question_id));
    const selectLabel=node(form,'label','','我想分享');
    const kind=select(form,'co-comment-type',{pitfall:'容易漏掉的一步',solution:'我的解题思路'},'pitfall');
    selectLabel.htmlFor=kind.id;
    const body=node(form,'textarea','co-field');body.rows=4;body.required=true;body.maxLength=600;
    body.placeholder='用自己的话讲一处思路或易错点，请勿粘贴原卷、完整答案或个人信息。';
    body.setAttribute('aria-label','评论内容');
    const label=node(form,'label','co-consent');
    const agree=node(label,'input');agree.type='checkbox';agree.required=true;
    node(label,'span','','同意审核后在同班已获评的同学中匿名展示。');
    const msg=warn(form);
    const send=node(form,'button','co-main','提交审核');send.type='submit';
    let pending,busy=false;
    function enable(){send.disabled=busy||!agree.checked||!body.value.trim();}
    body.oninput=kind.onchange=()=>{agree.checked=false;enable();};
    agree.onchange=enable;enable();body.focus();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(send.disabled||busy||leaving||!dialog.open)return;
      busy=true;enable();msg.textContent='正在提交…';
      for(const f of [kind,body,agree])f.disabled=true;
      const value=body.value.trim();
      if(!pending||value!==pending.body||kind.value!==pending.kind)
        pending={kind:kind.value,question_id:target.question_id,title:kind.selectedOptions[0].textContent,
                 body:value,request_id:crypto.randomUUID()};
      try{
        await api('/v1/community','POST',pending);
        if(!form.isConnected||!dialog.open||leaving)return;
        dialog.close();message('评论已送审，可在「我的投稿」查看进度。');
      }catch(err){
        if(!form.isConnected)return;
        msg.textContent=err.status===403?'当前评分已更新，请回到作答记录确认。':errorText(err);
        for(const f of [kind,body,agree])f.disabled=false;
        busy=false;enable();
      }
    };
  }
  async function compose(type='flashcard',qid=null,source=null){
    if(staff||dialog.open||leaving)return;
    const origin=source?.draft?(source.parent_id?{id:source.parent_id,previous:source.previous,closed:source.has_revision}:null):
      source?.mine?{id:source.id,previous:source}:null;
    modal(origin?'修改这篇投稿':source?.draft?'继续写闪卡':'写一条分享','co-compose');
    const form=node(dialog,'form','co-form');
    const loading=node(form,'span','co-sub','正在读取考点…');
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
    const notice=node(form,'p','co-note','教师审核后同班展示，不显示作者姓名。请用自己的话写，勿含姓名、联系方式、原卷或他人答案。');
    const label=node(form,'label','co-consent');
    const agree=node(label,'input');agree.type='checkbox';agree.required=true;
    node(label,'span','','我已检查内容，同意提交审核并在通过后分享。');
    const msg=warn(form);
    const submit=button(form,origin?'重新送审':'提交审核',null,'co-main','send');submit.type='submit';
    const coach=window.Resubmit.coach(form,origin,type==='flashcard',title,body,agree);
    let field,previous='',request,preferred=source?.topic;
    const editor=window.CardDrafts.editor({dialog,form,title,body,agree,submit,preview:preview.aside,
      draft:source?.draft?source:null,current:()=>type==='flashcard',warn:msg,origin,coach});
    const drafts=new Map();
    for(const n of [title,body])n.addEventListener('input',()=>{agree.checked=false;});
    function choose(next){
      editor.pause();
      if(type!==next){
        drafts.set(type,[title.value,body.value]);
        [title.value,body.value]=drafts.get(next)||['',''];
      }
      type=next;types.replaceChildren();target.replaceChildren();agree.checked=false;msg.textContent='';
      types.hidden=!!origin;
      if(!origin)for(const [k,v] of Object.entries(kinds))button(types,v,()=>choose(k),'co-filter').setAttribute('aria-pressed',k===type);
      const card=type==='flashcard';
      dialog.classList.toggle('cs-compose',card);
      preview.aside.hidden=!card;
      submit.disabled=card?!window.CardStudio.all().length:!ids.length;
      if(submit.disabled&&card){
        node(target,'div','co-note','暂时读不到考点。已填写的内容会保留在当前窗口。');
        button(target,'重试',async()=>{
          try{await window.CardStudio.catalog();if(form.isConnected&&type==='flashcard')choose(type);}
          catch{msg.textContent='暂时无法连接，请稍后重试。';}
        },'co-plain');
      }else if(submit.disabled)node(target,'div','co-note','先完成一道真题并获得评分，就可以分享它的解法和易错点。');
      else if(card){
        field=window.CardStudio.picker(target,preferred,t=>{
          preferred=t.topic;agree.checked=false;preview.set(t);editor.select(t,target);
        });
      }else{
        const key='co-select';
        node(target,'label','','已获评的真题').htmlFor=key;
        field=select(target,key,Object.fromEntries(ids.map(i=>[i,describe(i)])),ids[0]);
        field.disabled=!!origin;
        field.onchange=()=>{agree.checked=false;};
      }
      heading.textContent=card?'正面 · 问题':'标题';
      caption.textContent=card?'背面 · 答案与解释':type==='solution'?'我的解题步骤':'容易出错的地方和改法';
      title.placeholder=card?'只问一个问题，让同学先回想':'写出你想分享的关键点';
      body.placeholder=card?'先写答案，再写一条记忆线索。':'写出你如何发现问题、如何检查。';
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
      if(!title.value.trim()||!body.value.trim()){msg.textContent='请写完两项内容。';return;}
      const card=type==='flashcard';
      const payload={kind:type,title:title.value.trim(),body:body.value.trim(),topic:card?field.value:'',question_id:card?null:field.value};
      if(card&&!editor.canSubmit())return;
      const saved=card&&editor.saved();
      const content=saved?{title:payload.title,body:payload.body,topic:payload.topic,revision:saved.revision,consent:true}:payload;
      if(origin)content.parent_id=origin.id;
      const key=JSON.stringify([saved?.id,content]);
      if(previous!==key){request={...content,request_id:crypto.randomUUID()};previous=key;}
      const fields=[...form.elements].filter(n=>!n.disabled);form.dataset.sending='yes';
      fields.forEach(n=>n.disabled=true);msg.textContent='正在提交…';
      try{
        await api(saved?'/v1/community/drafts/'+saved.id+'/submit':'/v1/community','POST',request);
        if(!dialog.contains(form)||!dialog.open||leaving)return;
        dialog.close();message('投稿已送审，通过后同班可见');
        if(!root.hidden&&view!=='relay')change('mine');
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
    modal(session?.kind==='lesson'?window.RelayLesson.source(session.set)+' · 先想再翻面':'闪卡练习','co-study');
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
      heading.textContent=wrong?'这一轮完成了':'这一组练完啦！';
      dialog.scrollTop=0;
      const done=box(area,'co-finish');
      const art=node(done,'img','co-finish-art');
      art.alt='';art.src='/ui/cards.svg';
      const result=node(done,'strong','co-score','自评记住 '+remembered+' / '+total+' 张');
      result.setAttribute('role','status');
      progress(done);
      const meta=box(done,'co-results');
      node(meta,'span','',nextReview?'下次复习 '+reviewDate(nextReview):'本轮已记录');
      if(xp)node(meta,'b','','+'+xp+' XP');
      else node(meta,'span','','本轮没有新增 XP');
      function extras(title){
        const tools=node(done,'details','co-after');
        node(tools,'summary','',title);
        return box(tools,'co-after-actions');
      }
      const relayRound=view==='relay'&&!root.hidden;
      const retry=misses.length&&button(done,'再练 '+misses.length+' 张',()=>{
        cards=misses;total=wrong;index=wrong=remembered=xp=0;misses=[];nextReview=null;draw('');
      },'co-main','refresh');
      if(retry)retry.focus({preventScroll:true});
      if(relayRound){
        if(session?.kind==='lesson'){
          const panel=retry?extras('出题与班级接力'):done;
          window.RelayLesson.finish(panel,session,dialog,shareCard,misses);
          if(!retry)panel.querySelector('.ls-create')?.focus({preventScroll:true});
          return;
        }
        const topic=cards[0].topic;
        const peer=session?.kind==='relay';
        const panel=retry?extras(peer?'真题检验与班级接力':'写卡与班级接力'):done;
        if(peer)window.PeerCheck.offer(panel,topic,dialog);
        node(panel,'small','co-sub',peer?'本周练过同一考点只记一次。':'热身结束，可以把你的方法写给同学。');
        const next=button(panel,peer?'回到班级接力':'写一张同考点卡',()=>{
          dialog.close();
          if(!peer)shareCard(topic);
        },retry||peer?'co-plain':'co-main','arrow-right');
        if(!peer)button(panel,'回到班级接力',()=>dialog.close(),'co-plain');
        if(!retry)next.focus({preventScroll:true});
        return;
      }
      if(session?.kind==='peers'&&follow?.title!=='去完成任务'){
        const panel=retry?extras('真题检验与结束练习'):done;
        window.PeerCheck.offer(panel,cards[0].topic,dialog);
        const exit=button(panel,'结束练习',()=>dialog.close(),'co-plain');
        if(!retry)exit.focus({preventScroll:true});
        return;
      }
      if(follow&&!misses.length){
        const go=button(done,follow.title,()=>follow.start(go,dialog,notice),'co-main tf-continue','arrow-right');
        const notice=warn(done);
      }else if(session&&!misses.length)button(done,'继续下一组',()=>{dialog.close();openCards('next',null,null,null,session.chapter||1);},'co-main cp-next','arrow-right');
      const topic=cards[0].topic;
      const primary=done.querySelector('.co-main')||button(done,'结束练习',()=>dialog.close(),'co-main');
      const more=extras('更多选择');
      if(session||follow||retry)button(more,follow?'返回练习':'结束练习',()=>dialog.close(),'co-plain co-exit','x');
      if(!follow&&session&&cards.every(c=>c.topic===topic)&&window.CardStudio.get(topic)){
        button(more,'同考点真题勋章',()=>{dialog.close();achievements(topic);},'co-plain cp-medals','sparkles');
        button(more,'在知识地图中查看',()=>{dialog.close();window.StudyMap.toTopic(topic);},'co-plain cp-map','layout-list');
      }
      if(!follow)button(more,'今日三题',()=>{dialog.close();window.Daily.open();},'co-plain','bolt');
      button(more,'写张卡分享记忆方法',()=>{
        dialog.close();compose('flashcard',null,{topic:cards[0].topic});
      },'co-plain','pencil');
      primary.focus({preventScroll:true});
    }
    function draw(note){
      if(index===total)return end();
      heading.textContent=studyTitle;
      area.replaceChildren();front=true;
      const card=cards[index];
      const head=box(area,'co-line');
      node(head,'span','',window.CardStudio.label(card.topic));node(head,'b','',(index+1)+' / '+total);
      progress(area);
      const row=box(area,'co-line');
      const feedback=node(row,'small','',note||'先试着回忆，再翻面核对');
      const peer=['peers','relay'].includes(session?.kind)&&!card.starter;
      let helpful;
      if(peer){
        row.classList.add('tf-vote-line');
        helpful=button(row,'',async()=>{
          if(front||saveBusy||locked||!alive())return;
          saveBusy=true;msg.textContent='';
          save.disabled=helpful.disabled=face.disabled=true;
          helpful.textContent='正在保存…';
          for(const b of actions.children)b.disabled=true;
          try{
            await action(card,'helpful',!card.helpful);
            card.helpful=!card.helpful;
          }catch(e){msg.textContent=errorText(e);}
          finally{
            saveBusy=false;updateHelpful();
            save.disabled=helpful.disabled=face.disabled=false;
            for(const b of actions.children)b.disabled=false;
          }
        },'co-plain tf-helpful');
        updateHelpful();
      }
      function updateHelpful(){
        helpful.textContent=card.helpful?'已标记有帮助':'有帮助';
        helpful.prepend(icon(helpful,'bulb'));
        helpful.setAttribute('aria-pressed',String(card.helpful));
        helpful.title=card.helpful?'取消有帮助':'这张卡帮助了我';
      }
      const save=button(row,card.saved?'已收藏':'收藏',async()=>{
        if(saveBusy||locked)return;
        saveBusy=true;save.disabled=true;msg.textContent='';
        if(helpful)helpful.disabled=true;
        const label=save.textContent;
        save.textContent=card.saved?'取消收藏中…':'收藏中…';
        for(const b of actions.children)b.disabled=true;
        try{
          await action(card,'save',!card.saved);card.saved=!card.saved;
          save.textContent=card.saved?'已收藏':'收藏';save.prepend(icon(save,'bookmark'));
          save.setAttribute('aria-pressed',card.saved);
        }catch(e){msg.textContent=errorText(e);save.textContent=label;save.prepend(icon(save,'bookmark'));}
        finally{
          saveBusy=false;save.disabled=false;
          if(helpful)helpful.disabled=false;
          for(const b of actions.children)b.disabled=false;
        }
      },'co-plain','bookmark');
      save.setAttribute('aria-pressed',card.saved);
      const face=button(area,'',()=>flip(),'co-flip');
      const tag=node(face,'span','co-face-tag'),phrase=node(face,'span','co-phrase'),tip=node(face,'span','co-tip');
      const msg=warn(area);const actions=box(area,'co-answers');
      let pending;
      submit=async known=>{
        if(front||locked||saveBusy||!alive())return;
        if(pending&&pending.known!==known){msg.textContent='上次提交未确认，请重试相同的选项。';return;}
        if(!pending)pending={request_id:crypto.randomUUID(),known};
        locked=true;msg.textContent='';save.disabled=face.disabled=true;
        if(helpful)helpful.disabled=true;
        const buttons=[...actions.children];buttons.forEach(b=>b.disabled=true);
        try{
          const value=await api('/v1/study-growth/cards/'+card.id,'POST',pending);
          if(!alive())return;
          xp+=value.xp_awarded;index++;
          if(!known){misses.push(card);wrong++;}else remembered++;
          if(known&&(!nextReview||value.due_at<nextReview))nextReview=value.due_at;
          const when=known?'下次复习 '+reviewDate(value.due_at):'已加入重练';
          draw((value.xp_awarded?'+'+value.xp_awarded+' XP  ·  ':'')+when);
        }catch(e){msg.textContent=errorText(e);}
        finally{
          locked=false;buttons.forEach(b=>b.disabled=false);save.disabled=face.disabled=false;
          if(helpful)helpful.disabled=false;
        }
      };
      function render(){
        face.classList.toggle('is-back',!front);
        if(helpful){helpful.hidden=front;feedback.hidden=!front;}
        else feedback.textContent=front?(note||'先试着回忆，再翻面核对'):'和你刚才想的一样吗？';
        tag.textContent=front?'QUESTION':'ANSWER';
        phrase.textContent=front?card.title:card.body;
        face.classList.toggle('is-long',phrase.textContent.length>(front?112:68));
        face.scrollTop=0;
        tip.textContent=front?'点击翻面  ↻':'再看问题  ↻';
        actions.replaceChildren();
        if(front)button(actions,'查看答案',()=>flip(),'co-reveal','eye');
        else{
          button(actions,'再练一次',()=>submit(false),'co-again','refresh');
          button(actions,'记住了',()=>submit(true),'co-know','check');
        }
        face.focus({preventScroll:true});
      }
      flip=()=>{if(!locked&&!saveBusy){front=!front;render();}};
      render();
    }
    dialog.onkeydown=e=>{
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||!submit)return;
      if(e.code==='Space'&&e.target.classList.contains('co-flip')){e.preventDefault();flip();}
      if(!front&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();submit(e.key==='ArrowRight');}
    };
    draw('');
  }
  function attach(parent,row){
    if(staff||!question(row.question_id))return;
    const group=box(parent,'co-related');
    button(group,'同题讨论 · 已解锁',()=>open(row),'co-inline co-unlocked','messages');
    button(group,'继续今日学习',()=>window.StudyPlan?.go('today'),'co-inline','arrow-right');
  }
  function improved(p,row){
    if(!staff&&question(row.question_id))button(p,'分享这次提分的方法',()=>compose('solution',row.question_id),'co-inline','sparkles');
  }
  function home(p){
    if(staff)return;
    const b=button(p,'',()=>open(),'co-home');
    art(b);const t=box(b,'');node(t,'strong','','AS · 共学闪卡');
    node(t,'span','','翻卡自测，收集学习 XP');icon(b,'arrow-right');
  }
  function shareCard(topic){compose('flashcard',null,{topic});}
  function teacherPaper(id,title){
    if(staff&&!dialog.open&&question(id))return reference({question_id:id,title,body:''});
  }
  let opening=false;
  async function openCards(mode='next',topic,follow=null,active=null,chapter=1){
    if(staff||opening||dialog.open||leaving)return;
    const here=[root.hidden,view,location.hash,el('revision').hidden,scope];
    opening=true;
    try{
      const q=new URLSearchParams({mode});if(topic)q.set('topic',topic);if(mode==='next')q.set('chapter',chapter);
      const [data]=await Promise.all([api('/v1/card-session?'+q),window.CardStudio.catalog().catch(()=>null)]);
      if(leaving||dialog.open||(active&&!active())||[root.hidden,view,location.hash,el('revision').hidden,scope].some((v,i)=>v!==here[i]))return;
      if(data.cards.length)practice(data.cards,{...data,chapter},follow);
      else {open();message(data.reason);}
    }catch(e){if(!leaving&&(!active||active())){message(errorText(e));if(mode==='peers')window.StudyPlan?.clubChanged();if(mode==='relay')changed();}}
    finally{opening=false;}
  }
  const practiceTopic=(t,follow,active)=>openCards('topic',t,follow,active);
  const practicePeers=(t,follow,active)=>openCards('peers',t,follow,active);
  const reviewDue=()=>openCards('next',null,null,null,1);
  function gradeChanged(){
    if(root&&!root.hidden&&view==='checkpoint'){changed();return;}
    if(!staff&&root&&!root.hidden&&['badges','cards','creator'].includes(view))changed();
  }
  function achievements(topic){
    if(staff||!root||leaving)return;
    window.ExamBadges.choose(topic);
    open(null,null,'badges');
  }
  return {mount,hide,open,creator,impact,relay,checkpoint,changed,gradeChanged,openTopic,topicCount,attach,improved,home,shareCard,teacherPaper,reviewDue,practiceTopic,practicePeers,achievements,refresh:()=>load(true)};
})();
